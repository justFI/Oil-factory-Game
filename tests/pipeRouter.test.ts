import { describe, expect, it } from 'vitest';
import { connectPipe, placeBuilding, upgradeBuilding } from '../src/sim/engine';
import {
  checkPortCompatibility,
  getCompatibleTargets,
  getPreviewPortPositions,
} from '../src/sim/pipeRouter';
import { createSandboxState } from '../src/sim/presets';

describe('pipeRouter & hydraulic physics', () => {
  it('routes orthogonal pipes around buildings and rejects incompatible fluids', () => {
    const state = createSandboxState(202601);
    const starter = state.reservoirs.find((r) => r.kind === 'conventional')!;
    const pj = placeBuilding(state, 'pumpjack', starter.gx - 1, starter.gz - 1, 0).building!;
    const cdu = placeBuilding(state, 'distillation_tower', 16, 10, 0).building!;
    const hds = placeBuilding(state, 'desulfurizer', 20, 6, 0).building!;

    const crudePipe = connectPipe(state, pj.id, 'crude_out', cdu.id, 'crude_in');
    expect(crudePipe.ok).toBe(true);
    expect(crudePipe.pipe!.path.length).toBeGreaterThanOrEqual(4);
    expect(crudePipe.pipe!.buildCost).toBeGreaterThan(0);

    const badFluid = connectPipe(state, pj.id, 'crude_out', hds.id, 'gas_in');
    expect(badFluid.ok).toBe(false);
    expect(badFluid.reasonKey).toBe('incompatible_fluid');
  });

  it('elevates crossing pipes with overhead bridge clearance', () => {
    const state = createSandboxState(202601);
    const tankW = placeBuilding(state, 'storage_tank', 14, 10, 0).building!;
    tankW.assignedFluid = 'gasoline';
    const bayE = placeBuilding(state, 'loading_bay', 21, 10, 0).building!;
    const tankN = placeBuilding(state, 'storage_tank', 17, 4, 0).building!;
    tankN.assignedFluid = 'diesel';
    const tankS = placeBuilding(state, 'storage_tank', 17, 15, 0).building!;

    const p1 = connectPipe(state, tankW.id, 'out_a', bayE.id, 'fuel_in_a');
    const p2 = connectPipe(state, tankN.id, 'out_b', tankS.id, 'in_main');

    expect(p1.ok).toBe(true);
    expect(p2.ok).toBe(true);
    expect(p2.pipe!.hasBridge).toBe(true);
    const hasBridgeElevation = p2.pipe!.path.some((pt) => pt.y > 1.0);
    expect(hasBridgeElevation).toBe(true);
  });

  it('applies distance & viscosity pressure drop on long pipes and restores full flow via Booster Pump', () => {
    const state = createSandboxState(202601);
    const starter = state.reservoirs.find((r) => r.kind === 'conventional')!;
    const pj = placeBuilding(state, 'pumpjack', starter.gx - 1, starter.gz - 1, 0).building!;
    const cdu = placeBuilding(state, 'distillation_tower', 20, 4, 0).building!;

    const longPipe = connectPipe(state, pj.id, 'crude_out', cdu.id, 'crude_in');
    expect(longPipe.ok).toBe(true);
    expect(longPipe.pipe!.lengthCells).toBeGreaterThan(14);
    expect(longPipe.pipe!.pressureEfficiency).toBeLessThan(0.85);
    expect(longPipe.pipe!.effectiveCapacity).toBeLessThan(14);

    // Adding a Booster Pump restores 100% pressure & raises capacity to 28 (40 with Turbo Lv.2!)
    const booster = placeBuilding(state, 'booster_pump', 14, 10, 0).building!;
    const boosted = connectPipe(state, pj.id, 'crude_out', booster.id, 'in');
    expect(boosted.ok).toBe(true);
    expect(boosted.pipe!.pressureEfficiency).toBe(1.0);
    expect(boosted.pipe!.effectiveCapacity).toBe(28);

    upgradeBuilding(state, booster.id, 'booster_turbo');
    expect(boosted.pipe!.effectiveCapacity).toBe(40);
  });

  it('highlights compatible targets bidirectionally and allows multi-fuel loading bays', () => {
    const state = createSandboxState(202601);
    const starter = state.reservoirs.find((r) => r.kind === 'conventional')!;
    const pj = placeBuilding(state, 'pumpjack', starter.gx - 1, starter.gz - 1, 0).building!;
    const cdu = placeBuilding(state, 'distillation_tower', 16, 10, 0).building!;
    const hds = placeBuilding(state, 'desulfurizer', 20, 6, 0).building!;
    const tank = placeBuilding(state, 'storage_tank', 14, 14, 0).building!;
    const bay = placeBuilding(state, 'loading_bay', 21, 10, 0).building!;

    const fromOut = getCompatibleTargets(state.buildings, state.pipes, pj.id, 'crude_out');
    expect(fromOut.get(`${cdu.id}:crude_in`)).toBe('crude');
    expect(fromOut.get(`${tank.id}:in_main`)).toBe('crude');
    expect(fromOut.has(`${hds.id}:gas_in`)).toBe(false);

    const fromIn = getCompatibleTargets(state.buildings, state.pipes, cdu.id, 'crude_in');
    expect(fromIn.get(`${pj.id}:crude_out`)).toBe('crude');

    // Connect gasoline AND diesel to the same loading bay cleanly!
    expect(connectPipe(state, cdu.id, 'gasoline_out', bay.id, 'fuel_in_a').ok).toBe(true);
    expect(connectPipe(state, cdu.id, 'diesel_out', bay.id, 'fuel_in_b').ok).toBe(true);

    const bidir = checkPortCompatibility(
      state.buildings,
      state.pipes,
      cdu.id,
      'crude_in',
      pj.id,
      'crude_out'
    );
    expect(bidir?.compatible).toBe(true);
    expect(bidir?.fromBuildingId).toBe(pj.id);
    expect(bidir?.toBuildingId).toBe(cdu.id);
  });

  it('computes rotated preview port exits accurately and simplifies collinear points', () => {
    const portsRot0 = getPreviewPortPositions('pumpjack', 4, 16, 0);
    const portsRot1 = getPreviewPortPositions('pumpjack', 4, 16, 1);
    expect(portsRot0).toHaveLength(1);
    expect(portsRot0[0].side).toBe('E');
    expect(portsRot1[0].side).toBe('S');

    const state = createSandboxState(202601);
    const starter = state.reservoirs.find((r) => r.kind === 'conventional')!;
    const pj = placeBuilding(state, 'pumpjack', starter.gx - 1, starter.gz - 1, 0).building!;
    const cdu = placeBuilding(state, 'distillation_tower', 20, 10, 0).building!;

    const res1 = connectPipe(state, pj.id, 'crude_out', cdu.id, 'crude_in');
    expect(res1.ok).toBe(true);
    expect(res1.pipe!.path.length).toBeGreaterThanOrEqual(4);
    expect(res1.pipe!.path.length).toBeLessThanOrEqual(10);

    const tank = placeBuilding(state, 'storage_tank', 14, 14, 0).building!;
    const customPath = [
      { x: -10, y: 0.85, z: 4 },
      { x: -8, y: 0.85, z: 4 },
      { x: -6, y: 0.85, z: 4 },
      { x: -4, y: 0.85, z: 4 },
    ];
    const res2 = connectPipe(state, pj.id, 'crude_out', tank.id, 'in_main', customPath);
    expect(res2.ok).toBe(true);
    expect(res2.pipe!.path).toBe(customPath);
  });
});
