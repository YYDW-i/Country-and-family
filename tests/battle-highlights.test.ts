import { expect, it } from "vitest";
import { createWorld, strength } from "../src/core/world";
import { step } from "../src/core/engine";
import { finishBattle } from "../src/systems/campaign";
import { inflictLosses } from "../src/systems/combat";
import {
  headquarters,
  initEconomy,
  recruit,
  regroup,
} from "../src/systems/economy";
import { observe, updateIntelligence } from "../src/systems/intelligence";
import { reinforce, settleBattle } from "../src/systems/growth";
import { createTraining } from "../src/systems/training";
import { updateRally } from "../src/systems/rally";
import { activateSkill } from "../src/systems/tactics";
import { lossRatio, finalReview, recordReview } from "../src/systems/review";
import { deserialize, serialize } from "../src/persistence/save";

it("战损比从左至右为我军、敌军，区分无损与取整", () => {
  expect(lossRatio(0, 0)).toBe("双方无损");
  expect(lossRatio(0, 200)).toBe("0 ∶ 1");
  expect(lossRatio(200, 0)).toBe("1 ∶ 0");
  expect(lossRatio(120, 300)).toBe("1 ∶ 2.5");
  expect(lossRatio(400, 150)).toBe("≈2.67 ∶ 1");
  expect(lossRatio(450, 450)).toBe("1 ∶ 1");
});

it("长征战中补员及战后再入军营都不能抵消已发生战损，溃兵仍属幸存", () => {
  const w = createWorld("lm-ruijin");
  initEconomy(w);
  const a = w.armies[0];
  a.position = { ...headquarters(w, "sheng")!.position };
  inflictLosses(a, 320);
  expect(recruit(w, "sheng", a.id, 500).ok).toBe(true);
  inflictLosses(a, 30);
  a.status = "routed";
  finishBattle(w, "shuo", "主力失利");
  w.resources.sheng.recruits = 600;
  expect(reinforce(w, a.id, 600).ok).toBe(true);
  expect(finalReview(w).own).toMatchObject({ losses: 350, routed: 2350 });
  expect(finalReview(w).enemy.losses).toBe(0);
});

function field() {
  const w = createWorld();
  const a = w.armies.find((a) => a.id === "s2")!;
  const b = w.armies.find((a) => a.id === "n0")!;
  w.armies = [a, b, w.armies.find((a) => a.id === "n1")!];
  w.map.cells.fill("plain");
  a.position = { x: 40, y: 40 };
  b.position = { x: 49, y: 40 };
  updateIntelligence(w);
  activateSkill(w, "sheng", [a.id]);
  return w;
}

it("离散后逃回营地者单列，分批收拢不让战损倒退，也不记成全歼", () => {
  const w = createTraining("linchuan", "annihilate", 128);
  w.economy!.recruitment = "routed";
  w.phase = "battle";
  const a = w.armies[0];
  step(w);
  inflictLosses(a, 101);
  a.morale = 0;
  a.status = "routed";
  updateRally(w);
  for (let i = 0; i < 10; i++) step(w);
  recordReview(w, "归营", "event");
  expect(w.review?.at(-1)?.own).toMatchObject({ losses: 2151, reserve: 2049 });
  expect(regroup(w, "sheng", a.id, 73).ok).toBe(true);
  finishBattle(w, "sheng", "收拢完成");
  settleBattle(w);
  expect(finalReview(w).own).toMatchObject({ losses: 2151, reserve: 1976 });
  const report = a.history.at(-1)!;
  expect(report.losses).toBe(2151);
  expect(report.groups!.reduce((n, g) => n + g.losses, 0)).toBe(2151);
  const clip = w.review![0].footage!.clips.find((c) =>
    c.title.includes("我军溃散"),
  );
  expect(clip?.frames.at(-1)?.own).toBe(2151);
});

it("交锋剪辑在胜率曲线留下可跳转的同刻记录", () => {
  const w = field();
  for (let i = 0; i < 40; i++) step(w);
  const clip = w.review![0].footage!.clips[0];
  expect(
    w.review?.some((p) => p.tick === clip.tick && p.kind === "event"),
  ).toBe(true);
});

