import * as THREE from 'three';
import { BUILDING_CATALOG, CELL_SIZE, FLUID_META } from '../sim/catalog';
import {
  getBuildingPortInfo,
  getCompatibleTargets,
  getPreviewPortPositions,
  sideDelta,
} from '../sim/pipeRouter';
import {
  BuildingInstance,
  BuildingKind,
  FluidType,
  Locale,
  PortDef,
  SimulationState,
} from '../sim/types';
import { getRotatedSize, gridToWorldX, gridToWorldZ } from '../sim/worldGen';
import { ActiveTool, HoveredPortRef, PendingPipeOrigin } from '../store/useGameStore';
import {
  getFluidMaterial,
  getGhostArrowMaterial,
  MAT_ALERT_BEACON,
  MAT_GHOST_INVALID,
  MAT_GHOST_VALID,
  MAT_INVISIBLE_HIT,
  MAT_PORT_COLLAR_IN,
  MAT_PORT_COLLAR_IN_HOVER,
  MAT_PORT_COLLAR_OUT,
  MAT_PORT_COLLAR_OUT_HOVER,
  MAT_PORT_COMPATIBLE,
  MAT_PORT_COMPATIBLE_BEAM,
  MAT_PORT_IDLE_IN,
  MAT_PORT_IDLE_IN_SUBTLE,
  MAT_PORT_INCOMPATIBLE,
  MAT_PORT_ORIGIN,
  MAT_PORT_ORIGIN_BEAM,
  MAT_PORT_RING_COMPAT,
  MAT_PORT_RING_ORIGIN,
  MAT_SELECTED_RING,
} from './CutawayMaterials';
import { createDistillationTowerVisual } from './models/DistillationTowerBuilder';
import {
  createExportTerminalVisual,
  createFrackingRigVisual,
  createGasStationVisual,
  createLoadingBayVisual,
  createOffshoreRigVisual,
} from './models/DrillingAndDownstreamBuilders';
import {
  addMesh,
  coneGeo,
  cylGeo,
  disableRaycastRecursive,
  FacilityVisual,
  getSharedGeo,
  NOOP_RAYCAST,
  ringGeo,
  sphereGeo,
} from './models/MeshHelpers';
import { createPumpjackVisual } from './models/PumpjackBuilder';
import {
  createBoosterPumpVisual,
  createCatCrackerVisual,
  createDesulfurizerVisual,
  createFlareStackVisual,
  createStorageTankVisual,
} from './models/RefineryUnitsBuilders';
import { computeSquashStretch } from './MathAndFeel';

function createFacilityVisual(
  kind: BuildingKind,
  cutaway: boolean,
  building?: BuildingInstance,
  isGhost = false
): FacilityVisual {
  switch (kind) {
    case 'pumpjack':
      return createPumpjackVisual(cutaway, isGhost);
    case 'distillation_tower':
      return createDistillationTowerVisual(cutaway, isGhost);
    case 'cat_cracker':
      return createCatCrackerVisual(cutaway, isGhost);
    case 'desulfurizer':
      return createDesulfurizerVisual(cutaway, isGhost);
    case 'storage_tank':
      return createStorageTankVisual(cutaway, building, isGhost);
    case 'booster_pump':
      return createBoosterPumpVisual(cutaway, isGhost);
    case 'flare_stack':
      return createFlareStackVisual(isGhost);
    case 'fracking_rig':
      return createFrackingRigVisual(cutaway, isGhost);
    case 'offshore_rig':
      return createOffshoreRigVisual(cutaway, isGhost);
    case 'loading_bay':
      return createLoadingBayVisual(building, isGhost);
    case 'export_terminal':
      return createExportTerminalVisual(cutaway, building, isGhost);
    case 'gas_station':
      return createGasStationVisual(cutaway, building, isGhost);
  }
}

interface BuildingEntry {
  id: string;
  kind: BuildingKind;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  visual: FacilityVisual;
  alertMesh: THREE.Mesh;
  portKeys: string[];
  spawnAnimT: number;
  lastLevel: 1 | 2;
  boundsSphere: THREE.Sphere;
  lodDetailGroups: THREE.Object3D[];
  lodHidden: boolean;
}

