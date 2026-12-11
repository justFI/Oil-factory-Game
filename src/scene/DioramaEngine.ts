import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GRID_DEPTH, GRID_WIDTH } from '../sim/catalog';
import { worldToGrid } from '../sim/worldGen';
import { CameraTargetRequest, useGameStore } from '../store/useGameStore';
import { BuildingsAndPortsManager } from './BuildingsAndPortsManager';
import { updateStrataClipZ } from './CutawayMaterials';
import { PipelineManager } from './PipelineManager';
import { createDioramaEnvMap } from './ProceduralTextures';
import { TerrainManager } from './TerrainManager';
import { TrafficManager } from './TrafficManager';
import { ParticleManager } from './ParticleManager';
import { CameraTraumaController, easeOutCubic } from './MathAndFeel';
import { NOOP_RAYCAST } from './models/MeshHelpers';

const DEFAULT_CAM_POS = new THREE.Vector3(-2, 19.5, 50);
const DEFAULT_TARGET = new THREE.Vector3(0, -2.4, 1);

const CLOUD_PUFFS: Array<[number, number, number, number]> = [
  [-32, 22, -26, 1.4],
  [-30.1, 21.5, -25.8, 1.05],
  [-33.8, 21.4, -26.2, 0.95],
  [-8, 25, -31, 1.75],
  [-5.5, 24.4, -30.7, 1.25],
  [-10.4, 24.3, -31.2, 1.15],
  [21, 21, -27, 1.35],
  [23.0, 20.5, -26.8, 1.0],
  [19.2, 20.5, -27.2, 0.92],
  [40, 24, -32, 1.5],
  [42.2, 23.4, -31.8, 1.1],
  [38.0, 23.4, -32.2, 1.0],
];

export class DioramaEngine {
  private readonly container: HTMLDivElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;

  private readonly envTex: THREE.Texture;
  private readonly skyGeo: THREE.SphereGeometry;
  private readonly skyMat: THREE.ShaderMaterial;
  private readonly cloudGroup = new THREE.Group();
  private readonly cloudGeo: THREE.IcosahedronGeometry;
  private readonly cloudMat: THREE.MeshStandardMaterial;
  private readonly cloudMesh: THREE.InstancedMesh;

  private readonly terrain: TerrainManager;
  private readonly buildings: BuildingsAndPortsManager;
  private readonly pipelines: PipelineManager;
  private readonly traffic: TrafficManager;
  private readonly particles: ParticleManager;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly frustum = new THREE.Frustum();
  private readonly projScreenMatrix = new THREE.Matrix4();
  private readonly traumaCtrl = new CameraTraumaController();
  private readonly resizeObserver: ResizeObserver;
  private readonly unsubscribeStore: () => void;

  private viewportW = 1;
  private viewportH = 1;
  private rafId = 0;
  private disposed = false;

  private lastTimeMs = 0;
  private elapsedSec = 0;
  private simAccumSec = 0;
  private saveAccumSec = 0;
  private perfAccumSec = 0;
  private perfFrameCount = 0;
  private camTween: {
    startPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endPos: THREE.Vector3;
    endTarget: THREE.Vector3;
    elapsed: number;
    duration: number;
  } | null = null;

  private hoverCell: { gx: number; gz: number } | null = null;
  private pointerDownPos: { x: number; y: number } | null = null;

