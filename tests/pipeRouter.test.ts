import { describe, expect, it } from 'vitest';
import { connectPipe, placeBuilding } from '../src/sim/engine';
import {
  checkPortCompatibility,
  getCompatibleTargets,
  getPreviewPortPositions,
} from '../src/sim/pipeRouter';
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

  it('highlights compatible targets bidirectionally (OUT->IN and IN->OUT) and excludes incompatible ports', () => {
    const state = createSandboxState();
    const pj = placeBuilding(state, 'pumpjack', 4, 16, 0).building!;
    const cdu = placeBuilding(state, 'distillation_tower', 16, 10, 0).building!;
    const hds = placeBuilding(state, 'desulfurizer', 20, 6, 0).building!;
    const tank = placeBuilding(state, 'storage_tank', 14, 14, 0).building!;

    // Selecting pumpjack crude_out should highlight CDU crude_in and empty tank in_main, NOT HDS gas_in
    const fromOut = getCompatibleTargets(state.buildings, state.pipes, pj.id, 'crude_out');
    expect(fromOut.get(`${cdu.id}:crude_in`)).toBe('crude');
    expect(fromOut.get(`${tank.id}:in_main`)).toBe('crude');
    expect(fromOut.has(`${hds.id}:gas_in`)).toBe(false);

    // Selecting CDU crude_in FIRST (reverse order) should highlight pumpjack crude_out!
    const fromIn = getCompatibleTargets(state.buildings, state.pipes, cdu.id, 'crude_in');
    expect(fromIn.get(`${pj.id}:crude_out`)).toBe('crude');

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

  it('computes rotated preview port exits accurately for ghost placement', () => {
    const portsRot0 = getPreviewPortPositions('pumpjack', 4, 16, 0);
    const portsRot1 = getPreviewPortPositions('pumpjack', 4, 16, 1);
    expect(portsRot0).toHaveLength(1);
    expect(portsRot0[0].side).toBe('E');
    expect(portsRot1[0].side).toBe('S');
  });

  it('simplifies collinear points on long runs and reuses precomputed paths in connectPipe', () => {
    const state = createSandboxState();
    const pj = placeBuilding(state, 'pumpjack', 2, 16, 0).building!;
    const cdu = placeBuilding(state, 'distillation_tower', 20, 10, 0).building!;

    const res1 = connectPipe(state, pj.id, 'crude_out', cdu.id, 'crude_in');
    expect(res1.ok).toBe(true);
    // Long 20+ cell Manhattan run should simplify down to port stubs + turns (far fewer than 20 points)
    expect(res1.pipe!.path.length).toBeGreaterThanOrEqual(4);
    expect(res1.pipe!.path.length).toBeLessThanOrEqual(10);

    // Precomputed path reuse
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

