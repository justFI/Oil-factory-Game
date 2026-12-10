import { BUILDING_CATALOG } from './catalog';
import { stepMarket } from './market';
import { getBuildingPortInfo, resolveConnectionFluid, routePipePath } from './pipeRouter';
import {
  BuildingInstance,
  BuildingKind,
  FluidType,
  MilestoneTask,
  PipeEdge,
  PipePoint,
  SimulationState,
} from './types';
import { canPlaceBuilding, findMatchingReservoir } from './worldGen';

export function createInitialMilestones(): MilestoneTask[] {
  return [
    // Stage 1
    {
      id: 'm1_survey',
      stage: 1,
      labelZh: '使用地震波勘探发现至少 2 处油藏',
      labelEn: 'Discover at least 2 reservoirs with Seismic Survey',
      current: 1,
      target: 2,
      completed: false,
    },
    {
      id: 'm1_distill',
      stage: 1,
      labelZh: '建成常压分馏塔并用「智能连管 (P)」连通抽油机',
      labelEn: 'Build Distiller & auto-route Smart Pipe (P) from Pumpjack',
      current: 0,
      target: 1,
      completed: false,
    },
    {
      id: 'm1_sell',
      stage: 1,
      labelZh: '经装车台发车并在加油站累计售出 80 桶燃油',
      labelEn: 'Sell 80 bbl at the Retail Gas Station via Loading Bay',
      current: 0,
      target: 80,
      completed: false,
    },
    // Stage 2
    {
      id: 'm2_cracker',
      stage: 2,
      labelZh: '建成催化裂化装置 (FCC) 转化塔底重油',
      labelEn: 'Build a Catalytic Cracker (FCC) to convert heavy oil',
      current: 0,
      target: 1,
      completed: false,
    },
    {
      id: 'm2_premium',
      stage: 2,
      labelZh: '通过脱硫调和单元售出 120 桶精制高标汽油',
      labelEn: 'Sell 120 bbl Ultra-Low Sulfur Gasoline via Desulfurizer',
      current: 0,
      target: 120,
      completed: false,
    },
    // Stage 3
    {
      id: 'm3_frack',
      stage: 3,
      labelZh: '钻探深层页岩油带并建成水力压裂水平井',
      labelEn: 'Discover deep shale and build a Hydraulic Fracking Rig',
      current: 0,
      target: 1,
      completed: false,
    },
    {
      id: 'm3_rate',
      stage: 3,
      labelZh: '单秒原油总抽采速率突破 28 bbl/s',
      labelEn: 'Reach 28 bbl/s total crude extraction rate',
      current: 0,
      target: 28,
      completed: false,
    },
    // Stage 4
    {
      id: 'm4_offshore',
      stage: 4,
      labelZh: '在近海大陆架建成海上钻井平台并接入管网',
      labelEn: 'Build an Offshore Drilling Platform and pipe crude ashore',
      current: 0,
      target: 1,
      completed: false,
    },
    {
      id: 'm4_revenue',
      stage: 4,
      labelZh: '累计燃油总营收突破 $250,000',
      labelEn: 'Achieve $250,000 cumulative fuel sales revenue',
      current: 0,
      target: 250000,
      completed: false,
    },
  ];
}

function getBufferAmount(b: BuildingInstance, fluid: FluidType): number {
  return b.buffers[fluid] ?? 0;
}

function addBufferAmount(b: BuildingInstance, fluid: FluidType, amount: number, cap: number): number {
  const cur = b.buffers[fluid] ?? 0;
  const accepted = Math.max(0, Math.min(amount, cap - cur));
  if (accepted > 0) {
    b.buffers[fluid] = cur + accepted;
  }
  return accepted;
}

function takeBufferAmount(b: BuildingInstance, fluid: FluidType, amount: number): number {
  const cur = b.buffers[fluid] ?? 0;
  const taken = Math.max(0, Math.min(amount, cur));
  if (taken > 0) {
    b.buffers[fluid] = cur - taken;
  }
  return taken;
}

function getTotalStored(b: BuildingInstance): number {
  let total = 0;
  for (const v of Object.values(b.buffers)) {
    if (typeof v === 'number') total += v;
  }
  return total;
}

