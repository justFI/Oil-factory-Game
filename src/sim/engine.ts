import {
  BUILDING_CATALOG,
  BUILDING_SPECS,
  CELL_SIZE,
  CRUDE_GRADE_META,
  FLUID_META,
  SCENARIO_CATALOG,
  TECH_CATALOG,
} from './catalog';
import { generateContractOffer, stepMarket } from './market';
import {
  computePipeMetrics,
  getBuildingPortInfo,
  resolveConnectionFluid,
  routePipePath,
} from './pipeRouter';
import {
  AchievementId,
  BuildingInstance,
  BuildingKind,
  BuildingSpecId,
  CampaignGrade,
  CduMode,
  CrudeBlend,
  FccMode,
  FluidType,
  MilestoneTask,
  PipeEdge,
  PipePoint,
  ScenarioId,
  SellableFluid,
  SimulationState,
  SplitMode,
  TechId,
  ValveMode,
  VehicleType,
  WellThrottle,
  WorldPopup,
} from './types';
import {
  canPlaceBuilding,
  findMatchingReservoir,
  getRotatedSize,
  gridToWorldX,
  gridToWorldZ,
} from './worldGen';

export function createMilestonesForScenario(scenarioId: ScenarioId): MilestoneTask[] {
  if (scenarioId === 'permian_shale') {
    return [
      {
        id: 'm1_survey',
        stage: 1,
        labelZh: '使用声呐勘探探明至少 3 处页岩/常规油藏',
        labelEn: 'Discover at least 3 shale/conventional reservoirs',
        current: 1,
        target: 3,
        rewardCash: 2500,
        rewardEp: 15,
        completed: false,
      },
      {
        id: 'm1_frack',
        stage: 1,
        labelZh: '投产 2 座水力压裂水平井并连通分馏塔',
        labelEn: 'Operate 2 Hydraulic Fracking Rigs feeding a Distiller',
        current: 0,
        target: 2,
        rewardCash: 3500,
        rewardEp: 20,
        completed: false,
      },
      {
        id: 'm2_contracts',
        stage: 2,
        labelZh: '成功履约交付 2 份商业供油合同',
        labelEn: 'Complete 2 commercial fuel supply contracts',
        current: 0,
        target: 2,
        rewardCash: 4500,
        rewardEp: 25,
        completed: false,
      },
      {
        id: 'm3_premium',
        stage: 3,
        labelZh: '累计售出 300 桶精制高标汽油',
        labelEn: 'Sell 300 bbl Ultra-Low Sulfur Gasoline',
        current: 0,
        target: 300,
        rewardCash: 6000,
        rewardEp: 30,
        completed: false,
      },
      {
        id: 'm4_revenue',
        stage: 4,
        labelZh: '累计总营收突破 $140,000',
        labelEn: 'Reach $140,000 cumulative revenue',
        current: 0,
        target: 140000,
        rewardCash: 10000,
        rewardEp: 40,
        completed: false,
      },
    ];
  }

  if (scenarioId === 'heavy_harbor') {
    return [
      {
        id: 'm1_cracker',
        stage: 1,
        labelZh: '建成催化裂化 (FCC) 与加氢脱硫 (HDS) 核心炼化线',
        labelEn: 'Build both a Cat Cracker (FCC) and Desulfurizer (HDS)',
        current: 0,
        target: 2,
        rewardCash: 3500,
        rewardEp: 20,
        completed: false,
      },
      {
        id: 'm2_eco',
        stage: 2,
        labelZh: '在产能 > 6 bbl/s 下维持环保评级达到 86+',
        labelEn: 'Achieve Eco Score >= 86 while refining > 6 bbl/s',
        current: 0,
        target: 86,
        rewardCash: 5000,
        rewardEp: 25,
        completed: false,
      },
      {
        id: 'm3_contracts',
        stage: 3,
        labelZh: '成功履约交付 3 份商业供油合同',
        labelEn: 'Complete 3 commercial supply contracts',
        current: 0,
        target: 3,
        rewardCash: 6500,
        rewardEp: 30,
        completed: false,
      },
      {
        id: 'm4_offshore',
        stage: 4,
        labelZh: '建成海上平台并通过外贸码头出口 250 桶成品油',
        labelEn: 'Build an Offshore Rig and export 250 bbl via Export Port',
        current: 0,
        target: 250,
        rewardCash: 12000,
        rewardEp: 45,
        completed: false,
      },
    ];
  }

  if (scenarioId === 'north_sea_crisis') {
    return [
      {
        id: 'm1_offshore',
        stage: 1,
        labelZh: '架设海上平台并用加压泵站将原油送入分馏塔',
        labelEn: 'Connect Offshore Rig through a Booster Pump to a Distiller',
        current: 0,
        target: 1,
        rewardCash: 4500,
        rewardEp: 22,
        completed: false,
      },
      {
        id: 'm2_export',
        stage: 2,
        labelZh: '建成港口外贸油轮码头并出口 300 桶成品油',
        labelEn: 'Build a Marine Export Terminal and export 300 bbl',
        current: 0,
        target: 300,
        rewardCash: 6500,
        rewardEp: 30,
        completed: false,
      },
      {
        id: 'm3_contracts',
        stage: 3,
        labelZh: '能源危机中履约交付 3 份商业供油合同',
        labelEn: 'Complete 3 fuel supply contracts during the crisis',
        current: 0,
        target: 3,
        rewardCash: 8000,
        rewardEp: 35,
        completed: false,
      },
      {
        id: 'm4_revenue',
        stage: 4,
        labelZh: '累计总营收突破 $220,000',
        labelEn: 'Reach $220,000 cumulative revenue',
        current: 0,
        target: 220000,
        rewardCash: 15000,
        rewardEp: 50,
        completed: false,
      },
    ];
  }

  // Default: Texas Pioneer Basin (4-stage progressive campaign)
  return [
    // Stage 1
    {
      id: 'm1_survey',
      stage: 1,
      labelZh: '使用地震波勘探发现至少 2 处油藏',
      labelEn: 'Discover at least 2 reservoirs with Seismic Survey',
      current: 1,
      target: 2,
      rewardCash: 1400,
      rewardEp: 10,
      completed: false,
    },
    {
      id: 'm1_distill',
      stage: 1,
      labelZh: '建成常压分馏塔并用「智能连管 (P)」接入原油',
      labelEn: 'Build Distiller & pipe crude oil from Pumpjack (P)',
      current: 0,
      target: 1,
      rewardCash: 1600,
      rewardEp: 10,
      completed: false,
    },
    {
      id: 'm1_loader',
      stage: 1,
      labelZh: '建成装车台并将分馏塔的汽油/柴油管线接入装车台',
      labelEn: 'Build Loading Bay & pipe Gasoline/Diesel from Distiller',
      current: 0,
      target: 1,
      rewardCash: 1600,
      rewardEp: 10,
      completed: false,
    },
    {
      id: 'm1_sell',
      stage: 1,
      labelZh: '向城镇加油站顾客累计售出 75 桶燃油',
      labelEn: 'Sell 75 bbl to Retail Gas Station motorists',
      current: 0,
      target: 75,
      rewardCash: 2800,
      rewardEp: 18,
      completed: false,
    },
    // Stage 2
    {
      id: 'm2_cracker',
      stage: 2,
      labelZh: '建成催化裂化装置 (FCC) 消除重油火炬碳税',
      labelEn: 'Build a Catalytic Cracker (FCC) to convert heavy oil',
      current: 0,
      target: 1,
      rewardCash: 3200,
      rewardEp: 18,
      completed: false,
    },
    {
      id: 'm2_premium',
      stage: 2,
      labelZh: '通过脱硫调和单元售出 110 桶精制高标汽油',
      labelEn: 'Sell 110 bbl Ultra-Low Sulfur Gasoline via Desulfurizer',
      current: 0,
      target: 110,
      rewardCash: 4200,
      rewardEp: 24,
      completed: false,
    },
    {
      id: 'm2_contract',
      stage: 2,
      labelZh: '在左侧合同中心签单并履约完成 1 份商业合同',
      labelEn: 'Accept and complete 1 commercial supply contract',
      current: 0,
      target: 1,
      rewardCash: 3000,
      rewardEp: 20,
      completed: false,
    },
    // Stage 3
    {
      id: 'm3_frack',
      stage: 3,
      labelZh: '钻探深层页岩轻油带并投产水力压裂水平井',
      labelEn: 'Discover deep shale and build a Hydraulic Fracking Rig',
      current: 0,
      target: 1,
      rewardCash: 4800,
      rewardEp: 24,
      completed: false,
    },
    {
      id: 'm3_rate',
      stage: 3,
      labelZh: '单秒原油总抽采速率突破 24 bbl/s',
      labelEn: 'Reach 24 bbl/s total crude extraction rate',
      current: 0,
      target: 24,
      rewardCash: 5500,
      rewardEp: 28,
      completed: false,
    },
    // Stage 4
    {
      id: 'm4_offshore',
      stage: 4,
      labelZh: '建成海上钻井平台并接入炼化管网',
      labelEn: 'Build an Offshore Drilling Platform and pipe crude ashore',
      current: 0,
      target: 1,
      rewardCash: 7500,
      rewardEp: 32,
      completed: false,
    },
    {
      id: 'm4_revenue',
      stage: 4,
      labelZh: '累计燃油总营收突破 $160,000',
      labelEn: 'Achieve $160,000 cumulative fuel sales revenue',
      current: 0,
      target: 160000,
      rewardCash: 12000,
      rewardEp: 45,
      completed: false,
    },
  ];
}

export function createInitialMilestones(): MilestoneTask[] {
  return createMilestonesForScenario('texas_pioneer');
}

export function createEmptyLedger() {
  return {
    retailRevPerSec: 0,
    contractRevPerSec: 0,
    exportRevPerSec: 0,
    byproductRevPerSec: 0,
    extractionOpexPerSec: 0,
    refiningOpexPerSec: 0,
    logisticsOpexPerSec: 0,
    carbonTaxPerSec: 0,
    loanInterestPerSec: 0,
  };
}

function getBufferAmount(b: BuildingInstance, fluid: FluidType): number {
  return b.buffers[fluid] ?? 0;
}

function addBufferAmount(b: BuildingInstance, fluid: FluidType, amount: number, cap: number): number {
  const cur = b.buffers[fluid] ?? 0;
  const accepted = Math.max(0, Math.min(amount, cap - cur));
  if (accepted > 0) {
    b.buffers[fluid] = cur + accepted;
  }
  return accepted;
}

function takeBufferAmount(b: BuildingInstance, fluid: FluidType, amount: number): number {
  const cur = b.buffers[fluid] ?? 0;
  const taken = Math.max(0, Math.min(amount, cur));
  if (taken > 0) {
    b.buffers[fluid] = cur - taken;
    if ((b.buffers[fluid] ?? 0) < 1e-5) {
      b.buffers[fluid] = 0;
    }
  }
  return taken;
}

