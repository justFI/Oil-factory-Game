import { BUILDING_CATALOG, CELL_SIZE, GRID_DEPTH, GRID_WIDTH } from './catalog';
import { BuildingInstance, FluidType, PipeEdge, PipePoint, PortDef } from './types';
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
  const worldExitX = wx + delta.dx * (CELL_SIZE * 0.58);
  const worldExitZ = wz + delta.dz * (CELL_SIZE * 0.58);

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

  let outFluid: FluidType | undefined = fromPort.produces ?? fromBuilding.assignedFluid;
  const targetAccepted = toBuilding.assignedFluid
    ? toPort.accepts.filter((f) => f === toBuilding.assignedFluid)
    : toPort.accepts;

  if (!outFluid) {
    // Generic source (e.g. empty storage tank) can inherit if both only match one common type, otherwise wait until primed
    return null;
  }

  if (!targetAccepted.includes(outFluid)) {
    return null;
  }
  return outFluid;
}

interface AStarNode {
  gx: number;
  gz: number;
  dir: number; // -1 start, 0..3
  g: number;
  f: number;
  parent: AStarNode | null;
}

const PIPE_BASE_Y = 0.85;
const PIPE_BRIDGE_Y = 1.6;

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

  // Build blocked grid set from all buildings
  const blocked = new Set<string>();
  for (const b of buildings) {
    const size = getRotatedSize(b.kind, b.rotation);
    for (let x = b.gx; x < b.gx + size.w; x++) {
      for (let z = b.gz; z < b.gz + size.d; z++) {
        blocked.add(`${x},${z}`);
      }
    }
  }

  // Record existing pipe cells to encourage bridge elevation on crossings instead of colliding
  const occupiedPipeCells = new Set<string>();
  for (const p of existingPipes) {
    for (const pt of p.path) {
      const gx = Math.floor(pt.x / CELL_SIZE + GRID_WIDTH / 2);
      const gz = Math.floor(pt.z / CELL_SIZE + GRID_DEPTH / 2);
      occupiedPipeCells.add(`${gx},${gz}`);
    }
  }

  const startGx = fromInfo.exitGx;
  const startGz = fromInfo.exitGz;
  const goalGx = toInfo.exitGx;
  const goalGz = toInfo.exitGz;

  blocked.delete(`${startGx},${startGz}`);
  blocked.delete(`${goalGx},${goalGz}`);

  const open: AStarNode[] = [
    {
      gx: startGx,
      gz: startGz,
      dir: -1,
      g: 0,
      f: Math.abs(goalGx - startGx) + Math.abs(goalGz - startGz),
      parent: null,
    },
  ];
  const bestCost = new Map<string, number>();
  bestCost.set(`${startGx},${startGz},-1`, 0);

  const dirs = [
    { dx: 1, dz: 0 },
    { dx: -1, dz: 0 },
    { dx: 0, dz: 1 },
    { dx: 0, dz: -1 },
  ];

  let found: AStarNode | null = null;
  let iterations = 0;

  while (open.length > 0 && iterations < 4000) {
    iterations++;
    open.sort((a, b) => a.f - b.f);
    const curr = open.shift()!;

    if (curr.gx === goalGx && curr.gz === goalGz) {
      found = curr;
      break;
    }

    for (let d = 0; d < 4; d++) {
      const nx = curr.gx + dirs[d].dx;
      const nz = curr.gz + dirs[d].dz;
      if (nx < 0 || nx >= GRID_WIDTH || nz < 0 || nz >= GRID_DEPTH) continue;
      if (blocked.has(`${nx},${nz}`)) continue;

      const turnPenalty = curr.dir !== -1 && curr.dir !== d ? 0.6 : 0;
      const crossPenalty = occupiedPipeCells.has(`${nx},${nz}`) ? 0.45 : 0;
      const ng = curr.g + 1 + turnPenalty + crossPenalty;
      const key = `${nx},${nz},${d}`;
      const prevBest = bestCost.get(key);
      if (prevBest !== undefined && prevBest <= ng) continue;

      bestCost.set(key, ng);
      const h = Math.abs(goalGx - nx) + Math.abs(goalGz - nz);
      open.push({ gx: nx, gz: nz, dir: d, g: ng, f: ng + h, parent: curr });
    }
  }

  // Fallback L-shape if heavily boxed in
  const gridCells: Array<{ gx: number; gz: number }> = [];
  if (found) {
    let cur: AStarNode | null = found;
    while (cur) {
      gridCells.unshift({ gx: cur.gx, gz: cur.gz });
      cur = cur.parent;
    }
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

  // Convert grid path to 3D world polyline with port stubs and automatic crossing bridge elevation
  const points: PipePoint[] = [
    { x: fromInfo.worldX, y: PIPE_BASE_Y, z: fromInfo.worldZ },
    { x: fromInfo.worldExitX, y: PIPE_BASE_Y, z: fromInfo.worldExitZ },
  ];

  for (let i = 0; i < gridCells.length; i++) {
    const cell = gridCells[i];
    const wx = gridToWorldX(cell.gx);
    const wz = gridToWorldZ(cell.gz);
    const isCrossing = occupiedPipeCells.has(`${cell.gx},${cell.gz}`) && i > 0 && i < gridCells.length - 1;
    const prevWasCrossing =
      i > 1 && occupiedPipeCells.has(`${gridCells[i - 1].gx},${gridCells[i - 1].gz}`);
    const y = isCrossing ? PIPE_BRIDGE_Y : PIPE_BASE_Y;

    if (isCrossing && !prevWasCrossing) {
      points.push({ x: wx, y: PIPE_BASE_Y, z: wz });
    }
    points.push({ x: wx, y, z: wz });
    if (!isCrossing && prevWasCrossing) {
      points.push({ x: wx, y: PIPE_BASE_Y, z: wz });
    }
  }

  points.push({ x: toInfo.worldExitX, y: PIPE_BASE_Y, z: toInfo.worldExitZ });
  points.push({ x: toInfo.worldX, y: PIPE_BASE_Y, z: toInfo.worldZ });

  // Deduplicate adjacent identical points
  const deduped: PipePoint[] = [];
  for (const pt of points) {
    const last = deduped[deduped.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y, pt.z - last.z) > 0.05) {
      deduped.push(pt);
    }
  }

  return deduped;
}