it("回放保留实际交锋、击溃与歼灭，能存读并在战中续录", () => {
  const w = field();
  for (let i = 0; i < 20; i++) step(w);
  const resumed = deserialize(serialize(w));
  for (const game of [w, resumed]) {
    game.armies[1].morale = 1;
    for (let i = 0; i < 30; i++) step(game);
    inflictLosses(game.armies[1], strength(game.armies[1]) - 1);
    for (let i = 0; i < 20; i++) step(game);
    finishBattle(game, "sheng", "已破敌阵");
  }
  const clips = w.review![0].footage?.clips;
  expect(clips?.some((c) => c.title.includes("万箭齐发"))).toBe(true);
  expect(clips?.some((c) => c.title.includes("溃散"))).toBe(true);
  const final = clips?.find((c) => c.title.includes("歼灭"));
  expect(final?.frames[0].tick).toBeLessThan(50);
  expect(final?.frames.at(-1)?.enemy).toBe(4200);
  expect(
    final?.frames.some((f) =>
      f.units.some((a) => a.id === "n0" && a.count === 0),
    ),
  ).toBe(true);
  expect(resumed.review![0].footage).toEqual(w.review![0].footage);
  expect(deserialize(serialize(w)).review).toEqual(w.review);
});

it("敌方战技、我军溃散也进入回放，未见敌情不进入画面", () => {
  const w = field();
  const [a, b, hidden] = w.armies;
  b.position = { x: 42, y: 40 };
  hidden.name = "未侦察目标";
  activateSkill(w, "shuo", [b.id]);
  for (let i = 0; i < 20; i++) step(w);
  expect(observe(w, "sheng")).not.toHaveProperty("review");
  a.morale = 1;
  step(w);
  const reel = w.review![0].footage;
  expect(reel?.clips.some((c) => c.title.includes("我军溃散"))).toBe(true);
  expect(
    reel?.clips.some(
      (c) => c.title.includes("敌军") && c.title.includes("方阵推进"),
    ),
  ).toBe(true);
  expect(JSON.stringify(reel)).not.toContain(hidden.name);
  const duel = field();
  duel.duel = true;
  delete duel.review;
  step(duel);
  expect(duel.review).toBeUndefined();
});

it("回放中的粗略侦察沿用战场估数，丢失视野后停止追踪", () => {
  const w = field(),
    b = w.armies[1];
  b.position.x = 55;
  updateIntelligence(w);
  for (let i = 0; i < 10; i++) step(w);
  b.position.x = 85;
  for (let i = 0; i < 10; i++) step(w);
  const samples = w.review![0].footage!.recent;
  expect(samples[1].units.find((u) => u.id === b.id)).toMatchObject({
    count: 4000,
    approximate: true,
  });
  expect(samples.at(-1)?.units.some((u) => u.id === b.id)).toBe(false);
});

it("长征关卡的通路目标与普通据点易手都可独立成片", () => {
  const w = createWorld("lm-chishui2");
  w.armies[0].position = { x: 295, y: 85 };
  for (let i = 0; i < 15; i++) step(w);
  finishBattle(w, "sheng", "通路打开");
  expect(
    w.review![0].footage?.clips.some((c) => c.detail.includes("娄山关")),
  ).toBe(true);
  const city = createWorld();
  step(city);
  const target = city.map.facilities.find((f) => f.id === "city")!;
  target.owner = "sheng";
  step(city);
  expect(
    city.review![0].footage?.clips.some((c) => c.detail.includes(target.name)),
  ).toBe(true);
});

it("长战局剪辑限量保留，兼容纯曲线旧档并拒绝篡改的镜头", () => {
  const w = field();
  for (let i = 0; i < 800; i++) {
    if (i % 80 === 10)
      w.map.facilities[0].owner = i % 160 === 10 ? "shuo" : "sheng";
    step(w);
  }
  finishBattle(w, "sheng", "终局");
  const reel = w.review![0].footage;
  expect(reel?.clips.length).toBeGreaterThan(1);
  expect(reel!.clips.length).toBeLessThanOrEqual(6);
  expect(JSON.stringify(reel).length).toBeLessThan(120000);
  reel!.clips[0].frames[0].tick = w.tick + 1;
  expect(() => deserialize(serialize(w))).toThrow(/复盘/);
  delete w.review![0].footage;
  expect(deserialize(serialize(w)).review).toEqual(w.review);
  const old = createWorld();
  recordReview(old, "旧版军令");
  delete old.review![0].footage;
  old.tick = 73;
  step(old);
  finishBattle(old, "sheng", "终局");
  const resumed = deserialize(serialize(old));
  expect(resumed.review![0].footage?.clips[0].frames[0].tick).toBe(73);
});
