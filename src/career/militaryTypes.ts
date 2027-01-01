import type { Army, World } from "../core/types";
import type { CareerState } from "./types";

export interface MilitaryOffice {
  id: string;
  title: string;
  level: number;
  role: "supply" | "command";
  appointedMonth: number;
  authorizedArmyIds: string[];
  monthlyBudget: number;
}
export interface FieldPlan {
  scenario: string;
  victory: NonNullable<World["training"]>["victory"];
  size: number;
  difficulty: World["difficulty"];
  days: number;
}
export interface BattleRequest {
  campaign?: { group: string; enemy: string };
  mode: "free";
  id: string;
  scenarioId: string;
  mapId: string;
  plan?: FieldPlan;
  armyIds: string[];
  authorization: { officeId: string; level: number; armyIds: string[] };
  objective: { kind: FieldPlan["victory"]; facilityId: string; text: string };
  seed: number;
  lockedMonth: number;
  maxTicks: number;
  initialArmies: Army[];
  committedFood: number;
}
export interface BattleResult {
  campaign?: { group: string; enemy: string };
  plan?: FieldPlan;
  mode: "free";
  requestId: string;
  month: number;
  objective: string;
  won: boolean;
  reason: string;
  tick: number;
  armies: {
    id: string;
    before: number;
    survivors: number;
    losses: number;
    cohorts: Army["cohorts"];
  }[];
  foodUsed: number;
  foodReturned: number;
  report: string[];
  meritFacts: string[];
  militaryMerit: number;
}
export interface MilitaryState {
  campaign?: import("./militaryCampaign").ProvincialArmy;
  version: 1;
  office: MilitaryOffice | null;
  formerCivil: {
    positionId: string;
    rankId: string;
    tenure: number;
    month: number;
  } | null;
  armies: Army[];
  stores: { food: number; recruits: number };
  monthlyActions: string[];
  grants: { id: string; month: number; amount: number; officeId: string }[];
  nextRequest: number;
  pending: null | {
    request: BattleRequest;
    world: World;
    simulatedTicks: number;
    completion: NonNullable<World["result"]> | null;
    phase: "deployment" | "battle" | "report";
    paused: boolean;
    speed: number;
    selected: string[];
  };
  settledRequestIds: string[];
  reports: BattleResult[];
}
export interface MilitaryWorkbenchProps {
  state: CareerState;
  update: (fn: (s: CareerState) => CareerState, message: string) => void;
  patchUI: (patch: Partial<CareerState["ui"]>) => void;
}
export interface CareerBattleViewProps {
  state: CareerState;
  update: (fn: (s: CareerState) => CareerState, message: string) => void;
  onSave: (s: CareerState) => void;
}
