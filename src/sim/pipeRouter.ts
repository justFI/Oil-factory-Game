import { BUILDING_CATALOG, CELL_SIZE, FLUID_META, GRID_DEPTH, GRID_WIDTH } from './catalog';
import { BuildingInstance, FluidType, PipeEdge, PipePoint, PortDef, TechId } from './types';
import { getRotatedSize, gridToWorldX, gridToWorldZ } from './worldGen';

export interface WorldPortInfo {
  buildingId: string;
  port: PortDef;
  gx: number;
  gz: number;
  exitGx: number;
  exitGz: number;
  worldX: number;
  worldZ: number;
  worldExitX: number;
  worldExitZ: number;
}

export interface PipeMetrics {
  lengthCells: number;
  buildCost: number;
  hasBridge: boolean;
  pressureEfficiency: number;
  capacity: number;
  effectiveCapacity: number;
}

const SIDE_ORDER: Array<'N' | 'E' | 'S' | 'W'> = ['N', 'E', 'S', 'W'];

export function rotateLocalCell(
  lx: number,
  lz: number,
  baseW: number,
  baseD: number,
  rotation: 0 | 1 | 2 | 3
): { x: number; z: number } {
  switch (rotation) {
    case 0:
      return { x: lx, z: lz };
    case 1:
      return { x: baseD - 1 - lz, z: lx };
    case 2:
      return { x: baseW - 1 - lx, z: baseD - 1 - lz };
    case 3:
      return { x: lz, z: baseW - 1 - lx };
  }
}

export function rotateSide(side: 'N' | 'E' | 'S' | 'W', rotation: 0 | 1 | 2 | 3): 'N' | 'E' | 'S' | 'W' {
  const idx = SIDE_ORDER.indexOf(side);
  return SIDE_ORDER[(idx + rotation) % 4];
}

export function sideDelta(side: 'N' | 'E' | 'S' | 'W'): { dx: number; dz: number } {
  switch (side) {
    case 'N':
      return { dx: 0, dz: -1 };
    case 'E':
      return { dx: 1, dz: 0 };
    case 'S':
      return { dx: 0, dz: 1 };
    case 'W':
      return { dx: -1, dz: 0 };
  }
}

export function getBuildingPortInfo(building: BuildingInstance, portId: string): WorldPortInfo | null {
  const entry = BUILDING_CATALOG[building.kind];
  const port = entry.ports.find((p) => p.id === portId);
  if (!port) return null;

  const local = rotateLocalCell(
    port.localOffset.x,
    port.localOffset.z,
    entry.size.w,
    entry.size.d,
    building.rotation
  );
  const side = rotateSide(port.side, building.rotation);
  const delta = sideDelta(side);

  const gx = building.gx + local.x;
  const gz = building.gz + local.z;
  const exitGx = Math.max(0, Math.min(GRID_WIDTH - 1, gx + delta.dx));
  const exitGz = Math.max(0, Math.min(GRID_DEPTH - 1, gz + delta.dz));

  const wx = gridToWorldX(gx);
  const wz = gridToWorldZ(gz);
  const worldExitX = wx + delta.dx * (CELL_SIZE * 0.45);
  const worldExitZ = wz + delta.dz * (CELL_SIZE * 0.45);

  return {
    buildingId: building.id,
    port,
    gx,
    gz,
    exitGx,
    exitGz,
    worldX: wx,
    worldZ: wz,
    worldExitX,
    worldExitZ,
  };
}

export function resolveConnectionFluid(
  fromBuilding: BuildingInstance,
  fromPort: PortDef,
  toBuilding: BuildingInstance,
  toPort: PortDef
): FluidType | null {
  if (fromPort.direction !== 'out' || toPort.direction !== 'in') return null;

  const fromEntry = BUILDING_CATALOG[fromBuilding.kind];
  const toEntry = BUILDING_CATALOG[toBuilding.kind];

  const outFluid: FluidType | undefined =
    fromPort.produces ?? (fromEntry.singleFluidLock ? fromBuilding.assignedFluid : undefined);

  // Only single-fluid buildings (storage_tank / booster_pump) lock their input to assignedFluid.
  // Multi-compartment facilities (loading_bay / export_terminal) accept any listed refined fuel!
  const targetAccepted =
    toEntry.singleFluidLock && toBuilding.assignedFluid
      ? toPort.accepts.filter((f) => f === toBuilding.assignedFluid)
      : toPort.accepts;

  if (!outFluid) {
    if (targetAccepted.length === 1 && fromPort.accepts.includes(targetAccepted[0])) {
      return targetAccepted[0];
    }
    return null;
  }

  if (!targetAccepted.includes(outFluid)) {
    return null;
  }
  return outFluid;
}

