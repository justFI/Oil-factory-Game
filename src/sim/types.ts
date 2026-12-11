export type Locale = 'zh' | 'en';

export type GameMode = 'career' | 'sandbox' | 'showcase';

export type ScenarioId =
  | 'texas_pioneer'
  | 'permian_shale'
  | 'heavy_harbor'
  | 'north_sea_crisis';

export type FluidType =
  | 'crude'
  | 'lpg'
  | 'gasoline'
  | 'premium_gasoline'
  | 'diesel'
  | 'heavy_oil';

export type SellableFluid = 'gasoline' | 'premium_gasoline' | 'diesel' | 'lpg';

export type CrudeGrade = 'light' | 'medium' | 'heavy';

export interface CrudeBlend {
  light: number;
  medium: number;
  heavy: number;
}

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
  | 'export_terminal'
  | 'gas_station';

export type CduMode = 'light' | 'balanced' | 'heavy';
export type FccMode = 'gasoline' | 'diesel';
export type ValveMode = 'open' | 'hold' | 'overflow' | 'price_trigger';
export type SplitMode = 'even' | 'prefer_a' | 'prefer_b';
export type WellThrottle = 'eco' | 'normal' | 'overdrive';

export type BuildingSpecId =
  | 'well_waterflood'
  | 'well_high_lift'
  | 'cdu_precision_trays'
  | 'cdu_twin_furnace'
  | 'fcc_zeolite_gas'
  | 'fcc_clean_regen'
  | 'hds_sulfur_recovery'
  | 'hds_high_pressure'
  | 'tank_high_volume'
  | 'tank_smart_valve'
  | 'booster_turbo'
  | 'booster_eco_drive'
  | 'flare_low_nox'
  | 'flare_heat_recovery'
  | 'loader_double_bay'
  | 'loader_fast_gantry'
  | 'export_supertanker'
  | 'export_spot_broker'
  | 'station_premium_hub'
  | 'station_express_lanes';

export interface BuildingSpecDef {
  id: BuildingSpecId;
  forKinds: BuildingKind[];
  nameZh: string;
  nameEn: string;
  summaryZh: string;
  summaryEn: string;
  rateMult: number;
  capMult: number;
  upkeepMult: number;
}

export type TechId =
  | 'seismic_3d'
  | 'enhanced_recovery'
  | 'modular_piping'
  | 'low_friction_coating'
  | 'catalyst_chemistry'
  | 'clean_flare_scrubbers'
  | 'sulfur_monetization'
  | 'double_tanker_fleet'
  | 'automated_trading';

export interface TechDef {
  id: TechId;
  branch: 'geology' | 'refining' | 'logistics';
  costEp: number;
  prereq?: TechId;
  nameZh: string;
  nameEn: string;
  descZh: string;
  descEn: string;
}

export type AchievementId =
  | 'first_drop'
  | 'contract_pro'
  | 'green_refinery'
  | 'market_shark'
  | 'pressure_master'
  | 'deep_shale_baron'
  | 'offshore_titan'
  | 'sulfur_alchemist'
  | 'zero_flare_streak'
  | 'export_tycoon'
  | 'debt_free_empire'
  | 'grade_s_master';

export interface AchievementDef {
  id: AchievementId;
  nameZh: string;
  nameEn: string;
  descZh: string;
  descEn: string;
}

export interface ScenarioDef {
  id: ScenarioId;
  difficulty: 1 | 2 | 3 | 4;
  nameZh: string;
  nameEn: string;
  taglineZh: string;
  taglineEn: string;
  descZh: string;
  descEn: string;
  startingCash: number;
  carbonTaxMult: number;
  marketVolatility: number;
  defaultSeed: number;
  reservoirProfile: {
    conventional: number;
    shale: number;
    offshore: number;
    shaleRichness: number;
    heavySulfurBias: number;
  };
  unlockAllStages?: boolean;
}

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
  /** Whether generic multi-fluid building locks to one fluid (storage/booster) or supports mixed compartments */
  singleFluidLock?: boolean;
  ports: PortDef[];
}

export interface Reservoir {
  id: string;
  kind: 'conventional' | 'shale' | 'offshore';
  grade: CrudeGrade;
  /** Sulfur content 0.1 .. 1.0 */
  sulfur: number;
  /** Pressure decay rate multiplier (shale decays faster than offshore) */
  decayRate: number;
  /** Grid coordinates of reservoir center */
  gx: number;
  gz: number;
  radius: number;
  /** Subsurface depth in world units (negative) */
  depth: number;
  capacity: number;
  remaining: number;
  /** Normalized pressure 0.22 .. 1.0 */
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
  /** Chosen Lv.2 specialization */
  specId?: BuildingSpecId;
  /** Fluid buffers keyed by FluidType */
  buffers: Partial<Record<FluidType, number>>;
  /** Locked fluid type for single-fluid storage / booster */
  assignedFluid?: FluidType;
  /** Tracked blend of light/medium/heavy crude currently inside this building */
  crudeBlend?: CrudeBlend;
  /** Tracked sulfur concentration (0..1) of crude/regular gasoline inside this building */
  sulfurLevel?: number;
  /** Linked reservoir ID for extraction buildings */
  reservoirId?: string;
  /** Active process controls */
  cduMode?: CduMode;
  fccMode?: FccMode;
  valveMode?: ValveMode;
  priceTriggerThreshold?: number;
  splitMode?: SplitMode;
  throttle?: WellThrottle;
  /** Sustained overpressure timer in seconds */
  overpressureTimer?: number;
  /** Export terminal tanker shipping cycle 0..1 */
  exportShipProgress?: number;
  /** Current efficiency 0 .. 1 */
  efficiency: number;
  /** Actual internal processing / extraction / retail rate (bbl/s) — never double-counted with pipes */
  processingRate: number;
  /** Last tick pipe inflow rate (bbl/s) */
  lastInputRate: number;
  /** Last tick pipe outflow / truck dispatch rate (bbl/s) */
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
  lengthCells: number;
  buildCost: number;
  hasBridge: boolean;
  /** Distance + viscosity hydraulic efficiency (0.45..1.0) */
  pressureEfficiency: number;
  /** Nominal base capacity before pressure drop */
  capacity: number;
  /** Effective max flow rate in bbl/s after pressure drop & booster */
  effectiveCapacity: number;
  flowRate: number;
  stalled: boolean;
}

