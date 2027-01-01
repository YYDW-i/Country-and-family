import type { Abilities, CareerState, CountyIndicators } from "./types";
export type Duty =
  | "finance"
  | "supply"
  | "administration"
  | "livelihood"
  | "reform"
  | "supervision"
  | "justice"
  | "command"
  | "cavalry"
  | "readiness"
  | "recovery"
  | "training"
  | "morale";
export interface Hire {
  personId: string;
  role: "adviser" | "general";
  since: number;
  until: number;
  wage: number;
  consent: boolean;
  primary: Duty | null;
  secondary: Duty | null;
  opinionConflicts: number;
}
export interface Relative {
  motherId?: string;
  gender?: "male" | "female";
  needsName?: boolean;
  id: string;
  name: string;
  relation: "father" | "mother" | "spouse" | "child";
  age: number;
  health: number;
  affection: number;
  location: string;
  alive: boolean;
  education: "literature" | "military" | "commerce" | null;
  educationMonths: number;
  adultPersonId: string | null;
  companionMonth: number;
}
export type MiniKind =
  "ledger" | "water" | "warehouse" | "documents" | "lantern" | "pairs";
export interface LedgerRow {
  id: string;
  label: string;
  recorded: number;
  voucher: number;
}
export interface Pipe {
  shape: "straight" | "elbow" | "tee";
  rotation: number;
}
export interface Cargo {
  id: string;
  label: string;
  cells: [number, number][];
  x: number | null;
  y: number | null;
  rotation: number;
}
export interface MiniDocument {
  id: string;
  title: string;
  date: number;
  urgency: number;
  authority: number;
}
export interface MiniGame {
  taps?: number[];
  id: string;
  eventInstanceId: string;
  kind: MiniKind;
  seed: number;
  status: "playing" | "paused" | "completed" | "delegated";
  moves: number;
  maxMoves: number;
  score: number;
  ledger: LedgerRow[];
  marked: string[];
  pipes: Pipe[];
  cargo: Cargo[];
  documents: MiniDocument[];
  order: string[];
  selectedCargo: string;
  resetCount: number;
  delegatedPersonId: string | null;
}
export interface EventEffect {
  merit?: number;
  trust?: number;
  stress?: number;
  health?: number;
  support?: number;
  stability?: number;
  household?: number;
  county?: Partial<CountyIndicators>;
  relationship?: number;
}
export interface EventChoice {
  id: string;
  label: string;
  description: string;
  ap: number;
  household: number;
  publicCost: number;
  minRank: number;
  effect: EventEffect;
  risk: string;
  outcome: string;
  followup: string | null;
  game?: MiniKind;
}
export interface EventTemplate {
  id: string;
  title: string;
  category: string;
  minRank: number;
  maxRank: number;
  locations: string[];
  militaryOnly: boolean;
  probability: number;
  cooldown: number;
  exclusive: string;
  duration: number;
  urgent: boolean;
  personId: string | null;
  description: string;
  dialogue: string;
  choices: EventChoice[];
}
export interface LifeEvent {
  id: string;
  templateId: string;
  month: number;
  deadline: number;
  seed: number;
  location: string;
  personId: string | null;
  status: "open" | "resolved" | "expired";
  choiceId: string | null;
  result: string;
  followupOf: string | null;
}
export interface LifeEnding {
  kind: "new-dynasty" | "loyalist" | "retired" | "fallen" | "natural";
  month: number;
  dynasty: string;
  era: string;
  title: string;
  paragraphs: string[];
}
export interface LifeState {
  version: 1;
  townsReady?: boolean;
  inventory?: import("./inventory").Inventory;
  activeHistoricalIds: string[];
  historicalPoolOrder: string[];
  hires: Hire[];
  family: Relative[];
  familyHome: string;
  residence?: string;
  motherId?: string;
  marriagePreference: "open" | "unmarried";
  pregnancyDue: number | null;
  // 首胎沿用原存档字段，其他伴侣各自记产期。
  expecting?: { id: string; due: number }[];
  agesRevised?: boolean;
  childSequence: number;
  familyLedger: { month: number; cost: number; description: string }[];
  publicLedger: {
    eventId: string;
    month: number;
    officeId: string;
    amount: number;
    account: "county" | "national";
  }[];
  events: LifeEvent[];
  settledEventIds: string[];
  cooldowns: Record<string, number>;
  minigames: MiniGame[];
  politicalSupport: number;
  dynastyStability: number;
  importantMonths: number;
  powerful: boolean;
  turningPoint: boolean;
  ending: LifeEnding | null;
  lastAdvancedMonth: number;
  lastFamilyActionMonth: number;
}
export interface LifeUIProps {
  state: CareerState;
  update: (fn: (s: CareerState) => CareerState, message: string) => void;
  patchUI: (patch: Partial<CareerState["ui"]>) => void;
}
export interface SpecialtyEffect {
  effect: string;
  duty: Duty;
  value: number;
  unit: "percent" | "organization";
  personId: string;
  secondary: boolean;
}
export interface HistoricalTemplate {
  id: string;
  name: string;
  prototype: string;
  abilities: Abilities;
  specialty: string;
  stance: string;
  duties: { duty: Duty; value: number; unit: "percent" | "organization" }[];
}
