import type { CareerState, CountyIndicators } from "./types";

export type CountyId = "linchuan" | "yongan" | "linjiang";
export type LocationId = CountyId | "capital" | "frontier";
export type DocketKind =
  | "priority"
  | "evidence"
  | "patrol"
  | "engineering"
  | "grain"
  | "evaluation"
  | "policy"
  | "coordination"
  | "council";
export type WorkbenchGroup =
  "clerical" | "county" | "prefecture" | "region" | "ministry" | "council";
export interface DocketPayload {
  order?: string[];
  selected?: string[];
  decision?: string;
  assignments?: Record<string, string>;
  plan?: string;
  transfers?: { from: CountyId; to: CountyId; amount: number }[];
  personId?: string;
  recommendation?: "commend" | "retain" | "review";
  department?: string;
  reviewMonth?: number;
}
export interface GovernmentDocket {
  id: string;
  month: number;
  dueMonth: number;
  urgent: boolean;
  status: "pending" | "completed" | "overdue" | "handed-over";
  kind: DocketKind;
  group: WorkbenchGroup;
  minLevel: number;
  officeId: string;
  locationId: LocationId;
  title: string;
  speaker: string;
  dialogue: string;
  materials: {
    id: string;
    label: string;
    text: string;
    value?: number;
    permission?: number;
  }[];
  draft: DocketPayload;
  result: string;
  score: number | null;
  resolvedMonth: number | null;
}
export interface CountyAccount {
  name: string;
  grain: number;
  treasury: number;
  indicators: CountyIndicators;
}
export interface GovernmentRecord {
  id: string;
  month: number;
  officeId: string;
  personId: string;
  docketId: string;
  kind: DocketKind;
  score: number;
  onTime: boolean;
  cost: number;
  feedback: string;
}
export interface GovernmentReport {
  id: string;
  kind: "annual" | "term";
  fromMonth: number;
  toMonth: number;
  officeId: string;
  completed: number;
  overdue: number;
  average: number;
  expenditure: number;
  grade: "优" | "良" | "待改进";
  text: string;
}
export interface GovernmentFollowup {
  id: string;
  sourceId: string;
  dueMonth: number;
  kind: "policy" | "project" | "coordination" | "patrol" | "council";
  countyId: CountyId;
  livelihood: number;
  security: number;
  waterworks: number;
  nationalIncome: number;
  personId: string;
  text: string;
  settled: boolean;
}
export interface GovernmentState {
  mandate?: import("./mandate").Mandate;
  parties?: import("./parties").Parties;
  affairs?: import("./aid").Affairs;
  bureau?: import("./departments").Bureau;
  hearings?: import("./hearings").Hearing[];
  version: 1;
  locationId: string;
  officeLocationId: LocationId;
  activeCountyId: CountyId;
  counties: Record<CountyId, CountyAccount>;
  dockets: GovernmentDocket[];
  settledDocketIds: string[];
  records: GovernmentRecord[];
  reports: GovernmentReport[];
  followups: GovernmentFollowup[];
  evaluations: {
    id: string;
    personId: string;
    month: number;
    recordIds: string[];
    recommendation: string;
    accurate: boolean;
  }[];
  nationalBudget: { monthlyLimit: number; spentMonth: number; spent: number };
  termStartMonth: number;
  termOfficeId: string | null;
  lastSettledMonth: number;
  lastVacancyQuarter: number;
  vacancies: {
    id: string;
    positionId: string;
    locationId: LocationId;
    month: number;
    expiresMonth: number;
    filled: boolean;
  }[];
}
export interface GovernmentWorkbenchProps {
  state: CareerState;
  update: (fn: (s: CareerState) => CareerState, message: string) => void;
  patchUI: (patch: Partial<CareerState["ui"]>) => void;
}
