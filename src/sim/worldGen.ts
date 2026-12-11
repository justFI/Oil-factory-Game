import {
  BUILDING_CATALOG,
  CELL_SIZE,
  CRUDE_GRADE_META,
  GRID_DEPTH,
  GRID_WIDTH,
  SCENARIO_CATALOG,
} from './catalog';
import { BuildingInstance, BuildingKind, Reservoir, ScenarioId, ZoneType } from './types';

export function createSeededRng(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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

/** Deterministic showcase reservoir layout matched to the prebuilt Exploded Works demo */
export function createShowcaseReservoirs(): Reservoir[] {
  return [
    {
      id: 'res_conv_front',
      kind: 'conventional',
      grade: 'medium',
      sulfur: 0.45,
      decayRate: 1.0,
      gx: 5,
      gz: 17,
      radius: 3.1,
      depth: -3.4,
      capacity: 15000,
      remaining: 15000,
      pressure: 0.94,
      discovered: true,
    },
    {
      id: 'res_conv_mid',
      kind: 'conventional',
      grade: 'medium',
      sulfur: 0.48,
      decayRate: 1.0,
      gx: 8,
      gz: 10,
      radius: 3.4,
      depth: -3.6,
      capacity: 18000,
      remaining: 18000,
      pressure: 0.96,
      discovered: true,
    },
    {
      id: 'res_conv_north',
      kind: 'conventional',
      grade: 'medium',
      sulfur: 0.44,
      decayRate: 1.0,
      gx: 4,
      gz: 5,
      radius: 3.0,
      depth: -3.5,
      capacity: 15000,
      remaining: 15000,
      pressure: 0.92,
      discovered: true,
    },
    {
      id: 'res_shale_south',
      kind: 'shale',
      grade: 'light',
      sulfur: 0.16,
      decayRate: 1.8,
      gx: 10,
      gz: 15,
      radius: 3.8,
      depth: -7.2,
      capacity: 30000,
      remaining: 30000,
      pressure: 0.98,
      discovered: true,
    },
    {
      id: 'res_shale_north',
      kind: 'shale',
      grade: 'light',
      sulfur: 0.14,
      decayRate: 1.85,
      gx: 10,
      gz: 5,
      radius: 3.8,
      depth: -7.4,
      capacity: 32000,
      remaining: 32000,
      pressure: 0.98,
      discovered: true,
    },
    {
      id: 'res_offshore_south',
      kind: 'offshore',
      grade: 'heavy',
      sulfur: 0.86,
      decayRate: 0.48,
      gx: 32,
      gz: 15,
      radius: 3.6,
      depth: -7.1,
      capacity: 52000,
      remaining: 52000,
      pressure: 1.0,
      discovered: true,
    },
    {
      id: 'res_offshore_north',
      kind: 'offshore',
      grade: 'heavy',
      sulfur: 0.88,
      decayRate: 0.45,
      gx: 32,
      gz: 6,
      radius: 3.5,
      depth: -7.3,
      capacity: 48000,
      remaining: 48000,
      pressure: 1.0,
      discovered: true,
    },
  ];
}

/** Seeded procedural geology tailored to each campaign scenario */
export function createReservoirsForScenario(
  scenarioId: ScenarioId,
  seed: number,
  discoverAll = false
): Reservoir[] {
  const scenario = SCENARIO_CATALOG[scenarioId];
  const prof = scenario.reservoirProfile;
  const rng = createSeededRng(seed);
  const reservoirs: Reservoir[] = [];

  const clampSulfur = (val: number) => Math.max(0.1, Math.min(0.98, Number(val.toFixed(2))));

  const pickSpot = (
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    minDist: number,
    fallback: { gx: number; gz: number }
  ): { gx: number; gz: number } => {
    for (let attempt = 0; attempt < 48; attempt++) {
      const gx = minX + Math.floor(rng() * (maxX - minX + 1));
      const gz = minZ + Math.floor(rng() * (maxZ - minZ + 1));
      const ok = reservoirs.every((r) => Math.hypot(r.gx - gx, r.gz - gz) >= minDist);
      if (ok) return { gx, gz };
    }
    return fallback;
  };

  // 1. Conventional onshore reservoirs (first one always near front cutaway wall & discovered!)
  for (let i = 0; i < prof.conventional; i++) {
    const isStarter = i === 0;
    const spot = isStarter
      ? {
          gx: scenarioId === 'texas_pioneer' && seed === scenario.defaultSeed ? 5 : 3 + Math.floor(rng() * 5),
          gz: scenarioId === 'texas_pioneer' && seed === scenario.defaultSeed ? 17 : 16 + Math.floor(rng() * 3),
        }
      : pickSpot(2, 11, 3, 18, 5.2, { gx: 4 + (i * 3) % 7, gz: 5 + (i * 5) % 12 });

    const cap = Math.round(13500 + rng() * 6500);
    const meta = CRUDE_GRADE_META.medium;
    reservoirs.push({
      id: isStarter ? 'res_conv_front' : `res_conv_${i + 1}`,
      kind: 'conventional',
      grade: 'medium',
      sulfur: clampSulfur(meta.defaultSulfur + prof.heavySulfurBias + (rng() - 0.5) * 0.12),
      decayRate: Number((meta.defaultDecay * (0.9 + rng() * 0.2)).toFixed(2)),
      gx: spot.gx,
      gz: spot.gz,
      radius: Number((3.0 + rng() * 0.55).toFixed(2)),
      depth: Number((-3.3 - rng() * 0.5).toFixed(2)),
      capacity: cap,
      remaining: cap,
      pressure: Number((0.9 + rng() * 0.08).toFixed(2)),
      discovered: discoverAll || isStarter,
    });
  }

  // 2. Deep shale light sweet reservoirs
  for (let i = 0; i < prof.shale; i++) {
    const spot = pickSpot(3, 11, 3, 18, 4.6, { gx: 9, gz: 4 + i * 5 });
    const cap = Math.round((25000 + rng() * 11000) * prof.shaleRichness);
    const meta = CRUDE_GRADE_META.light;
    const isStarterFallback = reservoirs.length === 0 && i === 0;
    reservoirs.push({
      id: `res_shale_${i + 1}`,
      kind: 'shale',
      grade: 'light',
      sulfur: clampSulfur(meta.defaultSulfur + Math.max(0, prof.heavySulfurBias * 0.5) + (rng() - 0.5) * 0.06),
      decayRate: Number((meta.defaultDecay * (0.9 + rng() * 0.25)).toFixed(2)),
      gx: spot.gx,
      gz: spot.gz,
      radius: Number((3.4 + rng() * 0.55).toFixed(2)),
      depth: Number((-7.0 - rng() * 0.6).toFixed(2)),
      capacity: cap,
      remaining: cap,
      pressure: Number((0.95 + rng() * 0.05).toFixed(2)),
      discovered: discoverAll || isStarterFallback || (scenarioId === 'permian_shale' && i === 0),
    });
  }

  // 3. Offshore heavy sour reservoirs (leave top/bottom corridor room for Export Terminal!)
  const offshoreSlots = [
    { gx: 32, gz: 15 },
    { gx: 32, gz: 6 },
    { gx: 33, gz: 11 },
    { gx: 31, gz: 18 },
  ];
  for (let i = 0; i < prof.offshore; i++) {
    const fallback = offshoreSlots[i % offshoreSlots.length];
    const spot = pickSpot(31, 33, 4, 18, 4.4, fallback);
    const cap = Math.round(44000 + rng() * 16000);
    const meta = CRUDE_GRADE_META.heavy;
    reservoirs.push({
      id: `res_offshore_${i + 1}`,
      kind: 'offshore',
      grade: 'heavy',
      sulfur: clampSulfur(meta.defaultSulfur + prof.heavySulfurBias + (rng() - 0.5) * 0.08),
      decayRate: Number((meta.defaultDecay * (0.9 + rng() * 0.2)).toFixed(2)),
      gx: spot.gx,
      gz: spot.gz,
      radius: Number((3.4 + rng() * 0.45).toFixed(2)),
      depth: Number((-6.9 - rng() * 0.6).toFixed(2)),
      capacity: cap,
      remaining: cap,
      pressure: 1.0,
      discovered: discoverAll || (scenarioId === 'north_sea_crisis' && i === 0),
    });
  }

  return reservoirs;
}

export function createInitialReservoirs(discoverAll = false): Reservoir[] {
  return createReservoirsForScenario(
    'texas_pioneer',
    SCENARIO_CATALOG.texas_pioneer.defaultSeed,
    discoverAll
  );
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