function getSellablePrice(state: SimulationState, fluid: FluidType): number {
  switch (fluid) {
    case 'gasoline':
      return state.prices.gasoline;
    case 'premium_gasoline':
      return state.prices.premium_gasoline;
    case 'diesel':
      return state.prices.diesel;
    case 'lpg':
      return state.prices.lpg;
    default:
      return 0;
  }
}

export function performSeismicSurvey(state: SimulationState, gx: number, gz: number): {
  cost: number;
  discoveredIds: string[];
} {
  const surveyCost = 450;
  if (!state.infiniteCash && state.cash < surveyCost) {
    return { cost: 0, discoveredIds: [] };
  }
  if (!state.infiniteCash) {
    state.cash -= surveyCost;
    state.stats.totalExpenses += surveyCost;
  }

  const discoveredIds: string[] = [];
  for (const res of state.reservoirs) {
    const dist = Math.hypot(res.gx - gx, res.gz - gz);
    if (dist <= 6.2 && !res.discovered) {
      res.discovered = true;
      discoveredIds.push(res.id);
    }
  }

  const id = `ping_${state.nextEntityId++}`;
  state.seismicPings.push({ id, gx, gz, age: 0, foundCount: discoveredIds.length });
  return { cost: surveyCost, discoveredIds };
}

export function placeBuilding(
  state: SimulationState,
  kind: BuildingKind,
  gx: number,
  gz: number,
  rotation: 0 | 1 | 2 | 3
): { ok: boolean; building?: BuildingInstance; reasonKey?: string } {
  const entry = BUILDING_CATALOG[kind];
  if (state.mode === 'career' && entry.unlockStage > state.stageUnlockedMax) {
    return { ok: false, reasonKey: 'locked_stage' };
  }
  if (!state.infiniteCash && state.cash < entry.cost) {
    return { ok: false, reasonKey: 'insufficient_funds' };
  }

  const check = canPlaceBuilding(kind, gx, gz, rotation, state.buildings, state.zones, state.reservoirs);
  if (!check.ok) {
    return { ok: false, reasonKey: check.reasonKey };
  }

  if (!state.infiniteCash) {
    state.cash -= entry.cost;
    state.stats.totalExpenses += entry.cost;
  }

  const building: BuildingInstance = {
    id: `bld_${state.nextEntityId++}`,
    kind,
    gx,
    gz,
    rotation,
    level: 1,
    buffers: {},
    reservoirId: check.reservoirId,
    efficiency: 0,
    lastInputRate: 0,
    lastOutputRate: 0,
    totalProcessed: 0,
  };
  state.buildings.push(building);
  return { ok: true, building };
}

export function upgradeBuilding(state: SimulationState, buildingId: string): boolean {
  const b = state.buildings.find((x) => x.id === buildingId);
  if (!b || b.level >= 2) return false;
  const entry = BUILDING_CATALOG[b.kind];
  if (!state.infiniteCash && state.cash < entry.upgradeCost) return false;

  if (!state.infiniteCash) {
    state.cash -= entry.upgradeCost;
    state.stats.totalExpenses += entry.upgradeCost;
  }
  b.level = 2;
  return true;
}

export function demolishBuilding(state: SimulationState, buildingId: string): number {
  const idx = state.buildings.findIndex((b) => b.id === buildingId);
  if (idx === -1) return 0;
  const b = state.buildings[idx];
  const entry = BUILDING_CATALOG[b.kind];
  if (!entry.deletable) return 0;

  const refund = Math.round(entry.cost * 0.8 + (b.level === 2 ? entry.upgradeCost * 0.8 : 0));
  if (!state.infiniteCash) {
    state.cash += refund;
  }
  state.buildings.splice(idx, 1);
  state.pipes = state.pipes.filter((p) => p.fromBuildingId !== buildingId && p.toBuildingId !== buildingId);
  state.trucks = state.trucks.filter((t) => t.fromBuildingId !== buildingId);
  return refund;
}