interface PortEntry {
  key: string;
  buildingId: string;
  port: PortDef;
  worldX: number;
  worldZ: number;
  group: THREE.Group;
  hitSphere: THREE.Mesh;
  orbMesh: THREE.Mesh;
  idleCollar: THREE.Mesh;
  compatGroup: THREE.Group;
  compatRing: THREE.Mesh;
  compatArrow: THREE.Mesh;
  originGroup: THREE.Group;
  originRing: THREE.Mesh;
  // Lightweight animation state updated on sync, read in 60fps update()
  baseRadius: number;
  isOrigin: boolean;
  isCompatible: boolean;
  isHovered: boolean;
}

interface ActiveLabelSpec {
  worldPos: THREE.Vector3;
  className: string;
  dotColor: string;
  text: string;
}

interface PooledLabelEl {
  root: HTMLDivElement;
  dot: HTMLSpanElement;
  text: HTMLSpanElement;
  inUse: boolean;
  visible: boolean;
  lastTransform: string;
}

interface CachedGhostEntry {
  group: THREE.Group;
  modelRoot: THREE.Group;
  meshes: THREE.Mesh[];
  portArrowGroups: THREE.Group[];
  lastValid: boolean;
}

const _projVec = new THREE.Vector3();

export class BuildingsAndPortsManager {
  public readonly root = new THREE.Group();
  private readonly overlayRoot: HTMLDivElement;

  private readonly buildingsGroup = new THREE.Group();
  private readonly portsGroup = new THREE.Group();
  private readonly ghostRootGroup = new THREE.Group();

  private readonly buildingsMap = new Map<string, BuildingEntry>();
  private readonly portsMap = new Map<string, PortEntry>();
  private buildingHitRoots: THREE.Object3D[] = [];
  private activePortHitMeshes: THREE.Mesh[] = [];

  private readonly selectionRing: THREE.Mesh;
  private readonly ghostCache = new Map<BuildingKind, CachedGhostEntry>();
  private activeGhostKind: BuildingKind | null = null;

  // Pooled plain DOM badges projected via Three.js camera (zero React roots, zero layout thrash)
  private readonly labelPool: PooledLabelEl[] = [];
  private activeLabels: ActiveLabelSpec[] = [];
  private readonly popupPool: Array<{
    el: HTMLDivElement;
    visible: boolean;
    lastText: string;
    lastClass: string;
  }> = [];

  private readonly geoAlertOcta = getSharedGeo(
    'octa:0.36,0',
    () => new THREE.OctahedronGeometry(0.36, 0)
  );
  private readonly geoPortHit = sphereGeo(0.84, 10, 10);
  private readonly geoPortOrb = sphereGeo(1, 14, 14);
  private readonly geoPortCollar = ringGeo(0.38, 0.52, 20);
  private readonly geoCompatBeam = cylGeo(0.14, 0.3, 3.0, 12, 1, true);
  private readonly geoOriginBeam = cylGeo(0.1, 0.22, 2.2, 12, 1, true);
  private readonly geoCompatRing = ringGeo(0.55, 0.76, 24);
  private readonly geoOriginRing = ringGeo(0.5, 0.68, 24);
  private readonly geoCompatArrow = coneGeo(0.36, 0.65, 6);
  private readonly geoGhostArrow = coneGeo(0.24, 0.56, 8);

  constructor(overlayRoot: HTMLDivElement) {
    this.overlayRoot = overlayRoot;
    this.root.add(this.buildingsGroup, this.portsGroup, this.ghostRootGroup);

    // Single reusable selection ring moved & scaled to selected building
    this.selectionRing = new THREE.Mesh(ringGeo(0.58, 0.65, 32), MAT_SELECTED_RING);
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.raycast = NOOP_RAYCAST;
    this.selectionRing.visible = false;
    this.root.add(this.selectionRing);
  }

  public getBuildingHitRoots(): THREE.Object3D[] {
    return this.buildingHitRoots;
  }

  public getActivePortHitMeshes(): THREE.Mesh[] {
    return this.activePortHitMeshes;
  }

  /** Smart fallback when a player clicks a building body directly in Pipe mode */
  public findBestPortForBuildingClick(
    buildingId: string,
    hitPoint: THREE.Vector3,
    hasOrigin: boolean
  ): { buildingId: string; portId: string; direction: 'in' | 'out'; isCompatible: boolean } | null {
    const entry = this.buildingsMap.get(buildingId);
    if (!entry || entry.portKeys.length === 0) return null;

    let best: PortEntry | null = null;
    let bestScore = Infinity;

    for (const key of entry.portKeys) {
      const pe = this.portsMap.get(key);
      if (!pe || !pe.group.visible) continue;
      if (hasOrigin && pe.isOrigin) continue;

      const d2 = (pe.worldX - hitPoint.x) ** 2 + (pe.worldZ - hitPoint.z) ** 2;
      // Strongly prefer compatible targets when an origin is already selected
      const penalty = hasOrigin ? (pe.isCompatible ? 0 : 10000) : 0;
      const score = d2 + penalty;
      if (score < bestScore) {
        bestScore = score;
        best = pe;
      }
    }

    if (!best) return null;
    return {
      buildingId: best.buildingId,
      portId: best.port.id,
      direction: best.port.direction,
      isCompatible: best.isCompatible,
    };
  }