  constructor(container: HTMLDivElement, overlayRoot: HTMLDivElement) {
    this.container = container;
    this.viewportW = Math.max(1, container.clientWidth);
    this.viewportH = Math.max(1, container.clientHeight);

    // 1. WebGLRenderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(this.viewportW, this.viewportH, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.localClippingEnabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.insertBefore(canvas, overlayRoot);

    // 2. Scene, Fog, Sky Dome, IBL Environment & Lights
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#8acbf6');
    this.scene.fog = new THREE.Fog('#b8def9', 105, 250);

    this.envTex = createDioramaEnvMap(this.renderer);
    this.scene.environment = this.envTex;

    this.skyGeo = new THREE.SphereGeometry(210, 24, 16);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        zenithColor: { value: new THREE.Color('#4a9ee6') },
        horizonColor: { value: new THREE.Color('#cce9fc') },
        groundColor: { value: new THREE.Color('#a8c9e0') },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 zenithColor;
        uniform vec3 horizonColor;
        uniform vec3 groundColor;
        varying vec3 vDir;
        void main() {
          float y = vDir.y;
          vec3 col = y >= 0.0
            ? mix(horizonColor, zenithColor, pow(clamp(y, 0.0, 1.0), 0.62))
            : mix(horizonColor, groundColor, pow(clamp(-y, 0.0, 1.0), 0.55));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyMesh = new THREE.Mesh(this.skyGeo, this.skyMat);
    skyMesh.raycast = NOOP_RAYCAST;
    this.scene.add(skyMesh);

    // Calibrated 3-point daylight + architectural bounce rig
    this.scene.add(new THREE.AmbientLight('#ffffff', 0.38));
    this.scene.add(new THREE.HemisphereLight('#dff3ff', '#5a5f4c', 0.65));

    const sunLight = new THREE.DirectionalLight('#fff6e6', 1.75);
    sunLight.position.set(34, 50, 38);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 12;
    sunLight.shadow.camera.far = 125;
    sunLight.shadow.camera.left = -38;
    sunLight.shadow.camera.right = 38;
    sunLight.shadow.camera.top = 26;
    sunLight.shadow.camera.bottom = -26;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.04;
    this.scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#a9d4ff', 0.55);
    rimLight.position.set(-30, 20, -24);
    this.scene.add(rimLight);

    // Single-draw-call instanced drifting clouds
    this.cloudGeo = new THREE.IcosahedronGeometry(1.9, 2);
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#e8f4ff',
      emissiveIntensity: 0.28,
      roughness: 0.95,
      transparent: true,
      opacity: 0.86,
    });
    this.cloudMesh = new THREE.InstancedMesh(this.cloudGeo, this.cloudMat, CLOUD_PUFFS.length);
    this.cloudMesh.raycast = NOOP_RAYCAST;
    const dummy = new THREE.Object3D();
    CLOUD_PUFFS.forEach(([x, y, z, s], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(s * 1.45, s * 0.82, s * 0.95);
      dummy.updateMatrix();
      this.cloudMesh.setMatrixAt(i, dummy.matrix);
    });
    this.cloudMesh.instanceMatrix.needsUpdate = true;
    this.cloudGroup.add(this.cloudMesh);
    this.scene.add(this.cloudGroup);

    // 3. Camera & OrbitControls
    this.camera = new THREE.PerspectiveCamera(41, this.viewportW / this.viewportH, 0.5, 340);
    this.camera.position.copy(DEFAULT_CAM_POS);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(DEFAULT_TARGET);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 11;
    this.controls.maxDistance = 92;
    this.controls.minPolarAngle = 0.22;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.update();

    // 4. Domain Managers
    this.terrain = new TerrainManager();
    this.buildings = new BuildingsAndPortsManager(overlayRoot);
    this.pipelines = new PipelineManager();
    this.traffic = new TrafficManager();
    this.particles = new ParticleManager();
    this.scene.add(
      this.terrain.root,
      this.buildings.root,
      this.pipelines.root,
      this.traffic.root,
      this.particles.root
    );

    // 5. Initial State Sync & Reactive Zustand Subscription (Zero React re-renders!)
    this.fullSyncFromStore();
    this.unsubscribeStore = useGameStore.subscribe((state, prev) => {
      this.onStoreChange(state, prev);
    });

    // 6. DOM Pointer, ContextMenu & Resize Listeners
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('pointerleave', this.handlePointerLeave);
    canvas.addEventListener('contextmenu', this.handleContextMenu);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // 7. Start 60fps Main Loop
    this.lastTimeMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private fullSyncFromStore(): void {
    const s = useGameStore.getState();
    updateStrataClipZ(s.strataSliceZ);
    this.terrain.setCutaway(s.cutawayEnabled);
    this.terrain.syncReservoirs(s.sim.reservoirs, s.cutawayEnabled);
    this.buildings.syncBuildings(s.sim.buildings, s.cutawayEnabled, false);
    this.pipelines.syncPipes(s.sim.pipes, s.cutawayEnabled);
    this.traffic.setCutaway(s.cutawayEnabled);
    this.buildings.syncInteractionState(
      s.sim,
      s.activeTool,
      s.selectedBuildingId,
      s.pendingPipeOrigin,
      s.hoveredPort,
      s.locale
    );
    this.pipelines.updatePreview(
      s.activeTool,
      s.pendingPipeOrigin,
      s.hoveredPort,
      s.sim,
      s.structureVersion
    );
    this.refreshHoverVisuals();
  }