export function connectPipe(
  state: SimulationState,
  fromBuildingId: string,
  fromPortId: string,
  toBuildingId: string,
  toPortId: string,
  precomputedPath?: PipePoint[]
): { ok: boolean; pipe?: PipeEdge; reasonKey?: string } {
  if (fromBuildingId === toBuildingId) return { ok: false, reasonKey: 'same_building' };

  const fromB = state.buildings.find((b) => b.id === fromBuildingId);
  const toB = state.buildings.find((b) => b.id === toBuildingId);
  if (!fromB || !toB) return { ok: false, reasonKey: 'missing_building' };

  const fromInfo = getBuildingPortInfo(fromB, fromPortId);
  const toInfo = getBuildingPortInfo(toB, toPortId);
  if (!fromInfo || !toInfo) return { ok: false, reasonKey: 'missing_port' };

  const duplicate = state.pipes.some(
    (p) =>
      p.fromBuildingId === fromBuildingId &&
      p.fromPortId === fromPortId &&
      p.toBuildingId === toBuildingId &&
      p.toPortId === toPortId
  );
  if (duplicate) return { ok: false, reasonKey: 'duplicate_pipe' };

  // Resolve fluid (allow generic source without fixed produces if target has unique fluid)
  let fluid = resolveConnectionFluid(fromB, fromInfo.port, toB, toInfo.port);
  if (
    !fluid &&
    !fromInfo.port.produces &&
    !fromB.assignedFluid &&
    fromInfo.port.direction === 'out' &&
    toInfo.port.direction === 'in'
  ) {
    if (toInfo.port.accepts.length === 1) {
      fluid = toInfo.port.accepts[0];
    }
  }
  if (!fluid) {
    return { ok: false, reasonKey: 'incompatible_fluid' };
  }

  const path =
    precomputedPath && precomputedPath.length >= 2
      ? precomputedPath
      : routePipePath(fromB, fromPortId, toB, toPortId, state.buildings, state.pipes);
  if (!path) return { ok: false, reasonKey: 'no_route' };

  // Lock generic building fluid types on connection
  if (
    (fromB.kind === 'storage_tank' || fromB.kind === 'booster_pump') &&
    !fromB.assignedFluid
  ) {
    fromB.assignedFluid = fluid;
  }
  if (
    (toB.kind === 'storage_tank' || toB.kind === 'booster_pump' || toB.kind === 'loading_bay') &&
    !toB.assignedFluid
  ) {
    toB.assignedFluid = fluid;
  }

  const capacity =
    fromB.kind === 'booster_pump' || toB.kind === 'booster_pump' ? 28 : 16;

  const pipe: PipeEdge = {
    id: `pipe_${state.nextEntityId++}`,
    fromBuildingId,
    fromPortId,
    toBuildingId,
    toPortId,
    fluid,
    path,
    capacity,
    flowRate: 0,
    stalled: false,
  };
  state.pipes.push(pipe);
  return { ok: true, pipe };
}

export function removePipe(state: SimulationState, pipeId: string): boolean {
  const len = state.pipes.length;
  state.pipes = state.pipes.filter((p) => p.id !== pipeId);
  return state.pipes.length < len;
}

