import { expect, it } from "vitest";
import { startDuty, onDuty } from "../src/career/workday";
import { createFullCareer, advanceFullMonth } from "../src/career/fullCareer";
import { submitDocket } from "../src/career/government";
import {
  interactLifePerson,
  resolveLifeEvent,
  previewLifeChoice,
} from "../src/career/life";
import { resolveTask } from "../src/career/engine";
import { serializeCareer, deserializeCareer } from "../src/career/persistence";
const create = () =>
  createFullCareer({
    name: "陈宁",
    gender: "female",
    background: "scholar",
    focus: "learning",
    seed: 73,
  });
it("交往、公务、改错、听证和事件逐件扣时，存读不能绕过月限", () => {
  let s = startDuty(create());
  expect(startDuty(s)).toBe(s);
  expect(s.ap).toBe(3);
  for (const act of ["visit", "learn"] as const)
    s = interactLifePerson(s, "xiao-he", act);
  expect(s.ap).toBe(1);
  s = deserializeCareer(serializeCareer(s));
  const t = s.tasks[0],
    event = s.expansion!.life.events[0];
  s = resolveTask(s, t.id, "verify", 999);
  expect(s.ap).toBe(0);
  expect(() =>
    resolveTask(s, t.id, "verify", t.ledger.recorded - t.ledger.received),
  ).toThrow(/行动/);
  s = resolveTask(create(), t.id, "verify", 999);
  s = resolveTask(s, t.id, "verify", t.ledger.recorded - t.ledger.received);
  expect(s.ap).toBe(2);
  const hearing = s.expansion!.government.dockets.find(
    (d) => d.kind === "evidence",
  )!;
  s = submitDocket(s, hearing.id, {
    selected: ["seal", "witness"],
    decision: "rehear",
  });
  expect(previewLifeChoice(s, event.id, "report").apAfter).toBe(0);
  s = resolveLifeEvent(s, event.id, "report");
  expect(s.ap).toBe(0);
  expect(() => interactLifePerson(s, "xiao-he", "learn")).toThrow(/行动/);
  const next = advanceFullMonth(s, 1);
  expect(onDuty(next)).toBe(false);
  expect(startDuty(next).ap).toBe(3);
});
it("最后一点可用普通件上班，错误草稿不扣点，老档按已办记录认班", () => {
  let s = create();
  s.ap = 1;
  const id = s.expansion!.government.dockets[1].id;
  expect(() => submitDocket(s, id, {})).toThrow(/证据/);
  expect(s.ap).toBe(1);
  s = submitDocket(s, id, {
    selected: ["seal", "witness"],
    decision: "survey",
  });
  expect(s.ap).toBe(0);
  delete s.dutyMonth;
  const old = deserializeCareer(serializeCareer(s));
  expect(onDuty(old)).toBe(true);
  expect(() => resolveTask(old, s.tasks[0].id, "report")).toThrow(/行动/);
});
