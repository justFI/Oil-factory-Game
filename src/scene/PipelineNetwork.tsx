import React, { useEffect, useMemo, useRef } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FLUID_META } from '../sim/catalog';
import { checkPortCompatibility, routePipePath } from '../sim/pipeRouter';
import { PipeEdge, PipePoint } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import {
  getFluidMaterial,
  MAT_GLASS_PIPE,
  MAT_PIPE_STALLED,
  MAT_PREVIEW_PIPE,
  MAT_STEEL,
} from './CutawayMaterials';

/** Builds a smooth industrial rounded-elbow 3D CurvePath from an orthogonal PipePoint polyline */
function buildRoundedCurve(path: PipePoint[], fillet = 0.28): THREE.CurvePath<THREE.Vector3> | null {
  if (path.length < 2) return null;
  const pts = path.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const curvePath = new THREE.CurvePath<THREE.Vector3>();

  if (pts.length === 2) {
    if (pts[0].distanceTo(pts[1]) > 0.02) {
      curvePath.add(new THREE.LineCurve3(pts[0], pts[1]));
    }
    return curvePath.curves.length > 0 ? curvePath : null;
  }

  let prevEnd = pts[0].clone();
  for (let i = 1; i < pts.length - 1; i++) {
    const pPrev = pts[i - 1];
    const pCurr = pts[i];
    const pNext = pts[i + 1];

    const vIn = new THREE.Vector3().subVectors(pCurr, pPrev);
    const vOut = new THREE.Vector3().subVectors(pNext, pCurr);
    const lenIn = vIn.length();
    const lenOut = vOut.length();
    if (lenIn < 0.02 || lenOut < 0.02) continue;

    const r = Math.min(fillet, lenIn * 0.42, lenOut * 0.42);
    const cornerStart = pCurr.clone().addScaledVector(vIn.normalize(), -r);
    const cornerEnd = pCurr.clone().addScaledVector(vOut.normalize(), r);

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

/** Single batched pipe using just 2 smooth TubeGeometries instead of 20+ cylinders/spheres */
const SinglePipeMesh: React.FC<{ pipe: PipeEdge; cutaway: boolean }> = React.memo(
  ({ pipe, cutaway }) => {
    const activeTool = useGameStore((s) => s.activeTool);
    const tryRemovePipe = useGameStore((s) => s.tryRemovePipe);

    const { outerGeo, coreGeo } = useMemo(() => {
      const curve = buildRoundedCurve(pipe.path, 0.28);
      if (!curve) return { outerGeo: null, coreGeo: null };
      const segs = Math.min(48, Math.max(14, pipe.path.length * 5));
      const outer = new THREE.TubeGeometry(curve, segs, 0.17, 6, false);
      const core = new THREE.TubeGeometry(curve, segs, cutaway ? 0.1 : 0.185, 6, false);
      return { outerGeo: outer, coreGeo: core };
    }, [pipe.path, cutaway]);

    useEffect(() => {
      return () => {
        outerGeo?.dispose();
        coreGeo?.dispose();
      };
    }, [outerGeo, coreGeo]);

    if (!outerGeo || !coreGeo) return null;

    const coreMat = pipe.stalled ? MAT_PIPE_STALLED : getFluidMaterial(pipe.fluid, true);

    const handleClick = (e: ThreeEvent<MouseEvent>) => {
      if (activeTool === 'demolish') {
        e.stopPropagation();
        tryRemovePipe(pipe.id);
      }
    };

    return (
      <group onClick={handleClick}>
        {/* Outer Cutaway Glass / Steel Shell */}
        <mesh
          geometry={outerGeo}
          material={cutaway ? MAT_GLASS_PIPE : MAT_STEEL}
          castShadow={!cutaway}
        />
        {/* Inner Glowing Fluid Core */}
        <mesh geometry={coreGeo} material={coreMat} />
      </group>
    );
  }
);

interface PrecomputedPipePath {
  pipeId: string;
  pts: PipePoint[];
  cumLens: number[];
  totalLen: number;
  color: THREE.Color;
}

const DROPLETS_PER_PIPE = 6;
const MAX_TOTAL_DROPLETS = 320;
const _dummy = new THREE.Object3D();

/**
 * Single Global InstancedMesh for ALL flow droplets across the entire factory!
 * Precomputes cumulative path lengths once per structural edit and performs
 * ZERO heap allocations inside useFrame (1 draw call total!).
 */
const GlobalFlowDroplets: React.FC<{ pipes: PipeEdge[]; structureVersion: number }> = React.memo(
  ({ pipes, structureVersion }) => {
    const meshRef = useRef<THREE.InstancedMesh>(null);

    const precomputed = useMemo<PrecomputedPipePath[]>(() => {
      return pipes.map((p) => {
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
    }, [pipes, structureVersion]);

    // Sync instance colors whenever pipes change
    useEffect(() => {
      const mesh = meshRef.current;
      if (!mesh) return;
      let idx = 0;
      for (let p = 0; p < precomputed.length && idx < MAX_TOTAL_DROPLETS; p++) {
        const col = precomputed[p].color;
        for (let d = 0; d < DROPLETS_PER_PIPE && idx < MAX_TOTAL_DROPLETS; d++) {
          mesh.setColorAt(idx++, col);
        }
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }, [precomputed]);

    useFrame(({ clock }) => {
      const mesh = meshRef.current;
      if (!mesh) return;
      const livePipes = useGameStore.getState().sim.pipes;
      const elapsed = clock.elapsedTime;
      let idx = 0;

      for (let p = 0; p < precomputed.length && idx < MAX_TOTAL_DROPLETS; p++) {
        const item = precomputed[p];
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
            mesh.setMatrixAt(idx++, _dummy.matrix);
            continue;
          }
          const target = ((tBase + d / DROPLETS_PER_PIPE) % 1) * totalLen;
          // Linear scan over small polyline (typically 4..12 pts) with zero allocations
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
          mesh.setMatrixAt(idx++, _dummy.matrix);
        }
      }

      mesh.count = idx;
      mesh.instanceMatrix.needsUpdate = true;
    });

    return (
      <instancedMesh
        ref={meshRef}
        args={[undefined, undefined, MAX_TOTAL_DROPLETS]}
        frustumCulled={false}
        raycast={() => null}
      >
        <sphereGeometry args={[1, 7, 7]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#ffffff"
          emissiveIntensity={0.65}
          roughness={0.2}
          toneMapped={false}
        />
      </instancedMesh>
    );
  }
);

/** Live glowing A* Smart Pipe Route Preview when hovering a compatible target port */
const SmartPipePreview: React.FC = () => {
  const sim = useGameStore((s) => s.sim);
  const activeTool = useGameStore((s) => s.activeTool);
  const pendingPipeOrigin = useGameStore((s) => s.pendingPipeOrigin);
  const hoveredPort = useGameStore((s) => s.hoveredPort);
  const structureVersion = useGameStore((s) => s.structureVersion);

  const previewGeo = useMemo(() => {
    if (activeTool !== 'pipe' || !pendingPipeOrigin || !hoveredPort) return null;
    const compat = checkPortCompatibility(
      sim.buildings,
      sim.pipes,
      pendingPipeOrigin.buildingId,
      pendingPipeOrigin.portId,
      hoveredPort.buildingId,
      hoveredPort.portId
    );
    if (!compat?.compatible) return null;

    const fromB = sim.buildings.find((b) => b.id === compat.fromBuildingId);
    const toB = sim.buildings.find((b) => b.id === compat.toBuildingId);
    if (!fromB || !toB) return null;

    const path = routePipePath(
      fromB,
      compat.fromPortId,
      toB,
      compat.toPortId,
      sim.buildings,
      sim.pipes
    );
    if (!path) return null;

    const curve = buildRoundedCurve(path, 0.28);
    if (!curve) return null;
    const segs = Math.min(96, Math.max(20, path.length * 7));
    return new THREE.TubeGeometry(curve, segs, 0.21, 8, false);
  }, [activeTool, pendingPipeOrigin, hoveredPort, sim.buildings, sim.pipes, structureVersion]);

  useEffect(() => {
    return () => {
      previewGeo?.dispose();
    };
  }, [previewGeo]);

  if (!previewGeo) return null;

  return <mesh geometry={previewGeo} material={MAT_PREVIEW_PIPE} raycast={() => null} />;
};

export const PipelineNetwork: React.FC = React.memo(() => {
  const pipes = useGameStore((s) => s.sim.pipes);
  const cutawayEnabled = useGameStore((s) => s.cutawayEnabled);
  const structureVersion = useGameStore((s) => s.structureVersion);

  return (
    <group>
      {pipes.map((pipe) => (
        <SinglePipeMesh key={pipe.id} pipe={pipe} cutaway={cutawayEnabled} />
      ))}
      <GlobalFlowDroplets pipes={pipes} structureVersion={structureVersion} />
      <SmartPipePreview />
    </group>
  );
});
