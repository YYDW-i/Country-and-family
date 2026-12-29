import type { CareerState } from "./types";

// Old saves have no attendance field. Only actual work counts, never a handover.
export function onDuty(s: CareerState) {
  if (s.dutyMonth !== undefined) return s.dutyMonth === s.month;
  return (
    s.tasks.some((t) => t.resolvedMonth === s.month && t.attempts > 0) ||
    !!s.expansion?.government?.records?.some((r) => r.month === s.month)
  );
}

export function reserveDutyPoint(s: CareerState) {
  return (
    !onDuty(s) &&
    (s.tasks.some(
      (t) => t.urgent && ["pending", "review", "overdue"].includes(t.status),
    ) ||
      !!s.expansion?.government?.dockets?.some(
        (d) => d.urgent && ["pending", "overdue"].includes(d.status),
      ))
  );
}

export function checkDuty(s: CareerState) {
  if (s.expansion?.military?.pending) throw new Error("战役期间不能办理公务");
  if (s.expansion?.life?.ending) throw new Error("生涯已结束");
  if (!s.player.positionId) throw new Error("暂无文职任书");
  if (s.ap < 1) throw new Error("本月行动点已用尽，请先月结");
}

// Called on a private copy before recording any results.
export function clockIn(s: CareerState) {
  checkDuty(s);
  const first = !onDuty(s);
  s.ap--;
  if (!first) return;
  s.dutyMonth = s.month;
  s.history.push({
    id: "duty-" + s.month,
    month: s.month,
    kind: "task",
    text: "今日开署，每办一件占一个时段。",
  });
}

export function startDuty(state: CareerState) {
  checkDuty(state);
  if (onDuty(state)) return state;
  const next = structuredClone(state);
  clockIn(next);
  return next;
}