function getTotalStored(b: BuildingInstance): number {
  let total = 0;
  for (const v of Object.values(b.buffers)) {
    if (typeof v === 'number') total += v;
  }
  return total;
}

function getSellablePrice(state: SimulationState, fluid: FluidType): number {
  switch (fluid) {
    case 'gasoline':
      return state.prices.gasoline;
    case 'premium_gasoline':
      return state.prices.premium_gasoline;
    case 'diesel':
      return state.prices.diesel;
    case 'lpg':
      return state.prices.lpg;
    default:
      return 0;
  }
}

export function getBuildingCenterWorld(b: BuildingInstance): { wx: number; wz: number } {
  const size = getRotatedSize(b.kind, b.rotation);
  return {
    wx: gridToWorldX(b.gx) + ((size.w - 1) * CELL_SIZE) / 2,
    wz: gridToWorldZ(b.gz) + ((size.d - 1) * CELL_SIZE) / 2,
  };
}

export function pushWorldPopup(
  state: SimulationState,
  wx: number,
  wy: number,
  wz: number,
  text: string,
  tone: WorldPopup['tone'],
  ttl = 2.1
): void {
  if (state.worldPopups.length >= 24) {
    state.worldPopups.shift();
  }
  state.worldPopups.push({
    id: `pop_${state.nextEntityId++}`,
    wx,
    wy,
    wz,
    text,
    tone,
    age: 0,
    ttl,
  });
}

export function getBuildingModifiers(
  b: BuildingInstance,
  state: SimulationState
): { rateMult: number; capMult: number; upkeepMult: number } {
  let rateMult = 1.0;
  let capMult = 1.0;
  let upkeepMult = 1.0;

  if (b.level >= 2) {
    const spec = b.specId ? BUILDING_SPECS[b.specId] : undefined;
    if (spec) {
      rateMult = spec.rateMult;
      capMult = spec.capMult;
      upkeepMult = spec.upkeepMult;
    } else {
      rateMult = 1.5;
      capMult = 1.5;
      upkeepMult = 1.3;
    }
  }

  if (
    (b.kind === 'distillation_tower' || b.kind === 'cat_cracker') &&
    state.unlockedTechs.includes('catalyst_chemistry')
  ) {
    rateMult *= 1.18;
    upkeepMult *= 0.85;
  }

  return { rateMult, capMult, upkeepMult };
}

export function computeCduYields(b: BuildingInstance): {
  lpg: number;
  gasoline: number;
  diesel: number;
  heavy_oil: number;
} {
  const blend = b.crudeBlend ?? { light: 0, medium: 1, heavy: 0 };
  const sumB = blend.light + blend.medium + blend.heavy;
  const wL = sumB > 0.001 ? blend.light / sumB : 0;
  const wM = sumB > 0.001 ? blend.medium / sumB : 1;
  const wH = sumB > 0.001 ? blend.heavy / sumB : 0;

  let lpg =
    CRUDE_GRADE_META.light.yields.lpg * wL +
    CRUDE_GRADE_META.medium.yields.lpg * wM +
    CRUDE_GRADE_META.heavy.yields.lpg * wH;
  let gasoline =
    CRUDE_GRADE_META.light.yields.gasoline * wL +
    CRUDE_GRADE_META.medium.yields.gasoline * wM +
    CRUDE_GRADE_META.heavy.yields.gasoline * wH;
  let diesel =
    CRUDE_GRADE_META.light.yields.diesel * wL +
    CRUDE_GRADE_META.medium.yields.diesel * wM +
    CRUDE_GRADE_META.heavy.yields.diesel * wH;
  let heavy_oil =
    CRUDE_GRADE_META.light.yields.heavy_oil * wL +
    CRUDE_GRADE_META.medium.yields.heavy_oil * wM +
    CRUDE_GRADE_META.heavy.yields.heavy_oil * wH;

  if (b.cduMode === 'light') {
    gasoline += 0.08;
    lpg += 0.04;
    heavy_oil -= 0.07;
    diesel -= 0.05;
  } else if (b.cduMode === 'heavy') {
    diesel += 0.09;
    gasoline -= 0.06;
    lpg -= 0.03;
  }

  if (b.level >= 2 && b.specId === 'cdu_precision_trays') {
    gasoline += 0.08;
    heavy_oil -= 0.08;
  }

  lpg = Math.max(0.03, lpg);
  gasoline = Math.max(0.06, gasoline);
  diesel = Math.max(0.06, diesel);
  heavy_oil = Math.max(0.03, heavy_oil);

  const total = lpg + gasoline + diesel + heavy_oil;
  return {
    lpg: lpg / total,
    gasoline: gasoline / total,
    diesel: diesel / total,
    heavy_oil: heavy_oil / total,
  };
}

export function computeFccYields(b: BuildingInstance): {
  gasoline: number;
  diesel: number;
  lpg: number;
} {
  let gasoline = b.fccMode === 'diesel' ? 0.45 : 0.7;
  let diesel = b.fccMode === 'diesel' ? 0.45 : 0.2;
  let lpg = 0.1;

  if (b.level >= 2 && b.specId === 'fcc_zeolite_gas') {
    gasoline += 0.1;
    diesel = Math.max(0.08, diesel - 0.08);
    lpg = Math.max(0.05, lpg - 0.02);
  }

  const total = gasoline + diesel + lpg;
  return {
    gasoline: gasoline / total,
    diesel: diesel / total,
    lpg: lpg / total,
  };
}

function blendCrudeProperties(
  target: BuildingInstance,
  existingCrude: number,
  addedCrude: number,
  srcBlend: CrudeBlend,
  srcSulfur: number
): void {
  if (addedCrude <= 0.0001) return;
  const total = existingCrude + addedCrude;
  const curBlend = target.crudeBlend ?? { light: 0, medium: 1, heavy: 0 };
  const curSulfur = target.sulfurLevel ?? 0.45;
  target.crudeBlend = {
    light: (curBlend.light * existingCrude + srcBlend.light * addedCrude) / total,
    medium: (curBlend.medium * existingCrude + srcBlend.medium * addedCrude) / total,
    heavy: (curBlend.heavy * existingCrude + srcBlend.heavy * addedCrude) / total,
  };
  target.sulfurLevel = (curSulfur * existingCrude + srcSulfur * addedCrude) / total;
}

function blendGasolineSulfur(
  target: BuildingInstance,
  existingGas: number,
  addedGas: number,
  srcSulfur: number
): void {
  if (addedGas <= 0.0001) return;
  const total = existingGas + addedGas;
  const curSulfur = target.sulfurLevel ?? 0.35;
  target.sulfurLevel = (curSulfur * existingGas + srcSulfur * addedGas) / total;
}

export function isStorageValveAllowingOutflow(b: BuildingInstance, state: SimulationState): boolean {
  if (b.kind !== 'storage_tank') return true;
  const mode = b.valveMode ?? 'open';
  if (mode === 'open') return true;
  if (mode === 'hold') return false;

  const mods = getBuildingModifiers(b, state);
  const cap = BUILDING_CATALOG.storage_tank.tankCapacity * mods.capMult;
  const stored = getTotalStored(b);

  if (mode === 'overflow') {
    return stored >= cap * 0.72;
  }

  if (mode === 'price_trigger') {
    const fluid = b.assignedFluid;
    if (!fluid || fluid === 'crude' || fluid === 'heavy_oil') return true;
    const base = FLUID_META[fluid].basePrice;
    const threshold = b.priceTriggerThreshold ?? 1.15;
    return getSellablePrice(state, fluid) >= base * threshold;
  }

  return true;
}

function bearingToCompass(dx: number, dz: number): { zh: string; en: string } {
  // Grid: +X = East, -X = West, +Z = South, -Z = North
  const angle = Math.atan2(dz, dx); // radians, 0 = E, PI/2 = S, -PI/2 = N
  const octant = Math.round((angle / (Math.PI / 4) + 8) % 8);
  const zh = ['正东 →', '东南 ↘', '正南 ↓', '西南 ↙', '正西 ←', '西北 ↖', '正北 ↑', '东北 ↗'][octant];
  const en = ['East →', 'SE ↘', 'South ↓', 'SW ↙', 'West ←', 'NW ↖', 'North ↑', 'NE ↗'][octant];
  return { zh, en };
}

export function performSeismicSurvey(
  state: SimulationState,
  gx: number,
  gz: number
): {
  cost: number;
  discoveredIds: string[];
  echoHintZh?: string;
  echoHintEn?: string;
} {
  const has3d = state.unlockedTechs.includes('seismic_3d');
  const surveyCost = has3d ? 220 : 350;
  const radius = has3d ? 8.4 : 6.2;

  if (!state.infiniteCash && state.cash < surveyCost) {
    return { cost: 0, discoveredIds: [] };
  }
  if (!state.infiniteCash) {
    state.cash -= surveyCost;
    state.stats.totalExpenses += surveyCost;
  }

  const discoveredIds: string[] = [];
  for (const res of state.reservoirs) {
    const dist = Math.hypot(res.gx - gx, res.gz - gz);
    if (dist <= radius && !res.discovered) {
      res.discovered = true;
      discoveredIds.push(res.id);
    }
  }

  let echoHintZh: string | undefined;
  let echoHintEn: string | undefined;
  let nearestBearingRad: number | undefined;

  if (discoveredIds.length === 0) {
    let bestDist = Infinity;
    let bestRes: SimulationState['reservoirs'][number] | null = null;
    for (const res of state.reservoirs) {
      if (res.discovered) continue;
      const dist = Math.hypot(res.gx - gx, res.gz - gz);
      if (dist < bestDist) {
        bestDist = dist;
        bestRes = res;
      }
    }
    if (bestRes && bestDist <= (has3d ? 18 : 14)) {
      const dx = bestRes.gx - gx;
      const dz = bestRes.gz - gz;
      nearestBearingRad = Math.atan2(dz, dx);
      const dir = bearingToCompass(dx, dz);
      const distRound = Math.max(1, Math.round(bestDist));
      const kindZh =
        bestRes.kind === 'shale'
          ? '深层页岩'
          : bestRes.kind === 'offshore'
            ? '近海重油'
            : '常规油层';
      const kindEn =
        bestRes.kind === 'shale'
          ? 'deep shale'
          : bestRes.kind === 'offshore'
            ? 'offshore heavy'
            : 'conventional oil';
      echoHintZh = `${dir.zh} ~${distRound}格 · ${kindZh}回波`;
      echoHintEn = `${dir.en} ~${distRound} cells · ${kindEn} echo`;
      pushWorldPopup(
        state,
        gridToWorldX(gx),
        1.4,
        gridToWorldZ(gz),
        echoHintZh,
        'ep',
        2.8
      );
    }
  } else {
    pushWorldPopup(
      state,
      gridToWorldX(gx),
      1.6,
      gridToWorldZ(gz),
      `+${discoveredIds.length} 油藏探明!`,
      'contract',
      2.5
    );
  }

  const id = `ping_${state.nextEntityId++}`;
  state.seismicPings.push({
    id,
    gx,
    gz,
    age: 0,
    foundCount: discoveredIds.length,
    echoHintZh,
    echoHintEn,
    nearestBearingRad,
  });
  return { cost: surveyCost, discoveredIds, echoHintZh, echoHintEn };
}

