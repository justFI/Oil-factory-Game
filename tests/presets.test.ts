import { describe, expect, it } from 'vitest';
import { stepSimulation } from '../src/sim/engine';
import { createShowcaseState } from '../src/sim/presets';

describe('showcase preset stability', () => {
  it('runs the full Exploded-Works showcase chain for 60s with positive cashflow and active flow', () => {
    const state = createShowcaseState();
    const initialCash = state.cash;

    for (let i = 0; i < 600; i++) {
      stepSimulation(state, 0.1);
    }

    expect(state.stats.totalCrudeExtracted).toBeGreaterThan(500);
    expect(state.stats.totalFuelSold).toBeGreaterThan(300);
    expect(state.stats.totalPremiumSold).toBeGreaterThan(100);
    expect(state.cash).toBeGreaterThan(initialCash);
    expect(state.stats.netCashFlowPerSec).toBeGreaterThan(0);
    expect(state.pipes.some((p) => p.flowRate > 0)).toBe(true);
  });
});