  private onStoreChange(
    state: ReturnType<typeof useGameStore.getState>,
    prev: ReturnType<typeof useGameStore.getState>
  ): void {
    if (state.strataSliceZ !== prev.strataSliceZ) {
      updateStrataClipZ(state.strataSliceZ);
    }

    if (state.cameraRequest && state.cameraRequest !== prev.cameraRequest) {
      this.applyCameraRequest(state.cameraRequest);
    }

    if (state.lastVisualEvent && state.lastVisualEvent !== prev.lastVisualEvent) {
      const ev = state.lastVisualEvent;
      if (ev.type === 'build' || ev.type === 'upgrade') {
        this.particles.emitBuildDust(ev.wx, ev.wz, ev.radius);
      } else if (ev.type === 'survey') {
        this.particles.emitSeismicBurst(ev.wx, ev.wz);
      }
      if (state.screenShakeEnabled && ev.trauma > 0) {
        this.traumaCtrl.addTrauma(ev.trauma);
      }
    }

    if (!state.screenShakeEnabled && prev.screenShakeEnabled) {
      this.traumaCtrl.clear();
    }

    const cutawayChanged = state.cutawayEnabled !== prev.cutawayEnabled;
    const simSwitched = state.sim !== prev.sim;
    const structureChanged = state.structureVersion !== prev.structureVersion || simSwitched;

    if (cutawayChanged) {
      this.terrain.setCutaway(state.cutawayEnabled);
      this.traffic.setCutaway(state.cutawayEnabled);
    }

    if (structureChanged || cutawayChanged) {
      this.terrain.syncReservoirs(state.sim.reservoirs, state.cutawayEnabled);
      // Do not squash-bounce pre-built showcase/loaded facilities on mode switch
      this.buildings.syncBuildings(state.sim.buildings, state.cutawayEnabled, !simSwitched);
      this.pipelines.syncPipes(state.sim.pipes, state.cutawayEnabled);
    }

    const toolChanged =
      state.activeTool !== prev.activeTool ||
      state.buildKind !== prev.buildKind ||
      state.buildRotation !== prev.buildRotation;

    if (state.activeTool !== prev.activeTool) {
      if (state.activeTool !== 'build' && state.activeTool !== 'survey') {
        this.hoverCell = null;
      }
      this.renderer.domElement.style.cursor = 'auto';
    }

    if (toolChanged || structureChanged) {
      this.refreshHoverVisuals();
    }

    const interactionChanged =
      state.activeTool !== prev.activeTool ||
      state.selectedBuildingId !== prev.selectedBuildingId ||
      state.pendingPipeOrigin !== prev.pendingPipeOrigin ||
      state.hoveredPort !== prev.hoveredPort ||
      state.locale !== prev.locale ||
      structureChanged;

    if (interactionChanged) {
      this.buildings.syncInteractionState(
        state.sim,
        state.activeTool,
        state.selectedBuildingId,
        state.pendingPipeOrigin,
        state.hoveredPort,
        state.locale
      );
      this.pipelines.updatePreview(
        state.activeTool,
        state.pendingPipeOrigin,
        state.hoveredPort,
        state.sim,
        state.structureVersion
      );
    }
  }

  private applyCameraRequest(req: CameraTargetRequest): void {
    const endTarget =
      req.x === 0 && req.y === 0 && req.z === 0
        ? DEFAULT_TARGET.clone()
        : new THREE.Vector3(req.x, req.y + 1.5, req.z);
    const endPos =
      req.x === 0 && req.y === 0 && req.z === 0
        ? DEFAULT_CAM_POS.clone()
        : new THREE.Vector3(req.x - 5, req.y + 14, req.z + 18);

    this.camTween = {
      startPos: this.camera.position.clone(),
      startTarget: this.controls.target.clone(),
      endPos,
      endTarget,
      elapsed: 0,
      duration: 0.55,
    };
  }

  private refreshHoverVisuals(): void {
    const s = useGameStore.getState();
    const { isValid } = this.terrain.updateToolAndHover(
      s.activeTool,
      s.buildKind,
      s.buildRotation,
      this.hoverCell,
      s.sim
    );
    this.buildings.updateBuildGhost(
      s.activeTool,
      s.buildKind,
      s.buildRotation,
      this.hoverCell,
      isValid
    );
  }

  private updateRayFromEvent(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
  }