export function placeBuilding(
  state: SimulationState,
  kind: BuildingKind,
  gx: number,
  gz: number,
  rotation: 0 | 1 | 2 | 3
): { ok: boolean; building?: BuildingInstance; reasonKey?: string } {
  const entry = BUILDING_CATALOG[kind];
  if (state.mode === 'career' && entry.unlockStage > state.stageUnlockedMax) {
    return { ok: false, reasonKey: 'locked_stage' };
  }
  if (!state.infiniteCash && state.cash < entry.cost) {
    return { ok: false, reasonKey: 'insufficient_funds' };
  }

  const check = canPlaceBuilding(kind, gx, gz, rotation, state.buildings, state.zones, state.reservoirs);
  if (!check.ok) {
    return { ok: false, reasonKey: check.reasonKey };
  }

  if (!state.infiniteCash) {
    state.cash -= entry.cost;
    state.stats.totalExpenses += entry.cost;
  }

  const building: BuildingInstance = {
    id: `bld_${state.nextEntityId++}`,
    kind,
    gx,
    gz,
    rotation,
    level: 1,
    buffers: {},
    reservoirId: check.reservoirId,
    cduMode: kind === 'distillation_tower' ? 'balanced' : undefined,
    fccMode: kind === 'cat_cracker' ? 'gasoline' : undefined,
    valveMode: kind === 'storage_tank' ? 'open' : undefined,
    priceTriggerThreshold: kind === 'storage_tank' ? 1.15 : undefined,
    splitMode: kind === 'storage_tank' ? 'even' : undefined,
    throttle:
      kind === 'pumpjack' || kind === 'fracking_rig' || kind === 'offshore_rig'
        ? 'normal'
        : undefined,
    overpressureTimer: 0,
    exportShipProgress: 0,
    efficiency: 0,
    processingRate: 0,
    lastInputRate: 0,
    lastOutputRate: 0,
    totalProcessed: 0,
  };
  state.buildings.push(building);
  return { ok: true, building };
}

export function upgradeBuilding(
  state: SimulationState,
  buildingId: string,
  specId?: BuildingSpecId
): boolean {
  const b = state.buildings.find((x) => x.id === buildingId);
  if (!b || b.level >= 2) return false;
  const entry = BUILDING_CATALOG[b.kind];
  if (!state.infiniteCash && state.cash < entry.upgradeCost) return false;

  // Pick chosen spec or default first valid spec for this kind
  let chosenSpec = specId;
  if (chosenSpec && !BUILDING_SPECS[chosenSpec]?.forKinds.includes(b.kind)) {
    chosenSpec = undefined;
  }
  if (!chosenSpec) {
    chosenSpec = Object.values(BUILDING_SPECS).find((s) => s.forKinds.includes(b.kind))?.id;
  }

  if (!state.infiniteCash) {
    state.cash -= entry.upgradeCost;
    state.stats.totalExpenses += entry.upgradeCost;
  }
  b.level = 2;
  b.specId = chosenSpec;

  if (b.kind === 'booster_pump') {
    recalculateAllPipeMetrics(state);
  }
  return true;
}

export function setBuildingControl(
  state: SimulationState,
  buildingId: string,
  patch: {
    cduMode?: CduMode;
    fccMode?: FccMode;
    valveMode?: ValveMode;
    priceTriggerThreshold?: number;
    splitMode?: SplitMode;
    throttle?: WellThrottle;
  }
): boolean {
  const b = state.buildings.find((x) => x.id === buildingId);
  if (!b) return false;

  if (patch.cduMode && b.kind === 'distillation_tower') b.cduMode = patch.cduMode;
  if (patch.fccMode && b.kind === 'cat_cracker') b.fccMode = patch.fccMode;
  if (patch.valveMode && b.kind === 'storage_tank') {
    const canPriceTrigger =
      (b.level >= 2 && b.specId === 'tank_smart_valve') ||
      state.unlockedTechs.includes('automated_trading');
    if (patch.valveMode === 'price_trigger' && !canPriceTrigger) {
      return false;
    }
    // Track intentional arbitrage release when player opens a held tank during a market price surge!
    if (
      b.valveMode === 'hold' &&
      patch.valveMode === 'open' &&
      b.assignedFluid &&
      b.assignedFluid !== 'crude' &&
      b.assignedFluid !== 'heavy_oil' &&
      getBufferAmount(b, b.assignedFluid) >= 35
    ) {
      const price = getSellablePrice(state, b.assignedFluid);
      const base = FLUID_META[b.assignedFluid].basePrice;
      if (price >= base * 1.12) {
        state.stats.arbitrageProfitCount += 1;
      }
    }
    b.valveMode = patch.valveMode;
  }
  if (typeof patch.priceTriggerThreshold === 'number' && b.kind === 'storage_tank') {
    b.priceTriggerThreshold = Math.max(1.05, Math.min(1.4, patch.priceTriggerThreshold));
  }
  if (patch.splitMode && b.kind === 'storage_tank') b.splitMode = patch.splitMode;
  if (
    patch.throttle &&
    (b.kind === 'pumpjack' || b.kind === 'fracking_rig' || b.kind === 'offshore_rig')
  ) {
    b.throttle = patch.throttle;
  }
  return true;
}

/** Empties buffers & unlocks assignedFluid on storage tanks / boosters so mis-piped units never deadlock */
export function purgeBuilding(state: SimulationState, buildingId: string): boolean {
  const b = state.buildings.find((x) => x.id === buildingId);
  if (!b) return false;
  b.buffers = {};
  b.crudeBlend = undefined;
  b.sulfurLevel = undefined;
  b.overpressureTimer = 0;

  // Clear assignedFluid only if single-fluid lock building has no remaining connected pipes
  const hasConnectedPipe = state.pipes.some(
    (p) => p.fromBuildingId === b.id || p.toBuildingId === b.id
  );
  if (!hasConnectedPipe) {
    b.assignedFluid = undefined;
  }
  return true;
}

export function demolishBuilding(state: SimulationState, buildingId: string): number {
  const idx = state.buildings.findIndex((b) => b.id === buildingId);
  if (idx === -1) return 0;
  const b = state.buildings[idx];
  const entry = BUILDING_CATALOG[b.kind];
  if (!entry.deletable) return 0;

  const removedPipes = state.pipes.filter(
    (p) => p.fromBuildingId === buildingId || p.toBuildingId === buildingId
  );
  const pipeRefund = removedPipes.reduce((acc, p) => acc + Math.round((p.buildCost || 0) * 0.8), 0);
  const refund =
    Math.round(entry.cost * 0.8 + (b.level === 2 ? entry.upgradeCost * 0.8 : 0)) + pipeRefund;

  if (!state.infiniteCash) {
    state.cash += refund;
  }
  state.buildings.splice(idx, 1);
  state.pipes = state.pipes.filter((p) => p.fromBuildingId !== buildingId && p.toBuildingId !== buildingId);
  state.trucks = state.trucks.filter((t) => t.fromBuildingId !== buildingId);

  // Release assignedFluid on neighboring single-fluid tanks/boosters if they now have zero pipes & empty buffers
  for (const nb of state.buildings) {
    if (BUILDING_CATALOG[nb.kind].singleFluidLock && nb.assignedFluid) {
      const stillLinked = state.pipes.some(
        (p) => p.fromBuildingId === nb.id || p.toBuildingId === nb.id
      );
      if (!stillLinked && getTotalStored(nb) < 0.5) {
        nb.assignedFluid = undefined;
      }
    }
  }
  return refund;
}

export function recalculateAllPipeMetrics(state: SimulationState): void {
  const bMap = new Map(state.buildings.map((b) => [b.id, b]));
  for (const pipe of state.pipes) {
    const fromB = bMap.get(pipe.fromBuildingId);
    const toB = bMap.get(pipe.toBuildingId);
    if (!fromB || !toB) continue;
    const m = computePipeMetrics(pipe.path, pipe.fluid, fromB, toB, state.unlockedTechs);
    pipe.lengthCells = m.lengthCells;
    pipe.hasBridge = m.hasBridge;
    pipe.pressureEfficiency = m.pressureEfficiency;
    pipe.capacity = m.capacity;
    pipe.effectiveCapacity = m.effectiveCapacity;
  }
}

export function connectPipe(
  state: SimulationState,
  fromBuildingId: string,
  fromPortId: string,
  toBuildingId: string,
  toPortId: string,
  precomputedPath?: PipePoint[],
  freeBuild = false
): { ok: boolean; pipe?: PipeEdge; reasonKey?: string } {
  if (fromBuildingId === toBuildingId) return { ok: false, reasonKey: 'same_building' };

  const fromB = state.buildings.find((b) => b.id === fromBuildingId);
  const toB = state.buildings.find((b) => b.id === toBuildingId);
  if (!fromB || !toB) return { ok: false, reasonKey: 'missing_building' };

  const fromInfo = getBuildingPortInfo(fromB, fromPortId);
  const toInfo = getBuildingPortInfo(toB, toPortId);
  if (!fromInfo || !toInfo) return { ok: false, reasonKey: 'missing_port' };

  const duplicate = state.pipes.some(
    (p) =>
      p.fromBuildingId === fromBuildingId &&
      p.fromPortId === fromPortId &&
      p.toBuildingId === toBuildingId &&
      p.toPortId === toPortId
  );
  if (duplicate) return { ok: false, reasonKey: 'duplicate_pipe' };

  let fluid = resolveConnectionFluid(fromB, fromInfo.port, toB, toInfo.port);
  if (
    !fluid &&
    !fromInfo.port.produces &&
    !fromB.assignedFluid &&
    fromInfo.port.direction === 'out' &&
    toInfo.port.direction === 'in'
  ) {
    if (toInfo.port.accepts.length === 1) {
      fluid = toInfo.port.accepts[0];
    }
  }
  if (!fluid) {
    return { ok: false, reasonKey: 'incompatible_fluid' };
  }

  const path =
    precomputedPath && precomputedPath.length >= 2
      ? precomputedPath
      : routePipePath(fromB, fromPortId, toB, toPortId, state.buildings, state.pipes);
  if (!path) return { ok: false, reasonKey: 'no_route' };

  const metrics = computePipeMetrics(path, fluid, fromB, toB, state.unlockedTechs);
  const actualCost = freeBuild ? 0 : metrics.buildCost;

  if (!state.infiniteCash && !freeBuild && state.cash < actualCost) {
    return { ok: false, reasonKey: 'insufficient_funds' };
  }
  if (!state.infiniteCash && actualCost > 0) {
    state.cash -= actualCost;
    state.stats.totalExpenses += actualCost;
  }

  // Only single-fluid lock facilities lock assignedFluid (loading_bay & export_terminal stay multi-fuel!)
  if (BUILDING_CATALOG[fromB.kind].singleFluidLock && !fromB.assignedFluid) {
    fromB.assignedFluid = fluid;
  }
  if (BUILDING_CATALOG[toB.kind].singleFluidLock && !toB.assignedFluid) {
    toB.assignedFluid = fluid;
  }

  const pipe: PipeEdge = {
    id: `pipe_${state.nextEntityId++}`,
    fromBuildingId,
    fromPortId,
    toBuildingId,
    toPortId,
    fluid,
    path,
    lengthCells: metrics.lengthCells,
    buildCost: actualCost,
    hasBridge: metrics.hasBridge,
    pressureEfficiency: metrics.pressureEfficiency,
    capacity: metrics.capacity,
    effectiveCapacity: metrics.effectiveCapacity,
    flowRate: 0,
    stalled: false,
  };
  state.pipes.push(pipe);
  return { ok: true, pipe };
}

