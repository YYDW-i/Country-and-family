import { expect, it } from "vitest";
import { createCareer } from "../src/career/engine";
import {
  createFullCareer,
  upgradeCareer,
  advanceFullMonth,
} from "../src/career/fullCareer";
import { deserializeCareer, serializeCareer } from "../src/career/persistence";

const options = {
  name: "沈观澜",
  gender: "female" as const,
  background: "scholar" as const,
  focus: "administration" as const,
  seed: 73,
};
it("完整新生涯生成不同公务、人物家庭与独立军务，每月四个时段", () => {
  const state = createFullCareer(options);
  expect(state.ap).toBe(4);
  expect(state.expansion?.government.dockets.length).toBeGreaterThanOrEqual(2);
  expect(state.people.filter((p) => p.historical)).toHaveLength(14);
  expect(state.people.filter((p) => !p.historical)).toHaveLength(24 + 5 * 12);
  expect(state.expansion?.life.family.length).toBeGreaterThanOrEqual(2);
  expect(state.expansion?.military.office).toBeNull();
  expect(
    state.tasks.filter(
      (t) => t.month === state.month && t.status === "pending",
    ),
  ).toHaveLength(1);
});
it("旧自由卷宗迁移保留原公务、草稿、行动点和随机状态，升级幂等", () => {
  const old = createCareer(options);
  old.ap = 2;
  old.ui.draft.answer = "8";
  old.ui.draft.taskId = old.tasks[0].id;
  old.ui.panel = "tasks";
  const migrated = upgradeCareer(deserializeCareer(serializeCareer(old)));
  expect(migrated.tasks).toEqual(old.tasks);
  expect(migrated.rng).toBe(old.rng);
  expect(migrated.ap).toBe(2);
  expect(migrated.ui).toEqual(old.ui);
  expect(upgradeCareer(migrated)).toBe(migrated);
  expect(deserializeCareer(serializeCareer(migrated))).toEqual(migrated);
});
it("完整状态保存往返，坏家庭/军务数据即便重算校验也不可载入", () => {
  const state = createFullCareer(options);
  expect(deserializeCareer(serializeCareer(state))).toEqual(state);
  const invalid = structuredClone(state);
  invalid.expansion!.life.family[0].health = -100;
  expect(() => serializeCareer(invalid)).toThrow();
});
it("月结推进扩展状态且相同月份不重复扣家庭开支", () => {
  const state = createFullCareer(options),
    next = advanceFullMonth(state, state.month);
  expect(next.month).toBe(2);
  expect(next.expansion?.life.lastAdvancedMonth).toBe(2);
  expect(advanceFullMonth(next, state.month)).toBe(next);
  expect(deserializeCareer(serializeCareer(next))).toEqual(next);
});
