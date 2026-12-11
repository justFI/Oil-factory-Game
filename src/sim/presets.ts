import { GRID_DEPTH, GRID_WIDTH, SCENARIO_CATALOG } from './catalog';
import {
  acceptContract,
  connectPipe,
  createEmptyLedger,
  createMilestonesForScenario,
  placeBuilding,
  upgradeBuilding,
} from './engine';
import { createInitialPrices, seedInitialContractOffers } from './market';
import { GameMode, ScenarioId, SimulationState } from './types';
import {
  createReservoirsForScenario,
  createShowcaseReservoirs,
  createZoneGrid,
} from './worldGen';

function createBaseState(
  mode: GameMode,
  scenarioId: ScenarioId = 'texas_pioneer',
  seed?: number
): SimulationState {
  const scenario = SCENARIO_CATALOG[scenarioId];
  const mapSeed = seed ?? scenario.defaultSeed;
  const discoverAll = mode !== 'career';
  const unlockMax: 1 | 2 | 3 | 4 =
    mode === 'career' && !scenario.unlockAllStages ? 1 : 4;
  const prices = createInitialPrices();

  const reservoirs =
    mode === 'showcase'
      ? createShowcaseReservoirs()
      : createReservoirsForScenario(scenarioId, mapSeed, discoverAll);

  const state: SimulationState = {
    version: 2,
    mode,
    scenarioId,
    mapSeed,
    infiniteCash: false,
    timeSec: 0,
    cash: mode === 'career' ? scenario.startingCash : 95000,
    loanBalance: 0,
    ep: mode === 'career' ? 0 : 80,
    reputation: 50,
    ecoScore: 84,
    townSatisfaction: 76,
    stage: 1,
    stageUnlockedMax: unlockMax,
    gridWidth: GRID_WIDTH,
    gridDepth: GRID_DEPTH,
    zones: createZoneGrid(),
    reservoirs,
    buildings: [
      {
        id: 'bld_gas_station',
        kind: 'gas_station',
        gx: 26,
        gz: 9,
        rotation: 0,
        level: 1,
        buffers: {
          gasoline: mode === 'showcase' ? 140 : 0,
          premium_gasoline: mode === 'showcase' ? 130 : 0,
          diesel: mode === 'showcase' ? 110 : 0,
          lpg: mode === 'showcase' ? 60 : 0,
        },
        efficiency: mode === 'showcase' ? 0.9 : 0,
        processingRate: 0,
        lastInputRate: 0,
        lastOutputRate: 0,
        totalProcessed: 0,
      },
    ],
    pipes: [],
    trucks: [],
    cars: [],
    seismicPings: [],
    worldPopups: [],
    prices,
    priceHistory: [{ t: 0, ...prices }],
    activeEvent: null,
    contractOffers: [],
    activeContracts: [],
    completedContractsCount: 0,
    failedContractsCount: 0,
    unlockedTechs: [],
    unlockedAchievements: [],
    milestones: createMilestonesForScenario(scenarioId),
    ledger: createEmptyLedger(),
    stats: {
      totalCrudeExtracted: 0,
      totalFuelSold: 0,
      totalPremiumSold: 0,
      totalExported: 0,
      totalRevenue: 0,
      totalExpenses: 0,
      totalCarbonTax: 0,
      totalByproductRevenue: 0,
      totalFlared: 0,
      crudeRatePerSec: 0,
      refinedRatePerSec: 0,
      netCashFlowPerSec: 0,
      peakNetFlowPerSec: 0,
      flareFreeSec: 0,
      arbitrageProfitCount: 0,
    },
    campaignResult: null,
    nextEntityId: 10,
    stationGasolineSulfur: 0.35,
    carSpawnTimer: 0,
    contractRefreshTimer: 0,
    carbonPopupAccum: 0,
    pendingSounds: [],
  };

  seedInitialContractOffers(state);
  return state;
}

export function createScenarioState(scenarioId: ScenarioId, seed?: number): SimulationState {
  return createBaseState('career', scenarioId, seed);
}

export function createCareerState(seed?: number): SimulationState {
  return createBaseState('career', 'texas_pioneer', seed);
}

export function createSandboxState(seed?: number): SimulationState {
  return createBaseState('sandbox', 'texas_pioneer', seed ?? Math.floor(100000 + Math.random() * 899999));
}

