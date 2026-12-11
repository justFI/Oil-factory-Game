import { create } from 'zustand';
import { soundEngine } from '../audio/soundEngine';
import {
  acceptContract,
  cancelContract,
  connectPipe,
  demolishBuilding,
  getBuildingCenterWorld,
  performSeismicSurvey,
  placeBuilding,
  purgeBuilding,
  removePipe,
  repayLoan,
  setBuildingControl,
  stepSimulation,
  takeLoan,
  unlockTech,
  upgradeBuilding,
} from '../sim/engine';
import { loadGameState, saveGameState } from '../sim/persistence';
import { checkPortCompatibility } from '../sim/pipeRouter';
import {
  createCareerState,
  createSandboxState,
  createScenarioState,
  createShowcaseState,
} from '../sim/presets';
import { BUILDING_CATALOG, CELL_SIZE } from '../sim/catalog';
import { getRotatedSize, gridToWorldX, gridToWorldZ } from '../sim/worldGen';
import {
  BuildingKind,
  BuildingSpecId,
  CduMode,
  FccMode,
  GameMode,
  Locale,
  PipePoint,
  ScenarioId,
  SimulationState,
  SplitMode,
  TechId,
  ValveMode,
  WellThrottle,
} from '../sim/types';

export type ActiveTool = 'select' | 'survey' | 'build' | 'pipe' | 'demolish';

export interface PendingPipeOrigin {
  buildingId: string;
  portId: string;
  direction: 'in' | 'out';
}

export interface HoveredPortRef {
  buildingId: string;
  portId: string;
}

export interface CameraTargetRequest {
  x: number;
  y: number;
  z: number;
  nonce: number;
}

export interface VisualFeelEvent {
  type: 'build' | 'upgrade' | 'survey' | 'overpressure';
  wx: number;
  wz: number;
  radius: number;
  trauma: number;
  nonce: number;
}

export interface FramePerfMetrics {
  fps: number;
  simMs: number;
  animMs: number;
  renderMs: number;
  totalMs: number;
  drawCalls: number;
  triangles: number;
  particlesActive: number;
  culledBuildings: number;
}

interface GameStore {
  sim: SimulationState;
  showTitleModal: boolean;
  hasSavedGame: boolean;
  locale: Locale;
  speed: 0 | 1 | 2 | 4;
  cutawayEnabled: boolean;
  strataSliceZ: number;
  activeTool: ActiveTool;
  buildKind: BuildingKind;
  buildRotation: 0 | 1 | 2 | 3;
  selectedBuildingId: string | null;
  pendingPipeOrigin: PendingPipeOrigin | null;
  hoveredPort: HoveredPortRef | null;
  marketDrawerOpen: boolean;
  techDrawerOpen: boolean;
  soundEnabled: boolean;
  screenShakeEnabled: boolean;
  perfHudOpen: boolean;
  perfMetrics: FramePerfMetrics;
  lastVisualEvent: VisualFeelEvent | null;
  toastMessage: { key: string; suffix?: string; rawText?: string; isError?: boolean; nonce: number } | null;
  cameraRequest: CameraTargetRequest | null;
  tickCount: number;
  structureVersion: number;

  startMode: (mode: GameMode, seed?: number) => void;
  startScenario: (scenarioId: ScenarioId, seed?: number) => void;
  resumeSaved: () => void;
  openTitleModal: () => void;
  setLocale: (locale: Locale) => void;
  setSpeed: (speed: 0 | 1 | 2 | 4) => void;
  toggleCutaway: () => void;
  setStrataSliceZ: (z: number) => void;
  toggleSound: () => void;
  toggleScreenShake: () => void;
  togglePerfHud: () => void;
  setPerfMetrics: (m: FramePerfMetrics) => void;
  cancelActiveTool: () => void;
  toggleInfiniteCash: () => void;
  toggleMarketDrawer: () => void;
  toggleTechDrawer: () => void;
  setTool: (tool: ActiveTool, kind?: BuildingKind) => void;
  rotateBuild: () => void;
  selectBuilding: (id: string | null) => void;
  focusBuilding: (id: string) => void;
  setHoveredPort: (port: HoveredPortRef | null) => void;
  startPipeFromPort: (buildingId: string, portId: string, direction: 'in' | 'out') => void;
  focusCameraOn: (x: number, y: number, z: number) => void;
  resetCamera: () => void;