  private resolveBuildingId(obj: THREE.Object3D | null): string | null {
    let cur = obj;
    while (cur) {
      if (cur.userData?.hitKind === 'building' && typeof cur.userData.buildingId === 'string') {
        return cur.userData.buildingId;
      }
      cur = cur.parent;
    }
    return null;
  }

  private pickPortUnderRay(
    hasOrigin: boolean
  ): { buildingId: string; portId: string; direction: 'in' | 'out'; isDimmed?: boolean } | null {
    const portMeshes = this.buildings.getActivePortHitMeshes();
    const hits = portMeshes.length > 0 ? this.raycaster.intersectObjects(portMeshes, false) : [];
    if (hits.length > 0) {
      // When an origin is already picked, strongly prefer compatible target ports over overlapping origin/dimmed spheres
      let chosen = hits[0];
      if (hasOrigin) {
        const compatHit = hits.find((h) => h.object.userData?.isCompatible);
        if (compatHit) {
          chosen = compatHit;
        } else {
          const nonOriginHit = hits.find((h) => !h.object.userData?.isOrigin);
          if (nonOriginHit) chosen = nonOriginHit;
        }
      }
      const ud = chosen.object.userData as {
        buildingId: string;
        portId: string;
        direction: 'in' | 'out';
        isDimmed?: boolean;
      };
      return ud;
    }

    // Fallback: allow hovering/clicking directly on a building body in pipe mode
    const bldHits = this.raycaster.intersectObjects(this.buildings.getBuildingHitRoots(), true);
    if (bldHits.length > 0) {
      const bldId = this.resolveBuildingId(bldHits[0].object);
      if (bldId) {
        const best = this.buildings.findBestPortForBuildingClick(bldId, bldHits[0].point, hasOrigin);
        if (best) {
          return {
            buildingId: best.buildingId,
            portId: best.portId,
            direction: best.direction,
            isDimmed: hasOrigin && !best.isCompatible,
          };
        }
      }
    }
    return null;
  }

  private handlePointerMove = (e: PointerEvent): void => {
    // Skip raycasting while orbiting/panning the camera
    if (e.buttons !== 0) return;

    const state = useGameStore.getState();
    const canvas = this.renderer.domElement;
    this.updateRayFromEvent(e);

    if (state.activeTool === 'pipe') {
      const picked = this.pickPortUnderRay(Boolean(state.pendingPipeOrigin));
      if (picked && !picked.isDimmed) {
        canvas.style.cursor = 'pointer';
        state.setHoveredPort({ buildingId: picked.buildingId, portId: picked.portId });
      } else {
        canvas.style.cursor = picked ? 'not-allowed' : 'auto';
        state.setHoveredPort(null);
      }
      return;
    }

    if (state.activeTool === 'build' || state.activeTool === 'survey') {
      const hits = this.raycaster.intersectObject(this.terrain.getHitPlane(), false);
      if (hits.length > 0) {
        const { gx, gz } = worldToGrid(hits[0].point.x, hits[0].point.z);
        if (gx >= 0 && gx < GRID_WIDTH && gz >= 0 && gz < GRID_DEPTH) {
          if (!this.hoverCell || this.hoverCell.gx !== gx || this.hoverCell.gz !== gz) {
            this.hoverCell = { gx, gz };
            this.refreshHoverVisuals();
          }
          return;
        }
      }
      if (this.hoverCell) {
        this.hoverCell = null;
        this.refreshHoverVisuals();
      }
      return;
    }

    if (state.activeTool === 'demolish') {
      const pipeHits = this.raycaster.intersectObjects(this.pipelines.getPipeHitMeshes(), false);
      const bldHits = this.raycaster.intersectObjects(this.buildings.getBuildingHitRoots(), true);
      canvas.style.cursor = pipeHits.length > 0 || bldHits.length > 0 ? 'pointer' : 'auto';
      return;
    }

    // 'select' mode hover cursor
    const bldHits = this.raycaster.intersectObjects(this.buildings.getBuildingHitRoots(), true);
    canvas.style.cursor = bldHits.length > 0 ? 'pointer' : 'auto';
  };

  private handlePointerDown = (e: PointerEvent): void => {
    // Blur any previously clicked HUD button so keyboard shortcuts / Enter never accidentally re-toggle it
    if (document.activeElement instanceof HTMLElement && document.activeElement !== this.renderer.domElement) {
      document.activeElement.blur();
    }
    if (e.button === 0) {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    }
    // Cancel camera tween if user manually grabs OrbitControls
    this.camTween = null;
  };