/**
 * Computes realistic hydraulic metrics & build cost for any routed pipeline:
 * - Build cost scales with grid length (+ offshore premium + bridge surcharge)
 * - Pipelines > 10 cells lose throughput to friction & viscosity unless paired with a Booster Pump!
 */
export function computePipeMetrics(
  path: PipePoint[],
  fluid: FluidType,
  fromB: BuildingInstance,
  toB: BuildingInstance,
  unlockedTechs: TechId[] = []
): PipeMetrics {
  let worldLen = 0;
  let offshoreLen = 0;
  let hasBridge = false;

  for (let i = 0; i < path.length; i++) {
    if (path[i].y > 1.05) hasBridge = true;
    if (i + 1 < path.length) {
      const a = path[i];
      const b = path[i + 1];
      const segLen = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      worldLen += segLen;
      if ((a.x + b.x) * 0.5 > 21.5) {
        offshoreLen += segLen;
      }
    }
  }

  const lengthCells = Math.max(1, Math.round(worldLen / CELL_SIZE));
  const offshoreCells = Math.min(lengthCells, Math.round(offshoreLen / CELL_SIZE));
  const landCells = Math.max(0, lengthCells - offshoreCells);

  const hasModular = unlockedTechs.includes('modular_piping');
  const hasLowFriction = unlockedTechs.includes('low_friction_coating');

  const rawCost = landCells * 25 + offshoreCells * 45 + (hasBridge && !hasModular ? 40 : 0);
  const buildCost = Math.max(20, Math.round(rawCost * (hasModular ? 0.65 : 1.0)));

  const booster =
    fromB.kind === 'booster_pump'
      ? fromB
      : toB.kind === 'booster_pump'
        ? toB
        : null;

  if (booster) {
    let cap = 28;
    if (booster.level === 2) {
      cap = booster.specId === 'booster_turbo' ? 40 : 34;
    }
    return {
      lengthCells,
      buildCost,
      hasBridge,
      pressureEfficiency: 1.0,
      capacity: cap,
      effectiveCapacity: cap,
    };
  }

  const losslessRun = hasLowFriction ? 15 : 10;
  const excess = Math.max(0, lengthCells - losslessRun);
  const viscosity = FLUID_META[fluid].viscosity;
  const dropPerCell = 0.032 * viscosity * (hasLowFriction ? 0.5 : 1.0);
  const pressureEfficiency = Number(Math.max(0.45, 1.0 - excess * dropPerCell).toFixed(2));
  const baseCap = 16;
  const effectiveCapacity = Number((baseCap * pressureEfficiency).toFixed(1));

  return {
    lengthCells,
    buildCost,
    hasBridge,
    pressureEfficiency,
    capacity: baseCap,
    effectiveCapacity,
  };
}

export interface PortCompatibilityResult {
  compatible: boolean;
  fluid: FluidType | null;
  fromBuildingId: string;
  fromPortId: string;
  toBuildingId: string;
  toPortId: string;
}

export function checkPortCompatibility(
  buildings: BuildingInstance[],
  pipes: PipeEdge[],
  aBuildingId: string,
  aPortId: string,
  bBuildingId: string,
  bPortId: string
): PortCompatibilityResult | null {
  if (aBuildingId === bBuildingId) return null;
  const bA = buildings.find((b) => b.id === aBuildingId);
  const bB = buildings.find((b) => b.id === bBuildingId);
  if (!bA || !bB) return null;

  const portA = BUILDING_CATALOG[bA.kind].ports.find((p) => p.id === aPortId);
  const portB = BUILDING_CATALOG[bB.kind].ports.find((p) => p.id === bPortId);
  if (!portA || !portB) return null;
  if (portA.direction === portB.direction) return null;

  const fromB = portA.direction === 'out' ? bA : bB;
  const fromPort = portA.direction === 'out' ? portA : portB;
  const toB = portA.direction === 'out' ? bB : bA;
  const toPort = portA.direction === 'out' ? portB : portA;

  const duplicate = pipes.some(
    (p) =>
      p.fromBuildingId === fromB.id &&
      p.fromPortId === fromPort.id &&
      p.toBuildingId === toB.id &&
      p.toPortId === toPort.id
  );
  if (duplicate) return null;

  const fluid = resolveConnectionFluid(fromB, fromPort, toB, toPort);
  if (!fluid) return null;

  return {
    compatible: true,
    fluid,
    fromBuildingId: fromB.id,
    fromPortId: fromPort.id,
    toBuildingId: toB.id,
    toPortId: toPort.id,
  };
}

