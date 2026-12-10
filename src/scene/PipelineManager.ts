import * as THREE from 'three';
import { FLUID_META } from '../sim/catalog';
import { checkPortCompatibility, routePipePath } from '../sim/pipeRouter';
import { PipeEdge, PipePoint, SimulationState } from '../sim/types';
import { ActiveTool, HoveredPortRef, PendingPipeOrigin } from '../store/useGameStore';
import {
  getFluidMaterial,
  MAT_GLASS_PIPE,
  MAT_PIPE_STALLED,
  MAT_PREVIEW_PIPE,
  MAT_STEEL,
} from './CutawayMaterials';
import { NOOP_RAYCAST, sphereGeo } from './models/MeshHelpers';

/** Builds a smooth industrial rounded-elbow 3D CurvePath, skipping collinear intermediate points */
export function buildRoundedCurve(
  path: PipePoint[],
  fillet = 0.28
): THREE.CurvePath<THREE.Vector3> | null {
  if (path.length < 2) return null;
  const pts = path.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const curvePath = new THREE.CurvePath<THREE.Vector3>();

  if (pts.length === 2) {
    if (pts[0].distanceTo(pts[1]) > 0.02) {
      curvePath.add(new THREE.LineCurve3(pts[0], pts[1]));
    }
    return curvePath.curves.length > 0 ? curvePath : null;
  }

  const vIn = new THREE.Vector3();
  const vOut = new THREE.Vector3();
  let prevEnd = pts[0].clone();

  for (let i = 1; i < pts.length - 1; i++) {
    const pPrev = pts[i - 1];
    const pCurr = pts[i];
    const pNext = pts[i + 1];

    vIn.subVectors(pCurr, pPrev);
    vOut.subVectors(pNext, pCurr);
    const lenIn = vIn.length();
    const lenOut = vOut.length();
    if (lenIn < 0.02 || lenOut < 0.02) continue;

    vIn.divideScalar(lenIn);
    vOut.divideScalar(lenOut);

    // Skip degenerate Bezier elbows on collinear straight segments
    if (vIn.dot(vOut) > 0.999) continue;

    const r = Math.min(fillet, lenIn * 0.42, lenOut * 0.42);
    const cornerStart = pCurr.clone().addScaledVector(vIn, -r);
    const cornerEnd = pCurr.clone().addScaledVector(vOut, r);

    if (prevEnd.distanceTo(cornerStart) > 0.01) {
      curvePath.add(new THREE.LineCurve3(prevEnd, cornerStart));
    }
    curvePath.add(new THREE.QuadraticBezierCurve3(cornerStart, pCurr, cornerEnd));
    prevEnd = cornerEnd;
  }

  const last = pts[pts.length - 1];
  if (prevEnd.distanceTo(last) > 0.01) {
    curvePath.add(new THREE.LineCurve3(prevEnd, last));
  }

  return curvePath.curves.length > 0 ? curvePath : null;
}

interface PipeVisualEntry {
  id: string;
  group: THREE.Group;
  outerMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  outerGeo: THREE.BufferGeometry;
  coreGeo: THREE.BufferGeometry;
  curve: THREE.CurvePath<THREE.Vector3>;
  segs: number;
  fluid: PipeEdge['fluid'];
  stalled: boolean;
}

interface PrecomputedDropletPath {
  pipeId: string;
  pts: PipePoint[];
  cumLens: number[];
  totalLen: number;
  color: THREE.Color;
}

interface CachedPreviewRoute {
  key: string;
  originBuildingId: string;
  originPortId: string;
  targetBuildingId: string;
  targetPortId: string;
  structureVersion: number;
  path: PipePoint[];
}

const DROPLETS_PER_PIPE = 6;
const MAX_TOTAL_DROPLETS = 320;
const _dummy = new THREE.Object3D();

export class PipelineManager {
  public readonly root = new THREE.Group();
  private readonly pipesGroup = new THREE.Group();
  private readonly pipeEntries = new Map<string, PipeVisualEntry>();
  private pipeHitMeshes: THREE.Mesh[] = [];

  private readonly dropletsMesh: THREE.InstancedMesh;
  private readonly dropletsMat: THREE.MeshStandardMaterial;
  private precomputedDroplets: PrecomputedDropletPath[] = [];

  private readonly previewMesh: THREE.Mesh;
  private previewGeo: THREE.BufferGeometry | null = null;
  private cachedPreview: CachedPreviewRoute | null = null;
  private lastPreviewKey: string | null = null;

  private lastCutaway = true;