  private handleContextMenu = (e: MouseEvent): void => {
    const state = useGameStore.getState();
    if (state.activeTool !== 'select') {
      e.preventDefault();
      state.cancelActiveTool();
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.button !== 0 || !this.pointerDownPos) return;
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    this.pointerDownPos = null;
    // Ignore drags from orbiting the camera
    if (dist > 6) return;

    const state = useGameStore.getState();
    this.updateRayFromEvent(e);

    if (state.activeTool === 'pipe') {
      const origin = state.pendingPipeOrigin;
      const picked = this.pickPortUnderRay(Boolean(origin));
      if (picked) {
        const cachedPath = origin
          ? this.pipelines.getCachedPreviewPath(
              origin.buildingId,
              origin.portId,
              picked.buildingId,
              picked.portId,
              state.structureVersion
            )
          : undefined;
        state.handlePortClick(picked.buildingId, picked.portId, picked.direction, cachedPath);
      }
      return;
    }

    if (state.activeTool === 'demolish') {
      const pipeHits = this.raycaster.intersectObjects(this.pipelines.getPipeHitMeshes(), false);
      const bldHits = this.raycaster.intersectObjects(this.buildings.getBuildingHitRoots(), true);
      const pipeDist = pipeHits.length > 0 ? pipeHits[0].distance : Infinity;
      const bldDist = bldHits.length > 0 ? bldHits[0].distance : Infinity;

      if (pipeDist < bldDist && pipeHits.length > 0) {
        const pipeId = pipeHits[0].object.userData.pipeId as string | undefined;
        if (pipeId) state.tryRemovePipe(pipeId);
      } else if (bldHits.length > 0) {
        const buildingId = this.resolveBuildingId(bldHits[0].object);
        if (buildingId) state.tryDemolishBuilding(buildingId);
      }
      return;
    }

    if (state.activeTool === 'select') {
      const bldHits = this.raycaster.intersectObjects(this.buildings.getBuildingHitRoots(), true);
      if (bldHits.length > 0) {
        const buildingId = this.resolveBuildingId(bldHits[0].object);
        if (buildingId) {
          state.selectBuilding(buildingId);
          return;
        }
      }
      const terrainHits = this.raycaster.intersectObject(this.terrain.getHitPlane(), false);
      if (terrainHits.length > 0) {
        state.selectBuilding(null);
      }
      return;
    }

    if (state.activeTool === 'survey' || state.activeTool === 'build') {
      const terrainHits = this.raycaster.intersectObject(this.terrain.getHitPlane(), false);
      if (terrainHits.length > 0) {
        const { gx, gz } = worldToGrid(terrainHits[0].point.x, terrainHits[0].point.z);
        if (gx < 0 || gx >= GRID_WIDTH || gz < 0 || gz >= GRID_DEPTH) return;
        if (state.activeTool === 'survey') {
          state.trySurveyAt(gx, gz);
        } else {
          state.tryPlaceAt(gx, gz);
        }
      }
    }
  };

  private handlePointerLeave = (): void => {
    this.pointerDownPos = null;
    if (this.hoverCell) {
      this.hoverCell = null;
      this.refreshHoverVisuals();
    }
    const state = useGameStore.getState();
    if (state.hoveredPort) {
      state.setHoveredPort(null);
    }
    this.renderer.domElement.style.cursor = 'auto';
  };

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    if (w === this.viewportW && h === this.viewportH) return;
    this.viewportW = w;
    this.viewportH = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const frameStartMs = performance.now();
    const rawDelta = Math.max(0, (nowMs - this.lastTimeMs) / 1000);
    this.lastTimeMs = nowMs;
    // #15 Delta time + #30 Fixed timestep spiral-of-death clamp
    const dt = Math.min(rawDelta, 0.05);
    const accumDt = Math.min(rawDelta, 0.25);
    this.elapsedSec += dt;

    const store = useGameStore.getState();

    // 1. Fixed-timestep simulation while accumulator (#30)
    const simStartMs = performance.now();
    this.simAccumSec += accumDt;
    while (this.simAccumSec >= 0.1) {
      store.advanceTick(0.1);
      this.simAccumSec -= 0.1;
    }
    const simMs = performance.now() - simStartMs;

    // Periodic autosave (every 15s)
    this.saveAccumSec += dt;
    if (this.saveAccumSec >= 15) {
      store.saveNow();
      this.saveAccumSec = 0;
    }

