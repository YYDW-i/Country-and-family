import type { CareerState } from "./types";
import { POSITIONS } from "./catalog";

export const jointLevel = 13; // 正三品，按任书核定，单有散阶不能兼领
export const seniorCivil = (s: CareerState) =>
  POSITIONS.findIndex((p) => p.id === s.player.positionId) >= jointLevel;
export const hasArmy = (s: CareerState) => !!s.expansion?.military?.office;
export const jointAppointment = (s: CareerState) =>
  seniorCivil(s) && (s.expansion?.military?.office?.level ?? -1) >= jointLevel;
export const militaryAccess = (s: CareerState) => hasArmy(s) || seniorCivil(s);
export function eventInOffice(s: CareerState, id: string) {
  if (id === "public-camp" || id === "public-frontier") return hasArmy(s);
  if (
    !id.startsWith("public-") ||
    [
      "public-ill-parent",
      "public-reunion",
      "public-child-study",
      "public-rest",
    ].includes(id)
  )
    return true;
  return !!s.player.positionId;
}
export const civilPanels = [
  "tasks",
  "routine",
  "hearing",
  "government",
  "government-reports",
  "budget",
];
export function panelInOffice(s: CareerState, panel: string) {
  if (panel === "military-orders")
    return s.expansion?.military.office?.role === "command";
  if (panel === "military") return militaryAccess(s);
  if (panel === "appointments") return !hasArmy(s) || jointAppointment(s);
  return !civilPanels.includes(panel) || !!s.player.positionId;
}
