import { FLUID_META, SCENARIO_CATALOG } from './catalog';
import { ContractOffer, MarketEvent, MarketPrices, SellableFluid, SimulationState } from './types';

const EVENT_POOL: Array<Omit<MarketEvent, 'remainingSec'>> = [
  {
    id: 'summer_driving',
    titleZh: '夏季自驾高峰：汽油与高标汽油大涨 +34%',
    titleEn: 'Summer Driving Peak: Gasoline & Premium +34%',
    multipliers: { gasoline: 1.28, premium_gasoline: 1.36, diesel: 0.96 },
    demandBias: { gasoline: 1.45, premium_gasoline: 1.55, diesel: 0.85, lpg: 0.85 },
  },
  {
    id: 'winter_freight',
    titleZh: '寒潮物流与供暖季：柴油 +32%、液化气 +42%',
    titleEn: 'Winter Freight & Heating: Diesel +32%, LPG +42%',
    multipliers: { diesel: 1.32, lpg: 1.42, gasoline: 0.94 },
    demandBias: { diesel: 1.6, lpg: 1.8, gasoline: 0.8, premium_gasoline: 0.8 },
  },
  {
    id: 'clean_air_mandate',
    titleZh: '低硫环保新规：精制高标汽油享 +44% 政策溢价',
    titleEn: 'Clean Air Mandate: Ultra-Low Sulfur Gas +44%',
    multipliers: { premium_gasoline: 1.44, gasoline: 0.86 },
    demandBias: { premium_gasoline: 1.85, gasoline: 0.65, diesel: 1.0, lpg: 1.2 },
  },
  {
    id: 'opec_squeeze',
    titleZh: '国际供应收紧：全品类成品油强势上扬',
    titleEn: 'Global Supply Squeeze: All Fuels Surge',
    multipliers: { gasoline: 1.22, premium_gasoline: 1.26, diesel: 1.24, lpg: 1.22 },
    demandBias: { gasoline: 1.15, premium_gasoline: 1.2, diesel: 1.2, lpg: 1.15 },
  },
  {
    id: 'maritime_boom',
    titleZh: '远洋航运旺季：柴油与精制燃料紧俏',
    titleEn: 'Maritime Freight Boom: Diesel & Premium Tight',
    multipliers: { diesel: 1.35, premium_gasoline: 1.2, lpg: 1.12 },
    demandBias: { diesel: 1.7, premium_gasoline: 1.15, gasoline: 0.9, lpg: 1.0 },
  },
  {
    id: 'refinery_glut',
    titleZh: '区域港口库存过剩：油价回调（适合储罐锁阀囤油！）',
    titleEn: 'Regional Glut: Prices Dip (Hold Tank Valves to Stockpile!)',
    multipliers: { gasoline: 0.78, diesel: 0.8, premium_gasoline: 0.86, lpg: 0.82 },
    demandBias: { gasoline: 0.9, diesel: 0.9, premium_gasoline: 1.0, lpg: 0.9 },
  },
];

interface ContractTemplate {
  fluid: SellableFluid;
  tier: 1 | 2 | 3 | 4;
  titleZh: string;
  titleEn: string;
  clientZh: string;
  clientEn: string;
  baseTarget: number;
  baseDuration: number;
  bonusMult: number;
  rewardEp: number;
  rewardRep: number;
  minEcoScore?: number;
}

