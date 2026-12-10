import { create } from 'zustand';
import { soundEngine } from '../audio/soundEngine';
import {
  connectPipe,
  demolishBuilding,
  performSeismicSurvey,
  placeBuilding,
  removePipe,
  stepSimulation,
  upgradeBuilding,
} from '../sim/engine';
import { loadGameState, saveGameState } from '../sim/persistence';
import { checkPortCompatibility } from '../sim/pipeRouter';
import { createCareerState, createSandboxState, createShowcaseState } from '../sim/presets';
import { BuildingKind, GameMode, Locale, PipePoint, SimulationState } from '../sim/types';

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
  soundEnabled: boolean;
  toastMessage: { key: string; suffix?: string; isError?: boolean; nonce: number } | null;
  cameraRequest: CameraTargetRequest | null;
  tickCount: number;
  /** Increments only when buildings, pipes, reservoirs, or upgrades change structurally */
  structureVersion: number;

  startMode: (mode: GameMode) => void;
  resumeSaved: () => void;
  openTitleModal: () => void;
  setLocale: (locale: Locale) => void;
  setSpeed: (speed: 0 | 1 | 2 | 4) => void;
  toggleCutaway: () => void;
  setStrataSliceZ: (z: number) => void;
  toggleSound: () => void;
  toggleInfiniteCash: () => void;
  toggleMarketDrawer: () => void;
  setTool: (tool: ActiveTool, kind?: BuildingKind) => void;
  rotateBuild: () => void;
  selectBuilding: (id: string | null) => void;
  setHoveredPort: (port: HoveredPortRef | null) => void;
  startPipeFromPort: (buildingId: string, portId: string, direction: 'in' | 'out') => void;
  focusCameraOn: (x: number, y: number, z: number) => void;
  resetCamera: () => void;

  trySurveyAt: (gx: number, gz: number) => void;
  tryPlaceAt: (gx: number, gz: number) => void;
  tryUpgradeSelected: () => void;
  tryDemolishBuilding: (id: string) => void;
  tryRemovePipe: (pipeId: string) => void;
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
  soundEnabled: true,
  toastMessage: null,
  cameraRequest: null,
  tickCount: 0,
  structureVersion: 0,

  startMode: (mode) => {
    const nextSim =
      mode === 'career'
        ? createCareerState()
        : mode === 'sandbox'
          ? createSandboxState()
          : createShowcaseState();
    set((s) => ({
      sim: nextSim,
      showTitleModal: false,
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

  toggleInfiniteCash: () =>
    set((s) => {
      s.sim.infiniteCash = !s.sim.infiniteCash;
      return { tickCount: s.tickCount + 1 };
    }),

  toggleMarketDrawer: () => set((s) => ({ marketDrawerOpen: !s.marketDrawerOpen })),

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
    const { sim } = get();
    const res = performSeismicSurvey(sim, gx, gz);
    if (res.cost === 0 && !sim.infiniteCash) {
      soundEngine.playError();
      set({
        toastMessage: { key: 'reason_insufficient_funds', isError: true, nonce: Date.now() },
      });
      return;
    }
    soundEngine.playSeismicPing(res.discoveredIds.length > 0);
    set((s) => ({
      tickCount: s.tickCount + 1,
      structureVersion: s.structureVersion + 1,
      toastMessage: {
        key: res.discoveredIds.length > 0 ? 'surveyFoundPrefix' : 'surveyEmpty',
        suffix: res.discoveredIds.length > 0 ? ` (${res.discoveredIds.length})` : '',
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
    set((s) => ({
      tickCount: s.tickCount + 1,
      structureVersion: s.structureVersion + 1,
      selectedBuildingId: res.building!.id,
      toastMessage: null,
    }));
  },

  tryUpgradeSelected: () => {
    const { sim, selectedBuildingId } = get();
    if (!selectedBuildingId) return;
    const ok = upgradeBuilding(sim, selectedBuildingId);
    if (!ok) {
      soundEngine.playError();
      set({
        toastMessage: { key: 'reason_insufficient_funds', isError: true, nonce: Date.now() },
      });
      return;
    }
    soundEngine.playMilestone();
    set((s) => ({ tickCount: s.tickCount + 1, structureVersion: s.structureVersion + 1 }));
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

  handlePortClick: (buildingId, portId, direction, precomputedPath) => {
    const { sim, pendingPipeOrigin } = get();
    if (!pendingPipeOrigin) {
      // Support bidirectional starting: click EITHER an OUT port or an IN port first!
      soundEngine.playPipeConnect();
      set({
        pendingPipeOrigin: { buildingId, portId, direction },
        toastMessage: null,
      });
      return;
    }

    // Clicking the same port cancels selection
    if (pendingPipeOrigin.buildingId === buildingId && pendingPipeOrigin.portId === portId) {
      set({ pendingPipeOrigin: null, hoveredPort: null });
      return;
    }

    // Clicking another port of the SAME direction smoothly switches the origin
    if (pendingPipeOrigin.direction === direction) {
      soundEngine.playPipeConnect();
      set({
        pendingPipeOrigin: { buildingId, portId, direction },
        hoveredPort: null,
        toastMessage: null,
      });
      return;
    }

    // Resolve canonical OUT -> IN direction regardless of click order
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
      set({
        toastMessage: {
          key: `reason_${res.reasonKey ?? 'incompatible_fluid'}`,
          isError: true,
          nonce: Date.now(),
        },
        pendingPipeOrigin: null,
        hoveredPort: null,
      });
      return;
    }
    soundEngine.playPipeConnect();
    set((s) => ({
      pendingPipeOrigin: null,
      hoveredPort: null,
      tickCount: s.tickCount + 1,
      structureVersion: s.structureVersion + 1,
      toastMessage: { key: 'pipeConnectedSuccess', isError: false, nonce: Date.now() },
    }));
  },

  advanceTick: (dt) => {
    const { sim, speed, showTitleModal } = get();
    if (showTitleModal || speed === 0) return;

    const prevStage = sim.stage;
    const prevPings = sim.seismicPings.length;
    const totalDt = dt * speed;
    const subSteps = Math.max(1, Math.round(totalDt / 0.1));
    const stepDt = totalDt / subSteps;

    for (let i = 0; i < subSteps; i++) {
      stepSimulation(sim, stepDt);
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

    // Throttle React HUD re-renders to ~4Hz (or immediately while seismic pings animate) for 200%+ better CPU perf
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