export function removePipe(state: SimulationState, pipeId: string): boolean {
  const idx = state.pipes.findIndex((p) => p.id === pipeId);
  if (idx === -1) return false;
  const removed = state.pipes[idx];
  state.pipes.splice(idx, 1);

  if (!state.infiniteCash && removed.buildCost > 0) {
    state.cash += Math.round(removed.buildCost * 0.8);
  }

  // Fix irreversible lock bug: release assignedFluid on disconnected single-fluid buildings if empty
  for (const id of [removed.fromBuildingId, removed.toBuildingId]) {
    const b = state.buildings.find((x) => x.id === id);
    if (!b || !BUILDING_CATALOG[b.kind].singleFluidLock) continue;
    const stillConnected = state.pipes.some(
      (p) => p.fromBuildingId === b.id || p.toBuildingId === b.id
    );
    if (!stillConnected && getTotalStored(b) < 1) {
      b.assignedFluid = undefined;
      b.buffers = {};
    }
  }
  return true;
}

export function unlockTech(state: SimulationState, techId: TechId): boolean {
  if (state.unlockedTechs.includes(techId)) return false;
  const def = TECH_CATALOG[techId];
  if (!def) return false;
  if (def.prereq && !state.unlockedTechs.includes(def.prereq)) return false;
  if (state.ep < def.costEp) return false;

  state.ep -= def.costEp;
  state.unlockedTechs.push(techId);
  recalculateAllPipeMetrics(state);
  return true;
}

export function acceptContract(state: SimulationState, offerId: string): boolean {
  if (state.activeContracts.length >= 2) return false;
  const idx = state.contractOffers.findIndex((o) => o.id === offerId);
  if (idx === -1) return false;
  const offer = state.contractOffers[idx];
  if (offer.minEcoScore && state.ecoScore < offer.minEcoScore) return false;

  state.contractOffers.splice(idx, 1);
  state.activeContracts.push({
    id: offer.id,
    titleZh: offer.titleZh,
    titleEn: offer.titleEn,
    clientZh: offer.clientZh,
    clientEn: offer.clientEn,
    fluid: offer.fluid,
    targetBbl: offer.targetBbl,
    durationSec: offer.durationSec,
    rewardCash: offer.rewardCash,
    rewardEp: offer.rewardEp,
    rewardRep: offer.rewardRep,
    penaltyCash: offer.penaltyCash,
    tier: offer.tier,
    minEcoScore: offer.minEcoScore,
    deliveredBbl: 0,
    remainingSec: offer.durationSec,
  });
  return true;
}

export function cancelContract(state: SimulationState, contractId: string): boolean {
  const idx = state.activeContracts.findIndex((c) => c.id === contractId);
  if (idx === -1) return false;
  const c = state.activeContracts[idx];
  state.activeContracts.splice(idx, 1);
  const fee = Math.round(c.penaltyCash * 0.5);
  if (!state.infiniteCash) {
    state.cash -= fee;
    state.stats.totalExpenses += fee;
  }
  state.reputation = Math.max(0, state.reputation - 5);
  state.failedContractsCount += 1;
  return true;
}

export function takeLoan(state: SimulationState, amount = 10000): boolean {
  if (state.loanBalance >= 50000) return false;
  state.loanBalance += amount;
  if (!state.infiniteCash) {
    state.cash += amount;
  }
  return true;
}

export function repayLoan(state: SimulationState, amount = 10000): boolean {
  if (state.loanBalance <= 0) return false;
  const pay = Math.min(amount, state.loanBalance);
  if (!state.infiniteCash && state.cash < pay) return false;
  if (!state.infiniteCash) {
    state.cash -= pay;
  }
  state.loanBalance -= pay;
  return true;
}

function creditDeliveredToContracts(
  state: SimulationState,
  fluid: SellableFluid,
  amount: number,
  popupPos: { wx: number; wz: number }
): number {
  let contractCashEarned = 0;
  let remainingToCredit = amount;

  for (let i = state.activeContracts.length - 1; i >= 0 && remainingToCredit > 0; i--) {
    const c = state.activeContracts[i];
    if (c.fluid !== fluid) continue;
    const needed = Math.max(0, c.targetBbl - c.deliveredBbl);
    const apply = Math.min(needed, remainingToCredit);
    c.deliveredBbl += apply;
    remainingToCredit -= apply;

    if (c.deliveredBbl >= c.targetBbl - 0.01) {
      const greenMult = state.ecoScore >= 85 ? 1.08 : 1.0;
      const payout = Math.round(c.rewardCash * greenMult);
      contractCashEarned += payout;
      state.ep += c.rewardEp;
      state.reputation = Math.min(100, state.reputation + c.rewardRep);
      state.completedContractsCount += 1;
      state.activeContracts.splice(i, 1);
      state.pendingSounds.push('contract');
      pushWorldPopup(
        state,
        popupPos.wx,
        4.4,
        popupPos.wz,
        `+$${payout.toLocaleString()} ★ +${c.rewardEp}EP`,
        'contract',
        3.2
      );
    }
  }
  return contractCashEarned;
}