  public syncBuildings(
    buildings: BuildingInstance[],
    cutaway: boolean,
    animateNew = true
  ): void {
    const liveIds = new Set<string>();
    let changed = false;

    for (const b of buildings) {
      liveIds.add(b.id);
      const existing = this.buildingsMap.get(b.id);
      if (existing) {
        if (b.level > existing.lastLevel) {
          existing.lastLevel = b.level;
          if (animateNew) existing.spawnAnimT = 0.35;
        }
        existing.visual.syncVisual?.(cutaway, b);
        continue;
      }

      const size = getRotatedSize(b.kind, b.rotation);
      const wx = gridToWorldX(b.gx) + ((size.w - 1) * CELL_SIZE) / 2;
      const wz = gridToWorldZ(b.gz) + ((size.d - 1) * CELL_SIZE) / 2;
      const rotY = -b.rotation * (Math.PI / 2);

      const entryRoot = new THREE.Group();
      const bodyGroup = new THREE.Group();
      bodyGroup.position.set(wx, 0, wz);
      bodyGroup.rotation.y = rotY;
      bodyGroup.userData = { hitKind: 'building', buildingId: b.id };
      entryRoot.add(bodyGroup);

      const visual = createFacilityVisual(b.kind, cutaway, b, false);
      bodyGroup.add(visual.group);

      const lodDetailGroups: THREE.Object3D[] = [];
      // Tag descendants with buildingId so raycast hits resolve immediately, and collect LOD detail groups
      visual.group.traverse((obj) => {
        if (obj.userData?.lodDetail) {
          lodDetailGroups.push(obj);
        }
        if (obj instanceof THREE.Mesh && obj.raycast !== NOOP_RAYCAST) {
          obj.userData.hitKind = 'building';
          obj.userData.buildingId = b.id;
        }
      });

      const alertMesh = addMesh(bodyGroup, this.geoAlertOcta, MAT_ALERT_BEACON, {
        pos: [0, b.kind === 'distillation_tower' ? 11.4 : 4.2, 0],
        noRaycast: true,
      });
      alertMesh.visible = Boolean(b.alertKey && b.alertKey !== 'idle');

      // Pre-allocate all interactive port nodes once for this building
      const catalogEntry = BUILDING_CATALOG[b.kind];
      const portKeys: string[] = [];
      for (const port of catalogEntry.ports) {
        const info = getBuildingPortInfo(b, port.id);
        if (!info) continue;
        const key = `${b.id}:${port.id}`;
        const portEntry = this.createPortEntry(key, b.id, port, info.worldExitX, info.worldExitZ);
        this.portsMap.set(key, portEntry);
        this.portsGroup.add(portEntry.group);
        portKeys.push(key);
      }

      const radius = Math.max(size.w, size.d) * CELL_SIZE * 0.72 + (b.kind === 'distillation_tower' ? 5.0 : 2.8);
      const boundsSphere = new THREE.Sphere(new THREE.Vector3(wx, 2.2, wz), radius);

      const initialAnimT = animateNew ? 0 : 1;
      if (initialAnimT < 1) {
        const sq = computeSquashStretch(0);
        bodyGroup.scale.set(sq.scaleXZ, sq.scaleY, sq.scaleXZ);
      }

      this.buildingsGroup.add(entryRoot);
      this.buildingsMap.set(b.id, {
        id: b.id,
        kind: b.kind,
        root: entryRoot,
        bodyGroup,
        visual,
        alertMesh,
        portKeys,
        spawnAnimT: initialAnimT,
        lastLevel: b.level,
        boundsSphere,
        lodDetailGroups,
        lodHidden: false,
      });
      changed = true;
    }

    for (const [id, entry] of this.buildingsMap) {
      if (!liveIds.has(id)) {
        this.buildingsGroup.remove(entry.root);
        entry.visual.dispose();
        for (const pk of entry.portKeys) {
          const pe = this.portsMap.get(pk);
          if (pe) {
            this.portsGroup.remove(pe.group);
            this.portsMap.delete(pk);
          }
        }
        this.buildingsMap.delete(id);
        changed = true;
      }
    }

    if (changed) {
      this.buildingHitRoots = Array.from(this.buildingsMap.values(), (e) => e.bodyGroup);
    }
  }