  constructor() {
    this.root.add(this.pipesGroup);

    // Single Global InstancedMesh for ALL flow droplets (1 draw call, 0 per-frame allocations)
    this.dropletsMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#ffffff',
      emissiveIntensity: 0.65,
      roughness: 0.2,
      toneMapped: false,
    });
    this.dropletsMesh = new THREE.InstancedMesh(
      sphereGeo(1, 7, 7),
      this.dropletsMat,
      MAX_TOTAL_DROPLETS
    );
    this.dropletsMesh.frustumCulled = false;
    this.dropletsMesh.raycast = NOOP_RAYCAST;
    this.dropletsMesh.count = 0;
    this.root.add(this.dropletsMesh);

    // Persistent Smart Pipe Route Preview Mesh (never mounted/unmounted, just toggled visible)
    this.previewMesh = new THREE.Mesh(new THREE.BufferGeometry(), MAT_PREVIEW_PIPE);
    this.previewMesh.visible = false;
    this.previewMesh.raycast = NOOP_RAYCAST;
    this.root.add(this.previewMesh);
  }

  public getPipeHitMeshes(): THREE.Mesh[] {
    return this.pipeHitMeshes;
  }

  public syncPipes(pipes: PipeEdge[], cutaway: boolean): void {
    const cutawayChanged = cutaway !== this.lastCutaway;
    this.lastCutaway = cutaway;

    const liveIds = new Set<string>();
    let topologyChanged = false;

    for (const pipe of pipes) {
      liveIds.add(pipe.id);
      const existing = this.pipeEntries.get(pipe.id);
      if (existing) {
        if (cutawayChanged) {
          existing.outerMesh.material = cutaway ? MAT_GLASS_PIPE : MAT_STEEL;
          existing.outerMesh.castShadow = !cutaway;
          const nextCore = new THREE.TubeGeometry(
            existing.curve,
            existing.segs,
            cutaway ? 0.1 : 0.185,
            6,
            false
          );
          existing.coreMesh.geometry = nextCore;
          existing.coreGeo.dispose();
          existing.coreGeo = nextCore;
        }
        continue;
      }

      const curve = buildRoundedCurve(pipe.path, 0.28);
      if (!curve) continue;
      const segs = Math.min(48, Math.max(12, pipe.path.length * 6));
      const outerGeo = new THREE.TubeGeometry(curve, segs, 0.17, 6, false);
      const coreGeo = new THREE.TubeGeometry(curve, segs, cutaway ? 0.1 : 0.185, 6, false);

      const group = new THREE.Group();
      const outerMesh = new THREE.Mesh(outerGeo, cutaway ? MAT_GLASS_PIPE : MAT_STEEL);
      outerMesh.castShadow = !cutaway;
      outerMesh.userData = { hitKind: 'pipe', pipeId: pipe.id };

      const coreMat = pipe.stalled ? MAT_PIPE_STALLED : getFluidMaterial(pipe.fluid, true);
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreMesh.userData = { hitKind: 'pipe', pipeId: pipe.id };

      group.add(outerMesh, coreMesh);
      this.pipesGroup.add(group);
      this.pipeEntries.set(pipe.id, {
        id: pipe.id,
        group,
        outerMesh,
        coreMesh,
        outerGeo,
        coreGeo,
        curve,
        segs,
        fluid: pipe.fluid,
        stalled: pipe.stalled,
      });
      topologyChanged = true;
    }

    for (const [id, entry] of this.pipeEntries) {
      if (!liveIds.has(id)) {
        this.pipesGroup.remove(entry.group);
        entry.outerGeo.dispose();
        entry.coreGeo.dispose();
        this.pipeEntries.delete(id);
        topologyChanged = true;
      }
    }

    if (topologyChanged) {
      this.rebuildHitListAndDroplets(pipes);
    }
  }

  private rebuildHitListAndDroplets(pipes: PipeEdge[]): void {
    this.pipeHitMeshes = [];
    for (const entry of this.pipeEntries.values()) {
      this.pipeHitMeshes.push(entry.outerMesh, entry.coreMesh);
    }

    this.precomputedDroplets = pipes.map((p) => {
      const cumLens: number[] = [0];
      let total = 0;
      for (let i = 0; i < p.path.length - 1; i++) {
        const a = p.path[i];
        const b = p.path[i + 1];
        total += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
        cumLens.push(total);
      }
      return {
        pipeId: p.id,
        pts: p.path,
        cumLens,
        totalLen: total,
        color: new THREE.Color(FLUID_META[p.fluid].color),
      };
    });

    let idx = 0;
    for (let p = 0; p < this.precomputedDroplets.length && idx < MAX_TOTAL_DROPLETS; p++) {
      const col = this.precomputedDroplets[p].color;
      for (let d = 0; d < DROPLETS_PER_PIPE && idx < MAX_TOTAL_DROPLETS; d++) {
        this.dropletsMesh.setColorAt(idx++, col);
      }
    }
    if (this.dropletsMesh.instanceColor) {
      this.dropletsMesh.instanceColor.needsUpdate = true;
    }
  }

  public updatePreview(
    activeTool: ActiveTool,
    origin: PendingPipeOrigin | null,
    hoveredPort: HoveredPortRef | null,
    sim: SimulationState,
    structureVersion: number
  ): void {
    if (activeTool !== 'pipe' || !origin || !hoveredPort) {
      this.clearPreview();
      return;
    }

    const key = `${structureVersion}|${origin.buildingId}:${origin.portId}->${hoveredPort.buildingId}:${hoveredPort.portId}`;
    if (key === this.lastPreviewKey) return;
    this.lastPreviewKey = key;

    const compat = checkPortCompatibility(
      sim.buildings,
      sim.pipes,
      origin.buildingId,
      origin.portId,
      hoveredPort.buildingId,
      hoveredPort.portId
    );
    if (!compat?.compatible) {
      this.hidePreviewGeometry();
      this.cachedPreview = null;
      return;
    }

    const fromB = sim.buildings.find((b) => b.id === compat.fromBuildingId);
    const toB = sim.buildings.find((b) => b.id === compat.toBuildingId);
    if (!fromB || !toB) {
      this.hidePreviewGeometry();
      this.cachedPreview = null;
      return;
    }

    const path = routePipePath(
      fromB,
      compat.fromPortId,
      toB,
      compat.toPortId,
      sim.buildings,
      sim.pipes
    );
    if (!path) {
      this.hidePreviewGeometry();
      this.cachedPreview = null;
      return;
    }

    this.cachedPreview = {
      key,
      originBuildingId: origin.buildingId,
      originPortId: origin.portId,
      targetBuildingId: hoveredPort.buildingId,
      targetPortId: hoveredPort.portId,
      structureVersion,
      path,
    };

    const curve = buildRoundedCurve(path, 0.28);
    if (!curve) {
      this.hidePreviewGeometry();
      return;
    }

    const segs = Math.min(64, Math.max(16, path.length * 7));
    const nextGeo = new THREE.TubeGeometry(curve, segs, 0.21, 8, false);
    const oldGeo = this.previewGeo;
    this.previewGeo = nextGeo;
    this.previewMesh.geometry = nextGeo;
    this.previewMesh.visible = true;
    oldGeo?.dispose();
  }

  /** Reuses the preview A* path on click so building a pipe performs ZERO duplicate routing */
  public getCachedPreviewPath(
    originBuildingId: string,
    originPortId: string,
    targetBuildingId: string,
    targetPortId: string,
    structureVersion: number
  ): PipePoint[] | undefined {
    const c = this.cachedPreview;
    if (
      c &&
      c.structureVersion === structureVersion &&
      c.originBuildingId === originBuildingId &&
      c.originPortId === originPortId &&
      c.targetBuildingId === targetBuildingId &&
      c.targetPortId === targetPortId
    ) {
      return c.path;
    }
    return undefined;
  }

  private hidePreviewGeometry(): void {
    this.previewMesh.visible = false;
  }

  public clearPreview(): void {
    this.lastPreviewKey = null;
    this.cachedPreview = null;
    this.previewMesh.visible = false;
  }

  public update(elapsed: number, livePipes: PipeEdge[]): void {
    // Sync stalled highlight state live without React
    for (let i = 0; i < livePipes.length; i++) {
      const lp = livePipes[i];
      const entry = this.pipeEntries.get(lp.id);
      if (entry && entry.stalled !== lp.stalled) {
        entry.stalled = lp.stalled;
        entry.coreMesh.material = lp.stalled
          ? MAT_PIPE_STALLED
          : getFluidMaterial(entry.fluid, true);
      }
    }

    // Animate global flow droplets with zero heap allocations
    let idx = 0;
    for (let p = 0; p < this.precomputedDroplets.length && idx < MAX_TOTAL_DROPLETS; p++) {
      const item = this.precomputedDroplets[p];
      const livePipe = livePipes[p];
      const flowRate = livePipe?.flowRate ?? 0;
      const speed = flowRate > 0.05 ? 0.18 + Math.min(0.65, flowRate * 0.03) : 0.025;
      const scale = flowRate > 0.05 ? 0.135 : 0.075;
      const tBase = elapsed * speed;
      const { pts, cumLens, totalLen } = item;

      for (let d = 0; d < DROPLETS_PER_PIPE && idx < MAX_TOTAL_DROPLETS; d++) {
        if (pts.length < 2 || totalLen < 0.01) {
          _dummy.scale.setScalar(0.0001);
          _dummy.updateMatrix();
          this.dropletsMesh.setMatrixAt(idx++, _dummy.matrix);
          continue;
        }
        const target = ((tBase + d / DROPLETS_PER_PIPE) % 1) * totalLen;
        let seg = 0;
        while (seg < cumLens.length - 2 && cumLens[seg + 1] < target) {
          seg++;
        }
        const segStart = cumLens[seg];
        const segLen = cumLens[seg + 1] - segStart;
        const frac = segLen > 0.0001 ? (target - segStart) / segLen : 0;
        const a = pts[seg];
        const b = pts[seg + 1];

        _dummy.position.set(
          a.x + (b.x - a.x) * frac,
          a.y + (b.y - a.y) * frac,
          a.z + (b.z - a.z) * frac
        );
        _dummy.scale.setScalar(scale);
        _dummy.updateMatrix();
        this.dropletsMesh.setMatrixAt(idx++, _dummy.matrix);
      }
    }

    this.dropletsMesh.count = idx;
    this.dropletsMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    for (const entry of this.pipeEntries.values()) {
      entry.outerGeo.dispose();
      entry.coreGeo.dispose();
    }
    this.pipeEntries.clear();
    this.previewGeo?.dispose();
    this.previewMesh.geometry.dispose();
    this.dropletsMesh.dispose();
    this.dropletsMat.dispose();
    this.root.clear();
  }
}
