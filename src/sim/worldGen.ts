import { BUILDING_CATALOG, CELL_SIZE, GRID_DEPTH, GRID_WIDTH } from './catalog';
import { BuildingInstance, BuildingKind, Reservoir, ZoneType } from './types';

export function getZoneAt(gx: number): ZoneType {
  if (gx < 14) return 'oilfield';
  if (gx < 24) return 'refinery';
  if (gx < 30) return 'highway';
  return 'offshore';
}

export function createZoneGrid(): ZoneType[][] {
  const zones: ZoneType[][] = [];
  for (let gx = 0; gx < GRID_WIDTH; gx++) {
    const col: ZoneType[] = [];
    const zone = getZoneAt(gx);
    for (let gz = 0; gz < GRID_DEPTH; gz++) {
      col.push(zone);
    }
    zones.push(col);
  }
  return zones;
}

export function createInitialReservoirs(discoverAll = false): Reservoir[] {
  return [
    {
      id: 'res_conv_front',
      kind: 'conventional',
      gx: 5,
      gz: 17,
      radius: 3.1,
      depth: -3.4,
      capacity: 14000,
      remaining: 14000,
      pressure: 0.94,
      discovered: true, // Visible near the front cutaway wall from the start
    },
    {
      id: 'res_conv_mid',
      kind: 'conventional',
      gx: 8,
      gz: 10,
      radius: 3.4,
      depth: -3.6,
      capacity: 18000,
      remaining: 18000,
      pressure: 0.96,
      discovered: discoverAll,
    },
    {
      id: 'res_conv_north',
      kind: 'conventional',
      gx: 4,
      gz: 5,
      radius: 3.0,
      depth: -3.5,
      capacity: 15000,
      remaining: 15000,
      pressure: 0.92,
      discovered: discoverAll,
    },
    {
      id: 'res_shale_south',
      kind: 'shale',
      gx: 10,
      gz: 15,
      radius: 3.8,
      depth: -7.2,
      capacity: 32000,
      remaining: 32000,
      pressure: 0.98,
      discovered: discoverAll,
    },
    {
      id: 'res_shale_north',
      kind: 'shale',
      gx: 10,
      gz: 5,
      radius: 3.8,
      depth: -7.4,
      capacity: 34000,
      remaining: 34000,
      pressure: 0.98,
      discovered: discoverAll,
    },
    {
      id: 'res_offshore_south',
      kind: 'offshore',
      gx: 32,
      gz: 15,
      radius: 3.6,
      depth: -7.1,
      capacity: 52000,
      remaining: 52000,
      pressure: 1.0,
      discovered: discoverAll,
    },
    {
      id: 'res_offshore_north',
      kind: 'offshore',
      gx: 32,
      gz: 6,
      radius: 3.5,
      depth: -7.3,
      capacity: 48000,
      remaining: 48000,
      pressure: 1.0,
      discovered: discoverAll,
    },
  ];
}

export function gridToWorldX(gx: number): number {
  return (gx - GRID_WIDTH / 2 + 0.5) * CELL_SIZE;
}

export function gridToWorldZ(gz: number): number {
  return (gz - GRID_DEPTH / 2 + 0.5) * CELL_SIZE;
}

export function worldToGrid(wx: number, wz: number): { gx: number; gz: number } {
  const gx = Math.floor(wx / CELL_SIZE + GRID_WIDTH / 2);
  const gz = Math.floor(wz / CELL_SIZE + GRID_DEPTH / 2);
  return { gx, gz };
}

export function getRotatedSize(kind: BuildingKind, rotation: 0 | 1 | 2 | 3): { w: number; d: number } {
  const base = BUILDING_CATALOG[kind].size;
  return rotation % 2 === 0 ? { w: base.w, d: base.d } : { w: base.d, d: base.w };
}

export function isHighwayRoadCell(gx: number, gz: number): boolean {
  // Highway runs along X=25..26 across all Z, while gas station sits at X=27..30 (actually 26..29)
  return gx >= 24 && gx <= 25 && gz >= 0 && gz < GRID_DEPTH;
}

export function findMatchingReservoir(
  kind: BuildingKind,
  gx: number,
  gz: number,
  rotation: 0 | 1 | 2 | 3,
  reservoirs: Reservoir[]
): Reservoir | undefined {
  const size = getRotatedSize(kind, rotation);
  const cx = gx + size.w / 2;
  const cz = gz + size.d / 2;
  const targetKind =
    kind === 'pumpjack'
      ? 'conventional'
      : kind === 'fracking_rig'
        ? 'shale'
        : kind === 'offshore_rig'
          ? 'offshore'
          : null;
  if (!targetKind) return undefined;

  let best: Reservoir | undefined;
  let bestDist = Infinity;
  for (const res of reservoirs) {
    if (res.kind !== targetKind || !res.discovered || res.remaining <= 0) continue;
    const dx = cx - (res.gx + 0.5);
    const dz = cz - (res.gz + 0.5);
    const dist = Math.hypot(dx, dz);
    if (dist <= res.radius + 0.7 && dist < bestDist) {
      bestDist = dist;
      best = res;
    }
  }
  return best;
}

export function canPlaceBuilding(
  kind: BuildingKind,
  gx: number,
  gz: number,
  rotation: 0 | 1 | 2 | 3,
  buildings: BuildingInstance[],
  zones: ZoneType[][],
  reservoirs: Reservoir[]
): { ok: boolean; reasonKey?: string; reservoirId?: string } {
  const entry = BUILDING_CATALOG[kind];
  const { w, d } = getRotatedSize(kind, rotation);

  if (gx < 0 || gz < 0 || gx + w > GRID_WIDTH || gz + d > GRID_DEPTH) {
    return { ok: false, reasonKey: 'out_of_bounds' };
  }

  for (let x = gx; x < gx + w; x++) {
    for (let z = gz; z < gz + d; z++) {
      const zone = zones[x][z];
      if (!entry.allowedZones.includes(zone)) {
        return { ok: false, reasonKey: 'wrong_zone' };
      }
      if (isHighwayRoadCell(x, z) && kind !== 'gas_station') {
        return { ok: false, reasonKey: 'blocked_by_road' };
      }
    }
  }

  // Check overlap with existing buildings
  for (const b of buildings) {
    const bSize = getRotatedSize(b.kind, b.rotation);
    const overlapX = gx < b.gx + bSize.w && gx + w > b.gx;
    const overlapZ = gz < b.gz + bSize.d && gz + d > b.gz;
    if (overlapX && overlapZ) {
      return { ok: false, reasonKey: 'overlap' };
    }
  }

  if (kind === 'pumpjack' || kind === 'fracking_rig' || kind === 'offshore_rig') {
    const match = findMatchingReservoir(kind, gx, gz, rotation, reservoirs);
    if (!match) {
      return { ok: false, reasonKey: 'no_reservoir' };
    }
    return { ok: true, reservoirId: match.id };
  }

  return { ok: true };
}