  private createPortEntry(
    key: string,
    buildingId: string,
    port: PortDef,
    worldExitX: number,
    worldExitZ: number
  ): PortEntry {
    const group = new THREE.Group();
    group.position.set(worldExitX, 0.92, worldExitZ);
    group.visible = false;

    const hitSphere = addMesh(group, this.geoPortHit, MAT_INVISIBLE_HIT);
    hitSphere.userData = {
      hitKind: 'port',
      buildingId,
      portId: port.id,
      direction: port.direction,
    };

    const orbMesh = addMesh(group, this.geoPortOrb, MAT_PORT_IDLE_IN, { noRaycast: true });

    const idleCollar = addMesh(
      group,
      this.geoPortCollar,
      port.direction === 'out' ? MAT_PORT_COLLAR_OUT : MAT_PORT_COLLAR_IN,
      { pos: [0, -0.05, 0], rot: [-Math.PI / 2, 0, 0], noRaycast: true }
    );

    // Compatible target beacon group
    const compatGroup = new THREE.Group();
    compatGroup.visible = false;
    group.add(compatGroup);
    addMesh(compatGroup, this.geoCompatBeam, MAT_PORT_COMPATIBLE_BEAM, {
      pos: [0, 1.45, 0],
      noRaycast: true,
    });
    const compatRing = addMesh(compatGroup, this.geoCompatRing, MAT_PORT_RING_COMPAT, {
      pos: [0, -0.78, 0],
      rot: [-Math.PI / 2, 0, 0],
      noRaycast: true,
    });
    const compatArrow = addMesh(compatGroup, this.geoCompatArrow, MAT_PORT_COMPATIBLE, {
      pos: [0, 2.35, 0],
      rot: [Math.PI, 0, 0],
      noRaycast: true,
    });

    // Origin beacon group
    const originGroup = new THREE.Group();
    originGroup.visible = false;
    group.add(originGroup);
    addMesh(originGroup, this.geoOriginBeam, MAT_PORT_ORIGIN_BEAM, {
      pos: [0, 1.1, 0],
      noRaycast: true,
    });
    const originRing = addMesh(originGroup, this.geoOriginRing, MAT_PORT_RING_ORIGIN, {
      pos: [0, -0.78, 0],
      rot: [-Math.PI / 2, 0, 0],
      noRaycast: true,
    });

    return {
      key,
      buildingId,
      port,
      worldX: worldExitX,
      worldZ: worldExitZ,
      group,
      hitSphere,
      orbMesh,
      idleCollar,
      compatGroup,
      compatRing,
      compatArrow,
      originGroup,
      originRing,
      baseRadius: 0.32,
      isOrigin: false,
      isCompatible: false,
      isHovered: false,
    };
  }

