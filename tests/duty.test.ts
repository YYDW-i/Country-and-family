import { expect, it } from "vitest";
import {
  startDuty,
  endDuty,
  restOfficial,
  inSession,
} from "../src/career/workday";
import { createFullCareer, advanceFullMonth } from "../src/career/fullCareer";
import { submitDocket } from "../src/career/government";
import { interactLifePerson, resolveLifeEvent } from "../src/career/life";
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
it("升堂可连办、补正、听证和呈报，存读后退堂才到晌午", () => {
  let s = startDuty(create());
  expect(startDuty(s)).toBe(s);
  const t = s.tasks[0];
  s = resolveTask(s, t.id, "verify", 999);
  s = deserializeCareer(serializeCareer(s));
  expect(inSession(s)).toBe(true);
  s = resolveTask(s, t.id, "verify", t.ledger.recorded - t.ledger.received);
  s = submitDocket(
    s,
    s.expansion!.government.dockets.find((d) => d.kind === "evidence")!.id,
    { selected: ["seal", "witness"], decision: "rehear" },
  );
  s = resolveLifeEvent(s, s.expansion!.life.events[0].id, "report");
  expect(s.ap).toBe(4);
  expect(() => restOfficial(s)).toThrow(/退堂/);
  s = endDuty(s);
  expect(s.ap).toBe(3);
  s = deserializeCareer(serializeCareer(s));
  expect(() => startDuty(s)).toThrow(/下班/);
  s = interactLifePerson(s, "xiao-he", "visit");
  expect(s.ap).toBe(2);
  expect(() => startDuty(s)).toThrow(/下班/);
  s = restOfficial(s);
  expect(() => startDuty(s)).toThrow(/下班/);
  s = restOfficial(s);
  expect(s.ap).toBe(0);
  expect(startDuty(advanceFullMonth(s, 1)).ap).toBe(4);
});
it("旧档保留时辰，晚到不能绕过门禁", () => {
  const s = create(),
    id = s.expansion!.government.dockets[1].id;
  expect(() => submitDocket(s, id, {})).toThrow(/证据/);
  s.ap = 1;
  const old = deserializeCareer(serializeCareer(s));
  expect(() =>
    submitDocket(old, id, {
      selected: ["seal", "witness"],
      decision: "survey",
    }),
  ).toThrow(/下班/);
  expect(() => resolveTask(old, s.tasks[0].id, "report")).toThrow(/下班/);
});
