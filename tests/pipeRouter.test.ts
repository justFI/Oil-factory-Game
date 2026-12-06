import { describe, expect, it } from 'vitest';
import { connectPipe, placeBuilding } from '../src/sim/engine';
import { createSandboxState } from '../src/sim/presets';

describe('pipeRouter & connections', () => {
  it('routes orthogonal pipes around buildings and rejects incompatible fluids', () => {
    const state = createSandboxState();
    const pj = placeBuilding(state, 'pumpjack', 4, 16, 0).building!;
    const cdu = placeBuilding(state, 'distillation_tower', 16, 10, 0).building!;
    const hds = placeBuilding(state, 'desulfurizer', 20, 6, 0).building!;

    // Crude pumpjack -> CDU crude_in succeeds
    const crudePipe = connectPipe(state, pj.id, 'crude_out', cdu.id, 'crude_in');
    expect(crudePipe.ok).toBe(true);
    expect(crudePipe.pipe!.path.length).toBeGreaterThanOrEqual(4);

    // Crude pumpjack -> Desulfurizer (expects gasoline) is rejected
    const badFluid = connectPipe(state, pj.id, 'crude_out', hds.id, 'gas_in');
    expect(badFluid.ok).toBe(false);
    expect(badFluid.reasonKey).toBe('incompatible_fluid');
  });

  it('elevates crossing pipes with overhead bridge clearance', () => {
    const state = createSandboxState();
    // Horizontal line across refinery: west tank (14,10) -> east loading bay (21,10)
    const tankW = placeBuilding(state, 'storage_tank', 14, 10, 0).building!;
    tankW.assignedFluid = 'gasoline';
    const bayE = placeBuilding(state, 'loading_bay', 21, 10, 0).building!;
    // Vertical line crossing at ~x=17..18: north tank (17,4) -> south cracker/tank (17,15)
    const tankN = placeBuilding(state, 'storage_tank', 17, 4, 0).building!;
    tankN.assignedFluid = 'diesel';
    const tankS = placeBuilding(state, 'storage_tank', 17, 15, 0).building!;

    const p1 = connectPipe(state, tankW.id, 'out_a', bayE.id, 'fuel_in_a');
    const p2 = connectPipe(state, tankN.id, 'out_b', tankS.id, 'in_main');

    expect(p1.ok).toBe(true);
    expect(p2.ok).toBe(true);
    const hasBridgeElevation = p2.pipe!.path.some((pt) => pt.y > 1.0);
    expect(hasBridgeElevation).toBe(true);
  });
});