export interface TankerTruck {
  id: string;
  fromBuildingId: string;
  toBuildingId: string;
  fluid: FluidType;
  cargo: number;
  /** Sulfur carried in regular gasoline batch */
  sulfurLevel?: number;
  /** 0..1 along highway shuttle path */
  progress: number;
  phase: 'to_station' | 'unloading' | 'returning';
  phaseTimer: number;
}

export type VehicleType = 'sedan' | 'suv' | 'truck' | 'lpg_van';

export interface CustomerCar {
  id: string;
  stationId: string;
  vehicleType: VehicleType;
  color: string;
  progress: number;
  phase: 'arriving' | 'fueling' | 'leaving';
  timer: number;
  desiredFluid: SellableFluid;
  fuelNeeded: number;
  fueledAmount: number;
  served: boolean;
}

export interface SeismicPing {
  id: string;
  gx: number;
  gz: number;
  age: number;
  foundCount: number;
  echoHintZh?: string;
  echoHintEn?: string;
  nearestBearingRad?: number;
}

export interface WorldPopup {
  id: string;
  wx: number;
  wy: number;
  wz: number;
  text: string;
  tone: 'cash' | 'contract' | 'tax' | 'warn' | 'ep';
  age: number;
  ttl: number;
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
  demandBias?: Partial<Record<SellableFluid, number>>;
  remainingSec: number;
}

export interface ContractOffer {
  id: string;
  titleZh: string;
  titleEn: string;
  clientZh: string;
  clientEn: string;
  fluid: SellableFluid;
  targetBbl: number;
  durationSec: number;
  rewardCash: number;
  rewardEp: number;
  rewardRep: number;
  penaltyCash: number;
  tier: 1 | 2 | 3 | 4;
  minEcoScore?: number;
  expiresInSec: number;
}

export interface ActiveContract extends Omit<ContractOffer, 'expiresInSec'> {
  deliveredBbl: number;
  remainingSec: number;
}

export interface MilestoneTask {
  id: string;
  stage: 1 | 2 | 3 | 4;
  labelZh: string;
  labelEn: string;
  current: number;
  target: number;
  rewardCash: number;
  rewardEp: number;
  completed: boolean;
}

export interface FinancialLedger {
  /** Exponential moving average rates ($/sec) for clean live P&L */
  retailRevPerSec: number;
  contractRevPerSec: number;
  exportRevPerSec: number;
  byproductRevPerSec: number;
  extractionOpexPerSec: number;
  refiningOpexPerSec: number;
  logisticsOpexPerSec: number;
  carbonTaxPerSec: number;
  loanInterestPerSec: number;
}

export type CampaignGrade = 'S' | 'A' | 'B' | 'C';

export interface CampaignResult {
  scenarioId: ScenarioId;
  grade: CampaignGrade;
  score: number;
  completionSec: number;
  finalEcoScore: number;
  contractsCompleted: number;
  totalRevenue: number;
  totalCarbonTax: number;
  dismissed: boolean;
}

export interface SimulationStats {
  totalCrudeExtracted: number;
  totalFuelSold: number;
  totalPremiumSold: number;
  totalExported: number;
  totalRevenue: number;
  totalExpenses: number;
  totalCarbonTax: number;
  totalByproductRevenue: number;
  totalFlared: number;
  crudeRatePerSec: number;
  refinedRatePerSec: number;
  netCashFlowPerSec: number;
  peakNetFlowPerSec: number;
  flareFreeSec: number;
  arbitrageProfitCount: number;
}

export interface SimulationState {
  version: number;
  mode: GameMode;
  scenarioId: ScenarioId;
  mapSeed: number;
  infiniteCash: boolean;
  timeSec: number;
  cash: number;
  loanBalance: number;
  ep: number;
  reputation: number;
  /** Environmental compliance score 0..100 */
  ecoScore: number;
  /** Retail town satisfaction 0..100 */
  townSatisfaction: number;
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
  worldPopups: WorldPopup[];
  prices: MarketPrices;
  priceHistory: MarketHistoryPoint[];
  activeEvent: MarketEvent | null;
  contractOffers: ContractOffer[];
  activeContracts: ActiveContract[];
  completedContractsCount: number;
  failedContractsCount: number;
  unlockedTechs: TechId[];
  unlockedAchievements: AchievementId[];
  milestones: MilestoneTask[];
  ledger: FinancialLedger;
  stats: SimulationStats;
  campaignResult: CampaignResult | null;
  nextEntityId: number;
  lastStageBanner?: number;
  /** Internal tracker for station retail sulfur mix */
  stationGasolineSulfur: number;
  /** Internal cooldown for car spawning */
  carSpawnTimer: number;
  /** Internal cooldown for contract offer refresh */
  contractRefreshTimer: number;
  /** Internal accumulator for periodic carbon tax popup */
  carbonPopupAccum: number;
  /** Last triggered sound cue events consumed by store */
  pendingSounds: Array<'cash' | 'contract' | 'warn' | 'achievement' | 'milestone'>;
}