export function createShowcaseState(): SimulationState {
  const state = createBaseState('showcase', 'texas_pioneer', SCENARIO_CATALOG.texas_pioneer.defaultSeed);
  state.cash = 140000;
  state.stage = 4;
  state.stageUnlockedMax = 4;
  state.milestones.forEach((m) => {
    m.current = m.target;
    m.completed = true;
  });

  // 1. Extraction Wells (Onshore Pumpjacks, Fracking Rig, Offshore Rig)
  const pj1 = placeBuilding(state, 'pumpjack', 4, 16, 0).building!;
  const pj2 = placeBuilding(state, 'pumpjack', 7, 9, 0).building!;
  const frack = placeBuilding(state, 'fracking_rig', 9, 14, 0).building!;
  const offshore = placeBuilding(state, 'offshore_rig', 31, 14, 0).building!;

  // 2. Crude Buffer & Booster (with real hydraulic boosting!)
  const crudeTank = placeBuilding(state, 'storage_tank', 14, 12, 0).building!;
  crudeTank.buffers.crude = 160;
  crudeTank.assignedFluid = 'crude';
  crudeTank.crudeBlend = { light: 0.35, medium: 0.4, heavy: 0.25 };
  crudeTank.sulfurLevel = 0.48;

  const offshorePump = placeBuilding(state, 'booster_pump', 30, 12, 2).building!;
  offshorePump.assignedFluid = 'crude';
  upgradeBuilding(state, offshorePump.id, 'booster_turbo');

  // 3. Atmospheric Distillation Tower (CDU)
  const cdu = placeBuilding(state, 'distillation_tower', 16, 9, 0).building!;
  upgradeBuilding(state, cdu.id, 'cdu_twin_furnace');
  cdu.buffers.crude = 110;
  cdu.crudeBlend = { light: 0.35, medium: 0.4, heavy: 0.25 };
  cdu.sulfurLevel = 0.48;
  cdu.buffers.gasoline = 35;
  cdu.buffers.diesel = 30;
  cdu.buffers.lpg = 22;
  cdu.buffers.heavy_oil = 26;

  // 4. Catalytic Cracker (FCC) & Desulfurizer (HDS with Sulfur Recovery!)
  const fcc = placeBuilding(state, 'cat_cracker', 17, 15, 0).building!;
  upgradeBuilding(state, fcc.id, 'fcc_clean_regen');
  fcc.buffers.heavy_oil = 36;

  const hds = placeBuilding(state, 'desulfurizer', 20, 6, 0).building!;
  upgradeBuilding(state, hds.id, 'hds_sulfur_recovery');
  hds.buffers.gasoline = 30;

  // 5. Loading Bays (now multi-fuel capable!) & Offshore Marine Export Terminal!
  const bayPrem = placeBuilding(state, 'loading_bay', 22, 9, 0).building!;
  bayPrem.buffers.premium_gasoline = 48;
  bayPrem.buffers.lpg = 32;

  const bayDiesel = placeBuilding(state, 'loading_bay', 22, 13, 0).building!;
  bayDiesel.buffers.diesel = 46;

  const exportPort = placeBuilding(state, 'export_terminal', 31, 1, 0).building!;
  exportPort.buffers.premium_gasoline = 70;
  exportPort.buffers.diesel = 55;

  // Connect Pipelines (freeBuild=true for showcase setup)
  connectPipe(state, pj1.id, 'crude_out', crudeTank.id, 'in_main', undefined, true);
  connectPipe(state, pj2.id, 'crude_out', crudeTank.id, 'in_main', undefined, true);
  connectPipe(state, frack.id, 'crude_out', crudeTank.id, 'in_main', undefined, true);

  connectPipe(state, offshore.id, 'crude_out', offshorePump.id, 'in', undefined, true);
  connectPipe(state, offshorePump.id, 'out', cdu.id, 'crude_in', undefined, true);
  connectPipe(state, crudeTank.id, 'out_a', cdu.id, 'crude_in', undefined, true);

  // Zero-flare clean closed loop: LPG goes to Loading Bay instead of burning!
  connectPipe(state, cdu.id, 'lpg_out', bayPrem.id, 'fuel_in_b', undefined, true);
  connectPipe(state, cdu.id, 'gasoline_out', hds.id, 'gas_in', undefined, true);
  connectPipe(state, hds.id, 'premium_out', bayPrem.id, 'fuel_in_a', undefined, true);
  connectPipe(state, hds.id, 'premium_out', exportPort.id, 'export_in_a', undefined, true);
  connectPipe(state, cdu.id, 'diesel_out', bayDiesel.id, 'fuel_in_a', undefined, true);
  connectPipe(state, cdu.id, 'diesel_out', exportPort.id, 'export_in_b', undefined, true);
  connectPipe(state, cdu.id, 'heavy_out', fcc.id, 'heavy_in', undefined, true);

  connectPipe(state, fcc.id, 'gasoline_out', hds.id, 'gas_in', undefined, true);
  connectPipe(state, fcc.id, 'diesel_out', bayDiesel.id, 'fuel_in_b', undefined, true);
  connectPipe(state, fcc.id, 'lpg_out', bayPrem.id, 'fuel_in_b', undefined, true);

  // Accept one live contract right away to showcase contract telemetry
  if (state.contractOffers[0]) {
    acceptContract(state, state.contractOffers[0].id);
  }

  // Upgrade gas station to express lanes for busy showcase traffic
  upgradeBuilding(state, 'bld_gas_station', 'station_express_lanes');

  state.trucks.push({
    id: `trk_${state.nextEntityId++}`,
    fromBuildingId: bayPrem.id,
    toBuildingId: 'bld_gas_station',
    fluid: 'premium_gasoline',
    cargo: 45,
    progress: 0.45,
    phase: 'to_station',
    phaseTimer: 0,
  });

  state.cars.push({
    id: `car_${state.nextEntityId++}`,
    stationId: 'bld_gas_station',
    vehicleType: 'suv',
    color: '#2563eb',
    progress: 1,
    phase: 'fueling',
    timer: 1.8,
    desiredFluid: 'premium_gasoline',
    fuelNeeded: 15,
    fueledAmount: 5,
    served: true,
  });

  state.cash = 140000;
  return state;
}