export function getCompatibleTargets(
  buildings: BuildingInstance[],
  pipes: PipeEdge[],
  originBuildingId: string,
  originPortId: string
): Map<string, FluidType> {
  const result = new Map<string, FluidType>();
  for (const b of buildings) {
    if (b.id === originBuildingId) continue;
    const entry = BUILDING_CATALOG[b.kind];
    for (const port of entry.ports) {
      const check = checkPortCompatibility(
        buildings,
        pipes,
        originBuildingId,
        originPortId,
        b.id,
        port.id
      );
      if (check?.compatible && check.fluid) {
        result.set(`${b.id}:${port.id}`, check.fluid);
      }
    }
  }
  return result;
}

export function getPreviewPortPositions(
  kind: BuildingInstance['kind'],
  gx: number,
  gz: number,
  rotation: 0 | 1 | 2 | 3
): Array<{
  port: PortDef;
  worldExitX: number;
  worldExitZ: number;
  side: 'N' | 'E' | 'S' | 'W';
}> {
  const entry = BUILDING_CATALOG[kind];
  return entry.ports.map((port) => {
    const local = rotateLocalCell(
      port.localOffset.x,
      port.localOffset.z,
      entry.size.w,
      entry.size.d,
      rotation
    );
    const side = rotateSide(port.side, rotation);
    const delta = sideDelta(side);
    const wx = gridToWorldX(gx + local.x);
    const wz = gridToWorldZ(gz + local.z);
    return {
      port,
      worldExitX: wx + delta.dx * (CELL_SIZE * 0.45),
      worldExitZ: wz + delta.dz * (CELL_SIZE * 0.45),
      side,
    };
  });
}

const PIPE_BASE_Y = 0.85;
const PIPE_BRIDGE_Y = 1.6;
const GRID_CELLS = GRID_WIDTH * GRID_DEPTH;
const TOTAL_STATES = GRID_CELLS * 4;
const INF_COST = 1e9;

const DIR_DX = [1, -1, 0, 0];
const DIR_DZ = [0, 0, 1, -1];

const _blocked = new Uint8Array(GRID_CELLS);
const _occupied = new Uint8Array(GRID_CELLS);
const _bestG = new Float32Array(TOTAL_STATES);
const _parentState = new Int32Array(TOTAL_STATES);

function simplifyCollinearPoints(pts: PipePoint[]): PipePoint[] {
  if (pts.length <= 4) return pts;
  const out: PipePoint[] = [pts[0], pts[1]];
  const endStubIdx = pts.length - 2;

  for (let i = 2; i < endStubIdx; i++) {
    const prev = out[out.length - 1];
    const curr = pts[i];
    const next = pts[i + 1];

    const ax = curr.x - prev.x;
    const ay = curr.y - prev.y;
    const az = curr.z - prev.z;
    const bx = next.x - curr.x;
    const by = next.y - curr.y;
    const bz = next.z - curr.z;

    const lenA = Math.hypot(ax, ay, az);
    const lenB = Math.hypot(bx, by, bz);
    if (lenA < 1e-4 || lenB < 1e-4) continue;

    const dot = (ax * bx + ay * by + az * bz) / (lenA * lenB);
    if (dot < 0.9995) {
      out.push(curr);
    }
  }

  out.push(pts[endStubIdx], pts[pts.length - 1]);
  return out;
}