export function stepSimulation(state: SimulationState, dt: number): void {
  const scenario = SCENARIO_CATALOG[state.scenarioId] ?? SCENARIO_CATALOG.texas_pioneer;
  state.timeSec += dt;
  stepMarket(state, dt);

  // Advance seismic pings & floating popups
  for (const ping of state.seismicPings) {
    ping.age += dt;
  }
  state.seismicPings = state.seismicPings.filter((p) => p.age < 3.5);

  for (const pop of state.worldPopups) {
    pop.age += dt;
  }
  state.worldPopups = state.worldPopups.filter((p) => p.age < p.ttl);

  const buildingMap = new Map<string, BuildingInstance>();
  for (const b of state.buildings) {
    buildingMap.set(b.id, b);
    b.processingRate = 0;
    b.lastInputRate = 0;
    b.lastOutputRate = 0;
    b.alertKey = undefined;
  }

  let totalCrudeRate = 0;
  let totalRefinedRate = 0;

  let stepRetailRev = 0;
  let stepContractRev = 0;
  let stepExportRev = 0;
  let stepByproductRev = 0;
  let stepExtractionOpex = 0;
  let stepRefiningOpex = 0;
  let stepLogisticsOpex = 0;
  let stepCarbonTax = 0;
  let stepLoanInterest = 0;
  let stepFlared = 0;

  // 0. Loan Interest & Contract Timers
  if (state.loanBalance > 0) {
    // 1.2% per 60 seconds = 0.0002/sec
    stepLoanInterest = state.loanBalance * 0.0002 * dt;
  }

  // Active contract countdowns
  for (let i = state.activeContracts.length - 1; i >= 0; i--) {
    const c = state.activeContracts[i];
    c.remainingSec -= dt;
    if (c.remainingSec <= 0) {
      state.activeContracts.splice(i, 1);
      stepLogisticsOpex += c.penaltyCash;
      state.reputation = Math.max(0, state.reputation - 10);
      state.failedContractsCount += 1;
      state.pendingSounds.push('warn');
      pushWorldPopup(state, 16, 4.2, 0, `-$${c.penaltyCash.toLocaleString()} 违约`, 'warn', 3.0);
    }
  }

  // Contract offer pool refresh
  for (let i = state.contractOffers.length - 1; i >= 0; i--) {
    state.contractOffers[i].expiresInSec -= dt;
    if (state.contractOffers[i].expiresInSec <= 0) {
      state.contractOffers.splice(i, 1);
    }
  }
  state.contractRefreshTimer += dt;
  if (state.contractOffers.length < 3 && state.contractRefreshTimer >= 4) {
    state.contractRefreshTimer = 0;
    state.contractOffers.push(generateContractOffer(state, state.contractOffers.length + 1));
  }

  const hasEnhancedRecovery = state.unlockedTechs.includes('enhanced_recovery');
  const hasCleanScrubbers = state.unlockedTechs.includes('clean_flare_scrubbers');
  const hasSulfurTech = state.unlockedTechs.includes('sulfur_monetization');
  const hasDoubleTanker = state.unlockedTechs.includes('double_tanker_fleet');
  const hasTradingTech = state.unlockedTechs.includes('automated_trading');

  // 1. Upkeep & Extraction
  for (const b of state.buildings) {
    const entry = BUILDING_CATALOG[b.kind];
    const mods = getBuildingModifiers(b, state);

    let modeUpkeepMult = 1.0;
    if (b.kind === 'distillation_tower') {
      if (b.cduMode === 'light') modeUpkeepMult = 1.25;
      else if (b.cduMode === 'heavy') modeUpkeepMult = 0.85;
    } else if (b.kind === 'pumpjack' || b.kind === 'fracking_rig' || b.kind === 'offshore_rig') {
      if (b.throttle === 'eco') modeUpkeepMult = 0.75;
      else if (b.throttle === 'overdrive') modeUpkeepMult = 1.45;
    }

    const upkeep = entry.upkeepPerSec * mods.upkeepMult * modeUpkeepMult * dt;
    if (entry.category === 'extraction') stepExtractionOpex += upkeep;
    else if (entry.category === 'refining') stepRefiningOpex += upkeep;
    else stepLogisticsOpex += upkeep;

    if (b.kind === 'pumpjack' || b.kind === 'fracking_rig' || b.kind === 'offshore_rig') {
      let res = state.reservoirs.find((r) => r.id === b.reservoirId);
      if (!res) {
        res = findMatchingReservoir(b.kind, b.gx, b.gz, b.rotation, state.reservoirs);
        if (res) b.reservoirId = res.id;
      }

      if (!res || res.remaining <= 0.01) {
        b.efficiency = 0;
        b.alertKey = 'reservoir_depleted';
        continue;
      }

      const throttleMult =
        b.throttle === 'eco' ? 0.7 : b.throttle === 'overdrive' ? 1.35 : 1.0;
      const throttleDecayPenalty =
        b.throttle === 'eco' ? 0.65 : b.throttle === 'overdrive' ? 1.65 : 1.0;

      const cap = entry.tankCapacity * mods.capMult;
      const curCrude = getBufferAmount(b, 'crude');
      const space = Math.max(0, cap - curCrude);
      const maxExtract = entry.baseRate * mods.rateMult * throttleMult * res.pressure * dt;
      const extracted = Math.min(maxExtract, res.remaining, space);

      if (extracted > 0.0001) {
        res.remaining -= extracted;

        // Pressure physics: shale decays steeply, offshore slowly; waterflood + EOR mitigate!
        const minPressure = hasEnhancedRecovery ? 0.42 : 0.26;
        const specDecayMult = b.level >= 2 && b.specId === 'well_waterflood' ? 0.45 : 1.0;
        const techDecayMult = hasEnhancedRecovery ? 0.65 : 1.0;
        const fracDrained = extracted / Math.max(1, res.capacity);
        const pressureDrop =
          fracDrained * 0.92 * res.decayRate * throttleDecayPenalty * specDecayMult * techDecayMult;
        res.pressure = Math.max(minPressure, res.pressure - pressureDrop);

        // Waterflood spec slowly stabilizes pressure back toward sustainable floor
        if (b.level >= 2 && b.specId === 'well_waterflood' && res.remaining > res.capacity * 0.12) {
          const targetP = Math.min(0.82, 0.36 + 0.52 * (res.remaining / res.capacity));
          if (res.pressure < targetP) {
            res.pressure = Math.min(targetP, res.pressure + 0.003 * dt);
          }
        }

        const resBlend: CrudeBlend = {
          light: res.grade === 'light' ? 1 : 0,
          medium: res.grade === 'medium' ? 1 : 0,
          heavy: res.grade === 'heavy' ? 1 : 0,
        };
        blendCrudeProperties(b, curCrude, extracted, resBlend, res.sulfur);
        addBufferAmount(b, 'crude', extracted, cap);

        b.totalProcessed += extracted;
        b.processingRate = extracted / dt;
        b.efficiency = Math.min(1, b.processingRate / (entry.baseRate * mods.rateMult));
        totalCrudeRate += b.processingRate;
        state.stats.totalCrudeExtracted += extracted;

        if (res.pressure < 0.4) {
          b.alertKey = 'low_pressure';
        }
      } else {
        b.efficiency = 0;
        b.alertKey = space < 0.5 ? 'output_full' : 'idle';
      }
    }
  }

  // 2. Refining & Processing
  for (const b of state.buildings) {
    const entry = BUILDING_CATALOG[b.kind];
    const mods = getBuildingModifiers(b, state);
    const cap = entry.tankCapacity * mods.capMult;

    if (b.kind === 'distillation_tower') {
      const crudeAvail = getBufferAmount(b, 'crude');
      const maxProcess = Math.min(crudeAvail, entry.baseRate * mods.rateMult * dt);
      if (maxProcess <= 0.001) {
        b.efficiency = 0;
        b.overpressureTimer = Math.max(0, (b.overpressureTimer ?? 0) - dt * 2);
        b.alertKey = 'no_crude_feed';
        continue;
      }

      const yields = computeCduYields(b);
      const lpgHead = Math.max(0, cap - getBufferAmount(b, 'lpg')) / yields.lpg;
      const gasHead = Math.max(0, cap - getBufferAmount(b, 'gasoline')) / yields.gasoline;
      const dslHead = Math.max(0, cap - getBufferAmount(b, 'diesel')) / yields.diesel;
      const hvyHead = Math.max(0, cap - getBufferAmount(b, 'heavy_oil')) / yields.heavy_oil;

      const minHead = Math.min(lpgHead, gasHead, dslHead, hvyHead);
      const processed = Math.min(maxProcess, minHead);

      if (processed > 0.001) {
        takeBufferAmount(b, 'crude', processed);
        const existingGas = getBufferAmount(b, 'gasoline');
        const gasAdded = processed * yields.gasoline;
        addBufferAmount(b, 'lpg', processed * yields.lpg, cap);
        addBufferAmount(b, 'gasoline', gasAdded, cap);
        addBufferAmount(b, 'diesel', processed * yields.diesel, cap);
        addBufferAmount(b, 'heavy_oil', processed * yields.heavy_oil, cap);
        blendGasolineSulfur(b, existingGas, gasAdded, b.sulfurLevel ?? 0.45);

        b.totalProcessed += processed;
        b.processingRate = processed / dt;
        b.efficiency = Math.min(1, b.processingRate / (entry.baseRate * mods.rateMult));
        totalRefinedRate += b.processingRate;
      } else {
        b.efficiency = 0;
      }

      const backedUp =
        cap - getBufferAmount(b, 'heavy_oil') < 10 ||
        cap - getBufferAmount(b, 'lpg') < 10 ||
        cap - getBufferAmount(b, 'gasoline') < 10 ||
        cap - getBufferAmount(b, 'diesel') < 10;

      if (backedUp) {
        b.overpressureTimer = (b.overpressureTimer ?? 0) + dt;
        if (b.overpressureTimer >= 16) {
          // Emergency safety relief valve vents small pressure + penalty to keep drama readable
          b.overpressureTimer = 10;
          const fine = Math.round(140 * scenario.carbonTaxMult);
          stepCarbonTax += fine;
          state.ecoScore = Math.max(0, state.ecoScore - 1.5);
          state.pendingSounds.push('warn');
          const { wx, wz } = getBuildingCenterWorld(b);
          pushWorldPopup(state, wx, 9.6, wz, `过压泄压 -$${fine}`, 'warn', 2.4);
        }
      } else {
        b.overpressureTimer = Math.max(0, (b.overpressureTimer ?? 0) - dt * 2);
      }

      if (cap - getBufferAmount(b, 'heavy_oil') < 10) b.alertKey = 'heavy_oil_backed_up';
      else if (cap - getBufferAmount(b, 'lpg') < 10) b.alertKey = 'lpg_backed_up';
      else if (cap - getBufferAmount(b, 'gasoline') < 10) b.alertKey = 'gasoline_backed_up';
      else if (cap - getBufferAmount(b, 'diesel') < 10) b.alertKey = 'diesel_backed_up';
    } else if (b.kind === 'cat_cracker') {
      const heavyAvail = getBufferAmount(b, 'heavy_oil');
      const maxProcess = Math.min(heavyAvail, entry.baseRate * mods.rateMult * dt);
      if (maxProcess <= 0.001) {
        b.efficiency = 0;
        b.alertKey = 'no_heavy_feed';
        continue;
      }

      const yields = computeFccYields(b);
      const gasHead = Math.max(0, cap - getBufferAmount(b, 'gasoline')) / yields.gasoline;
      const dslHead = Math.max(0, cap - getBufferAmount(b, 'diesel')) / yields.diesel;
      const lpgHead = Math.max(0, cap - getBufferAmount(b, 'lpg')) / yields.lpg;
      const processed = Math.min(maxProcess, gasHead, dslHead, lpgHead);

      if (processed > 0.001) {
        takeBufferAmount(b, 'heavy_oil', processed);
        const existingGas = getBufferAmount(b, 'gasoline');
        const gasAdded = processed * yields.gasoline;
        addBufferAmount(b, 'gasoline', gasAdded, cap);
        addBufferAmount(b, 'diesel', processed * yields.diesel, cap);
        addBufferAmount(b, 'lpg', processed * yields.lpg, cap);
        blendGasolineSulfur(b, existingGas, gasAdded, Math.min(0.8, (b.sulfurLevel ?? 0.5) + 0.08));

        b.totalProcessed += processed;
        b.processingRate = processed / dt;
        b.efficiency = Math.min(1, b.processingRate / (entry.baseRate * mods.rateMult));
        totalRefinedRate += b.processingRate;

        if (b.level >= 2 && b.specId === 'fcc_clean_regen') {
          state.ecoScore = Math.min(100, state.ecoScore + 0.35 * dt);
        }
      } else {
        b.efficiency = 0;
        b.alertKey = 'output_full';
      }
    } else if (b.kind === 'desulfurizer') {
      const gasAvail = getBufferAmount(b, 'gasoline');
      const maxProcess = Math.min(gasAvail, entry.baseRate * mods.rateMult * dt);
      if (maxProcess <= 0.001) {
        b.efficiency = 0;
        b.alertKey = 'no_gasoline_feed';
        continue;
      }

      const yieldFactor = b.level >= 2 && b.specId === 'hds_high_pressure' ? 0.99 : 0.96;
      const premHead = Math.max(0, cap - getBufferAmount(b, 'premium_gasoline')) / yieldFactor;
      const processed = Math.min(maxProcess, premHead);
      if (processed > 0.001) {
        takeBufferAmount(b, 'gasoline', processed);
        addBufferAmount(b, 'premium_gasoline', processed * yieldFactor, cap);
        b.totalProcessed += processed;
        b.processingRate = processed / dt;
        b.efficiency = Math.min(1, b.processingRate / (entry.baseRate * mods.rateMult));
        totalRefinedRate += b.processingRate * 0.35;

        // Recovering sulfur improves ecoScore & yields industrial sulfur revenue with spec/tech!
        state.ecoScore = Math.min(100, state.ecoScore + 0.14 * dt);
        let sulfurUnitRev = 0;
        if (b.level >= 2 && b.specId === 'hds_sulfur_recovery') sulfurUnitRev += 11;
        if (hasSulfurTech) sulfurUnitRev += 8;
        if (sulfurUnitRev > 0) {
          const rev = processed * sulfurUnitRev;
          stepByproductRev += rev;
          state.stats.totalByproductRevenue += rev;
        }
      } else {
        b.efficiency = 0;
        b.alertKey = 'output_full';
      }
    } else if (b.kind === 'flare_stack') {
      const rateCap = entry.baseRate * mods.rateMult * dt;
      const burnedLpg = takeBufferAmount(b, 'lpg', rateCap);
      const burnedHeavy = takeBufferAmount(b, 'heavy_oil', Math.max(0, rateCap - burnedLpg));
      const burned = burnedLpg + burnedHeavy;

      b.totalProcessed += burned;
      b.processingRate = burned / dt;
      b.efficiency = Math.min(1, b.processingRate / (entry.baseRate * mods.rateMult));
      state.stats.totalFlared += burned;
      stepFlared += burned;

      if (burned > 0.001) {
        const scrubberMult =
          (b.level >= 2 && b.specId === 'flare_low_nox' ? 0.45 : 1.0) *
          (hasCleanScrubbers ? 0.6 : 1.0);
        const tax = (burnedLpg * 6 + burnedHeavy * 10) * scenario.carbonTaxMult * scrubberMult;
        stepCarbonTax += tax;
        state.carbonPopupAccum += tax;

        if (b.level >= 2 && b.specId === 'flare_heat_recovery') {
          stepByproductRev += burned * 6;
        }

        const ecoHit = (burnedLpg * 0.22 + burnedHeavy * 0.38) * scrubberMult * scenario.carbonTaxMult;
        state.ecoScore = Math.max(0, state.ecoScore - ecoHit);

        if (state.carbonPopupAccum >= 110) {
          const shown = Math.round(state.carbonPopupAccum);
          state.carbonPopupAccum = 0;
          const { wx, wz } = getBuildingCenterWorld(b);
          pushWorldPopup(state, wx, 5.2, wz, `碳税 -$${shown}`, 'tax', 2.2);
        }

        if (burned / dt > 1.2) {
          b.alertKey = 'high_carbon_tax';
        }
      }
    }
  }

  // 3. Two-Pass Fair Proportional Pipeline Transport (No starvation, respects valves & split priority!)
  const outgoingGroups = new Map<string, PipeEdge[]>();
  for (const pipe of state.pipes) {
    pipe.flowRate = 0;
    pipe.stalled = false;
    const key = `${pipe.fromBuildingId}|${pipe.fluid}`;
    const list = outgoingGroups.get(key);
    if (list) list.push(pipe);
    else outgoingGroups.set(key, [pipe]);
  }

  for (const group of outgoingGroups.values()) {
    const first = group[0];
    const fromB = buildingMap.get(first.fromBuildingId);
    if (!fromB) {
      for (const p of group) p.stalled = true;
      continue;
    }

    const valveOpen = isStorageValveAllowingOutflow(fromB, state);
    const avail = getBufferAmount(fromB, first.fluid);

    if (!valveOpen) {
      for (const p of group) {
        p.flowRate = 0;
        p.stalled = false;
      }
      if (fromB.kind === 'storage_tank') {
        fromB.efficiency = 0;
        if (fromB.valveMode === 'hold') fromB.alertKey = 'valve_held';
      }
      continue;
    }

    // Track automated price-trigger arbitrage success
    if (
      fromB.kind === 'storage_tank' &&
      fromB.valveMode === 'price_trigger' &&
      avail > 20 &&
      state.activeEvent
    ) {
      state.stats.arbitrageProfitCount = Math.max(state.stats.arbitrageProfitCount, 1);
    }

    // Compute per-pipe cap & room
    const reqs = group.map((pipe) => {
      const toB = buildingMap.get(pipe.toBuildingId);
      if (!toB) return { pipe, toB: undefined, capLimit: 0, weight: 1, room: 0, toMaxCap: 0 };

      const toMods = getBuildingModifiers(toB, state);
      const baseCap = BUILDING_CATALOG[toB.kind].tankCapacity * toMods.capMult;
      // Multi-fuel terminals give each fluid its own generous compartment so one fluid never blocks another!
      const toMaxCap =
        toB.kind === 'loading_bay' || toB.kind === 'export_terminal' ? baseCap * 0.65 : baseCap;
      const room = Math.max(0, toMaxCap - getBufferAmount(toB, pipe.fluid));
      const pipeLimit = (pipe.effectiveCapacity || pipe.capacity) * dt;
      const capLimit = Math.min(room, pipeLimit);

      let weight = 1.0;
      if (fromB.kind === 'storage_tank' && group.length >= 2) {
        if (fromB.splitMode === 'prefer_a') {
          weight = pipe.fromPortId === 'out_a' ? 3.0 : 1.0;
        } else if (fromB.splitMode === 'prefer_b') {
          weight = pipe.fromPortId === 'out_b' ? 3.0 : 1.0;
        }
      }
      return { pipe, toB, capLimit, weight, room, toMaxCap };
    });

    // Weighted fair allocation with water-filling so unused capacity redistributes cleanly
    let remainingAvail = avail;
    const allocated = new Array<number>(reqs.length).fill(0);

    for (let pass = 0; pass < 2 && remainingAvail > 1e-5; pass++) {
      let activeWeight = 0;
      for (let i = 0; i < reqs.length; i++) {
        if (reqs[i].capLimit - allocated[i] > 1e-5) {
          activeWeight += reqs[i].weight;
        }
      }
      if (activeWeight <= 0) break;

      let distributedThisPass = 0;
      for (let i = 0; i < reqs.length; i++) {
        const leftCap = reqs[i].capLimit - allocated[i];
        if (leftCap <= 1e-5) continue;
        const share = remainingAvail * (reqs[i].weight / activeWeight);
        const take = Math.min(leftCap, share);
        allocated[i] += take;
        distributedThisPass += take;
      }
      remainingAvail -= distributedThisPass;
      if (distributedThisPass <= 1e-6) break;
    }

    const srcBlend = fromB.crudeBlend ?? { light: 0, medium: 1, heavy: 0 };
    const srcSulfur = fromB.sulfurLevel ?? 0.45;

    for (let i = 0; i < reqs.length; i++) {
      const { pipe, toB, room, toMaxCap } = reqs[i];
      const amount = allocated[i];
      if (!toB) {
        pipe.stalled = true;
        continue;
      }

      if (amount > 0.0005) {
        takeBufferAmount(fromB, pipe.fluid, amount);
        const prevDestAmt = getBufferAmount(toB, pipe.fluid);
        addBufferAmount(toB, pipe.fluid, amount, toMaxCap);

        if (pipe.fluid === 'crude') {
          blendCrudeProperties(toB, prevDestAmt, amount, srcBlend, srcSulfur);
        } else if (pipe.fluid === 'gasoline') {
          blendGasolineSulfur(toB, prevDestAmt, amount, srcSulfur);
        }

        const rate = amount / dt;
        pipe.flowRate = rate;
        pipe.stalled = false;
        fromB.lastOutputRate += rate;
        toB.lastInputRate += rate;

        if (BUILDING_CATALOG[toB.kind].singleFluidLock) {
          toB.assignedFluid = pipe.fluid;
          toB.totalProcessed += amount;
          toB.processingRate += rate;
          const toMods = getBuildingModifiers(toB, state);
          toB.efficiency = Math.min(
            1,
            toB.lastInputRate / (BUILDING_CATALOG[toB.kind].baseRate * toMods.rateMult)
          );
        }
      } else {
        pipe.flowRate = 0;
        pipe.stalled = avail > 1 && room < 1;
      }
    }
  }

  // 4. Multi-Fuel Tanker Truck Dispatch (Loading Bay -> Gas Station)
  const gasStation = state.buildings.find((b) => b.kind === 'gas_station');
  const baseTruckCap = hasDoubleTanker ? 70 : 45;
  const truckSpeedMult = hasDoubleTanker ? 1.25 : 1.0;

  for (const b of state.buildings) {
    if (b.kind !== 'loading_bay' || !gasStation) continue;
    const isDoubleBay = b.level >= 2 && b.specId === 'loader_double_bay';
    const isFastGantry = b.level >= 2 && b.specId === 'loader_fast_gantry';
    const maxTrucks = isDoubleBay ? 4 : 2;
    const truckCap = Math.round(baseTruckCap * (isDoubleBay ? 1.35 : 1.0));
    const minDispatch = Math.min(28, truckCap * 0.55);

    const activeForBay = state.trucks.filter((t) => t.fromBuildingId === b.id).length;
    const stationMods = getBuildingModifiers(gasStation, state);
    const stationPerFluidCap = BUILDING_CATALOG.gas_station.tankCapacity * stationMods.capMult * 0.45;

    if (activeForBay < maxTrucks) {
      // Pick fullest fuel in this loading bay that the gas station still has room for!
      let bestFluid: SellableFluid | null = null;
      let bestAmt = 0;
      for (const f of ['premium_gasoline', 'gasoline', 'diesel', 'lpg'] as SellableFluid[]) {
        const amt = getBufferAmount(b, f);
        const stationRoom = stationPerFluidCap - getBufferAmount(gasStation, f);
        if (amt >= minDispatch && stationRoom >= 12 && amt > bestAmt) {
          bestAmt = amt;
          bestFluid = f;
        }
      }

      if (bestFluid) {
        const load = takeBufferAmount(b, bestFluid, truckCap);
        b.totalProcessed += load;
        b.processingRate = load / Math.max(dt, 0.1);
        b.lastOutputRate += load / 4.5;
        b.efficiency = 1;
        if (!isFastGantry) {
          stepLogisticsOpex += 32; // Real per-trip dispatch cost
        }
        state.trucks.push({
          id: `trk_${state.nextEntityId++}`,
          fromBuildingId: b.id,
          toBuildingId: gasStation.id,
          fluid: bestFluid,
          cargo: load,
          sulfurLevel: bestFluid === 'gasoline' ? b.sulfurLevel ?? 0.4 : 0,
          progress: 0,
          phase: 'to_station',
          phaseTimer: 0,
        });
      } else {
        b.efficiency = getTotalStored(b) > 1 ? 0.4 : 0;
      }
    } else {
      b.efficiency = 0.9;
    }
  }

  const remainingTrucks = [];
  for (const t of state.trucks) {
    const bay = buildingMap.get(t.fromBuildingId);
    const gantryMult = bay && bay.level >= 2 && bay.specId === 'loader_fast_gantry' ? 1.45 : 1.0;
    const spd = truckSpeedMult * gantryMult;

    if (t.phase === 'to_station') {
      t.progress += dt * 0.25 * spd;
      if (t.progress >= 1) {
        t.progress = 1;
        t.phase = 'unloading';
        t.phaseTimer = 1.35 / gantryMult;
      }
      remainingTrucks.push(t);
    } else if (t.phase === 'unloading') {
      t.phaseTimer -= dt;
      if (t.phaseTimer <= 0) {
        if (gasStation) {
          const stationMods = getBuildingModifiers(gasStation, state);
          const perFluidCap = BUILDING_CATALOG.gas_station.tankCapacity * stationMods.capMult * 0.48;
          const prevGas = getBufferAmount(gasStation, 'gasoline');
          addBufferAmount(gasStation, t.fluid, t.cargo, perFluidCap);
          if (t.fluid === 'gasoline' && t.cargo > 0) {
            const totalGas = prevGas + t.cargo;
            state.stationGasolineSulfur =
              (state.stationGasolineSulfur * prevGas + (t.sulfurLevel ?? 0.4) * t.cargo) /
              Math.max(1, totalGas);
          }
          gasStation.totalProcessed += t.cargo;
        }
        t.cargo = 0;
        t.phase = 'returning';
      }
      remainingTrucks.push(t);
    } else if (t.phase === 'returning') {
      t.progress -= dt * 0.32 * spd;
      if (t.progress > 0) {
        remainingTrucks.push(t);
      }
    }
  }
  state.trucks = remainingTrucks;

  // 5. Marine Export Terminal Bulk Coastal Tanker Shipping
  for (const b of state.buildings) {
    if (b.kind !== 'export_terminal') continue;
    const isSuper = b.level >= 2 && b.specId === 'export_supertanker';
    const isBroker = b.level >= 2 && b.specId === 'export_spot_broker';
    const batchSize = isSuper ? 160 : 100;
    const minTrigger = isSuper ? 90 : 65;
    const shipRateMult = isSuper ? 1.6 : 1.0;
    const priceMult = (isBroker ? 1.06 : 0.92) + (hasTradingTech ? 0.08 : 0);
    const greenMult = state.ecoScore >= 85 ? 1.08 : 1.0;

    // Pick fullest fuel ready to ship
    let bestFluid: SellableFluid | null = null;
    let bestAmt = 0;
    for (const f of ['premium_gasoline', 'diesel', 'gasoline', 'lpg'] as SellableFluid[]) {
      const amt = getBufferAmount(b, f);
      if (amt >= minTrigger && amt > bestAmt) {
        bestAmt = amt;
        bestFluid = f;
      }
    }

    if ((b.exportShipProgress ?? 0) > 0) {
      b.exportShipProgress = (b.exportShipProgress ?? 0) + dt * 0.16 * shipRateMult;
      b.efficiency = 1;
      if (b.exportShipProgress >= 1) {
        b.exportShipProgress = 0;
      }
    } else if (bestFluid) {
      const shipped = takeBufferAmount(b, bestFluid, batchSize);
      if (shipped > 0) {
        const unitPrice = getSellablePrice(state, bestFluid);
        const sulfurMult =
          bestFluid === 'gasoline' && (b.sulfurLevel ?? 0.35) > 0.55 ? 0.88 : 1.0;
        const rev = shipped * unitPrice * priceMult * sulfurMult * greenMult;
        stepExportRev += rev;
        state.stats.totalExported += shipped;
        state.stats.totalFuelSold += shipped;
        if (bestFluid === 'premium_gasoline') {
          state.stats.totalPremiumSold += shipped;
        }
        b.totalProcessed += shipped;
        b.processingRate = shipped / 6;
        b.lastOutputRate = shipped / 6;
        b.exportShipProgress = 0.01;
        b.efficiency = 1;
        state.pendingSounds.push('cash');

        const pos = getBuildingCenterWorld(b);
        pushWorldPopup(
          state,
          pos.wx,
          4.8,
          pos.wz,
          `外贸 +$${Math.round(rev).toLocaleString()}`,
          'cash',
          2.6
        );
        stepContractRev += creditDeliveredToContracts(state, bestFluid, shipped, pos);
      }
    } else {
      b.efficiency = getTotalStored(b) > 5 ? 0.35 : 0;
    }
  }

  // 6. REAL Gas Station Retail Sales & Motorist Ecosystem
  if (gasStation) {
    const stationStored = getTotalStored(gasStation);
    const isExpress = gasStation.level >= 2 && gasStation.specId === 'station_express_lanes';
    const isPremiumHub = gasStation.level >= 2 && gasStation.specId === 'station_premium_hub';
    const maxCars = isExpress ? 6 : isPremiumHub ? 5 : 4;
    const fuelPumpRate = isExpress ? 13.5 : isPremiumHub ? 10.5 : 8.5;
    const retailMarginMult = isPremiumHub ? 1.12 : 1.0;
    const greenBonusMult = state.ecoScore >= 85 ? 1.08 : 1.0;

    // Spawn interval responds smoothly to Town Satisfaction (more happy customers = more traffic!)
    const satFactor = 0.65 + (state.townSatisfaction / 100) * 0.7;
    const spawnInterval = (isExpress ? 0.85 : 1.25) / satFactor;
    state.carSpawnTimer += dt;

    if (state.carSpawnTimer >= spawnInterval && state.cars.length < maxCars) {
      state.carSpawnTimer = 0;

      // Determine desired fuel weighted by active market event & stocked fuels
      const bias = state.activeEvent?.demandBias;
      const candidates: Array<{ fluid: SellableFluid; weight: number; vType: VehicleType }> = [
        {
          fluid: 'gasoline',
          weight: (getBufferAmount(gasStation, 'gasoline') >= 6 ? 3.2 : 0.7) * (bias?.gasoline ?? 1),
          vType: 'sedan',
        },
        {
          fluid: 'diesel',
          weight: (getBufferAmount(gasStation, 'diesel') >= 6 ? 2.6 : 0.55) * (bias?.diesel ?? 1),
          vType: 'truck',
        },
      ];

      if (state.stageUnlockedMax >= 2 || getBufferAmount(gasStation, 'premium_gasoline') >= 4) {
        candidates.push({
          fluid: 'premium_gasoline',
          weight:
            (getBufferAmount(gasStation, 'premium_gasoline') >= 6 ? 3.6 : 0.45) *
            (bias?.premium_gasoline ?? 1) *
            (isPremiumHub ? 1.35 : 1),
          vType: 'suv',
        });
      }
      if (state.stageUnlockedMax >= 2 || getBufferAmount(gasStation, 'lpg') >= 4) {
        candidates.push({
          fluid: 'lpg',
          weight: (getBufferAmount(gasStation, 'lpg') >= 6 ? 2.4 : 0.25) * (bias?.lpg ?? 1),
          vType: 'lpg_van',
        });
      }

      // Only spawn cars once player has either stocked fuel or built a refinery/loading bay
      const hasAnySupplyChain =
        stationStored >= 5 || state.buildings.some((b) => b.kind === 'loading_bay');
      if (hasAnySupplyChain) {
        const totalW = candidates.reduce((s, c) => s + c.weight, 0);
        const pickVal = ((state.nextEntityId * 2654435761) % 1000) / 1000 * totalW;
        let acc = 0;
        let chosen = candidates[0];
        for (const c of candidates) {
          acc += c.weight;
          if (pickVal <= acc) {
            chosen = c;
            break;
          }
        }

        const colors = ['#2563eb', '#e11d48', '#f8fafc', '#0f766e', '#f59e0b', '#6366f1'];
        const fuelNeeded =
          chosen.vType === 'truck'
            ? 20
            : chosen.vType === 'suv'
              ? 15
              : chosen.vType === 'lpg_van'
                ? 14
                : 12;

        state.cars.push({
          id: `car_${state.nextEntityId++}`,
          stationId: gasStation.id,
          vehicleType: chosen.vType,
          color: colors[state.nextEntityId % colors.length],
          progress: 0,
          phase: 'arriving',
          timer: 1.5,
          desiredFluid: chosen.fluid,
          fuelNeeded,
          fueledAmount: 0,
          served: false,
        });
      }
    }

    const stationPos = getBuildingCenterWorld(gasStation);
    const nextCars = [];
    let stationSalesThisTick = 0;

    for (const c of state.cars) {
      if (c.phase === 'arriving') {
        c.progress += dt * (isExpress ? 0.72 : 0.55);
        if (c.progress >= 1) {
          c.progress = 1;
          c.phase = 'fueling';
          c.timer = 2.6;
        }
        nextCars.push(c);
      } else if (c.phase === 'fueling') {
        const remainingNeed = Math.max(0, c.fuelNeeded - c.fueledAmount);
        // Allow premium_gasoline to satisfy a regular gasoline sedan if regular is empty!
        let pumpFluid: SellableFluid = c.desiredFluid;
        if (
          getBufferAmount(gasStation, pumpFluid) < 0.2 &&
          pumpFluid === 'gasoline' &&
          getBufferAmount(gasStation, 'premium_gasoline') >= 1
        ) {
          pumpFluid = 'premium_gasoline';
        }

        const avail = getBufferAmount(gasStation, pumpFluid);
        const pumped = takeBufferAmount(gasStation, pumpFluid, Math.min(avail, remainingNeed, fuelPumpRate * dt));

        if (pumped > 0.001) {
          c.fueledAmount += pumped;
          c.served = true;
          stationSalesThisTick += pumped;

          const unitPrice = getSellablePrice(state, pumpFluid);
          const sulfurPenalty =
            pumpFluid === 'gasoline' && state.stationGasolineSulfur > 0.55 ? 0.88 : 1.0;
          const rev = pumped * unitPrice * sulfurPenalty * retailMarginMult * greenBonusMult;
          stepRetailRev += rev;
          state.stats.totalFuelSold += pumped;
          if (pumpFluid === 'premium_gasoline') {
            state.stats.totalPremiumSold += pumped;
          }
          if (sulfurPenalty < 1.0) {
            state.ecoScore = Math.max(0, state.ecoScore - 0.08 * dt);
          }

          stepContractRev += creditDeliveredToContracts(state, pumpFluid, pumped, stationPos);
        }

        c.timer -= dt;
        const doneFueling = c.fueledAmount >= c.fuelNeeded - 0.05 || c.timer <= 0;
        if (doneFueling) {
          c.phase = 'leaving';
          if (c.served && c.fueledAmount >= 2) {
            const earned = Math.round(
              c.fueledAmount *
                getSellablePrice(state, c.desiredFluid) *
                retailMarginMult *
                greenBonusMult
            );
            state.townSatisfaction = Math.min(
              100,
              state.townSatisfaction + (c.desiredFluid === 'premium_gasoline' ? 2.2 : 1.3)
            );
            pushWorldPopup(state, stationPos.wx, 3.6, stationPos.wz, `+$${earned}`, 'cash', 1.75);
            state.pendingSounds.push('cash');
          } else {
            // Left empty-handed!
            state.townSatisfaction = Math.max(15, state.townSatisfaction - 3.2);
            gasStation.alertKey = 'station_stockout';
          }
        }
        nextCars.push(c);
      } else {
        c.progress += dt * 0.65;
        if (c.progress < 2.2) {
          nextCars.push(c);
        }
      }
    }
    state.cars = nextCars;

    gasStation.processingRate = stationSalesThisTick / dt;
    gasStation.lastOutputRate = gasStation.processingRate;
    gasStation.efficiency = Math.min(
      1,
      stationStored > 8 ? Math.max(0.35, state.cars.length / maxCars) : stationStored > 0 ? 0.25 : 0
    );
    if (stationStored < 5 && !gasStation.alertKey) {
      gasStation.alertKey = 'station_empty';
    }
  }

  // 7. Passive Eco Recovery & Flare-Free Streak
  if (stepFlared <= 0.0001) {
    const ecoRecov = hasCleanScrubbers ? 0.32 : 0.16;
    if (totalRefinedRate > 1) {
      state.ecoScore = Math.min(100, state.ecoScore + ecoRecov * dt);
    }
    if (totalRefinedRate > 6) {
      state.stats.flareFreeSec += dt;
    }
  } else {
    state.stats.flareFreeSec = 0;
  }

  // 8. Apply Net Cash Flow & Live EMA Financial Ledger
  const stepRevenue = stepRetailRev + stepContractRev + stepExportRev + stepByproductRev;
  const stepExpenses =
    stepExtractionOpex + stepRefiningOpex + stepLogisticsOpex + stepCarbonTax + stepLoanInterest;

  if (!state.infiniteCash) {
    state.cash += stepRevenue - stepExpenses;
  }
  state.stats.totalRevenue += stepRevenue;
  state.stats.totalExpenses += stepExpenses;
  state.stats.totalCarbonTax += stepCarbonTax;
  state.stats.crudeRatePerSec = totalCrudeRate;
  state.stats.refinedRatePerSec = totalRefinedRate;

  const alpha = Math.min(1, dt * 0.45);
  const L = state.ledger;
  L.retailRevPerSec += (stepRetailRev / dt - L.retailRevPerSec) * alpha;
  L.contractRevPerSec += (stepContractRev / dt - L.contractRevPerSec) * alpha;
  L.exportRevPerSec += (stepExportRev / dt - L.exportRevPerSec) * alpha;
  L.byproductRevPerSec += (stepByproductRev / dt - L.byproductRevPerSec) * alpha;
  L.extractionOpexPerSec += (stepExtractionOpex / dt - L.extractionOpexPerSec) * alpha;
  L.refiningOpexPerSec += (stepRefiningOpex / dt - L.refiningOpexPerSec) * alpha;
  L.logisticsOpexPerSec += (stepLogisticsOpex / dt - L.logisticsOpexPerSec) * alpha;
  L.carbonTaxPerSec += (stepCarbonTax / dt - L.carbonTaxPerSec) * alpha;
  L.loanInterestPerSec += (stepLoanInterest / dt - L.loanInterestPerSec) * alpha;

  const smoothRev =
    L.retailRevPerSec + L.contractRevPerSec + L.exportRevPerSec + L.byproductRevPerSec;
  const smoothExp =
    L.extractionOpexPerSec +
    L.refiningOpexPerSec +
    L.logisticsOpexPerSec +
    L.carbonTaxPerSec +
    L.loanInterestPerSec;
  state.stats.netCashFlowPerSec = smoothRev - smoothExp;
  if (state.stats.netCashFlowPerSec > state.stats.peakNetFlowPerSec) {
    state.stats.peakNetFlowPerSec = state.stats.netCashFlowPerSec;
  }

  // 9. Update Milestones, Campaign Victory Rating & Achievements
  updateMilestones(state);
  updateAchievements(state);
}