  /**
   * Synchronizes selection ring, all port beacon visuals, clickable port hit list,
   * and pooled DOM floating labels — ZERO geometry, material, or React allocations!
   */
  public syncInteractionState(
    sim: SimulationState,
    activeTool: ActiveTool,
    selectedBuildingId: string | null,
    pendingPipeOrigin: PendingPipeOrigin | null,
    hoveredPort: HoveredPortRef | null,
    locale: Locale
  ): void {
    // 1. Selection highlight ring
    if (selectedBuildingId) {
      const b = sim.buildings.find((x) => x.id === selectedBuildingId);
      if (b) {
        const entry = BUILDING_CATALOG[b.kind];
        const size = getRotatedSize(b.kind, b.rotation);
        const wx = gridToWorldX(b.gx) + ((size.w - 1) * CELL_SIZE) / 2;
        const wz = gridToWorldZ(b.gz) + ((size.d - 1) * CELL_SIZE) / 2;
        const scale = Math.max(entry.size.w, entry.size.d) * CELL_SIZE;
        this.selectionRing.position.set(wx, 0.2, wz);
        this.selectionRing.scale.set(scale, scale, 1);
        this.selectionRing.visible = true;
      } else {
        this.selectionRing.visible = false;
      }
    } else {
      this.selectionRing.visible = false;
    }

    // 2. Ports visibility, materials, scales & floating label specs
    const inPipeMode = activeTool === 'pipe';
    const hasOrigin = Boolean(pendingPipeOrigin);
    const compatibleTargets: Map<string, FluidType> | null =
      inPipeMode && pendingPipeOrigin
        ? getCompatibleTargets(
            sim.buildings,
            sim.pipes,
            pendingPipeOrigin.buildingId,
            pendingPipeOrigin.portId
          )
        : null;

    const buildingById = new Map<string, BuildingInstance>();
    for (const b of sim.buildings) {
      buildingById.set(b.id, b);
    }

    this.activePortHitMeshes = [];
    this.activeLabels = [];

    for (const pe of this.portsMap.values()) {
      const building = buildingById.get(pe.buildingId);
      if (!building) {
        pe.group.visible = false;
        continue;
      }

      const showPort = inPipeMode || selectedBuildingId === pe.buildingId;
      pe.group.visible = showPort;
      if (!showPort) continue;

      const isOrigin =
        inPipeMode &&
        pendingPipeOrigin?.buildingId === pe.buildingId &&
        pendingPipeOrigin?.portId === pe.port.id;
      const compatFluid = compatibleTargets?.get(pe.key);
      const isCompatible = Boolean(compatFluid);
      const isDimmed = inPipeMode && hasOrigin && !isOrigin && !isCompatible;
      const isHovered =
        inPipeMode &&
        !isDimmed &&
        hoveredPort?.buildingId === pe.buildingId &&
        hoveredPort?.portId === pe.port.id;

      pe.isOrigin = isOrigin;
      pe.isCompatible = isCompatible;
      pe.isHovered = isHovered;
      pe.baseRadius = !inPipeMode
        ? 0.2
        : isDimmed
          ? 0.18
          : isCompatible || isOrigin
            ? 0.38
            : 0.32;

      const fluidKey =
        compatFluid ?? pe.port.produces ?? building.assignedFluid ?? pe.port.accepts[0];
      const fluidMeta = FLUID_META[fluidKey];

      // Orb material (all shared, zero allocations)
      if (isOrigin) {
        pe.orbMesh.material = MAT_PORT_ORIGIN;
      } else if (isCompatible) {
        pe.orbMesh.material = MAT_PORT_COMPATIBLE;
      } else if (isDimmed) {
        pe.orbMesh.material = MAT_PORT_INCOMPATIBLE;
      } else if (pe.port.direction === 'out') {
        pe.orbMesh.material = getFluidMaterial(fluidKey, true);
      } else {
        pe.orbMesh.material = inPipeMode ? MAT_PORT_IDLE_IN : MAT_PORT_IDLE_IN_SUBTLE;
      }

      // Apply immediate orb scale so first frame is exact
      pe.orbMesh.scale.setScalar(pe.baseRadius * (isHovered ? 1.25 : 1));

      // Idle collar ring
      pe.idleCollar.visible = inPipeMode && !hasOrigin;
      if (pe.idleCollar.visible) {
        pe.idleCollar.material =
          pe.port.direction === 'out'
            ? isHovered
              ? MAT_PORT_COLLAR_OUT_HOVER
              : MAT_PORT_COLLAR_OUT
            : isHovered
              ? MAT_PORT_COLLAR_IN_HOVER
              : MAT_PORT_COLLAR_IN;
      }

      // Beacons
      pe.compatGroup.visible = isCompatible;
      pe.originGroup.visible = isOrigin;

      // Active hit sphere registration (all visible ports in pipe mode, prioritized by compatibility)
      pe.hitSphere.userData.isOrigin = isOrigin;
      pe.hitSphere.userData.isCompatible = isCompatible;
      pe.hitSphere.userData.isDimmed = isDimmed;
      pe.hitSphere.visible = inPipeMode;
      if (inPipeMode) {
        this.activePortHitMeshes.push(pe.hitSphere);
      }

      // Queue pooled floating DOM badge (no React roots!)
      const portLabel = locale === 'zh' ? pe.port.labelZh : pe.port.labelEn;
      const fluidName = locale === 'zh' ? fluidMeta.nameZh : fluidMeta.nameEn;

      if (isCompatible) {
        this.activeLabels.push({
          worldPos: new THREE.Vector3(pe.worldX, 0.92 + 3.15, pe.worldZ),
          className: `port-beacon-tag compatible${isHovered ? ' hovered' : ''}`,
          dotColor: fluidMeta.color,
          text: `✓ ${pe.port.direction === 'in' ? 'IN' : 'OUT'} · ${fluidName}`,
        });
      } else if (isOrigin) {
        this.activeLabels.push({
          worldPos: new THREE.Vector3(pe.worldX, 0.92 + 2.55, pe.worldZ),
          className: 'port-beacon-tag origin',
          dotColor: fluidMeta.color,
          text: `${pe.port.direction === 'out' ? 'OUT' : 'IN'} · ${portLabel}`,
        });
      } else if (inPipeMode && !hasOrigin && isHovered) {
        this.activeLabels.push({
          worldPos: new THREE.Vector3(pe.worldX, 0.92 + 1.25, pe.worldZ),
          className: 'port-beacon-tag idle-hover',
          dotColor: fluidMeta.color,
          text: `${pe.port.direction === 'out' ? 'OUT' : 'IN'} · ${portLabel} (${fluidName})`,
        });
      }
    }

    this.syncLabelPoolDOM();
  }

