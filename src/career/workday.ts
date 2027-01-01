import type { CareerState } from "./types";

import { spendStrength, stamina } from "./vitality";
import { prepareRelief } from "./aid";
import { drawAudience } from "./visitors";
// ap is the v1 save encoding of the clock (4=dawn ... 0=month end).
// An open sitting keeps the hands at dawn until the official actually leaves.
export function onDuty(s: CareerState) {
  if (s.dutyMonth !== undefined) return s.dutyMonth === s.month;
  return (
    s.tasks.some((t) => t.resolvedMonth === s.month && t.attempts > 0) ||
    !!s.expansion?.government?.records?.some((r) => r.month === s.month)
  );
}
export const inSession = (s: CareerState) => s.ap === 4 && onDuty(s);
export function checkDuty(s: CareerState) {
  if (s.expansion?.military?.pending) throw new Error("战役期间不能办理公务");
  if (s.expansion?.life?.ending) throw new Error("生涯已结束");
  if (s.ap !== 4) throw new Error("官吏们已经下班了，请下月清晨再来。");
  if (s.expansion?.government && !onDuty(s) && stamina(s) < 20)
    throw Error("体力不足 20，请先回家或到客栈休息。");
  if (!s.player.positionId && !s.expansion?.military?.office)
    throw new Error("暂无任书");
  const g = s.expansion?.government;
  if (s.player.positionId && g && g.locationId !== g.officeLocationId)
    throw Error("身在外地，请先回到任所。");
}
export function clockIn(s: CareerState) {
  checkDuty(s);
  s.ui.scene = "office";
  const g = s.expansion?.government;
  if (g && s.expansion?.life?.events && g.bureau?.audience?.month !== s.month) {
    const b = (g.bureau ??= { districts: {}, staff: [], ledger: [] });
    b.audience = drawAudience(s);
  }
  if (onDuty(s)) return;
  spendStrength(s, 15);
  prepareRelief(s);
  s.dutyMonth = s.month;
  s.history.push({
    id: "duty-" + s.month,
    month: s.month,
    kind: "task",
    text: "清晨升堂。公事一并办理，退堂时转入晌午。",
  });
}
export function startDuty(state: CareerState) {
  checkDuty(state);
  if (
    inSession(state) &&
    state.ui.scene === "office" &&
    state.expansion?.government?.bureau?.audience?.month === state.month
  )
    return state;
  const s = structuredClone(state);
  clockIn(s);
  return s;
}
export function endDuty(state: CareerState) {
  if (!inSession(state)) throw Error("尚未升堂");
  if (state.expansion?.military.pending) throw Error("请先结算战役");
  const s = structuredClone(state);
  s.ap = 3;
  s.ui.scene = "town";
  s.ui.panel = "";
  s.history.push({
    id: "leave-duty-" + s.month,
    month: s.month,
    kind: "task",
    text: "封印退堂，已是晌午。",
  });
  return s;
}
// 只有排入接见的公务才由玩家负责。备选件不记办结、不计逾期、不扣银。
export function closeAudience(s: CareerState) {
  const g = s.expansion?.government;
  if (!g || !s.player.positionId) return;
  const list = g.bureau?.audience;
  const ids = list?.month === s.month ? list.ids : [];
  for (const t of s.tasks)
    if (
      t.month === s.month &&
      t.status === "pending" &&
      !t.attempts &&
      !ids.includes(t.id)
    ) {
      t.status = "reported";
      t.resolvedMonth = s.month;
      t.result = "未排入本月接见。";
    }
  for (const d of g.dockets)
    if (
      d.month === s.month &&
      d.status === "pending" &&
      !Object.keys(d.draft).length &&
      !ids.includes(d.id)
    ) {
      d.status = "handed-over";
      d.result = "未排入本月接见。";
    }
}
export function restOfficial(state: CareerState) {
  if (
    state.prologue ||
    state.expansion?.military.pending ||
    state.expansion?.life.ending ||
    !state.ap
  )
    throw Error("此时不能休息。");
  if (inSession(state)) throw Error("退堂后再休息。");
  const s = structuredClone(state);
  s.ap--;
  s.player.stress = Math.max(0, s.player.stress - 5);
  s.player.health = Math.min(100, s.player.health + 2);
  return s;
}
