import { describe, expect, it } from 'vitest';
import { stepSimulation } from '../src/sim/engine';
import { createScenarioState, createShowcaseState } from '../src/sim/presets';
import { ScenarioId } from '../src/sim/types';

describe('showcase & campaign scenario stability', () => {
  it('runs the full zero-flare Exploded-Works showcase with retail cars, marine export & contracts', () => {
    const state = createShowcaseState();
    const initialCash = state.cash;

    for (let i = 0; i < 600; i++) {
      stepSimulation(state, 0.1);
    }

    expect(state.stats.totalCrudeExtracted).toBeGreaterThan(500);
    expect(state.stats.totalFuelSold).toBeGreaterThan(300);
    expect(state.stats.totalPremiumSold).toBeGreaterThan(100);
    expect(state.stats.totalExported).toBeGreaterThan(100);
    expect(state.stats.totalCarbonTax).toBe(0);
    expect(state.ecoScore).toBeGreaterThanOrEqual(85);
    expect(state.cash).toBeGreaterThan(initialCash);
    expect(state.stats.netCashFlowPerSec).toBeGreaterThan(0);
    expect(state.pipes.some((p) => p.flowRate > 0)).toBe(true);
  });

  it('initializes all 4 campaign scenarios cleanly with tailored reservoirs, offers & milestones', () => {
    const ids: ScenarioId[] = [
      'texas_pioneer',
      'permian_shale',
      'heavy_harbor',
      'north_sea_crisis',
    ];
    for (const id of ids) {
      const s = createScenarioState(id);
      expect(s.scenarioId).toBe(id);
      expect(s.reservoirs.some((r) => r.discovered)).toBe(true);
      expect(s.contractOffers.length).toBe(3);
      expect(s.milestones.length).toBeGreaterThanOrEqual(4);
      expect(s.cash).toBeGreaterThanOrEqual(11000);
    }
  });
});