  private syncLabelPoolDOM(): void {
    // Expand pool only when needed
    while (this.labelPool.length < this.activeLabels.length) {
      const root = document.createElement('div');
      root.style.position = 'absolute';
      root.style.top = '0';
      root.style.left = '0';
      root.style.pointerEvents = 'none';
      root.style.willChange = 'transform';
      root.style.display = 'none';

      const dot = document.createElement('span');
      dot.className = 'port-dot';
      const text = document.createElement('span');
      root.append(dot, text);
      this.overlayRoot.appendChild(root);

      this.labelPool.push({
        root,
        dot,
        text,
        inUse: false,
        visible: false,
        lastTransform: '',
      });
    }

    for (let i = 0; i < this.labelPool.length; i++) {
      const slot = this.labelPool[i];
      if (i < this.activeLabels.length) {
        const spec = this.activeLabels[i];
        slot.inUse = true;
        if (slot.root.className !== spec.className) {
          slot.root.className = spec.className;
        }
        if (slot.dot.style.background !== spec.dotColor) {
          slot.dot.style.background = spec.dotColor;
        }
        if (slot.text.textContent !== spec.text) {
          slot.text.textContent = spec.text;
        }
      } else if (slot.inUse) {
        slot.inUse = false;
        if (slot.visible) {
          slot.visible = false;
          slot.root.style.display = 'none';
        }
      }
    }
  }

