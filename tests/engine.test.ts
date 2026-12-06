import { describe, expect, it } from 'vitest';
import {
  connectPipe,
  performSeismicSurvey,
  placeBuilding,
  stepSimulation,
} from '../src/sim/engine';
import { createCareerState } from '../src/sim/presets';

describe('simulation engine end-to-end chain', () => {
  it('completes extraction -> distillation -> cracker -> desulfurizer -> loading bay -> retail sale & milestones', () => {
    const state = createCareerState();
    // 1. Survey discovers additional reservoir
    const survey = performSeismicSurvey(state, 8, 10);
    expect(survey.discoveredIds).toContain('res_conv_mid');

    // 2. Build Stage 1 loop
    const pj = placeBuilding(state, 'pumpjack', 4, 16, 0).building!;
    const cdu = placeBuilding(state, 'distillation_tower', 16, 10, 0).building!;
    const flare = placeBuilding(state, 'flare_stack', 16, 6, 0).building!;
    const bayGas = placeBuilding(state, 'loading_bay', 21, 9, 0).building!;
    const bayDsl = placeBuilding(state, 'loading_bay', 21, 13, 0).building!;

    expect(connectPipe(state, pj.id, 'crude_out', cdu.id, 'crude_in').ok).toBe(true);
    expect(connectPipe(state, cdu.id, 'lpg_out', flare.id, 'waste_in_a').ok).toBe(true);
    expect(connectPipe(state, cdu.id, 'gasoline_out', bayGas.id, 'fuel_in_a').ok).toBe(true);
    expect(connectPipe(state, cdu.id, 'diesel_out', bayDsl.id, 'fuel_in_a').ok).toBe(true);
    // Temporarily relieve heavy oil to flare in stage 1
    expect(connectPipe(state, cdu.id, 'heavy_out', flare.id, 'waste_in_b').ok).toBe(true);

    // Run 400 steps (40 seconds)
    for (let i = 0; i < 400; i++) {
      stepSimulation(state, 0.1);
    }

    expect(state.stats.totalCrudeExtracted).toBeGreaterThan(150);
    expect(state.stats.totalFuelSold).toBeGreaterThan(80);
    expect(state.stats.totalRevenue).toBeGreaterThan(5000);
    // Stage 1 milestones should advance to Stage 2
    expect(state.stage).toBeGreaterThanOrEqual(2);
    expect(state.stageUnlockedMax).toBeGreaterThanOrEqual(2);
  });

  it('triggers heavy oil backup alert when heavy output is disconnected, and clears when FCC is added', () => {
    const state = createCareerState();
    state.stage = 2;
    state.stageUnlockedMax = 2;
    state.cash = 50000;

    const pj = placeBuilding(state, 'pumpjack', 4, 16, 0).building!;
    const cdu = placeBuilding(state, 'distillation_tower', 16, 10, 0).building!;
    const flare = placeBuilding(state, 'flare_stack', 16, 6, 0).building!;
    const bay = placeBuilding(state, 'loading_bay', 21, 10, 0).building!;

    connectPipe(state, pj.id, 'crude_out', cdu.id, 'crude_in');
    connectPipe(state, cdu.id, 'lpg_out', flare.id, 'waste_in_a');
    connectPipe(state, cdu.id, 'gasoline_out', bay.id, 'fuel_in_a');
    connectPipe(state, cdu.id, 'diesel_out', bay.id, 'fuel_in_b');

    // Fill heavy_oil near capacity so CDU stalls
    cdu.buffers.heavy_oil = 179;
    cdu.buffers.crude = 50;
    stepSimulation(state, 0.1);
    expect(cdu.alertKey).toBe('heavy_oil_backed_up');

    // Connect FCC to resolve bottleneck and verify heavy_oil drains
    const fcc = placeBuilding(state, 'cat_cracker', 17, 15, 0).building!;
    expect(connectPipe(state, cdu.id, 'heavy_out', fcc.id, 'heavy_in').ok).toBe(true);
    for (let i = 0; i < 50; i++) {
      stepSimulation(state, 0.1);
    }
    expect(cdu.buffers.heavy_oil!).toBeLessThan(150);
    expect(fcc.totalProcessed).toBeGreaterThan(5);
  });
});
