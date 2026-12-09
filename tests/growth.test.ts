import { it, expect } from "vitest";
import { createWorld, strength, veterans, average } from "../src/core/world";
import {
  train,
  reinforce,
  splitArmy,
  mergeArmies,
  transferVeterans,
  settleBattle,
  nextCampaign,
  rearm,
} from "../src/systems/growth";
it("兵种改编消耗军械并保留人数、训练及经验", () => {
  const w = createWorld();
  w.phase = "camp";
  const a = w.armies[0],
    n = strength(a),
    e = average(a, "experience"),
    gear = w.resources.sheng.equipment;
  expect(rearm(w, a.id, "archers").ok).toBe(true);
  expect(strength(a)).toBe(n);
  expect(average(a, "experience")).toBe(e);
  expect(a.cohorts.every((c) => c.troopType === "archers")).toBe(true);
  expect(w.resources.sheng.equipment).toBe(gear - 1260);
});
it("战报明确记录各兵员分组战损与经验变化", () => {
  const w = createWorld();
  w.phase = "report";
  w.result = { winner: "sheng", reason: "胜利", tick: 100 };
  w.armies[0].cohorts[0].count = 1200;
  w.armies[0].cohorts[0].engagement = 100;
  settleBattle(w);
  const c = w.armies[0].history[0].groups![0];
  expect(c.losses).toBe(60);
  expect(c.experienceAfter).toBeGreaterThan(c.experienceBefore);
});
import { serialize, deserialize } from "../src/persistence/save";
it("三千新兵与五百老兵训练20日约71.7且经验不增加", () => {
  const w = createWorld();
  w.phase = "camp";
  const a = w.armies[0];
  a.cohorts[0].count = 500;
  a.cohorts[1].count = 3000;
  a.cohorts[1].training = 15;
  expect(train(w, a.id, 20).ok).toBe(true);
  expect(a.cohorts[1].training).toBeCloseTo(71.672, 2);
  expect(a.cohorts[1].experience).toBe(18);
});
it("拆分合并与骨干转移守恒人数和加权属性", () => {
  const w = createWorld();
  w.phase = "camp";
  const before = strength(w.armies[0]),
    quality = average(w.armies[0], "experience");
  const id = splitArmy(w, "s0").id!;
  expect(strength(w.armies[0]) + strength(w.armies.at(-1)!)).toBe(before);
  expect(mergeArmies(w, "s0", id).ok).toBe(true);
  expect(strength(w.armies[0])).toBe(before);
  expect(average(w.armies[0], "experience")).toBeCloseTo(quality);
  const sum = w.armies.reduce((n, a) => n + strength(a), 0);
  expect(transferVeterans(w, "s0", "s1", 100).ok).toBe(true);
  expect(w.armies.reduce((n, a) => n + strength(a), 0)).toBe(sum);
});
it("万人军团战损后补员会稀释老兵比例且消耗资源", () => {
  const w = createWorld();
  w.phase = "camp";
  const a = w.armies[0];
  a.cohorts[0].count = 3000;
  a.cohorts[1].count = 2000;
  const equipment = w.resources.sheng.equipment;
  reinforce(w, a.id, 5000);
  expect(strength(a)).toBe(10000);
  expect(veterans(a) / strength(a)).toBe(0.3);
  expect(w.resources.sheng.equipment).toBe(equipment - 5000);
});
it("战中整编非法，未参战人员不获经验，结算不可重复", () => {
  const w = createWorld();
  expect(train(w, "s0", 1).ok).toBe(false);
  w.phase = "report";
  w.result = { winner: "sheng", reason: "测试", tick: 100 };
  w.armies[0].cohorts[0].engagement = 500;
  settleBattle(w);
  const first = structuredClone(w);
  settleBattle(w);
  expect(w).toEqual(first);
  expect(w.armies[1].cohorts[0].experience).toBe(55);
  expect(w.armies[0].cohorts[0].experience).toBeGreaterThan(55);
});
it("存档完整往返，拒绝损坏和非法兵员，支持旧版迁移", () => {
  const w = createWorld();
  expect(deserialize(serialize(w))).toEqual(w);
  expect(() => deserialize("{broken")).toThrow();
  const bad = structuredClone(w);
  bad.armies[0].cohorts[0].count = -1;
  expect(() => deserialize(serialize(bad))).toThrow();
  const legacy = { ...w, schemaVersion: 0 };
  expect(deserialize(JSON.stringify(legacy)).schemaVersion).toBe(1);
});
it("战役继承军团、历史与荣誉", () => {
  const w = createWorld();
  w.phase = "report";
  w.result = { winner: "sheng", reason: "胜利", tick: 180 };
  w.armies[0].cohorts[0].count = 800;
  w.armies[0].cohorts[0].engagement = 100;
  const n = nextCampaign(w);
  expect(n.scenarioId).toBe("cangling");
  expect(n.armies[0].cohorts[0].count).toBe(800);
  expect(n.armies[0].history.length).toBe(1);
  expect(n.armies[0].battlesWon).toBe(1);
  expect(n.phase).toBe("camp");
});
