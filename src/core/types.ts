export type Faction = "sheng" | "shuo";
export type Terrain =
  | "plain"
  | "hill"
  | "forest"
  | "mountain"
  | "marsh"
  | "river"
  | "bridge"
  | "road";
export type TroopType =
  | "lightInfantry"
  | "heavyInfantry"
  | "spearmen"
  | "archers"
  | "lightCavalry"
  | "heavyCavalry"
  | "rifleInfantry"
  | "machineGunners"
  | "engineers"
  | "mountedRifles";
export type ArmyStatus =
  | "idle"
  | "marching"
  | "defending"
  | "resting"
  | "fighting"
  | "retreating"
  | "routed";
export type OrderKind =
  | "forcedMarch"
  | "move"
  | "attack"
  | "charge"
  | "defend"
  | "rest"
  | "retreat"
  | "ambush";
export interface Point {
  x: number;
  y: number;
}
export interface Camera {
  x: number;
  y: number;
  zoom: number;
}
export interface SoldierCohort {
  /** Survivors awaiting paid regrouping. Never included in the field count. */
  returnees?: number;
  /** Career roster key, retained through detachments but never assigned to levies. */
  careerGroup?: string;
  /** Wartime household levy. Keep its losses separate from the standing guard. */
  cityLevy?: true;
  origin?: string;
  battleStartCount?: number;
  battleStartExperience?: number;
  id: string;
  troopType: TroopType;
  count: number;
  training: number;
  experience: number;
  equipment: number;
  engagement: number;
}
export interface ArmyOrder {
  targetSiteId?: string;
  garrisonId?: string;
  runupUntil?: number;
  source?: "manual" | "auto";
  destination?: Point;
  targetArmyId?: string;
  /** Unvisited player waypoints on a locked attack, in travel order. */
  attackVia?: Point[];
  id: string;
  kind: OrderKind;
  target: Point;
  issuedAt: number;
  path: Point[];
  state: "active" | "queued";
}
export interface ArmyHistory {
  groups?: {
    id: string;
    troopType: TroopType;
    survivors: number;
    losses: number;
    experienceBefore: number;
    experienceAfter: number;
    training: number;
  }[];
  scenarioId: string;
  won: boolean;
  losses: number;
  recruits: number;
  training: number;
}
export interface Army {
  marchUntil?: number;
  supplyPaused?: boolean;
  skill?: { until: number; readyAt: number };
  ai?: {
    objectiveId?: string;
    role: "main" | "flank" | "guard";
    decisionAt: number;
    splitUsed: boolean;
    recovering: boolean;
    ambushUntil: number;
  };
  ambush?: {
    phase: "preparing" | "hidden" | "attacking" | "impact";
    orderId: string;
    progress: number;
    targetArmyId?: string;
    expiresAt: number;
    impactUntil: number;
  };
  formationStrength?: number;
  strengthRoutTriggered?: boolean;
  rallyBlockedSupportIds?: string[];
  charge?: {
    orderId: string;
    phase: "preparing" | "charging" | "impact" | "cooldown";
    progress: number;
    runup: number;
    impactUntil: number;
    readyAt: number;
  };
  combat?: {
    skillName?: string;
    skillMultiplier?: number;
    ambushMultiplier?: number;
    tick: number;
    targetArmyId: string;
    targetName: string;
    outgoing: number;
    incoming: number;
    direction: "front" | "flank" | "rear";
    directionMultiplier: number;
    chargeMultiplier: number;
    defenseMultiplier: number;
  };
  recruitsTotal?: number;
  id: string;
  name: string;
  factionId: Faction;
  cohorts: SoldierCohort[];
  position: Point;
  facing: number;
  autoResting?: boolean;
  guardResting?: boolean;
  encircled?: boolean;
  morale: number;
  organization: number;
  stamina: number;
  food: number;
  equipmentReserve: number;
  status: ArmyStatus;
  orders: ArmyOrder[];
  battlesParticipated: number;
  battlesWon: number;
  history: ArmyHistory[];
  initialStrength: number;
  lossCarry: number;
  supplied: boolean;
  honors: string[];
  founded: string;
}
export interface Facility {
  besieged?: boolean;
  origin?: Faction | null;
  hp?: number;
  incomeShare?: number;
  id: string;
  name: string;
  type: "city" | "camp" | "pass" | "bridge";
  position: Point;
  owner: Faction | null;
  food: number;
  capture: number;
}
export interface GameMap {
  seat?: string;
  customName?: string;
  battlefield?: HistoricalMap;
  id: string;
  size: number;
  cells: Terrain[];
  facilities: Facility[];
}
export interface NamedMapLine {
  name: string;
  points: Point[];
  width: number;
}
export interface MapZone {
  id: string;
  name: string;
  polygon: Point[];
}
export interface HistoricalMap {
  revision: 2;
  northUp: true;
  palette: "southern" | "highland" | "loess";
  title: string;
  explanation: string;
  sources: string[];
  entry: Point;
  arrival: Point;
  rivers: NamedMapLine[];
  roads: NamedMapLine[];
  crossings: {
    id: string;
    name: string;
    kind: "bridge" | "ferry" | "ford";
    banks: [Point, Point];
  }[];
  landmarks: {
    name: string;
    position: Point;
    kind: "town" | "ridge" | "battle" | "note";
  }[];
  objectives: MapZone[];
  checkpoints: MapZone[];
}
export interface IntelContact {
  food?: number;
  status?: ArmyStatus;
  morale?: number;
  organization?: number;
  combat?: Army["combat"];
  maxCount?: number;
  destroyed?: boolean;
  intent?: OrderKind;
  postedAt?: number;
  formation?: boolean;
  chargeProgress?: number;
  kind?: "facility";
  owner?: Faction | null;
  id: string;
  name: string;
  position: Point;
  facing: number;
  count: number | null;
  type: TroopType | null;
  seenAt: number;
  level: "vague" | "basic" | "detailed";
  current: boolean;
  factionId: Faction;
}
export interface Resources {
  food: number;
  equipment: number;
  recruits: number;
}
export interface World {
  theater?: import("../kingdoms/realm").Theater;
  duel?: boolean;
  /** Authoritative simulation only. Each seat receives its own review at game end. */
  duelReviews?: Record<Faction, import("../systems/review").ReviewPoint[]>;
  identity?: import("./identity").Identity;
  review?: import("../systems/review").ReviewPoint[];
  training?: {
    opening?: import("../systems/economy").WarEconomy["accounts"];
    victory: "capture" | "defend" | "annihilate";
    target: string;
    limit: number;
  };
  economy?: import("../systems/economy").WarEconomy;
  longMarch?: {
    opening?: import("../systems/economy").WarEconomy["accounts"];
    limit?: number;
    stage: number;
    completed: string[];
    initialStrength: number;
    detachedStrength: number;
    reachedObjectives?: string[];
    holdTicks?: number;
  };
  mode?: "training";
  schemaVersion: 1;
  scenarioId: string;
  seed: number;
  rng: number;
  tick: number;
  accumulator: number;
  map: GameMap;
  armies: Army[];
  nextOrder: number;
  difficulty: "easy" | "normal" | "hard";
  phase: "camp" | "deployment" | "battle" | "report";
  result: null | {
    draw?: boolean;
    winner: Faction;
    reason: string;
    tick: number;
  };
  events: { tick: number; text: string; factionId?: Faction }[];
  resources: Record<Faction, Resources>;
  intelligence: Record<Faction, Record<string, IntelContact>>;
  aiLog: { tick: number; armyId: string; task: string }[];
  campaignIndex: number;
  campDays: number;
  settled: boolean;
}
export interface Observation {
  identity?: import("./identity").Identity;
  tick: number;
  scenarioId: string;
  map: GameMap;
  armies: Army[];
  contacts: IntelContact[];
  events: World["events"];
  resources: Resources;
  phase: World["phase"];
  result: World["result"];
  difficulty: World["difficulty"];
}
