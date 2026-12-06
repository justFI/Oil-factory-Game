import { describe, expect, it } from 'vitest';
import { GRID_DEPTH, GRID_WIDTH } from '../src/sim/catalog';
import { canPlaceBuilding, createInitialReservoirs, createZoneGrid, getZoneAt } from '../src/sim/worldGen';

describe('worldGen', () => {
  it('generates a 36x22 4-zone grid cleanly', () => {
    const zones = createZoneGrid();
    expect(zones).toHaveLength(GRID_WIDTH);
    expect(zones[0]).toHaveLength(GRID_DEPTH);
    expect(getZoneAt(0)).toBe('oilfield');
    expect(getZoneAt(15)).toBe('refinery');
    expect(getZoneAt(25)).toBe('highway');
    expect(getZoneAt(31)).toBe('offshore');
  });

  it('creates 7 distinct reservoirs across onshore, shale, and offshore', () => {
    const reservoirs = createInitialReservoirs(false);
    expect(reservoirs).toHaveLength(7);
    expect(reservoirs.filter((r) => r.kind === 'conventional')).toHaveLength(3);
    expect(reservoirs.filter((r) => r.kind === 'shale')).toHaveLength(2);
    expect(reservoirs.filter((r) => r.kind === 'offshore')).toHaveLength(2);
    // Front edge conventional reservoir is visible from the start
    expect(reservoirs[0].discovered).toBe(true);
  });

  it('validates zone & reservoir constraints for building placement', () => {
    const zones = createZoneGrid();
    const reservoirs = createInitialReservoirs(true);

    // Pumpjack placed above discovered conventional reservoir succeeds
    const okPump = canPlaceBuilding('pumpjack', 4, 16, 0, [], zones, reservoirs);
    expect(okPump.ok).toBe(true);
    expect(okPump.reservoirId).toBe('res_conv_front');

    // Pumpjack on refinery concrete is rejected
    const badZone = canPlaceBuilding('pumpjack', 16, 10, 0, [], zones, reservoirs);
    expect(badZone.ok).toBe(false);
    expect(badZone.reasonKey).toBe('wrong_zone');

    // Offshore rig only works over offshore reservoir
    const okOffshore = canPlaceBuilding('offshore_rig', 31, 14, 0, [], zones, reservoirs);
    expect(okOffshore.ok).toBe(true);
    expect(okOffshore.reservoirId).toBe('res_offshore_south');
  });
});