  /** Projects active port badges to screen coordinates inside the main rAF loop */
  public projectLabels(camera: THREE.Camera, width: number, height: number): void {
    const count = this.activeLabels.length;
    if (count === 0) return;

    const halfW = width * 0.5;
    const halfH = height * 0.5;

    for (let i = 0; i < count; i++) {
      const spec = this.activeLabels[i];
      const slot = this.labelPool[i];
      _projVec.copy(spec.worldPos).project(camera);

      if (_projVec.z > 1 || _projVec.z < -1) {
        if (slot.visible) {
          slot.visible = false;
          slot.root.style.display = 'none';
        }
        continue;
      }
      const sx = (_projVec.x * halfW + halfW).toFixed(1);
      const sy = (-_projVec.y * halfH + halfH).toFixed(1);
      const transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -50%)`;
      if (!slot.visible) {
        slot.visible = true;
        slot.root.style.display = 'inline-flex';
      }
      if (slot.lastTransform !== transform) {
        slot.lastTransform = transform;
        slot.root.style.transform = transform;
      }
    }
  }

  /** Projects rising 3D world popups (+$xxx, contracts, carbon tax, sonar echoes) with zero React overhead */
  public projectWorldPopups(
    camera: THREE.Camera,
    width: number,
    height: number,
    sim: SimulationState
  ): void {
    const popups = sim.worldPopups;
    while (this.popupPool.length < popups.length) {
      const el = document.createElement('div');
      el.style.position = 'absolute';
      el.style.top = '0';
      el.style.left = '0';
      el.style.pointerEvents = 'none';
      el.style.willChange = 'transform, opacity';
      el.style.display = 'none';
      this.overlayRoot.appendChild(el);
      this.popupPool.push({ el, visible: false, lastText: '', lastClass: '' });
    }

    const halfW = width * 0.5;
    const halfH = height * 0.5;

    for (let i = 0; i < this.popupPool.length; i++) {
      const slot = this.popupPool[i];
      if (i >= popups.length) {
        if (slot.visible) {
          slot.visible = false;
          slot.el.style.display = 'none';
        }
        continue;
      }

      const pop = popups[i];
      const frac = Math.min(1, pop.age / Math.max(0.1, pop.ttl));
      const riseY = pop.wy + frac * 3.1;
      _projVec.set(pop.wx, riseY, pop.wz).project(camera);

      if (_projVec.z > 1 || _projVec.z < -1) {
        if (slot.visible) {
          slot.visible = false;
          slot.el.style.display = 'none';
        }
        continue;
      }

      const cls = `world-popup tone-${pop.tone}`;
      if (slot.lastClass !== cls) {
        slot.lastClass = cls;
        slot.el.className = cls;
      }
      if (slot.lastText !== pop.text) {
        slot.lastText = pop.text;
        slot.el.textContent = pop.text;
      }

      const sx = (_projVec.x * halfW + halfW).toFixed(1);
      const sy = (-_projVec.y * halfH + halfH).toFixed(1);
      const opacity = frac < 0.7 ? 1 : Math.max(0, 1 - (frac - 0.7) / 0.3);
      if (!slot.visible) {
        slot.visible = true;
        slot.el.style.display = 'inline-flex';
      }
      slot.el.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -50%)`;
      slot.el.style.opacity = opacity.toFixed(2);
    }
  }

  private getOrCreateGhost(kind: BuildingKind): CachedGhostEntry {
    const cached = this.ghostCache.get(kind);
    if (cached) return cached;

    const group = new THREE.Group();
    group.visible = false;
    const visual = createFacilityVisual(kind, false, undefined, true);
    const modelRoot = visual.group;
    group.add(modelRoot);

    const meshes: THREE.Mesh[] = [];
    modelRoot.traverse((obj) => {
      obj.raycast = NOOP_RAYCAST;
      if (obj instanceof THREE.Mesh) {
        obj.material = MAT_GHOST_VALID;
        obj.castShadow = false;
        obj.receiveShadow = false;
        meshes.push(obj);
      }
    });

    const entry = BUILDING_CATALOG[kind];
    const portArrowGroups: THREE.Group[] = [];
    for (const port of entry.ports) {
      const arrowGroup = new THREE.Group();
      const fluidKey = port.produces ?? port.accepts[0];
      const color =
        port.direction === 'out' ? FLUID_META[fluidKey]?.color ?? '#22c55e' : '#38bdf8';
      addMesh(arrowGroup, this.geoGhostArrow, getGhostArrowMaterial(color), {
        rot: [Math.PI / 2, 0, 0],
        noRaycast: true,
      });
      group.add(arrowGroup);
      portArrowGroups.push(arrowGroup);
    }

    disableRaycastRecursive(group);
    this.ghostRootGroup.add(group);
    const created: CachedGhostEntry = {
      group,
      modelRoot,
      meshes,
      portArrowGroups,
      lastValid: true,
    };
    this.ghostCache.set(kind, created);
    return created;
  }

  public updateBuildGhost(
    activeTool: ActiveTool,
    buildKind: BuildingKind,
    buildRotation: 0 | 1 | 2 | 3,
    hoverCell: { gx: number; gz: number } | null,
    isValid: boolean
  ): void {
    if (activeTool !== 'build' || !hoverCell) {
      if (this.activeGhostKind) {
        const prev = this.ghostCache.get(this.activeGhostKind);
        if (prev) prev.group.visible = false;
        this.activeGhostKind = null;
      }
      return;
    }

    if (this.activeGhostKind && this.activeGhostKind !== buildKind) {
      const prev = this.ghostCache.get(this.activeGhostKind);
      if (prev) prev.group.visible = false;
    }
    this.activeGhostKind = buildKind;

    const ghost = this.getOrCreateGhost(buildKind);
    ghost.group.visible = true;

    const size = getRotatedSize(buildKind, buildRotation);
    const wx = gridToWorldX(hoverCell.gx) + ((size.w - 1) * CELL_SIZE) / 2;
    const wz = gridToWorldZ(hoverCell.gz) + ((size.d - 1) * CELL_SIZE) / 2;
    ghost.modelRoot.position.set(wx, 0.04, wz);
    ghost.modelRoot.rotation.y = -buildRotation * (Math.PI / 2);

    if (ghost.lastValid !== isValid) {
      ghost.lastValid = isValid;
      const mat = isValid ? MAT_GHOST_VALID : MAT_GHOST_INVALID;
      for (let i = 0; i < ghost.meshes.length; i++) {
        ghost.meshes[i].material = mat;
      }
    }

    const previewPorts = getPreviewPortPositions(buildKind, hoverCell.gx, hoverCell.gz, buildRotation);
    for (let i = 0; i < previewPorts.length && i < ghost.portArrowGroups.length; i++) {
      const { port, worldExitX, worldExitZ, side } = previewPorts[i];
      const delta = sideDelta(side);
      const angleY = Math.atan2(delta.dx, delta.dz) + (port.direction === 'in' ? Math.PI : 0);
      const ag = ghost.portArrowGroups[i];
      ag.position.set(worldExitX, 0.92, worldExitZ);
      ag.rotation.y = angleY;
    }
  }

  public update(
    elapsed: number,
    delta: number,
    sim: SimulationState,
    frustum?: THREE.Frustum,
    cameraPos?: THREE.Vector3
  ): { culledCount: number } {
    let culledCount = 0;

    // 1. Animate buildings (with Frustum Culling #04, 10% Hysteresis LOD #03, Squash&Stretch #19)
    for (let i = 0; i < sim.buildings.length; i++) {
      const b = sim.buildings[i];
      const entry = this.buildingsMap.get(b.id);
      if (!entry) continue;

      // Squash & stretch landing / upgrade pop
      if (entry.spawnAnimT < 1) {
        entry.spawnAnimT = Math.min(1, entry.spawnAnimT + delta / 0.28);
        const sq = computeSquashStretch(entry.spawnAnimT);
        entry.bodyGroup.scale.set(sq.scaleXZ, sq.scaleY, sq.scaleXZ);
      }

      // Frustum culling: skip animation work for off-screen facilities
      if (frustum && !frustum.intersectsSphere(entry.boundsSphere)) {
        culledCount++;
        continue;
      }

      // Distance LOD with 10% hysteresis band (hide workers > 66, show < 60)
      if (cameraPos && entry.lodDetailGroups.length > 0) {
        const dist = cameraPos.distanceTo(entry.boundsSphere.center);
        if (!entry.lodHidden && dist > 66) {
          entry.lodHidden = true;
          for (let k = 0; k < entry.lodDetailGroups.length; k++) {
            entry.lodDetailGroups[k].visible = false;
          }
        } else if (entry.lodHidden && dist < 60) {
          entry.lodHidden = false;
          for (let k = 0; k < entry.lodDetailGroups.length; k++) {
            entry.lodDetailGroups[k].visible = true;
          }
        }
      }

      entry.visual.update?.(elapsed, delta, b, cameraPos);

      const showAlert = Boolean(b.alertKey && b.alertKey !== 'idle' && b.alertKey !== 'valve_held');
      entry.alertMesh.visible = showAlert;
      if (showAlert) {
        entry.alertMesh.rotation.y = elapsed * 2.6;
        const baseY = b.kind === 'distillation_tower' ? 11.4 : 4.2;
        entry.alertMesh.position.y = baseY + Math.sin(elapsed * 4.5) * 0.22;
      }
    }

    // 2. Animate visible port beacons (pulsing orbs, rings & bobbing arrows)
    for (const pe of this.portsMap.values()) {
      if (!pe.group.visible) continue;
      if (pe.isOrigin) {
        const s = pe.baseRadius * (1.18 + Math.sin(elapsed * 7) * 0.14);
        pe.orbMesh.scale.setScalar(s);
        const pulse = 1 + ((elapsed * 1.4) % 1) * 0.75;
        pe.originRing.scale.setScalar(pulse);
      } else if (pe.isCompatible) {
        const s = pe.baseRadius * ((pe.isHovered ? 1.4 : 1.15) + Math.sin(elapsed * 6.5) * 0.16);
        pe.orbMesh.scale.setScalar(s);
        const pulse = 1 + ((elapsed * 1.4) % 1) * 0.75;
        pe.compatRing.scale.setScalar(pulse);
        pe.compatArrow.position.y = 2.35 + Math.sin(elapsed * 5.5) * 0.25;
      } else {
        pe.orbMesh.scale.setScalar(pe.baseRadius * (pe.isHovered ? 1.25 : 1));
      }
    }

    return { culledCount };
  }

  public dispose(): void {
    for (const entry of this.buildingsMap.values()) {
      entry.visual.dispose();
    }
    this.buildingsMap.clear();
    this.portsMap.clear();
    this.ghostCache.clear();
    for (const slot of this.labelPool) {
      slot.root.remove();
    }
    this.labelPool.length = 0;
    for (const slot of this.popupPool) {
      slot.el.remove();
    }
    this.popupPool.length = 0;
    this.activeLabels = [];
    this.root.clear();
  }
}