    // 2. Smooth easeOutCubic camera focus/reset animation (#17)
    const animStartMs = performance.now();
    if (this.camTween) {
      this.camTween.elapsed += dt;
      const t = Math.min(1, this.camTween.elapsed / this.camTween.duration);
      const k = easeOutCubic(t);
      this.camera.position.lerpVectors(this.camTween.startPos, this.camTween.endPos, k);
      this.controls.target.lerpVectors(this.camTween.startTarget, this.camTween.endTarget, k);
      if (t >= 1) {
        this.camTween = null;
      }
    }
    this.controls.update();

    // 3. Build camera frustum for off-screen culling (#04)
    this.camera.updateMatrixWorld();
    this.projScreenMatrix.multiplyMatrices(
      this.camera.projectionMatrix,
      this.camera.matrixWorldInverse
    );
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix);

    // Drifting diorama clouds
    this.cloudGroup.position.x = Math.sin(this.elapsedSec * 0.025) * 7.5;

    // 4. Imperative 60fps subsystem updates
    const sim = store.sim;
    this.terrain.update(this.elapsedSec, sim);
    const { culledCount } = this.buildings.update(
      this.elapsedSec,
      dt,
      sim,
      this.frustum,
      this.camera.position
    );
    this.pipelines.update(this.elapsedSec, sim.pipes);
    this.traffic.update(dt, sim, store.cutawayEnabled);
    this.particles.update(dt * Math.max(1, store.speed * 0.5), sim);
    const animMs = performance.now() - animStartMs;

    // 5. Render with transient Trauma^2 micro-shake (#18)
    const renderStartMs = performance.now();
    const shake = store.screenShakeEnabled
      ? this.traumaCtrl.step(dt, this.elapsedSec)
      : { ox: 0, oy: 0, oz: 0, roll: 0 };
    const hasShake = shake.ox !== 0 || shake.oy !== 0 || shake.roll !== 0;

    if (hasShake) {
      this.camera.position.x += shake.ox;
      this.camera.position.y += shake.oy;
      this.camera.position.z += shake.oz;
      this.camera.rotation.z += shake.roll;
    }

    this.renderer.render(this.scene, this.camera);

    if (hasShake) {
      this.camera.position.x -= shake.ox;
      this.camera.position.y -= shake.oy;
      this.camera.position.z -= shake.oz;
      this.camera.rotation.z -= shake.roll;
    }

    // Project pooled floating port labels & rising world popups directly over rendered frame
    this.buildings.projectLabels(this.camera, this.viewportW, this.viewportH);
    this.buildings.projectWorldPopups(this.camera, this.viewportW, this.viewportH, sim);
    const renderMs = performance.now() - renderStartMs;

    // 6. Frame Budget Profiler (#34) — reports at 4Hz ONLY when F3 overlay is open
    if (store.perfHudOpen) {
      this.perfAccumSec += rawDelta;
      this.perfFrameCount++;
      if (this.perfAccumSec >= 0.25) {
        const fps = Math.round(this.perfFrameCount / Math.max(0.001, this.perfAccumSec));
        const totalMs = performance.now() - frameStartMs;
        store.setPerfMetrics({
          fps,
          simMs: Number(simMs.toFixed(2)),
          animMs: Number(animMs.toFixed(2)),
          renderMs: Number(renderMs.toFixed(2)),
          totalMs: Number(totalMs.toFixed(2)),
          drawCalls: this.renderer.info.render.calls,
          triangles: this.renderer.info.render.triangles,
          particlesActive: this.particles.activeCount,
          culledBuildings: culledCount,
        });
        this.perfAccumSec = 0;
        this.perfFrameCount = 0;
      }
    } else {
      this.perfAccumSec = 0;
      this.perfFrameCount = 0;
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.unsubscribeStore();

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    canvas.removeEventListener('contextmenu', this.handleContextMenu);
    canvas.style.cursor = 'auto';

    this.terrain.dispose();
    this.buildings.dispose();
    this.pipelines.dispose();
    this.traffic.dispose();
    this.particles.dispose();

    this.cloudMesh.dispose();
    this.cloudGeo.dispose();
    this.cloudMat.dispose();
    this.skyGeo.dispose();
    this.skyMat.dispose();
    this.scene.environment = null;
    this.envTex.dispose();

    this.controls.dispose();
    this.renderer.dispose();
    canvas.remove();
  }
}
