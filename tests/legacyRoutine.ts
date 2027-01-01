import { recover } from "../src/career/vitality";
import {
  endDuty as retireCourt,
  inSession as sitting,
} from "../src/career/workday";
// 仅在旧卷回归测试中模拟早期版本的批量操作。
import {
  petitionFor,
  recommend,
  petitionChoice,
} from "../src/career/petitions";
import { appointmentCandidates, resolveTask } from "../src/career/engine";
import { advanceFullMonth } from "../src/career/fullCareer";
import { submitDocket } from "../src/career/government";
import type {
  DocketPayload,
  GovernmentDocket,
} from "../src/career/governmentTypes";
import type { CareerState } from "../src/career/types";

function instructions(
  d: GovernmentDocket,
  repair: boolean,
): DocketPayload | null {
  switch (d.kind) {
    case "priority":
      return {
        order: [...d.materials]
          .sort((a, b) => a.value! - b.value!)
          .map((m) => m.id),
        assignments: { grant: "superior" },
      };
    case "evidence":
      return { selected: ["seal", "witness"], decision: "rehear" };
    case "patrol":
      return {
        assignments: {
          market: String(d.materials[0].value),
          river: String(d.materials[1].value),
        },
      };
    case "engineering":
      return { plan: repair ? "staged" : "request" };
    default:
      return null;
  }
}
export interface RoutineReport {
  next: CareerState;
  receipts: string[];
  stop: string;
  cost: number;
  skipped: number;
}
// Preview on independent states. Applying the exact preview keeps outcomes,
// subsequent RNG and the treasury identical to manual processing.
export function previewRoutine(
  state: CareerState,
  months: 0 | 3,
  repair = false,
): RoutineReport {
  let next = state,
    stop = "",
    cost = 0,
    skipped = 0;
  const receipts: string[] = [];
  if (
    !state.expansion ||
    !state.player.positionId ||
    state.prologue ||
    state.expansion.military.pending ||
    state.expansion.life.ending
  )
    throw Error("须持有在任文职任书");
  for (let k = 0; k < Math.max(1, months); k++) {
    const g = next.expansion!.government,
      l = next.expansion!.life;
    const tasks = next.tasks.filter((t) =>
      ["pending", "review", "overdue"].includes(t.status),
    );
    const dockets = g.dockets.filter((d) =>
      ["pending", "overdue"].includes(d.status),
    );
    if (
      months &&
      appointmentCandidates(next).some((o) => o.kind === "promotion")
    ) {
      stop = "已有可接受的升迁任书";
      break;
    }
    if (next.ap !== 4) {
      stop = "官吏们已经下班了，请下月清晨再来";
      break;
    }
    const tag = "第" + next.month + "月 · ";
    try {
      for (const t of tasks) {
        if (
          t.status === "review" ||
          (next.ui.draft.taskId === t.id && next.ui.draft.answer.trim())
        ) {
          stop = "账册已有草稿或待复查";
          continue;
        }
        if (petitionFor(t)) {
          const pick = recommend(next, t);
          next = resolveTask(next, t.id, "petition", pick);
          receipts.push(tag + t.title + " · " + petitionChoice(t, pick)[0]);
          continue;
        }
        next = resolveTask(
          next,
          t.id,
          "verify",
          t.ledger.recorded - t.ledger.received,
        );
        receipts.push(
          tag + t.title + "，差额 " + (t.ledger.recorded - t.ledger.received),
        );
      }
      for (const d of dockets) {
        const payload = instructions(d, repair);
        if (!payload || Object.keys(d.draft).length) {
          stop = "「" + d.title + "」留待亲批";
          continue;
        }
        next = submitDocket(next, d.id, payload);
        const record = next.expansion!.government.records.at(-1)!;
        cost += record.cost;
        receipts.push(tag + record.feedback);
      }
      if (!months || stop) break;
      if (
        Object.values(next.ui.draft.budget).some(Boolean) ||
        Object.values(next.budget).some(Boolean)
      ) {
        stop = "本月有预算安排，请先度过余下时段";
        break;
      }
      if (g.hearings?.some((h) => h.month === next.month && !h.filed)) {
        stop = "听讼尚未呈卷";
        break;
      }
      const expiring = l.events.filter(
        (e) => e.status === "open" && e.deadline <= next.month,
      );
      if (expiring.some((e) => e.followupOf)) {
        stop = "有已承诺的后续事件即将到期";
        break;
      }
      if (
        l.hires.some((h) => h.until <= next.month + 1) ||
        l.pregnancyDue === next.month + 1 ||
        l.family.some((f) => f.alive && f.health <= 15)
      ) {
        stop = "聘期或家事需要照看";
        break;
      }
      const after = advanceFullMonth(
        recover(sitting(next) ? retireCourt(next) : next, "睡一整天"),
        next.month,
      );
      if (
        after.expansion!.life.hires.length < l.hires.length ||
        after.treasury.household === 0 ||
        after.expansion!.life.ending
      ) {
        stop = "家计、聘任或终章需亲自确认";
        break;
      }
      skipped += expiring.length;
      next = after;
      if ((next.month - 1) % 12 === 0) {
        stop = "年度考绩已出，请查阅任书";
        break;
      }
    } catch (e) {
      stop = e instanceof Error ? e.message : "请先核阅公署事务";
      break;
    }
  }
  return { next, receipts, stop, cost, skipped };
}