const CONTRACT_TEMPLATES: ContractTemplate[] = [
  {
    fluid: 'gasoline',
    tier: 1,
    titleZh: '通勤加油站紧急补库',
    titleEn: 'Commuter Station Restock',
    clientZh: '海岸公路局',
    clientEn: 'Coastal Highway Auth.',
    baseTarget: 95,
    baseDuration: 150,
    bonusMult: 0.72,
    rewardEp: 12,
    rewardRep: 8,
  },
  {
    fluid: 'diesel',
    tier: 1,
    titleZh: '市政公交与冷链柴油保供',
    titleEn: 'City Transit Diesel Dispatch',
    clientZh: '大都会公交集团',
    clientEn: 'Metro Bus & Freight',
    baseTarget: 80,
    baseDuration: 160,
    bonusMult: 0.78,
    rewardEp: 14,
    rewardRep: 9,
  },
  {
    fluid: 'lpg',
    tier: 1,
    titleZh: '社区供暖液化气回收配额',
    titleEn: 'District Heating LPG Quota',
    clientZh: '蓝焰市政燃气',
    clientEn: 'BlueFlame Municipal Gas',
    baseTarget: 65,
    baseDuration: 175,
    bonusMult: 1.15,
    rewardEp: 18,
    rewardRep: 12,
  },
  {
    fluid: 'premium_gasoline',
    tier: 2,
    titleZh: '环保低硫高标油专供合约',
    titleEn: 'Ultra-Low Sulfur Fleet Contract',
    clientZh: '绿行航空地勤',
    clientEn: 'AeroClean Ground Fleet',
    baseTarget: 150,
    baseDuration: 185,
    bonusMult: 0.82,
    rewardEp: 24,
    rewardRep: 15,
    minEcoScore: 70,
  },
  {
    fluid: 'diesel',
    tier: 2,
    titleZh: '港口重卡跨省干线长约',
    titleEn: 'Interstate Heavy Freight Line',
    clientZh: '太平洋集装箱物流',
    clientEn: 'Pacific Intermodal',
    baseTarget: 175,
    baseDuration: 190,
    bonusMult: 0.8,
    rewardEp: 22,
    rewardRep: 14,
  },
  {
    fluid: 'gasoline',
    tier: 2,
    titleZh: '黄金周自驾高峰备油单',
    titleEn: 'Holiday Highway Fuel Surge',
    clientZh: '连锁高速服务区',
    clientEn: 'Turnpike Retail Group',
    baseTarget: 210,
    baseDuration: 180,
    bonusMult: 0.78,
    rewardEp: 20,
    rewardRep: 12,
  },
  {
    fluid: 'premium_gasoline',
    tier: 3,
    titleZh: '国际赛事高辛烷值燃油订单',
    titleEn: 'Grand Prix High-Octane Order',
    clientZh: '大陆赛车联盟',
    clientEn: 'Continental Motorsport',
    baseTarget: 280,
    baseDuration: 200,
    bonusMult: 0.9,
    rewardEp: 32,
    rewardRep: 18,
    minEcoScore: 80,
  },
  {
    fluid: 'lpg',
    tier: 3,
    titleZh: '化工园区清洁气源大单',
    titleEn: 'Petrochemical Clean LPG Feed',
    clientZh: '东方高分子材料',
    clientEn: 'Apex Polymer Works',
    baseTarget: 180,
    baseDuration: 210,
    bonusMult: 1.25,
    rewardEp: 30,
    rewardRep: 18,
  },
  {
    fluid: 'diesel',
    tier: 4,
    titleZh: '远洋巨轮大宗船用燃料合约',
    titleEn: 'Deep-Sea Bulk Marine Fuel',
    clientZh: '北海航运财团',
    clientEn: 'North Sea Maritime',
    baseTarget: 420,
    baseDuration: 230,
    bonusMult: 0.95,
    rewardEp: 42,
    rewardRep: 24,
  },
  {
    fluid: 'premium_gasoline',
    tier: 4,
    titleZh: '战略储备超低硫油大宗出口',
    titleEn: 'Strategic Clean Fuel Export',
    clientZh: '国际能源交易中心',
    clientEn: 'Global Energy Reserve',
    baseTarget: 460,
    baseDuration: 240,
    bonusMult: 0.95,
    rewardEp: 48,
    rewardRep: 26,
    minEcoScore: 82,
  },
];

export function createInitialPrices(): MarketPrices {
  return {
    gasoline: FLUID_META.gasoline.basePrice,
    premium_gasoline: FLUID_META.premium_gasoline.basePrice,
    diesel: FLUID_META.diesel.basePrice,
    lpg: FLUID_META.lpg.basePrice,
  };
}

