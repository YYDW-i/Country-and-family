import { expect, it } from "vitest";
import {
  createFullCareer,
  advanceFullMonth,
  previewFullMonth,
} from "../src/career/fullCareer";
import { POSITIONS } from "../src/career/catalog";
import {
  onGovernmentAppointment,
  submitDocket,
  settleGovernmentMonth,
} from "../src/career/government";
import { setBudget, resolveTask } from "../src/career/engine";
import { initializeLife, hirePerson, assignDuty } from "../src/career/life";
import { applyMilitaryOffice } from "../src/career/military";

const start = () =>
  createFullCareer({
    name: "陆慎",
    gender: "male",
    background: "scholar",
    focus: "administration",
    seed: 42,
  });
it("国库预算预留和中枢实际公务共用任书额度", () => {
  let s = start();
  s.player.positionId = POSITIONS[17].id;
  s.player.rankId = POSITIONS[17].rankId;
  s = onGovernmentAppointment(s);
  for (let i = 0; i < 6; i++) {
    const d = s.expansion!.government.dockets.find(
      (d) => d.kind === "policy" && d.month === s.month,
    );
    if (d) {
      s = setBudget(s, {
        relief: POSITIONS[17].budgetLimit,
        works: 0,
        security: 0,
        school: 0,
        reserve: 0,
      });
      expect(() => submitDocket(s, d.id, { plan: "relief" })).toThrow(/额度/);
      return;
    }
    s = advanceFullMonth(s, s.month);
  }
  throw new Error("未生成政策案");
});
it("军职月结预览俸禄与实际账本保持一致", () => {
  let s = start();
  s = onGovernmentAppointment(applyMilitaryOffice(s, "supply"));
  const preview = previewFullMonth(s),
    next = advanceFullMonth(s, s.month);
  expect(preview.salary).toBeGreaterThan(0);
  expect(preview.salary).toBe(next.monthlyLedger.at(-1)!.salary);
  expect(preview.householdAfter).toBe(next.treasury.household);
});
it("萧何合法财政职责减少委派核账差错风险，相识但未履职无效", () => {
  let s = start();
  s.player.positionId = POSITIONS[5].id;
  s.player.rankId = POSITIONS[5].rankId;
  const p = s.people.find((p) => p.id === "xiao-he")!;
  p.positionId = null;
  p.trust = 80;
  p.affection = 80;
  s.treasury.household = 200;
  s = assignDuty(hirePerson(s, p.id, "adviser"), p.id, "finance");
  s.ap = 3;
  const task = s.tasks[0];
  const active = resolveTask(s, task.id, "delegate");
  expect(active.tasks.find((t) => t.id === task.id)!.result).toContain("萧何");
  const noDuty = assignDuty(s, p.id, null),
    plain = resolveTask(noDuty, task.id, "delegate");
  expect(plain.tasks.find((t) => t.id === task.id)!.result).not.toContain(
    "萧何",
  );
});
it("年度考绩保留补办逾期和委派失败的真实记录", () => {
  let s = start();
  const d = s.expansion!.government.dockets.find((d) => d.kind === "evidence")!;
  s = advanceFullMonth(s, s.month);
  s = submitDocket(s, d.id, {
    selected: ["seal", "witness"],
    decision: "rehear",
  });
  s.tasks[0].status = "delegated";
  s.tasks[0].resolvedMonth = s.month;
  s.tasks[0].result = "官署已接办，预计延期";
  s.month = 13;
  s = settleGovernmentMonth(s);
  const report = s.expansion!.government.reports.find(
    (r) => r.kind === "annual",
  )!;
  expect(report.overdue).toBeGreaterThanOrEqual(2);
  const records = s.expansion!.government.records;
  expect(report.average).toBe(
    Math.round(
      (records.reduce((n, r) => n + r.score, 0) + 45) / (records.length + 1),
    ),
  );
});