function evaluateCampaignGrade(state: SimulationState): { grade: CampaignGrade; score: number } {
  let score = 50;
  // Eco score contribution (0..22)
  score += Math.round((state.ecoScore / 100) * 22);
  // Contracts completed (0..18)
  score += Math.min(18, state.completedContractsCount * 6);
  // Debt-free bonus (0..10)
  if (state.loanBalance <= 0) score += 10;
  // Town satisfaction bonus (0..8)
  if (state.townSatisfaction >= 85) score += 8;
  // Speed bonus (under 8 min game time = +8)
  if (state.timeSec < 480) score += 8;
  else if (state.timeSec < 840) score += 4;
  // Penalty for failed contracts
  score -= state.failedContractsCount * 6;

  score = Math.max(20, Math.min(100, score));
  const grade: CampaignGrade =
    score >= 90 ? 'S' : score >= 78 ? 'A' : score >= 64 ? 'B' : 'C';
  return { grade, score };
}

function updateMilestones(state: SimulationState): void {
  const discoveredCount = state.reservoirs.filter((r) => r.discovered).length;
  const hasConnectedDistiller =
    state.buildings.some((b) => b.kind === 'distillation_tower') &&
    state.pipes.some((p) => {
      if (p.fluid !== 'crude') return false;
      const toB = state.buildings.find((b) => b.id === p.toBuildingId);
      return toB?.kind === 'distillation_tower';
    });
  const hasConnectedLoader =
    state.buildings.some((b) => b.kind === 'loading_bay') &&
    state.pipes.some((p) => {
      const toB = state.buildings.find((b) => b.id === p.toBuildingId);
      return toB?.kind === 'loading_bay';
    });
  const hasCracker = state.buildings.some((b) => b.kind === 'cat_cracker');
  const hasHds = state.buildings.some((b) => b.kind === 'desulfurizer');
  const frackerCount = state.buildings.filter((b) => b.kind === 'fracking_rig').length;
  const hasConnectedOffshore = state.buildings.some(
    (b) => b.kind === 'offshore_rig' && state.pipes.some((p) => p.fromBuildingId === b.id)
  );
  const hasBoostedOffshore =
    hasConnectedOffshore && state.buildings.some((b) => b.kind === 'booster_pump');

  for (const m of state.milestones) {
    if (m.completed) continue;
    switch (m.id) {
      case 'm1_survey':
        m.current = Math.min(m.target, discoveredCount);
        break;
      case 'm1_distill':
        m.current = hasConnectedDistiller ? 1 : 0;
        break;
      case 'm1_loader':
        m.current = hasConnectedLoader ? 1 : 0;
        break;
      case 'm1_sell':
        m.current = Math.min(m.target, Math.floor(state.stats.totalFuelSold));
        break;
      case 'm1_frack':
        m.current = Math.min(m.target, hasConnectedDistiller ? frackerCount : 0);
        break;
      case 'm1_cracker':
        m.current = (hasCracker ? 1 : 0) + (hasHds ? 1 : 0);
        break;
      case 'm1_offshore':
        m.current = hasBoostedOffshore && hasConnectedDistiller ? 1 : 0;
        break;
      case 'm2_cracker':
        m.current = hasCracker ? 1 : 0;
        break;
      case 'm2_premium':
      case 'm3_premium':
        m.current = Math.min(m.target, Math.floor(state.stats.totalPremiumSold));
        break;
      case 'm2_contract':
      case 'm2_contracts':
      case 'm3_contracts':
        m.current = Math.min(m.target, state.completedContractsCount);
        break;
      case 'm2_eco':
        m.current =
          state.stats.refinedRatePerSec > 6 ? Math.min(m.target, Math.round(state.ecoScore)) : 0;
        break;
      case 'm2_export':
        m.current = Math.min(m.target, Math.floor(state.stats.totalExported));
        break;
      case 'm3_frack':
        m.current = frackerCount > 0 ? 1 : 0;
        break;
      case 'm3_rate':
        m.current = Math.min(m.target, Number(state.stats.crudeRatePerSec.toFixed(1)));
        break;
      case 'm4_offshore':
        m.current =
          m.target > 1
            ? hasConnectedOffshore
              ? Math.min(m.target, Math.floor(state.stats.totalExported))
              : 0
            : hasConnectedOffshore
              ? 1
              : 0;
        break;
      case 'm4_revenue':
        m.current = Math.min(m.target, Math.floor(state.stats.totalRevenue));
        break;
    }

    if (m.current >= m.target) {
      m.completed = true;
      if (state.mode === 'career') {
        if (!state.infiniteCash) {
          state.cash += m.rewardCash;
        }
        state.ep += m.rewardEp;
        state.pendingSounds.push('milestone');
        pushWorldPopup(
          state,
          0,
          6.5,
          0,
          `目标达成 +$${m.rewardCash.toLocaleString()} +${m.rewardEp}EP`,
          'ep',
          3.2
        );
      }
    }
  }

  if (state.mode === 'career') {
    const stageTasks = state.milestones.filter((m) => m.stage === state.stage);
    const stageDone = stageTasks.length === 0 || stageTasks.every((m) => m.completed);
    if (stageDone && state.stage < 4) {
      state.stage = (state.stage + 1) as 1 | 2 | 3 | 4;
      state.stageUnlockedMax = Math.max(state.stageUnlockedMax, state.stage) as 1 | 2 | 3 | 4;
      state.lastStageBanner = state.stage;
    }

    const allDone = state.milestones.every((m) => m.completed);
    if (allDone && !state.campaignResult) {
      const { grade, score } = evaluateCampaignGrade(state);
      state.campaignResult = {
        scenarioId: state.scenarioId,
        grade,
        score,
        completionSec: Math.round(state.timeSec),
        finalEcoScore: Math.round(state.ecoScore),
        contractsCompleted: state.completedContractsCount,
        totalRevenue: Math.round(state.stats.totalRevenue),
        totalCarbonTax: Math.round(state.stats.totalCarbonTax),
        dismissed: false,
      };
      state.pendingSounds.push('achievement');
    }
  }
}

