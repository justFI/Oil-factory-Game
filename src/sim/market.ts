import { FLUID_META } from './catalog';
import { MarketEvent, MarketPrices, SimulationState } from './types';

const EVENT_POOL: Array<Omit<MarketEvent, 'remainingSec'>> = [
  {
    id: 'summer_driving',
    titleZh: '夏季自驾出行高峰：汽油与高标汽油需求大涨',
    titleEn: 'Summer Driving Peak: Gasoline & Premium Surge',
    multipliers: { gasoline: 1.24, premium_gasoline: 1.32 },
  },
  {
    id: 'winter_freight',
    titleZh: '寒潮物流与供暖旺季：柴油与液化气走高',
    titleEn: 'Winter Freight & Heating Demand: Diesel & LPG Rise',
    multipliers: { diesel: 1.28, lpg: 1.35 },
  },
  {
    id: 'clean_air_mandate',
    titleZh: '环保低硫燃油新规：精制高标汽油享政策溢价',
    titleEn: 'Clean Fuel Mandate: Ultra-Low Sulfur Gasoline Premium',
    multipliers: { premium_gasoline: 1.4, gasoline: 0.92 },
  },
  {
    id: 'refinery_glut',
    titleZh: '区域港口库存充足：常规油品小幅回落',
    titleEn: 'Regional Terminal Glut: Standard Fuels Dip Slightly',
    multipliers: { gasoline: 0.88, diesel: 0.9 },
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

export function stepMarket(state: SimulationState, dt: number): void {
  const prevBucket = Math.floor(state.timeSec / 2);
  const nextBucket = Math.floor((state.timeSec + dt) / 2);

  if (state.activeEvent) {
    state.activeEvent.remainingSec -= dt;
    if (state.activeEvent.remainingSec <= 0) {
      state.activeEvent = null;
    }
  } else if (state.timeSec > 25 && nextBucket > prevBucket && nextBucket % 22 === 0) {
    const idx = Math.floor((state.timeSec * 1.73) % EVENT_POOL.length);
    const picked = EVENT_POOL[idx];
    state.activeEvent = { ...picked, remainingSec: 36 };
  }

  const t = state.timeSec;
  const ev = state.activeEvent?.multipliers;

  const gasWave = 1 + Math.sin(t * 0.085) * 0.11 + Math.cos(t * 0.031) * 0.05;
  const premWave = 1 + Math.sin(t * 0.075 + 0.6) * 0.1 + Math.cos(t * 0.029) * 0.06;
  const dieselWave = 1 + Math.cos(t * 0.07 + 1.2) * 0.12 + Math.sin(t * 0.025) * 0.05;
  const lpgWave = 1 + Math.sin(t * 0.095 + 2.1) * 0.14;

  state.prices.gasoline = Math.round(FLUID_META.gasoline.basePrice * gasWave * (ev?.gasoline ?? 1));
  state.prices.premium_gasoline = Math.round(
    FLUID_META.premium_gasoline.basePrice * premWave * (ev?.premium_gasoline ?? 1)
  );
  state.prices.diesel = Math.round(FLUID_META.diesel.basePrice * dieselWave * (ev?.diesel ?? 1));
  state.prices.lpg = Math.round(FLUID_META.lpg.basePrice * lpgWave * (ev?.lpg ?? 1));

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
