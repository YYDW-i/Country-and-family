import { recover } from "../src/career/vitality";
import {
  endDuty as retireCourt,
  inSession as sitting,
} from "../src/career/workday";
import { petitionFor } from "../src/career/petitions";
import { expect, it } from "vitest";
import { POSITIONS } from "../src/career/catalog";
import { createFullCareer, advanceFullMonth } from "../src/career/fullCareer";
import {
  acceptAppointment,
  appointmentCandidates,
  resolveTask,
} from "../src/career/engine";
import {
  governmentState,
  submitDocket,
  validateGovernment,
} from "../src/career/government";
import type {
  DocketPayload,
  GovernmentDocket,
} from "../src/career/governmentTypes";
import type { CareerState } from "../src/career/types";

function appropriate(s: CareerState, d: GovernmentDocket): DocketPayload {
  switch (d.kind) {
    case "priority":
      return {
        order: ["flood", "register", "grant"],
        assignments: { grant: "superior" },
      };
    case "evidence":
      return { selected: ["seal", "witness"], decision: "rehear" };
    case "patrol":
      return { assignments: { market: "2", river: "1" } };
    case "engineering":
      return {
        plan:
          (POSITIONS.find((p) => p.id === s.player.positionId)?.budgetLimit ??
            0) -
            governmentState(s)
              .records.filter(
                (r) =>
                  r.month === s.month && r.officeId === s.player.positionId,
              )
              .reduce((n, r) => n + r.cost, 0) >=
          20
            ? "patch"
            : "request",
      };
    case "grain": {
      const counties = Object.entries(governmentState(s).counties).sort(
        ([, a], [, b]) => b.grain - a.grain,
      );
      return {
        transfers: [
          {
            from: counties[0][0] as "linchuan",
            to: counties[2][0] as "linjiang",
            amount: 60,
          },
        ],
      };
    }
    case "evaluation":
      return { personId: "person-10", selected: [], recommendation: "retain" };
    case "policy":
      return { plan: s.treasury.national > 500 ? "relief" : "levy" };
    case "coordination":
      return { personId: "person-1", reviewMonth: s.month + 1 };
    case "council":
      return {
        decision: "reconsider",
        department: "户部",
        order: ["relief", "frontier"],
        reviewMonth: s.month + 1,
      };
  }
}

it("从书办实际办理不同公务、逐年考绩与季度任命，县令至宰相依次可达", () => {
  let s = createFullCareer({
    name: "循吏",
    gender: "female",
    background: "scholar",
    focus: "administration",
    seed: 573,
  });
  const reached = new Set([s.player.rankId]),
    kinds = new Set<string>();
  for (let cycle = 0; cycle < 320 && s.player.rankId !== "rank-17"; cycle++) {
    reached.add(s.player.rankId);
    const task = s.tasks.find(
      (t) => t.month === s.month && t.status === "pending",
    )!;
    s = petitionFor(task)
      ? resolveTask(s, task.id, "petition", cycle % 2)
      : resolveTask(
          s,
          task.id,
          "verify",
          task.ledger.recorded - task.ledger.received,
        );
    for (const docket of governmentState(s).dockets.filter(
      (d) => d.month === s.month && d.status === "pending",
    )) {
      kinds.add(docket.kind);
      try {
        s = submitDocket(s, docket.id, appropriate(s, docket));
      } catch (error) {
        throw new Error(
          `${(error as Error).message}；第${s.month}月${s.player.rankId}，AP${s.ap}，遗留急件=${s.tasks
            .filter(
              (t) =>
                t.urgent && ["pending", "review", "overdue"].includes(t.status),
            )
            .map((t) => t.id)
            .join("、")}，遗留急卷=${governmentState(s)
            .dockets.filter(
              (d) => d.urgent && ["pending", "overdue"].includes(d.status),
            )
            .map((d) => d.id)
            .join("、")}`,
        );
      }
    }
    const promotion = appointmentCandidates(s).find(
      (o) => o.kind === "promotion",
    );
    if (promotion) {
      s = acceptAppointment(s, promotion.id);
      reached.add(s.player.rankId);
    }
    validateGovernment(governmentState(s), s);
    if (s.player.rankId !== "rank-17")
      s = advanceFullMonth(
        recover(sitting(s) ? retireCourt(s) : s, "睡一整天"),
        s.month,
      );
  }
  expect(
    s.player.rankId,
    `第${s.month}月，任职${s.player.tenure}月，完成${s.player.completedTasks}，信任${s.player.trust}`,
  ).toBe("rank-17");
  reached.add(s.player.rankId);
  expect([...reached]).toEqual(
    Array.from({ length: 18 }, (_, i) => i).map((i) => "rank-" + i),
  );
  expect(kinds.size).toBe(9);
  expect(
    governmentState(s).reports.some(
      (r) => r.kind === "annual" && r.grade !== "待改进",
    ),
  ).toBe(true);
  expect(
    governmentState(s).reports.some(
      (r) => r.kind === "term" && r.toMonth - r.fromMonth >= 11,
    ),
  ).toBe(true);
}, 30000);