function grantAchievement(state: SimulationState, id: AchievementId): void {
  if (state.unlockedAchievements.includes(id)) return;
  state.unlockedAchievements.push(id);
  state.pendingSounds.push('achievement');
}

function updateAchievements(state: SimulationState): void {
  if (state.stats.totalFuelSold >= 10) grantAchievement(state, 'first_drop');
  if (state.completedContractsCount >= 3) grantAchievement(state, 'contract_pro');
  if (state.ecoScore >= 92 && state.stats.refinedRatePerSec > 8) {
    grantAchievement(state, 'green_refinery');
  }
  if (state.stats.arbitrageProfitCount >= 1) grantAchievement(state, 'market_shark');
  if (state.pipes.some((p) => p.effectiveCapacity >= 25)) {
    grantAchievement(state, 'pressure_master');
  }
  if (state.buildings.some((b) => b.kind === 'fracking_rig' && b.totalProcessed > 5)) {
    grantAchievement(state, 'deep_shale_baron');
  }
  if (state.buildings.some((b) => b.kind === 'offshore_rig' && b.totalProcessed > 5)) {
    grantAchievement(state, 'offshore_titan');
  }
  if (state.stats.totalByproductRevenue >= 3000) {
    grantAchievement(state, 'sulfur_alchemist');
  }
  if (state.stats.flareFreeSec >= 90) {
    grantAchievement(state, 'zero_flare_streak');
  }
  if (state.stats.totalExported >= 400) {
    grantAchievement(state, 'export_tycoon');
  }
  if (state.loanBalance <= 0 && state.stats.netCashFlowPerSec >= 450) {
    grantAchievement(state, 'debt_free_empire');
  }
  if (state.campaignResult?.grade === 'S') {
    grantAchievement(state, 'grade_s_master');
  }
}
