export type Locale = 'zh' | 'en';

export type GameMode = 'career' | 'sandbox' | 'showcase';

export type FluidType =
  | 'crude'
  | 'lpg'
  | 'gasoline'
  | 'premium_gasoline'
  | 'diesel'
  | 'heavy_oil';

export type ZoneType = 'oilfield' | 'refinery' | 'highway' | 'offshore';

export type BuildingKind =
  | 'pumpjack'
  | 'fracking_rig'
  | 'offshore_rig'
  | 'storage_tank'
  | 'booster_pump'
  | 'distillation_tower'
  | 'cat_cracker'
  | 'desulfurizer'
  | 'flare_stack'
  | 'loading_bay'
  | 'gas_station';

export type PortDirection = 'in' | 'out';

export interface PortDef {
  id: string;
  direction: PortDirection;
  accepts: FluidType[];
  produces?: FluidType;
  /** Local grid offset relative to building origin before rotation */
  localOffset: { x: number; z: number };
  /** Facing side on grid perimeter before rotation */
  side: 'N' | 'S' | 'E' | 'W';
  labelZh: string;
  labelEn: string;
}

export interface BuildingCatalogEntry {
  kind: BuildingKind;
  category: 'extraction' | 'logistics' | 'refining';
  nameZh: string;
  nameEn: string;
  shortNameZh: string;
  shortNameEn: string;
  subtitle: string;
  descriptionZh: string;
  descriptionEn: string;
  howItWorksZh: string[];
  howItWorksEn: string[];
  /** Grid footprint width (X) and depth (Z) before rotation */
  size: { w: number; d: number };
  allowedZones: ZoneType[];
  cost: number;
  upgradeCost: number;
  upkeepPerSec: number;
  unlockStage: 1 | 2 | 3 | 4;
  deletable: boolean;
  tankCapacity: number;
  /** Throughput base in bbl/s */
  baseRate: number;
  ports: PortDef[];
}

export interface Reservoir {
  id: string;
  kind: 'conventional' | 'shale' | 'offshore';
  /** Grid coordinates of reservoir center */
  gx: number;
  gz: number;
  radius: number;
  /** Subsurface depth in world units (negative) */
  depth: number;
  capacity: number;
  remaining: number;
  /** Normalized pressure 0.25 .. 1.0 */
  pressure: number;
  discovered: boolean;
}

export interface BuildingInstance {
  id: string;
  kind: BuildingKind;
  /** Top-left grid coordinate on the 36x22 map */
  gx: number;
  gz: number;
  /** 0, 1, 2, 3 => 0°, 90°, 180°, 270° clockwise */
  rotation: 0 | 1 | 2 | 3;
  level: 1 | 2;
  /** Fluid buffers keyed by FluidType */
  buffers: Partial<Record<FluidType, number>>;
  /** Locked fluid type for generic storage / booster / loading bay */
  assignedFluid?: FluidType;
  /** Linked reservoir ID for extraction buildings */
  reservoirId?: string;
  /** Current efficiency 0 .. 1 */
  efficiency: number;
  /** Last tick input/output rates (bbl/s) */
  lastInputRate: number;
  lastOutputRate: number;
  /** Diagnostic alert key if stalled or warning */
  alertKey?: string;
  /** Total cumulative bbl processed/extracted */
  totalProcessed: number;
}

export interface PipePoint {
  x: number;
  y: number;
  z: number;
}

export interface PipeEdge {
  id: string;
  fromBuildingId: string;
  fromPortId: string;
  toBuildingId: string;
  toPortId: string;
  fluid: FluidType;
  path: PipePoint[];
  capacity: number;
  flowRate: number;
  stalled: boolean;
}

export interface TankerTruck {
  id: string;
  fromBuildingId: string;
  toBuildingId: string;
  fluid: FluidType;
  cargo: number;
  /** 0..1 along highway shuttle path */
  progress: number;
  phase: 'to_station' | 'unloading' | 'returning';
  phaseTimer: number;
}

export interface CustomerCar {
  id: string;
  stationId: string;
  color: string;
  progress: number;
  phase: 'arriving' | 'fueling' | 'leaving';
  timer: number;
  desiredFluid: 'gasoline' | 'premium_gasoline' | 'diesel';
}

export interface SeismicPing {
  id: string;
  gx: number;
  gz: number;
  age: number;
  foundCount: number;
}

export interface MarketPrices {
  gasoline: number;
  premium_gasoline: number;
  diesel: number;
  lpg: number;
}

export interface MarketHistoryPoint {
  t: number;
  gasoline: number;
  premium_gasoline: number;
  diesel: number;
  lpg: number;
}

export interface MarketEvent {
  id: string;
  titleZh: string;
  titleEn: string;
  multipliers: Partial<MarketPrices>;
  remainingSec: number;
}

export interface MilestoneTask {
  id: string;
  stage: 1 | 2 | 3 | 4;
  labelZh: string;
  labelEn: string;
  current: number;
  target: number;
  completed: boolean;
}

export interface SimulationStats {
  totalCrudeExtracted: number;
  totalFuelSold: number;
  totalPremiumSold: number;
  totalRevenue: number;
  totalExpenses: number;
  totalFlared: number;
  crudeRatePerSec: number;
  refinedRatePerSec: number;
  netCashFlowPerSec: number;
}

export interface SimulationState {
  version: number;
  mode: GameMode;
  infiniteCash: boolean;
  timeSec: number;
  cash: number;
  stage: 1 | 2 | 3 | 4;
  stageUnlockedMax: 1 | 2 | 3 | 4;
  gridWidth: number;
  gridDepth: number;
  zones: ZoneType[][];
  reservoirs: Reservoir[];
  buildings: BuildingInstance[];
  pipes: PipeEdge[];
  trucks: TankerTruck[];
  cars: CustomerCar[];
  seismicPings: SeismicPing[];
  prices: MarketPrices;
  priceHistory: MarketHistoryPoint[];
  activeEvent: MarketEvent | null;
  milestones: MilestoneTask[];
  stats: SimulationStats;
  nextEntityId: number;
  lastStageBanner?: number;
}
