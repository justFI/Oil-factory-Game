import { GRID_DEPTH, GRID_WIDTH } from './catalog';
import { connectPipe, createInitialMilestones, placeBuilding } from './engine';
import { createInitialPrices } from './market';
import { GameMode, SimulationState } from './types';
import { createInitialReservoirs, createZoneGrid } from './worldGen';

function createBaseState(mode: GameMode): SimulationState {
  const discoverAll = mode !== 'career';
  const unlockMax: 1 | 2 | 3 | 4 = mode === 'career' ? 1 : 4;
  const prices = createInitialPrices();

  const state: SimulationState = {
    version: 1,
    mode,
    infiniteCash: false,
    timeSec: 0,
    cash: mode === 'career' ? 18000 : 85000,
    stage: unlockMax,
    stageUnlockedMax: unlockMax,
    gridWidth: GRID_WIDTH,
    gridDepth: GRID_DEPTH,
    zones: createZoneGrid(),
    reservoirs: createInitialReservoirs(discoverAll),
    buildings: [
      {
        id: 'bld_gas_station',
        kind: 'gas_station',
        gx: 26,
        gz: 9,
        rotation: 0,
        level: 1,
        buffers: {
          gasoline: mode === 'showcase' ? 180 : 25,
          premium_gasoline: mode === 'showcase' ? 140 : 0,
          diesel: mode === 'showcase' ? 110 : 0,
        },
        efficiency: mode === 'showcase' ? 1 : 0.2,
        lastInputRate: 0,
        lastOutputRate: 0,
        totalProcessed: 0,
      },
    ],
    pipes: [],
    trucks: [],
    cars: [],
    seismicPings: [],
    prices,
    priceHistory: [{ t: 0, ...prices }],
    activeEvent: null,
    milestones: createInitialMilestones(),
    stats: {
      totalCrudeExtracted: 0,
      totalFuelSold: 0,
      totalPremiumSold: 0,
      totalRevenue: 0,
      totalExpenses: 0,
      totalFlared: 0,
      crudeRatePerSec: 0,
      refinedRatePerSec: 0,
      netCashFlowPerSec: 0,
    },
    nextEntityId: 10,
  };

  return state;
}

export function createCareerState(): SimulationState {
  return createBaseState('career');
}

export function createSandboxState(): SimulationState {
  return createBaseState('sandbox');
}

export function createShowcaseState(): SimulationState {
  const state = createBaseState('showcase');
  state.cash = 120000;
  state.milestones.forEach((m) => {
    m.current = m.target;
    m.completed = true;
  });

  // 1. Extraction Wells (Onshore Pumpjacks, Fracking Rig, Offshore Rig)
  const pj1 = placeBuilding(state, 'pumpjack', 4, 16, 0).building!;
  const pj2 = placeBuilding(state, 'pumpjack', 7, 9, 0).building!;
  const frack = placeBuilding(state, 'fracking_rig', 9, 14, 0).building!;
  const offshore = placeBuilding(state, 'offshore_rig', 31, 14, 0).building!;

  // 2. Crude Buffer & Booster
  const crudeTank = placeBuilding(state, 'storage_tank', 14, 12, 0).building!;
  crudeTank.buffers.crude = 160;
  crudeTank.assignedFluid = 'crude';

  const offshorePump = placeBuilding(state, 'booster_pump', 30, 12, 2).building!;
  offshorePump.assignedFluid = 'crude';

  // 3. Atmospheric Distillation Tower (CDU)
  const cdu = placeBuilding(state, 'distillation_tower', 16, 9, 0).building!;
  cdu.buffers.crude = 90;
  cdu.buffers.gasoline = 35;
  cdu.buffers.diesel = 25;
  cdu.buffers.lpg = 18;
  cdu.buffers.heavy_oil = 22;

  // 4. Catalytic Cracker (FCC) & Desulfurizer (HDS)
  const fcc = placeBuilding(state, 'cat_cracker', 17, 15, 0).building!;
  fcc.buffers.heavy_oil = 30;

  const hds = placeBuilding(state, 'desulfurizer', 20, 6, 0).building!;
  hds.buffers.gasoline = 25;

  // 5. Flare & Loading Bays
  const flare = placeBuilding(state, 'flare_stack', 16, 6, 0).building!;
  const bayPrem = placeBuilding(state, 'loading_bay', 22, 9, 0).building!;
  bayPrem.buffers.premium_gasoline = 42;
  bayPrem.assignedFluid = 'premium_gasoline';

  const bayDiesel = placeBuilding(state, 'loading_bay', 22, 13, 0).building!;
  bayDiesel.buffers.diesel = 38;
  bayDiesel.assignedFluid = 'diesel';

  // Connect Pipelines (Upstream -> Tank -> CDU -> FCC/HDS/Flare -> Loading Bays)
  connectPipe(state, pj1.id, 'crude_out', crudeTank.id, 'in_main');
  connectPipe(state, pj2.id, 'crude_out', crudeTank.id, 'in_main');
  connectPipe(state, frack.id, 'crude_out', crudeTank.id, 'in_main');

  connectPipe(state, offshore.id, 'crude_out', offshorePump.id, 'in');
  connectPipe(state, offshorePump.id, 'out', cdu.id, 'crude_in');
  connectPipe(state, crudeTank.id, 'out_a', cdu.id, 'crude_in');

  connectPipe(state, cdu.id, 'lpg_out', flare.id, 'waste_in_a');
  connectPipe(state, cdu.id, 'gasoline_out', hds.id, 'gas_in');
  connectPipe(state, hds.id, 'premium_out', bayPrem.id, 'fuel_in_a');
  connectPipe(state, cdu.id, 'diesel_out', bayDiesel.id, 'fuel_in_a');
  connectPipe(state, cdu.id, 'heavy_out', fcc.id, 'heavy_in');

  connectPipe(state, fcc.id, 'gasoline_out', hds.id, 'gas_in');
  connectPipe(state, fcc.id, 'diesel_out', bayDiesel.id, 'fuel_in_b');
  connectPipe(state, fcc.id, 'lpg_out', flare.id, 'waste_in_b');

  // Seed one active tanker truck & one customer car right away for visual spectacle
  state.trucks.push({
    id: `trk_${state.nextEntityId++}`,
    fromBuildingId: bayPrem.id,
    toBuildingId: 'bld_gas_station',
    fluid: 'premium_gasoline',
    cargo: 40,
    progress: 0.45,
    phase: 'to_station',
    phaseTimer: 0,
  });

  state.cars.push({
    id: `car_${state.nextEntityId++}`,
    stationId: 'bld_gas_station',
    color: '#2563eb',
    progress: 1,
    phase: 'fueling',
    timer: 1.5,
    desiredFluid: 'premium_gasoline',
  });

  return state;
}