  trySurveyAt: (gx: number, gz: number) => void;
  tryPlaceAt: (gx: number, gz: number) => void;
  tryUpgradeSelected: (specId?: BuildingSpecId) => void;
  trySetBuildingControl: (
    buildingId: string,
    patch: {
      cduMode?: CduMode;
      fccMode?: FccMode;
      valveMode?: ValveMode;
      priceTriggerThreshold?: number;
      splitMode?: SplitMode;
      throttle?: WellThrottle;
    }
  ) => void;
  tryPurgeSelected: () => void;
  tryDemolishBuilding: (id: string) => void;
  tryRemovePipe: (pipeId: string) => void;
  tryUnlockTech: (techId: TechId) => void;
  tryAcceptContract: (offerId: string) => void;
  tryCancelContract: (contractId: string) => void;
  tryTakeLoan: () => void;
  tryRepayLoan: () => void;
  dismissVictoryModal: () => void;

  handlePortClick: (
    buildingId: string,
    portId: string,
    direction: 'in' | 'out',
    precomputedPath?: PipePoint[]
  ) => void;
  advanceTick: (dt: number) => void;
  saveNow: () => void;
}

const initialSaved = loadGameState();

let hudBroadcastAccum = 0;

export const useGameStore = create<GameStore>((set, get) => ({
  sim: createShowcaseState(),
  showTitleModal: true,
  hasSavedGame: Boolean(initialSaved),
  locale: 'zh',
  speed: 1,
  cutawayEnabled: true,
  strataSliceZ: 22.5,
  activeTool: 'select',
  buildKind: 'pumpjack',
  buildRotation: 0,
  selectedBuildingId: null,
  pendingPipeOrigin: null,
  hoveredPort: null,
  marketDrawerOpen: false,
  techDrawerOpen: false,
  soundEnabled: true,
  screenShakeEnabled: true,
  perfHudOpen: false,
  perfMetrics: {
    fps: 60,
    simMs: 0,
    animMs: 0,
    renderMs: 0,
    totalMs: 0,
    drawCalls: 0,
    triangles: 0,
    particlesActive: 0,
    culledBuildings: 0,
  },
  lastVisualEvent: null,
  toastMessage: null,
  cameraRequest: null,
  tickCount: 0,
  structureVersion: 0,

  startMode: (mode, seed) => {
    const nextSim =
      mode === 'career'
        ? createCareerState(seed)
        : mode === 'sandbox'
          ? createSandboxState(seed)
          : createShowcaseState();
    set((s) => ({
      sim: nextSim,
      showTitleModal: false,
      marketDrawerOpen: false,
      techDrawerOpen: false,
      speed: 1,
      cutawayEnabled: true,
      strataSliceZ: 22.5,
      activeTool: 'select',
      selectedBuildingId: null,
      pendingPipeOrigin: null,
      hoveredPort: null,
      toastMessage: null,
      cameraRequest: { x: 0, y: 0, z: 0, nonce: Date.now() },
      structureVersion: s.structureVersion + 1,
      tickCount: s.tickCount + 1,
    }));
  },

  startScenario: (scenarioId, seed) => {
    const nextSim = createScenarioState(scenarioId, seed);
    set((s) => ({
      sim: nextSim,
      showTitleModal: false,
      marketDrawerOpen: false,
      techDrawerOpen: false,
      speed: 1,
      cutawayEnabled: true,
      strataSliceZ: 22.5,
      activeTool: 'select',
      selectedBuildingId: null,
      pendingPipeOrigin: null,
      hoveredPort: null,
      toastMessage: null,
      cameraRequest: { x: 0, y: 0, z: 0, nonce: Date.now() },
      structureVersion: s.structureVersion + 1,
      tickCount: s.tickCount + 1,
    }));
  },

  resumeSaved: () => {
    const saved = loadGameState();
    if (!saved) return;
    set((s) => ({
      sim: saved,
      showTitleModal: false,
      marketDrawerOpen: false,
      techDrawerOpen: false,
      speed: 1,
      activeTool: 'select',
      selectedBuildingId: null,
      pendingPipeOrigin: null,
      hoveredPort: null,
      structureVersion: s.structureVersion + 1,
      tickCount: s.tickCount + 1,
    }));
  },

  openTitleModal: () => set({ showTitleModal: true, hasSavedGame: Boolean(loadGameState()) }),
  setLocale: (locale) => set({ locale }),
  setSpeed: (speed) => set({ speed }),
  toggleCutaway: () => set((s) => ({ cutawayEnabled: !s.cutawayEnabled })),
  setStrataSliceZ: (strataSliceZ) => set({ strataSliceZ }),

  toggleSound: () =>
    set((s) => {
      const next = !s.soundEnabled;
      soundEngine.enabled = next;
      return { soundEnabled: next };
    }),

  toggleScreenShake: () => set((s) => ({ screenShakeEnabled: !s.screenShakeEnabled })),
  togglePerfHud: () => set((s) => ({ perfHudOpen: !s.perfHudOpen })),
  setPerfMetrics: (perfMetrics) => set({ perfMetrics }),

  cancelActiveTool: () => {
    const { activeTool, pendingPipeOrigin } = get();
    if (activeTool === 'pipe' && pendingPipeOrigin) {
      set({ pendingPipeOrigin: null, hoveredPort: null });
    } else if (activeTool !== 'select') {
      set({
        activeTool: 'select',
        pendingPipeOrigin: null,
        hoveredPort: null,
      });
    } else {
      set({ selectedBuildingId: null });
    }
  },

  toggleInfiniteCash: () =>
    set((s) => {
      s.sim.infiniteCash = !s.sim.infiniteCash;
      return { tickCount: s.tickCount + 1 };
    }),

  toggleMarketDrawer: () =>
    set((s) => ({
      marketDrawerOpen: !s.marketDrawerOpen,
      techDrawerOpen: false,
    })),

  toggleTechDrawer: () =>
    set((s) => ({
      techDrawerOpen: !s.techDrawerOpen,
      marketDrawerOpen: false,
    })),

  setTool: (tool, kind) =>
    set((s) => ({
      activeTool: tool,
      buildKind: kind ?? s.buildKind,
      pendingPipeOrigin: null,
      hoveredPort: null,
      selectedBuildingId: tool === 'select' ? s.selectedBuildingId : null,
    })),

  rotateBuild: () =>
    set((s) => ({
      buildRotation: ((s.buildRotation + 1) % 4) as 0 | 1 | 2 | 3,
    })),

  selectBuilding: (id) =>
    set({
      selectedBuildingId: id,
      activeTool: 'select',
      pendingPipeOrigin: null,
      hoveredPort: null,
    }),

  focusBuilding: (id) => {
    const { sim } = get();
    const b = sim.buildings.find((x) => x.id === id);
    if (!b) return;
    const { wx, wz } = getBuildingCenterWorld(b);
    set({
      selectedBuildingId: id,
      activeTool: 'select',
      pendingPipeOrigin: null,
      hoveredPort: null,
      cameraRequest: { x: wx, y: 0, z: wz, nonce: Date.now() + Math.random() },
    });
  },

  setHoveredPort: (hoveredPort) => {
    const cur = get().hoveredPort;
    if (
      cur?.buildingId === hoveredPort?.buildingId &&
      cur?.portId === hoveredPort?.portId
    ) {
      return;
    }
    set({ hoveredPort });
  },

  startPipeFromPort: (buildingId, portId, direction) => {
    soundEngine.playPipeConnect();
    set({
      activeTool: 'pipe',
      selectedBuildingId: null,
      pendingPipeOrigin: { buildingId, portId, direction },
      hoveredPort: null,
      toastMessage: null,
    });
  },

  focusCameraOn: (x, y, z) =>
    set({
      cameraRequest: { x, y, z, nonce: Date.now() + Math.random() },
    }),

  resetCamera: () =>
    set({
      cameraRequest: { x: 0, y: 0, z: 0, nonce: Date.now() + Math.random() },
    }),

  trySurveyAt: (gx, gz) => {
    const { sim, locale } = get();
    const res = performSeismicSurvey(sim, gx, gz);
    if (res.cost === 0 && !sim.infiniteCash) {
      soundEngine.playError();
      set({
        toastMessage: { key: 'reason_insufficient_funds', isError: true, nonce: Date.now() },
      });
      return;
    }
    soundEngine.playSeismicPing(res.discoveredIds.length > 0);
    const echoText = locale === 'zh' ? res.echoHintZh : res.echoHintEn;
    set((s) => ({
      tickCount: s.tickCount + 1,
      structureVersion: s.structureVersion + 1,
      lastVisualEvent: {
        type: 'survey',
        wx: gridToWorldX(gx),
        wz: gridToWorldZ(gz),
        radius: 2.5,
        trauma: res.discoveredIds.length > 0 ? 0.3 : 0.18,
        nonce: Date.now() + Math.random(),
      },
      toastMessage:
        res.discoveredIds.length > 0
          ? {
              key: 'surveyFoundPrefix',
              suffix: ` (${res.discoveredIds.length})`,
              isError: false,
              nonce: Date.now(),
            }
          : echoText
            ? {
                key: 'surveyEchoPrefix',
                suffix: ` ${echoText}`,
                isError: false,
                nonce: Date.now(),
              }
            : {
                key: 'surveyEmpty',
                isError: false,
                nonce: Date.now(),
              },
    }));
  },

  tryPlaceAt: (gx, gz) => {
    const { sim, buildKind, buildRotation } = get();
    const res = placeBuilding(sim, buildKind, gx, gz, buildRotation);
    if (!res.ok) {
      soundEngine.playError();
      set({
        toastMessage: {
          key: `reason_${res.reasonKey ?? 'wrong_zone'}`,
          isError: true,
          nonce: Date.now(),
        },
      });
      return;
    }
    soundEngine.playBuild();
    const size = getRotatedSize(buildKind, buildRotation);
    const wx = gridToWorldX(gx) + ((size.w - 1) * CELL_SIZE) / 2;
    const wz = gridToWorldZ(gz) + ((size.d - 1) * CELL_SIZE) / 2;
    const isHeavy = BUILDING_CATALOG[buildKind].size.w >= 3;
    set((s) => ({
      tickCount: s.tickCount + 1,
      structureVersion: s.structureVersion + 1,
      selectedBuildingId: res.building!.id,
      lastVisualEvent: {
        type: 'build',
        wx,
        wz,
        radius: Math.max(size.w, size.d) * 0.9,
        trauma: isHeavy ? 0.22 : 0.12,
        nonce: Date.now() + Math.random(),
      },
      toastMessage: null,
    }));
  },

  tryUpgradeSelected: (specId) => {
    const { sim, selectedBuildingId } = get();
    if (!selectedBuildingId) return;
    const ok = upgradeBuilding(sim, selectedBuildingId, specId);
    if (!ok) {
      soundEngine.playError();
      set({
        toastMessage: { key: 'reason_insufficient_funds', isError: true, nonce: Date.now() },
      });
      return;
    }
    soundEngine.playMilestone();
    const b = sim.buildings.find((x) => x.id === selectedBuildingId);
    const center = b ? getBuildingCenterWorld(b) : { wx: 0, wz: 0 };
    set((s) => ({
      tickCount: s.tickCount + 1,
      structureVersion: s.structureVersion + 1,
      lastVisualEvent: {
        type: 'upgrade',
        wx: center.wx,
        wz: center.wz,
        radius: 2.2,
        trauma: 0.16,
        nonce: Date.now() + Math.random(),
      },
    }));
  },

  trySetBuildingControl: (buildingId, patch) => {
    const { sim } = get();
    const ok = setBuildingControl(sim, buildingId, patch);
    if (!ok) {
      soundEngine.playError();
      set({
        toastMessage: { key: 'reason_locked_valve', isError: true, nonce: Date.now() },
      });
      return;
    }
    soundEngine.playValveClick();
    set((s) => ({ tickCount: s.tickCount + 1 }));
  },

  tryPurgeSelected: () => {
    const { sim, selectedBuildingId } = get();
    if (!selectedBuildingId) return;
    if (purgeBuilding(sim, selectedBuildingId)) {
      soundEngine.playValveClick();
      set((s) => ({
        tickCount: s.tickCount + 1,
        structureVersion: s.structureVersion + 1,
        toastMessage: { key: 'purgeSuccess', isError: false, nonce: Date.now() },
      }));
    }
  },

  tryDemolishBuilding: (id) => {
    const { sim, selectedBuildingId } = get();
    const refund = demolishBuilding(sim, id);
    if (refund > 0) {
      soundEngine.playBuild();
      set((s) => ({
        tickCount: s.tickCount + 1,
        structureVersion: s.structureVersion + 1,
        selectedBuildingId: selectedBuildingId === id ? null : selectedBuildingId,
      }));
    }
  },

  tryRemovePipe: (pipeId) => {
    const { sim } = get();
    if (removePipe(sim, pipeId)) {
      soundEngine.playPipeConnect();
      set((s) => ({ tickCount: s.tickCount + 1, structureVersion: s.structureVersion + 1 }));
    }
  },

  tryUnlockTech: (techId) => {
    const { sim } = get();
    if (!unlockTech(sim, techId)) {
      soundEngine.playError();
      set({
        toastMessage: { key: 'reason_insufficient_ep', isError: true, nonce: Date.now() },
      });
      return;
    }
    soundEngine.playMilestone();
    set((s) => ({
      tickCount: s.tickCount + 1,
      structureVersion: s.structureVersion + 1,
      toastMessage: { key: 'techUnlockedToast', isError: false, nonce: Date.now() },
    }));
  },

  tryAcceptContract: (offerId) => {
    const { sim } = get();
    if (!acceptContract(sim, offerId)) {
      soundEngine.playError();
      set({
        toastMessage: { key: 'reason_contract_limit', isError: true, nonce: Date.now() },
      });
      return;
    }
    soundEngine.playPipeConnect();
    set((s) => ({
      tickCount: s.tickCount + 1,
      toastMessage: { key: 'contractAcceptedToast', isError: false, nonce: Date.now() },
    }));
  },

  tryCancelContract: (contractId) => {
    const { sim } = get();
    if (cancelContract(sim, contractId)) {
      soundEngine.playError();
      set((s) => ({ tickCount: s.tickCount + 1 }));
    }
  },

  tryTakeLoan: () => {
    const { sim } = get();
    if (!takeLoan(sim, 10000)) {
      soundEngine.playError();
      return;
    }
    soundEngine.playCashChime();
    set((s) => ({
      tickCount: s.tickCount + 1,
      toastMessage: { key: 'loanTakenToast', isError: false, nonce: Date.now() },
    }));
  },

  tryRepayLoan: () => {
    const { sim } = get();
    if (!repayLoan(sim, 10000)) {
      soundEngine.playError();
      set({
        toastMessage: { key: 'reason_insufficient_funds', isError: true, nonce: Date.now() },
      });
      return;
    }
    soundEngine.playValveClick();
    set((s) => ({
      tickCount: s.tickCount + 1,
      toastMessage: { key: 'loanRepaidToast', isError: false, nonce: Date.now() },
    }));
  },

  dismissVictoryModal: () => {
    const { sim } = get();
    if (sim.campaignResult) {
      sim.campaignResult.dismissed = true;
      set((s) => ({ tickCount: s.tickCount + 1 }));
    }
  },

  handlePortClick: (buildingId, portId, direction, precomputedPath) => {
    const { sim, pendingPipeOrigin } = get();
    if (!pendingPipeOrigin) {
      soundEngine.playPipeConnect();
      set({
        pendingPipeOrigin: { buildingId, portId, direction },
        toastMessage: null,
      });
      return;
    }

    if (pendingPipeOrigin.buildingId === buildingId && pendingPipeOrigin.portId === portId) {
      set({ pendingPipeOrigin: null, hoveredPort: null });
      return;
    }

    if (pendingPipeOrigin.direction === direction) {
      soundEngine.playPipeConnect();
      set({
        pendingPipeOrigin: { buildingId, portId, direction },
        hoveredPort: null,
        toastMessage: null,
      });
      return;
    }

    const compat = checkPortCompatibility(
      sim.buildings,
      sim.pipes,
      pendingPipeOrigin.buildingId,
      pendingPipeOrigin.portId,
      buildingId,
      portId
    );

    const fromBuildingId =
      compat?.fromBuildingId ??
      (pendingPipeOrigin.direction === 'out' ? pendingPipeOrigin.buildingId : buildingId);
    const fromPortId =
      compat?.fromPortId ??
      (pendingPipeOrigin.direction === 'out' ? pendingPipeOrigin.portId : portId);
    const toBuildingId =
      compat?.toBuildingId ??
      (pendingPipeOrigin.direction === 'out' ? buildingId : pendingPipeOrigin.buildingId);
    const toPortId =
      compat?.toPortId ??
      (pendingPipeOrigin.direction === 'out' ? portId : pendingPipeOrigin.portId);

    const res = connectPipe(
      sim,
      fromBuildingId,
      fromPortId,
      toBuildingId,
      toPortId,
      precomputedPath
    );
    if (!res.ok) {
      soundEngine.playError();
      let reasonKey = res.reasonKey ?? 'incompatible_fluid';
      if (reasonKey === 'incompatible_fluid') {
        const fromB = sim.buildings.find((b) => b.id === fromBuildingId);
        const toB = sim.buildings.find((b) => b.id === toBuildingId);
        const fromPort = fromB
          ? BUILDING_CATALOG[fromB.kind].ports.find((p) => p.id === fromPortId)
          : undefined;
        if (
          fromPort?.produces === 'heavy_oil' &&
          (toB?.kind === 'loading_bay' || toB?.kind === 'export_terminal')
        ) {
          reasonKey = 'heavy_needs_cracker';
        }
      }
      set({
        toastMessage: {
          key: `reason_${reasonKey}`,
          isError: true,
          nonce: Date.now(),
        },
        hoveredPort: null,
      });
      return;
    }
    soundEngine.playPipeConnect();
    const costNote = res.pipe && res.pipe.buildCost > 0 ? ` (-$${res.pipe.buildCost})` : '';
    set((s) => ({
      pendingPipeOrigin: null,
      hoveredPort: null,
      tickCount: s.tickCount + 1,
      structureVersion: s.structureVersion + 1,
      toastMessage: {
        key: 'pipeConnectedSuccess',
        suffix: costNote,
        isError: false,
        nonce: Date.now(),
      },
    }));
  },

  advanceTick: (dt) => {
    const { sim, speed, showTitleModal } = get();
    if (showTitleModal || speed === 0) return;

    const prevStage = sim.stage;
    const prevAchCount = sim.unlockedAchievements.length;
    const prevPings = sim.seismicPings.length;
    const totalDt = dt * speed;
    const subSteps = Math.max(1, Math.round(totalDt / 0.1));
    const stepDt = totalDt / subSteps;

    for (let i = 0; i < subSteps; i++) {
      stepSimulation(sim, stepDt);
    }

    // Drain audio event cues
    if (sim.pendingSounds.length > 0) {
      const cues = new Set(sim.pendingSounds);
      sim.pendingSounds.length = 0;
      if (cues.has('achievement')) soundEngine.playAchievement();
      else if (cues.has('contract')) soundEngine.playContractComplete();
      else if (cues.has('milestone')) soundEngine.playMilestone();
      else if (cues.has('warn')) soundEngine.playWarningBeep();
      else if (cues.has('cash')) soundEngine.playCashChime();
    }

    if (sim.stage > prevStage) {
      soundEngine.playMilestone();
      set((s) => ({
        toastMessage: {
          key: 'stageBannerPrefix',
          suffix: ` ${sim.stage}`,
          isError: false,
          nonce: Date.now(),
        },
        tickCount: s.tickCount + 1,
        structureVersion: s.structureVersion + 1,
      }));
      return;
    }

    if (sim.unlockedAchievements.length > prevAchCount) {
      set((s) => ({
        toastMessage: {
          key: 'achievementUnlockedToast',
          isError: false,
          nonce: Date.now(),
        },
        tickCount: s.tickCount + 1,
      }));
      return;
    }

    hudBroadcastAccum += dt;
    if (hudBroadcastAccum >= 0.25 || prevPings > 0 || sim.seismicPings.length > 0) {
      hudBroadcastAccum = 0;
      set((s) => ({ tickCount: s.tickCount + 1 }));
    }
  },

  saveNow: () => {
    const { sim, showTitleModal } = get();
    if (!showTitleModal) {
      saveGameState(sim);
    }
  },
}));