export function routePipePath(
  fromBuilding: BuildingInstance,
  fromPortId: string,
  toBuilding: BuildingInstance,
  toPortId: string,
  buildings: BuildingInstance[],
  existingPipes: PipeEdge[]
): PipePoint[] | null {
  const fromInfo = getBuildingPortInfo(fromBuilding, fromPortId);
  const toInfo = getBuildingPortInfo(toBuilding, toPortId);
  if (!fromInfo || !toInfo) return null;

  // Fast path: directly adjacent buildings whose ports face straight into each other
  if (
    fromInfo.exitGx === toInfo.gx &&
    fromInfo.exitGz === toInfo.gz &&
    toInfo.exitGx === fromInfo.gx &&
    toInfo.exitGz === fromInfo.gz
  ) {
    return [
      { x: fromInfo.worldX, y: PIPE_BASE_Y, z: fromInfo.worldZ },
      { x: fromInfo.worldExitX, y: PIPE_BASE_Y, z: fromInfo.worldExitZ },
      { x: toInfo.worldExitX, y: PIPE_BASE_Y, z: toInfo.worldExitZ },
      { x: toInfo.worldX, y: PIPE_BASE_Y, z: toInfo.worldZ },
    ];
  }

  _blocked.fill(0);
  _occupied.fill(0);

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const size = getRotatedSize(b.kind, b.rotation);
    const xEnd = Math.min(GRID_WIDTH, b.gx + size.w);
    const zEnd = Math.min(GRID_DEPTH, b.gz + size.d);
    for (let z = Math.max(0, b.gz); z < zEnd; z++) {
      const row = z * GRID_WIDTH;
      for (let x = Math.max(0, b.gx); x < xEnd; x++) {
        _blocked[row + x] = 1;
      }
    }
  }

  for (let pIdx = 0; pIdx < existingPipes.length; pIdx++) {
    const path = existingPipes[pIdx].path;
    for (let i = 0; i < path.length; i++) {
      const a = path[i];
      const gx0 = Math.max(0, Math.min(GRID_WIDTH - 1, Math.floor(a.x / CELL_SIZE + GRID_WIDTH / 2)));
      const gz0 = Math.max(0, Math.min(GRID_DEPTH - 1, Math.floor(a.z / CELL_SIZE + GRID_DEPTH / 2)));
      _occupied[gz0 * GRID_WIDTH + gx0] = 1;

      if (i + 1 < path.length) {
        const b = path[i + 1];
        const gx1 = Math.max(0, Math.min(GRID_WIDTH - 1, Math.floor(b.x / CELL_SIZE + GRID_WIDTH / 2)));
        const gz1 = Math.max(0, Math.min(GRID_DEPTH - 1, Math.floor(b.z / CELL_SIZE + GRID_DEPTH / 2)));
        const steps = Math.max(Math.abs(gx1 - gx0), Math.abs(gz1 - gz0));
        if (steps > 1) {
          for (let s = 1; s < steps; s++) {
            const t = s / steps;
            const gx = Math.round(gx0 + (gx1 - gx0) * t);
            const gz = Math.round(gz0 + (gz1 - gz0) * t);
            _occupied[gz * GRID_WIDTH + gx] = 1;
          }
        }
      }
    }
  }

  const startGx = fromInfo.exitGx;
  const startGz = fromInfo.exitGz;
  const goalGx = toInfo.exitGx;
  const goalGz = toInfo.exitGz;

  const startCell = startGz * GRID_WIDTH + startGx;
  const goalCell = goalGz * GRID_WIDTH + goalGx;
  _blocked[startCell] = 0;
  _blocked[goalCell] = 0;

  const gridCells: Array<{ gx: number; gz: number }> = [];

  if (startCell === goalCell) {
    gridCells.push({ gx: startGx, gz: startGz });
  } else {
    _bestG.fill(INF_COST);
    _parentState.fill(-1);

    const heapF: number[] = [];
    const heapS: number[] = [];

    const heapPush = (f: number, state: number) => {
      let idx = heapF.length;
      heapF.push(f);
      heapS.push(state);
      while (idx > 0) {
        const parent = (idx - 1) >> 1;
        if (heapF[parent] <= heapF[idx]) break;
        const tf = heapF[parent];
        heapF[parent] = heapF[idx];
        heapF[idx] = tf;
        const ts = heapS[parent];
        heapS[parent] = heapS[idx];
        heapS[idx] = ts;
        idx = parent;
      }
    };

    const heapPop = (): number => {
      const top = heapS[0];
      const lastF = heapF.pop()!;
      const lastS = heapS.pop()!;
      const len = heapF.length;
      if (len > 0) {
        heapF[0] = lastF;
        heapS[0] = lastS;
        let idx = 0;
        while (true) {
          const left = (idx << 1) + 1;
          const right = left + 1;
          let smallest = idx;
          if (left < len && heapF[left] < heapF[smallest]) smallest = left;
          if (right < len && heapF[right] < heapF[smallest]) smallest = right;
          if (smallest === idx) break;
          const tf = heapF[smallest];
          heapF[smallest] = heapF[idx];
          heapF[idx] = tf;
          const ts = heapS[smallest];
          heapS[smallest] = heapS[idx];
          heapS[idx] = ts;
          idx = smallest;
        }
      }
      return top;
    };

    for (let d = 0; d < 4; d++) {
      const nx = startGx + DIR_DX[d];
      const nz = startGz + DIR_DZ[d];
      if (nx < 0 || nx >= GRID_WIDTH || nz < 0 || nz >= GRID_DEPTH) continue;
      const nc = nz * GRID_WIDTH + nx;
      if (_blocked[nc]) continue;
      const ng = 1 + (_occupied[nc] ? 0.45 : 0);
      const ns = (nc << 2) | d;
      _bestG[ns] = ng;
      _parentState[ns] = -2;
      heapPush(ng + Math.abs(goalGx - nx) + Math.abs(goalGz - nz), ns);
    }

    let foundState = -1;
    let iterations = 0;

    while (heapF.length > 0 && iterations < 4000) {
      const poppedF = heapF[0];
      const currState = heapPop();
      const currCell = currState >> 2;
      const currDir = currState & 3;
      const currG = _bestG[currState];
      const gx = currCell % GRID_WIDTH;
      const gz = (currCell / GRID_WIDTH) | 0;

      if (poppedF > currG + Math.abs(goalGx - gx) + Math.abs(goalGz - gz) + 1e-4) {
        continue;
      }

      iterations++;
      if (currCell === goalCell) {
        foundState = currState;
        break;
      }

      for (let d = 0; d < 4; d++) {
        const nx = gx + DIR_DX[d];
        const nz = gz + DIR_DZ[d];
        if (nx < 0 || nx >= GRID_WIDTH || nz < 0 || nz >= GRID_DEPTH) continue;
        const nc = nz * GRID_WIDTH + nx;
        if (_blocked[nc]) continue;

        const ng = currG + 1 + (currDir !== d ? 0.6 : 0) + (_occupied[nc] ? 0.45 : 0);
        const ns = (nc << 2) | d;
        if (_bestG[ns] <= ng) continue;

        _bestG[ns] = ng;
        _parentState[ns] = currState;
        heapPush(ng + Math.abs(goalGx - nx) + Math.abs(goalGz - nz), ns);
      }
    }

    if (foundState !== -1) {
      let s = foundState;
      while (s >= 0) {
        const cell = s >> 2;
        gridCells.push({ gx: cell % GRID_WIDTH, gz: (cell / GRID_WIDTH) | 0 });
        s = _parentState[s];
      }
      gridCells.push({ gx: startGx, gz: startGz });
      gridCells.reverse();
    } else {
      let cx = startGx;
      let cz = startGz;
      gridCells.push({ gx: cx, gz: cz });
      while (cx !== goalGx) {
        cx += cx < goalGx ? 1 : -1;
        gridCells.push({ gx: cx, gz: cz });
      }
      while (cz !== goalGz) {
        cz += cz < goalGz ? 1 : -1;
        gridCells.push({ gx: cx, gz: cz });
      }
    }
  }

  const points: PipePoint[] = [
    { x: fromInfo.worldX, y: PIPE_BASE_Y, z: fromInfo.worldZ },
    { x: fromInfo.worldExitX, y: PIPE_BASE_Y, z: fromInfo.worldExitZ },
  ];

  for (let i = 0; i < gridCells.length; i++) {
    const cell = gridCells[i];
    const wx = gridToWorldX(cell.gx);
    const wz = gridToWorldZ(cell.gz);
    const isCrossing =
      _occupied[cell.gz * GRID_WIDTH + cell.gx] === 1 && i > 0 && i < gridCells.length - 1;
    const prevWasCrossing =
      i > 1 && _occupied[gridCells[i - 1].gz * GRID_WIDTH + gridCells[i - 1].gx] === 1;
    const y = isCrossing ? PIPE_BRIDGE_Y : PIPE_BASE_Y;

    if (isCrossing && !prevWasCrossing) {
      points.push({ x: wx, y: PIPE_BASE_Y, z: wz });
    }
    if (!isCrossing && prevWasCrossing) {
      points.push({ x: wx, y: PIPE_BRIDGE_Y, z: wz });
    }
    points.push({ x: wx, y, z: wz });
  }

  points.push({ x: toInfo.worldExitX, y: PIPE_BASE_Y, z: toInfo.worldExitZ });
  points.push({ x: toInfo.worldX, y: PIPE_BASE_Y, z: toInfo.worldZ });

  const deduped: PipePoint[] = [];
  for (const pt of points) {
    const last = deduped[deduped.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y, pt.z - last.z) > 0.05) {
      deduped.push(pt);
    }
  }

  return simplifyCollinearPoints(deduped);
}
