import { describe, expect, it } from 'vitest';
import { GRID_DEPTH, GRID_WIDTH } from '../src/sim/catalog';
import {
  canPlaceBuilding,
  createInitialReservoirs,
  createReservoirsForScenario,
  createZoneGrid,
  getZoneAt,
} from '../src/sim/worldGen';

describe('worldGen & seeded procedural geology', () => {
  it('generates a 36x22 4-zone grid cleanly', () => {
    const zones = createZoneGrid();
    expect(zones).toHaveLength(GRID_WIDTH);
    expect(zones[0]).toHaveLength(GRID_DEPTH);
    expect(getZoneAt(0)).toBe('oilfield');
    expect(getZoneAt(15)).toBe('refinery');
    expect(getZoneAt(25)).toBe('highway');
    expect(getZoneAt(31)).toBe('offshore');
  });

  it('generates deterministic seeded geology with distinct crude grades & sulfur', () => {
    const a = createReservoirsForScenario('texas_pioneer', 777123, false);
    const b = createReservoirsForScenario('texas_pioneer', 777123, false);
    const c = createReservoirsForScenario('texas_pioneer', 999456, false);

    expect(a).toEqual(b);
    expect(a.map((r) => `${r.gx},${r.gz}`)).not.toEqual(c.map((r) => `${r.gx},${r.gz}`));

    const conv = a.filter((r) => r.kind === 'conventional');
    const shale = a.filter((r) => r.kind === 'shale');
    const offshore = a.filter((r) => r.kind === 'offshore');
    expect(conv).toHaveLength(3);
    expect(shale).toHaveLength(2);
    expect(offshore).toHaveLength(2);
    expect(conv[0].grade).toBe('medium');
    expect(shale[0].grade).toBe('light');
    expect(offshore[0].grade).toBe('heavy');
    expect(offshore[0].sulfur).toBeGreaterThan(shale[0].sulfur);
    expect(a[0].discovered).toBe(true);
  });

  it('validates zone, reservoir & offshore Export Terminal placement rules', () => {
    const zones = createZoneGrid();
    const reservoirs = createInitialReservoirs(true);

    const conv = reservoirs.find((r) => r.kind === 'conventional')!;
    const okPump = canPlaceBuilding('pumpjack', conv.gx - 1, conv.gz - 1, 0, [], zones, reservoirs);
    expect(okPump.ok).toBe(true);
    expect(okPump.reservoirId).toBe(conv.id);

    const badZone = canPlaceBuilding('pumpjack', 16, 10, 0, [], zones, reservoirs);
    expect(badZone.ok).toBe(false);
    expect(badZone.reasonKey).toBe('wrong_zone');

    const off = reservoirs.find((r) => r.kind === 'offshore')!;
    const okOffshore = canPlaceBuilding(
      'offshore_rig',
      Math.max(30, Math.min(33, off.gx - 1)),
      Math.max(0, Math.min(19, off.gz - 1)),
      0,
      [],
      zones,
      reservoirs
    );
    expect(okOffshore.ok).toBe(true);
    expect(okOffshore.reservoirId).toBe(off.id);

    // Export terminal can be placed offshore WITHOUT requiring a reservoir underneath!
    const okExport = canPlaceBuilding('export_terminal', 31, 1, 0, [], zones, reservoirs);
    expect(okExport.ok).toBe(true);
  });
});