export function generateContractOffer(state: SimulationState, salt = 0): ContractOffer {
  const maxTier = state.stageUnlockedMax;
  const eligible = CONTRACT_TEMPLATES.filter((tpl) => tpl.tier <= maxTier);
  const existingFluids = new Set(state.contractOffers.map((o) => o.fluid));

  const hash = Math.abs(
    Math.floor(state.timeSec * 13.7 + state.nextEntityId * 7.3 + state.mapSeed * 0.11 + salt * 31)
  );
  // Prefer variety across the 3 offer slots
  const varied = eligible.filter((tpl) => !existingFluids.has(tpl.fluid));
  const pool = varied.length > 0 ? varied : eligible;
  const tpl = pool[hash % pool.length];

  const scaleFactor = 1 + (state.stage - 1) * 0.16;
  const targetBbl = Math.round((tpl.baseTarget * scaleFactor) / 5) * 5;
  const unitVal = FLUID_META[tpl.fluid].basePrice;
  const tradingBonus = state.unlockedTechs.includes('automated_trading') ? 1.25 : 1.0;
  const rewardCash = Math.round((targetBbl * unitVal * tpl.bonusMult * tradingBonus) / 50) * 50;
  const penaltyCash = Math.round((rewardCash * 0.3) / 50) * 50;

  return {
    id: `ctr_${state.nextEntityId++}`,
    titleZh: tpl.titleZh,
    titleEn: tpl.titleEn,
    clientZh: tpl.clientZh,
    clientEn: tpl.clientEn,
    fluid: tpl.fluid,
    targetBbl,
    durationSec: tpl.baseDuration,
    rewardCash,
    rewardEp: tpl.rewardEp,
    rewardRep: tpl.rewardRep,
    penaltyCash,
    tier: tpl.tier,
    minEcoScore: tpl.minEcoScore,
    expiresInSec: 120,
  };
}

export function seedInitialContractOffers(state: SimulationState): void {
  state.contractOffers = [];
  for (let i = 0; i < 3; i++) {
    state.contractOffers.push(generateContractOffer(state, i + 1));
  }
}

export function stepMarket(state: SimulationState, dt: number): void {
  const scenario = SCENARIO_CATALOG[state.scenarioId];
  const vol = scenario.marketVolatility;
  const prevBucket = Math.floor(state.timeSec / 2);
  const nextBucket = Math.floor((state.timeSec + dt) / 2);

  if (state.activeEvent) {
    state.activeEvent.remainingSec -= dt;
    if (state.activeEvent.remainingSec <= 0) {
      state.activeEvent = null;
    }
  } else if (state.timeSec > 20 && nextBucket > prevBucket && nextBucket % 18 === 0) {
    const idx = Math.floor((state.timeSec * 1.73 + state.mapSeed) % EVENT_POOL.length);
    const picked = EVENT_POOL[Math.abs(idx) % EVENT_POOL.length];
    state.activeEvent = { ...picked, remainingSec: 42 };
  }

  const t = state.timeSec;
  const ev = state.activeEvent?.multipliers;

  const gasWave = 1 + (Math.sin(t * 0.085) * 0.13 + Math.cos(t * 0.031) * 0.06) * vol;
  const premWave = 1 + (Math.sin(t * 0.075 + 0.6) * 0.12 + Math.cos(t * 0.029) * 0.07) * vol;
  const dieselWave = 1 + (Math.cos(t * 0.07 + 1.2) * 0.14 + Math.sin(t * 0.025) * 0.06) * vol;
  const lpgWave = 1 + Math.sin(t * 0.095 + 2.1) * 0.16 * vol;

  const clampMult = (m: number) => Math.max(0.55, Math.min(1.85, m));

  state.prices.gasoline = Math.max(
    18,
    Math.round(FLUID_META.gasoline.basePrice * clampMult(gasWave * (ev?.gasoline ?? 1)))
  );
  state.prices.premium_gasoline = Math.max(
    32,
    Math.round(FLUID_META.premium_gasoline.basePrice * clampMult(premWave * (ev?.premium_gasoline ?? 1)))
  );
  state.prices.diesel = Math.max(
    20,
    Math.round(FLUID_META.diesel.basePrice * clampMult(dieselWave * (ev?.diesel ?? 1)))
  );
  state.prices.lpg = Math.max(
    12,
    Math.round(FLUID_META.lpg.basePrice * clampMult(lpgWave * (ev?.lpg ?? 1)))
  );

  if (nextBucket > prevBucket) {
    state.priceHistory.push({
      t: Math.round(state.timeSec),
      ...state.prices,
    });
    if (state.priceHistory.length > 60) {
      state.priceHistory.shift();
    }
  }
}
