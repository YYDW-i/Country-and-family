/** 自由模式独立状态。月份从 1 起，官品资格与实际职位分离。 */
export type Ability =
  "learning" | "administration" | "leadership" | "social" | "insight";
export type Abilities = Record<Ability, number>;
export type Gender = "male" | "female";
export type Background = "scholar" | "farmer" | "merchant" | "soldier";
export interface CreateCareerOptions {
  name: string;
  gender: Gender;
  background: Background;
  focus: Ability;
  seed?: number;
  home?: number;
  post?: number;
}
export interface Rank {
  id: string;
  name: string;
  level: number;
  description: string;
}
export interface Position {
  id: string;
  name: string;
  rankId: string;
  location: string;
  superiorId: string;
  salary: number;
  budgetLimit: number;
  budgetAreas: (keyof Budget)[];
  delegation: number;
  minTenure: number;
  minAbility: number;
  minTrust: number;
  minCompleted: number;
  responsibilities: string[];
}
export interface Budget {
  relief: number;
  works: number;
  security: number;
  school: number;
  reserve: number;
}
export interface CareerPlayer {
  id: string;
  name: string;
  gender: Gender;
  background: Background;
  focus: Ability;
  age: number;
  abilities: Abilities;
  rankId: string;
  positionId: string | null;
  tenure: number;
  merit: number;
  trust: number;
  completedTasks: number;
  discipline: number;
  health: number;
  stress: number;
  militaryMerit: number;
}
export interface CareerPerson {
  id: string;
  name: string;
  age: number;
  historical: boolean;
  prototype: string;
  abilities: Abilities;
  trust: number;
  affection: number;
  personality: string;
  stance: string;
  positionId: string | null;
  location: string;
  availableMonth: number;
  met: boolean;
  specialty: string;
}
export interface CareerTask {
  id: string;
  templateId: string;
  title: string;
  description: string;
  kind:
    "ledger" | "documents" | "warehouse" | "patrol" | "works" | "governance";
  month: number;
  dueMonth: number;
  urgent: boolean;
  status:
    "pending" | "completed" | "reported" | "delegated" | "review" | "overdue";
  ledger: { recorded: number; received: number; vouchers: number[] };
  answer: number | null;
  result: string;
  assignedPersonId: string | null;
  attempts: number;
  resolvedMonth: number | null;
}
export interface AppointmentOffer {
  id: string;
  positionId: string;
  rankId: string;
  month: number;
  expiresMonth: number;
  kind: "promotion" | "transfer" | "reappointment" | "demotion";
}
export interface CareerHistory {
  id: string;
  month: number;
  kind:
    | "task"
    | "month"
    | "appointment"
    | "discipline"
    | "interaction"
    | "resign"
    | "appeal";
  text: string;
}
export interface CountyIndicators {
  livelihood: number;
  security: number;
  waterworks: number;
  education: number;
}
export interface MonthlyLedger {
  month: number;
  salary: number;
  householdCost: number;
  countyIncome: number;
  countyExpense: number;
  nationalExpense?: number;
  publicPaid?: number;
  publicReceived?: number;
  delegationCost: number;
  overdueTaskIds: string[];
  countyEffects: CountyIndicators;
}
export interface CareerUI {
  scene: "office" | "town" | "people" | "home" | "river";
  panel: string;
  selectedPersonId: string;
  draft: { taskId: string; answer: string; budget: Budget; saveName: string };
}
export interface CareerState {
  /** Months before appointment are separate from the numbered official ledgers. */
  voyage?: import("./journey").Voyage;
  prologue?: import("./origins").Origin;
  mode: "free";
  expansion?: import("./expansion").FullCareer;
  schemaVersion: 1;
  seed: number;
  rng: number;
  month: number;
  ap: number;
  dutyMonth?: number;
  player: CareerPlayer;
  treasury: {
    household: number;
    county: number;
    national: number;
    military: number;
  };
  county: CountyIndicators;
  budget: Budget;
  tasks: CareerTask[];
  people: CareerPerson[];
  appointments: AppointmentOffer[];
  declinedOfferIds: string[];
  history: CareerHistory[];
  monthlyLedger: MonthlyLedger[];
  lastSettledMonth: number;
  ui: CareerUI;
}
export interface MonthPreview extends MonthlyLedger {
  householdAfter: number;
  countyAfter: number;
  warnings: string[];
}
