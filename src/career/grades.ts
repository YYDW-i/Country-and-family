import { civilPath, RANKS, POSITIONS, nextCivil } from "./catalog";
import { fullOfficeName, levelOfOffice } from "./mandate";
import { onGovernmentAppointment, promotionReportGap } from "./government";
import type { CareerState } from "./types";
export const grade = (s: CareerState) =>
  RANKS.findIndex((x) => x.id === s.player.rankId);
export const salaryFor = (s: CareerState) =>
  s.player.positionId || s.expansion?.military.office
    ? (POSITIONS[grade(s)]?.salary ?? 0)
    : 0;
export const nextGrade = (s: CareerState) =>
  POSITIONS[Math.min(grade(s) + 1, nextCivil(levelOfOffice(s)))];
export function gradeGoal(s: CareerState) {
  const next = nextGrade(s);
  if (!next) return "位极人臣";
  const i = POSITIONS.indexOf(next);
  return (
    RANKS[i].name +
    " · " +
    (civilPath.includes(i) ? next.name : fullOfficeName(s) + "（留任）")
  );
}
// 常规晋一阶，捐资受诏仅此一处可加二阶。跨过实职门槛须同时交印、移账。
export function grantGrades(state: CareerState, count: 1 | 2) {
  let s = structuredClone(state);
  const target = Math.min(17, grade(s) + count),
    post = civilPath.filter((i) => i <= target).at(-1)!;
  if (!s.player.positionId || target <= grade(s)) return state;
  s.player.rankId = RANKS[target].id;
  if (post > levelOfOffice(s)) {
    s.player.positionId = POSITIONS[post].id;
    s.player.tenure = 0;
    s.appointments = [];
    s = onGovernmentAppointment(s);
  }
  s.history.push({
    kind: "appointment",
    id: "grade-" + s.month + "-" + s.history.length,
    month: s.month,
    text:
      (count === 2 ? "一心为公，特旨加阶" : "考成晋秩") +
      " · " +
      RANKS[target].name +
      " " +
      fullOfficeName(s) +
      "，月俸 " +
      salaryFor(s) +
      " 两。",
  });
  return s;
}
export function advanceGrade(s: CareerState) {
  const next = nextGrade(s),
    i = POSITIONS.indexOf(next),
    p = s.player;
  if (
    !next ||
    civilPath.includes(i) ||
    p.tenure < next.minTenure ||
    p.abilities.administration < next.minAbility ||
    p.trust < next.minTrust ||
    p.completedTasks < next.minCompleted ||
    p.discipline >= 3 ||
    promotionReportGap(s, i)
  )
    return s;
  return grantGrades(s, 1);
}
