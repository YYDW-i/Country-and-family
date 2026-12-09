import { it, expect } from "vitest";
import { createWorld, strength } from "../src/core/world";
import { issueOrder } from "../src/core/commands";
import { advance, step } from "../src/core/engine";
import { updateAI } from "../src/systems/ai";
import { serialize, deserialize } from "../src/persistence/save";
import { passable } from "../src/systems/map";
import { nextCampaign } from "../src/systems/growth";
import { resolveCombat } from "../src/systems/combat";
import { checkVictory } from "../src/systems/campaign";
it("持续防御命令在交战多步后仍保有防御收益", () => {
  const a = createWorld(),
    b = createWorld();
  for (const w of [a, b]) {
    w.armies = [w.armies[0], w.armies[6]];
    w.armies[0].position = { x: 30, y: 60 };
    w.armies[1].position = { x: 31, y: 60 };
  }
  issueOrder(a, "sheng", ["s0"], "defend");
  for (let i = 0; i < 100; i++) {
    resolveCombat(a);
    resolveCombat(b);
  }
  expect(strength(a.armies[0])).toBeGreaterThan(strength(b.armies[0]));
});
it("占领进度在离开或争夺后重置，须连续占领", () => {
  const w = createWorld(),
    f = w.map.facilities.find((f) => f.id === "city")!;
  w.armies
    .filter((a) => a.factionId === "shuo")
    .forEach((a) => (a.position = { x: 120, y: 60 }));
  w.armies[0].position = { ...f.position };
  for (let i = 0; i < 179; i++) checkVictory(w);
  w.armies[0].position = { x: 30, y: 60 };
  checkVictory(w);
  expect(f.capture).toBe(0);
  w.armies[0].position = { ...f.position };
  checkVictory(w);
  expect(w.result).toBeNull();
});
it("存档设施ID损坏应在加载时明确拒绝", () => {
  const w = createWorld();
  w.map.facilities[3].id = "missing";
  expect(() => deserialize(serialize(w))).toThrow("设施");
});
it("追加休整须等前序行军完成后激活", () => {
  const w = createWorld();
  issueOrder(w, "sheng", ["s0"], "move", { x: 33, y: 45 });
  issueOrder(w, "sheng", ["s0"], "rest", undefined, true);
  expect(w.armies[0].status).toBe("marching");
  for (let i = 0; i < 100; i++) step(w);
  expect(w.armies[0].status).toBe("resting");
  expect(w.armies[0].orders[0].kind).toBe("rest");
});
it("连续战役不会免费复活已覆灭的军团", () => {
  const w = createWorld();
  w.armies[0].cohorts.forEach((c) => (c.count = 0));
  w.phase = "report";
  w.result = { winner: "sheng", reason: "占领获胜", tick: 100 };
  const n = nextCampaign(w);
  expect(n.armies.some((a) => a.factionId === "sheng" && a.id === "s0")).toBe(
    false,
  );
  expect(
    n.armies
      .filter((a) => a.factionId === "sheng")
      .reduce((s, a) => s + strength(a), 0),
  ).toBe(13800);
});
it("所有剧本的初始军团与设施均可通行并可保存读取", () => {
  for (const id of ["linchuan", "cangling", "dongan"]) {
    const w = createWorld(id);
    for (const a of w.armies)
      expect(passable(w.map, a.position), id + a.id).toBe(true);
    for (const f of w.map.facilities)
      expect(passable(w.map, f.position), id + f.id).toBe(true);
    expect(deserialize(serialize(w))).toEqual(w);
  }
});
it("部署仅允许我方合法区域且不消耗战役时间", () => {
  const w = createWorld();
  w.phase = "deployment";
  expect(issueOrder(w, "sheng", ["s0"], "move", { x: 90, y: 60 }).ok).toBe(
    false,
  );
  expect(issueOrder(w, "sheng", ["s0"], "move", { x: 27, y: 60 }).ok).toBe(
    true,
  );
  expect(w.armies[0].position).toEqual({ x: 27, y: 60 });
  advance(w, 100, 4, false);
  expect(w.tick).toBe(0);
});
it("存档续战与不断档推进相同，种子和AI可复现", () => {
  const a = createWorld();
  advance(a, 24, 1, false);
  const b = deserialize(serialize(a));
  advance(a, 24, 1, false);
  advance(b, 12, 2, false);
  expect(a).toEqual(b);
});
it("完整AI战役能运行到正式结算，兵员和属性保持有效", () => {
  const w = createWorld("cangling");
  for (let i = 0; i < 14500 && !w.result; i++) {
    if (i % 240 === 0) updateAI(w, "sheng");
    step(w);
  }
  expect(w.result).not.toBeNull();
  for (const a of w.armies) {
    expect(Number.isInteger(strength(a))).toBe(true);
    expect(strength(a)).toBeGreaterThanOrEqual(0);
    expect(a.morale).toBeGreaterThanOrEqual(0);
  }
}, 30000);