export function stepSimulation(state: SimulationState, dt: number): void {
  state.timeSec += dt;
  stepMarket(state, dt);

  // Advance seismic pings visual timer
  for (const ping of state.seismicPings) {
    ping.age += dt;
  }
  state.seismicPings = state.seismicPings.filter((p) => p.age < 3.5);

  const buildingMap = new Map<string, BuildingInstance>();
  for (const b of state.buildings) {
    buildingMap.set(b.id, b);
    b.lastInputRate = 0;
    b.lastOutputRate = 0;
    b.alertKey = undefined;
  }

  let totalCrudeRate = 0;
  let totalRefinedRate = 0;
  let stepExpenses = 0;
  let stepRevenue = 0;

  // 1. Upkeep & Extraction
  for (const b of state.buildings) {
    const entry = BUILDING_CATALOG[b.kind];
    const lvlMult = b.level === 2 ? 1.55 : 1.0;
    const upkeep = entry.upkeepPerSec * (b.level === 2 ? 1.35 : 1.0) * dt;
    stepExpenses += upkeep;

    if (b.kind === 'pumpjack' || b.kind === 'fracking_rig' || b.kind === 'offshore_rig') {
      let res = state.reservoirs.find((r) => r.id === b.reservoirId);
      if (!res) {
        res = findMatchingReservoir(b.kind, b.gx, b.gz, b.rotation, state.reservoirs);
        if (res) b.reservoirId = res.id;
      }

      if (!res || res.remaining <= 0.01) {
        b.efficiency = 0;
        b.alertKey = 'reservoir_depleted';
        continue;
      }

      const cap = entry.tankCapacity * lvlMult;
      const curCrude = getBufferAmount(b, 'crude');
      const space = Math.max(0, cap - curCrude);
      const maxExtract = entry.baseRate * lvlMult * res.pressure * dt;
      const extracted = Math.min(maxExtract, res.remaining, space);

      if (extracted > 0) {
        res.remaining -= extracted;
        res.pressure = Math.max(0.28, 0.28 + 0.72 * (res.remaining / res.capacity));
        addBufferAmount(b, 'crude', extracted, cap);
        b.totalProcessed += extracted;
        b.lastOutputRate = extracted / dt;
        b.efficiency = Math.min(1, b.lastOutputRate / (entry.baseRate * lvlMult));
        totalCrudeRate += b.lastOutputRate;
        state.stats.totalCrudeExtracted += extracted;
      } else {
        b.efficiency = 0;
        b.alertKey = space < 0.5 ? 'output_full' : 'idle';
      }
    }
  }

  // 2. Refining & Processing
  for (const b of state.buildings) {
    const entry = BUILDING_CATALOG[b.kind];
    const lvlMult = b.level === 2 ? 1.55 : 1.0;
    const cap = entry.tankCapacity * lvlMult;

    if (b.kind === 'distillation_tower') {
      const crudeAvail = getBufferAmount(b, 'crude');
      const maxProcess = Math.min(crudeAvail, entry.baseRate * lvlMult * dt);
      if (maxProcess <= 0.001) {
        b.efficiency = 0;
        b.alertKey = 'no_crude_feed';
        continue;
      }

      // Check headroom across all 4 fractions to preserve strict mass balance
      const lpgHead = Math.max(0, cap - getBufferAmount(b, 'lpg')) / 0.15;
      const gasHead = Math.max(0, cap - getBufferAmount(b, 'gasoline')) / 0.35;
      const dslHead = Math.max(0, cap - getBufferAmount(b, 'diesel')) / 0.25;
      const hvyHead = Math.max(0, cap - getBufferAmount(b, 'heavy_oil')) / 0.25;

      const minHead = Math.min(lpgHead, gasHead, dslHead, hvyHead);
      const processed = Math.min(maxProcess, minHead);

      if (processed > 0.001) {
        takeBufferAmount(b, 'crude', processed);
        addBufferAmount(b, 'lpg', processed * 0.15, cap);
        addBufferAmount(b, 'gasoline', processed * 0.35, cap);
        addBufferAmount(b, 'diesel', processed * 0.25, cap);
        addBufferAmount(b, 'heavy_oil', processed * 0.25, cap);

        b.totalProcessed += processed;
        b.lastInputRate = processed / dt;
        b.lastOutputRate = processed / dt;
        b.efficiency = Math.min(1, b.lastOutputRate / (entry.baseRate * lvlMult));
        totalRefinedRate += processed / dt;
      } else {
        b.efficiency = 0;
      }

      if (cap - getBufferAmount(b, 'heavy_oil') < 10) b.alertKey = 'heavy_oil_backed_up';
      else if (cap - getBufferAmount(b, 'lpg') < 10) b.alertKey = 'lpg_backed_up';
      else if (cap - getBufferAmount(b, 'gasoline') < 10) b.alertKey = 'gasoline_backed_up';
      else if (cap - getBufferAmount(b, 'diesel') < 10) b.alertKey = 'diesel_backed_up';
    } else if (b.kind === 'cat_cracker') {
      const heavyAvail = getBufferAmount(b, 'heavy_oil');
      const maxProcess = Math.min(heavyAvail, entry.baseRate * lvlMult * dt);
      if (maxProcess <= 0.001) {
        b.efficiency = 0;
        b.alertKey = 'no_heavy_feed';
        continue;
      }

      const gasHead = Math.max(0, cap - getBufferAmount(b, 'gasoline')) / 0.65;
      const dslHead = Math.max(0, cap - getBufferAmount(b, 'diesel')) / 0.25;
      const lpgHead = Math.max(0, cap - getBufferAmount(b, 'lpg')) / 0.10;
      const processed = Math.min(maxProcess, gasHead, dslHead, lpgHead);

      if (processed > 0.001) {
        takeBufferAmount(b, 'heavy_oil', processed);
        addBufferAmount(b, 'gasoline', processed * 0.65, cap);
        addBufferAmount(b, 'diesel', processed * 0.25, cap);
        addBufferAmount(b, 'lpg', processed * 0.10, cap);

        b.totalProcessed += processed;
        b.lastInputRate = processed / dt;
        b.lastOutputRate = processed / dt;
        b.efficiency = Math.min(1, b.lastOutputRate / (entry.baseRate * lvlMult));
        totalRefinedRate += processed / dt;
      } else {
        b.efficiency = 0;
        b.alertKey = 'output_full';
      }
    } else if (b.kind === 'desulfurizer') {
      const gasAvail = getBufferAmount(b, 'gasoline');
      const maxProcess = Math.min(gasAvail, entry.baseRate * lvlMult * dt);
      if (maxProcess <= 0.001) {
        b.efficiency = 0;
        b.alertKey = 'no_gasoline_feed';
        continue;
      }

      const premHead = Math.max(0, cap - getBufferAmount(b, 'premium_gasoline')) / 0.96;
      const processed = Math.min(maxProcess, premHead);
      if (processed > 0.001) {
        takeBufferAmount(b, 'gasoline', processed);
        addBufferAmount(b, 'premium_gasoline', processed * 0.96, cap);
        b.totalProcessed += processed;
        b.lastInputRate = processed / dt;
        b.lastOutputRate = (processed * 0.96) / dt;
        b.efficiency = Math.min(1, b.lastInputRate / (entry.baseRate * lvlMult));
      } else {
        b.efficiency = 0;
        b.alertKey = 'output_full';
      }
    } else if (b.kind === 'flare_stack') {
      const rateCap = entry.baseRate * lvlMult * dt;
      let burned = 0;
      for (const f of ['lpg', 'heavy_oil'] as FluidType[]) {
        const take = takeBufferAmount(b, f, rateCap - burned);
        burned += take;
      }
      b.totalProcessed += burned;
      b.lastInputRate = burned / dt;
      b.efficiency = Math.min(1, b.lastInputRate / (entry.baseRate * lvlMult));
      state.stats.totalFlared += burned;
    }
  }

  // 3. Pipeline Transport
  for (const pipe of state.pipes) {
    const fromB = buildingMap.get(pipe.fromBuildingId);
    const toB = buildingMap.get(pipe.toBuildingId);
    if (!fromB || !toB) {
      pipe.flowRate = 0;
      pipe.stalled = true;
      continue;
    }

    const fromLvl = fromB.level === 2 ? 1.55 : 1.0;
    const toLvl = toB.level === 2 ? 1.55 : 1.0;
    const effectiveCap =
      pipe.capacity * (fromB.kind === 'booster_pump' || toB.kind === 'booster_pump' ? 1.6 : 1.0);

    const avail = getBufferAmount(fromB, pipe.fluid);
    const toMaxCap = BUILDING_CATALOG[toB.kind].tankCapacity * toLvl;

    // For generic buffers/loading bay, use single-fluid cap; for multi-buffer processors, per-fraction cap
    const toCur = getBufferAmount(toB, pipe.fluid);
    const room = Math.max(0, toMaxCap - toCur);
    const maxTransfer = Math.min(avail, room, effectiveCap * dt);

    if (maxTransfer > 0.001) {
      takeBufferAmount(fromB, pipe.fluid, maxTransfer);
      addBufferAmount(toB, pipe.fluid, maxTransfer, toMaxCap);
      pipe.flowRate = maxTransfer / dt;
      pipe.stalled = false;
      fromB.lastOutputRate += pipe.flowRate;
      toB.lastInputRate += pipe.flowRate;

      if (toB.kind === 'storage_tank' || toB.kind === 'booster_pump') {
        toB.assignedFluid = pipe.fluid;
        toB.totalProcessed += maxTransfer;
        toB.efficiency = Math.min(1, toB.lastInputRate / (BUILDING_CATALOG[toB.kind].baseRate * toLvl));
      }
      if (toB.kind === 'loading_bay') {
        toB.assignedFluid = pipe.fluid;
      }
    } else {
      pipe.flowRate = 0;
      pipe.stalled = avail > 1 && room < 1;
    }
    void fromLvl;
  }

  // 4. Tanker Truck Dispatch (Loading Bay -> Gas Station)
  const gasStation = state.buildings.find((b) => b.kind === 'gas_station');
  const TRUCK_CAPACITY = 40;

  for (const b of state.buildings) {
    if (b.kind !== 'loading_bay' || !gasStation) continue;
    const activeForBay = state.trucks.filter((t) => t.fromBuildingId === b.id).length;
    const stationTotal = getTotalStored(gasStation);
    const stationCap = BUILDING_CATALOG.gas_station.tankCapacity * (gasStation.level === 2 ? 1.55 : 1.0);

    if (activeForBay < 2 && stationTotal + TRUCK_CAPACITY * 0.5 < stationCap) {
      // Find fullest refined fuel in this loading bay
      let bestFluid: FluidType | null = null;
      let bestAmt = 0;
      for (const f of ['premium_gasoline', 'gasoline', 'diesel', 'lpg'] as FluidType[]) {
        const amt = getBufferAmount(b, f);
        if (amt >= 28 && amt > bestAmt) {
          bestAmt = amt;
          bestFluid = f;
        }
      }
      if (bestFluid) {
        const load = takeBufferAmount(b, bestFluid, TRUCK_CAPACITY);
        b.totalProcessed += load;
        b.efficiency = 1;
        state.trucks.push({
          id: `trk_${state.nextEntityId++}`,
          fromBuildingId: b.id,
          toBuildingId: gasStation.id,
          fluid: bestFluid,
          cargo: load,
          progress: 0,
          phase: 'to_station',
          phaseTimer: 0,
        });
      } else {
        b.efficiency = getTotalStored(b) > 1 ? 0.45 : 0;
      }
    }
  }

  const remainingTrucks = [];
  for (const t of state.trucks) {
    if (t.phase === 'to_station') {
      t.progress += dt * 0.22;
      if (t.progress >= 1) {
        t.progress = 1;
        t.phase = 'unloading';
        t.phaseTimer = 1.6;
      }
      remainingTrucks.push(t);
    } else if (t.phase === 'unloading') {
      t.phaseTimer -= dt;
      if (t.phaseTimer <= 0) {
        if (gasStation) {
          const stationCap =
            BUILDING_CATALOG.gas_station.tankCapacity * (gasStation.level === 2 ? 1.55 : 1.0);
          addBufferAmount(gasStation, t.fluid, t.cargo, stationCap);
          gasStation.totalProcessed += t.cargo;
        }
        t.cargo = 0;
        t.phase = 'returning';
      }
      remainingTrucks.push(t);
    } else if (t.phase === 'returning') {
      t.progress -= dt * 0.28;
      if (t.progress > 0) {
        remainingTrucks.push(t);
      }
    }
  }
  state.trucks = remainingTrucks;

  // 5. Gas Station Retail Sales & Customer Cars
  if (gasStation) {
    const stationStored = getTotalStored(gasStation);
    gasStation.efficiency = stationStored > 10 ? 1 : stationStored > 0 ? 0.5 : 0;

    // Spawn customer cars periodically when fuel is available
    const spawnInterval = Math.floor(state.timeSec / 2.2) > Math.floor((state.timeSec - dt) / 2.2);
    if (spawnInterval && state.cars.length < 3 && stationStored >= 6) {
      const colors = ['#2563eb', '#e11d48', '#f8fafc', '#0f766e'];
      const availFluids: Array<'premium_gasoline' | 'gasoline' | 'diesel'> = [
        'premium_gasoline',
        'gasoline',
        'diesel',
      ].filter((f) => getBufferAmount(gasStation, f as FluidType) >= 6) as Array<
        'premium_gasoline' | 'gasoline' | 'diesel'
      >;
      const desired = availFluids[0] ?? 'gasoline';
      state.cars.push({
        id: `car_${state.nextEntityId++}`,
        stationId: gasStation.id,
        color: colors[state.nextEntityId % colors.length],
        progress: 0,
        phase: 'arriving',
        timer: 1.8,
        desiredFluid: desired,
      });
    }

    const nextCars = [];
    for (const c of state.cars) {
      if (c.phase === 'arriving') {
        c.progress += dt * 0.48;
        if (c.progress >= 1) {
          c.progress = 1;
          c.phase = 'fueling';
          c.timer = 2.0;
        }
        nextCars.push(c);
      } else if (c.phase === 'fueling') {
        c.timer -= dt;
        if (c.timer <= 0) {
          c.phase = 'leaving';
        }
        nextCars.push(c);
      } else {
        c.progress += dt * 0.55;
        if (c.progress < 2.2) {
          nextCars.push(c);
        }
      }
    }
    state.cars = nextCars;

    // Continuous retail consumption proportional to stocked fuel
    const sellRateCap = BUILDING_CATALOG.gas_station.baseRate * (gasStation.level === 2 ? 1.55 : 1.0) * dt;
    let remainingSellBudget = sellRateCap;
    for (const f of ['premium_gasoline', 'gasoline', 'diesel', 'lpg'] as FluidType[]) {
      const avail = getBufferAmount(gasStation, f);
      if (avail <= 0 || remainingSellBudget <= 0) continue;
      const sold = takeBufferAmount(gasStation, f, Math.min(avail, remainingSellBudget));
      if (sold > 0) {
        remainingSellBudget -= sold;
        const unitPrice = getSellablePrice(state, f);
        const rev = sold * unitPrice;
        stepRevenue += rev;
        state.stats.totalFuelSold += sold;
        if (f === 'premium_gasoline') {
          state.stats.totalPremiumSold += sold;
        }
        gasStation.lastOutputRate += sold / dt;
      }
    }
  }

  // Apply net cash flow
  if (!state.infiniteCash) {
    state.cash += stepRevenue - stepExpenses;
  }
  state.stats.totalRevenue += stepRevenue;
  state.stats.totalExpenses += stepExpenses;
  state.stats.crudeRatePerSec = totalCrudeRate;
  state.stats.refinedRatePerSec = totalRefinedRate;
  state.stats.netCashFlowPerSec = (stepRevenue - stepExpenses) / dt;

  // 6. Update Milestones & Stage Progression
  updateMilestones(state);
}

function updateMilestones(state: SimulationState): void {
  const discoveredCount = state.reservoirs.filter((r) => r.discovered).length;
  const hasConnectedDistiller =
    state.buildings.some((b) => b.kind === 'distillation_tower') &&
    state.pipes.some((p) => {
      const toB = state.buildings.find((b) => b.id === p.toBuildingId);
      return toB?.kind === 'distillation_tower';
    });
  const hasCracker = state.buildings.some((b) => b.kind === 'cat_cracker');
  const hasFracker = state.buildings.some((b) => b.kind === 'fracking_rig');
  const hasConnectedOffshore = state.buildings.some(
    (b) => b.kind === 'offshore_rig' && state.pipes.some((p) => p.fromBuildingId === b.id)
  );

  for (const m of state.milestones) {
    if (m.completed) continue;
    switch (m.id) {
      case 'm1_survey':
        m.current = Math.min(m.target, discoveredCount);
        break;
      case 'm1_distill':
        m.current = hasConnectedDistiller ? 1 : 0;
        break;
      case 'm1_sell':
        m.current = Math.min(m.target, Math.floor(state.stats.totalFuelSold));
        break;
      case 'm2_cracker':
        m.current = hasCracker ? 1 : 0;
        break;
      case 'm2_premium':
        m.current = Math.min(m.target, Math.floor(state.stats.totalPremiumSold));
        break;
      case 'm3_frack':
        m.current = hasFracker ? 1 : 0;
        break;
      case 'm3_rate':
        m.current = Math.min(m.target, Number(state.stats.crudeRatePerSec.toFixed(1)));
        break;
      case 'm4_offshore':
        m.current = hasConnectedOffshore ? 1 : 0;
        break;
      case 'm4_revenue':
        m.current = Math.min(m.target, Math.floor(state.stats.totalRevenue));
        break;
    }
    if (m.current >= m.target) {
      m.completed = true;
    }
  }

  if (state.mode === 'career') {
    const stageDone = state.milestones
      .filter((m) => m.stage === state.stage)
      .every((m) => m.completed);
    if (stageDone && state.stage < 4) {
      state.stage = (state.stage + 1) as 1 | 2 | 3 | 4;
      state.stageUnlockedMax = Math.max(state.stageUnlockedMax, state.stage) as 1 | 2 | 3 | 4;
      state.lastStageBanner = state.stage;
    }
  }
}
