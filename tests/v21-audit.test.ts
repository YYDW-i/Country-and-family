import { it, expect } from "vitest";
import { createWorld } from "../src/core/world";
import { detachForManeuver } from "../src/systems/aiTactics";
import { serialize, deserialize } from "../src/persistence/save";
import { unpackMap } from "../src/persistence/mapCodec";
import { checkVictory } from "../src/systems/campaign";
import { nextCampaign } from "../src/systems/growth";
it("交战过的AI分兵后投入步数保持整数并可正常存读", () => {
  const w = createWorld();
  w.tick = 600;
  const a = w.armies.find((a) => a.id === "n0")!;
  a.cohorts.forEach((c) => (c.engagement = 1));
  const n = detachForManeuver(w, a, [])!;
  expect(n).toBeTruthy();
  expect(a.cohorts.every((c) => Number.isInteger(c.engagement))).toBe(true);
  expect(deserialize(serialize(w)).armies).toHaveLength(w.armies.length);
  expect(
    [...a.cohorts, ...n.cohorts].reduce((n, c) => n + c.engagement, 0),
  ).toBe(2);
});
it("压缩地图拒绝超额、负值、非法地形及残缺，解压前即限制分配", () => {
  const m = createWorld("lm-ruijin").map;
  for (const runs of [
    [["plain", 999999999]],
    [["plain", -1]],
    [["bad", 147456]],
    [["plain", 1]],
  ])
    expect(() =>
      unpackMap({ ...m, cells: [], cellRuns: runs } as never),
    ).toThrow();
});
it("连续进入安顺场和泸定桥时也显示真实先遣番号", () => {
  let w = createWorld("lm-jinsha");
  w.result = { winner: "sheng", reason: "测试", tick: 100 };
  w.phase = "report";
  w = nextCampaign(w);
  expect(w.armies.some((a) => a.name.includes("红一师一团"))).toBe(true);
  w.result = { winner: "sheng", reason: "测试", tick: 100 };
  w.phase = "report";
  w = nextCampaign(w);
  expect(w.armies.some((a) => a.name.includes("红二师四团"))).toBe(true);
});
it("玩家合并改名后按兵员来源编成陕甘支队，不遗失北上人员", () => {
  const w = createWorld("lm-snow"),
    one = w.armies.find((a) => a.id === "lm-red1")!,
    five = w.armies.find((a) => a.id === "lm-red5")!;
  five.cohorts.push(...one.cohorts);
  five.name = "联合先锋";
  w.armies = w.armies.filter((a) => a !== one);
  w.result = { winner: "sheng", reason: "测试", tick: 100 };
  w.phase = "report";
  const n = nextCampaign(w);
  const a = n.armies.find((a) => a.name === "陕甘支队第一纵队")!;
  expect(a).toBeTruthy();
  expect(a.cohorts.reduce((n, c) => n + c.count, 0)).toBe(2200);
  expect(n.armies.some((a) => a.name.includes("红五"))).toBe(false);
});
it("红八并五按人数合并携粮和体力，改编不凭空消除疲劳", () => {
  const w = createWorld("lm-xiangjiang"),
    eight = w.armies.find((a) => a.id === "lm-red8")!,
    five = w.armies.find((a) => a.id === "lm-red5")!;
  eight.food = 0;
  eight.stamina = 0;
  five.food = 100;
  five.stamina = 100;
  w.result = { winner: "sheng", reason: "测试", tick: 100 };
  w.phase = "report";
  const n = nextCampaign(w),
    a = n.armies.find((a) => a.id === "lm-red5")!;
  expect(a.food).toBeCloseTo((1600 * 100) / 2800 - 8);
  expect(a.stamina).toBeCloseTo((1600 * 100) / 2800 - 6);
});
it("红八并五不超过存档兵员组容量，旧战史继续保留", () => {
  const w = createWorld("lm-xiangjiang");
  for (const id of ["lm-red5", "lm-red8"]) {
    const a = w.armies.find((a) => a.id === id)!,
      base = a.cohorts[0],
      n = base.count;
    a.cohorts = Array.from({ length: 128 }, (_, i) => ({
      ...base,
      id: `${id}-piece-${i}`,
      count: Math.floor(n / 128) + (i < n % 128 ? 1 : 0),
      battleStartCount: Math.floor(n / 128) + (i < n % 128 ? 1 : 0),
    }));
  }
  w.armies
    .find((a) => a.id === "lm-red8")!
    .history.push({
      scenarioId: "lm-ruijin",
      won: true,
      losses: 123,
      recruits: 0,
      training: 70,
    });
  expect(() => deserialize(serialize(w))).not.toThrow();
  w.result = { winner: "sheng", reason: "测试", tick: 100 };
  w.phase = "report";
  const n = nextCampaign(w),
    five = n.armies.find((a) => a.id === "lm-red5")!;
  expect(five.cohorts.length).toBeLessThan(256);
  expect(five.cohorts.reduce((n, c) => n + c.count, 0)).toBe(2800);
  expect(
    five.history.some((h) => h.scenarioId === "lm-ruijin" && h.losses === 123),
  ).toBe(true);
  expect(() => deserialize(serialize(n))).not.toThrow();
});

it("北上来源全部损失时雪山明确失败，不会离队后生成空军世界", () => {
  const w = createWorld("lm-snow");
  for (const a of w.armies.filter((a) => a.factionId === "sheng")) {
    a.cohorts.forEach((c) => {
      if (!["red5", "red9"].includes(c.origin ?? "")) c.count = 0;
    });
    a.position = { x: 310, y: 192 };
  }
  w.armies.find((a) => a.id === "lm-red5")!.cohorts[0].count += 1200;
  w.longMarch!.initialStrength = 4200;
  checkVictory(w);
  expect(w.result?.winner).toBe("shuo");
  w.result = { winner: "sheng", reason: "绕过正常胜败的损坏进度", tick: 10 };
  expect(() => nextCampaign(w)).toThrow();
});
it("连续进入金沙江，红九仍从独立牵制方向出发", () => {
  const w = createWorld("lm-chishui4");
  w.result = { winner: "sheng", reason: "测试", tick: 10 };
  w.phase = "report";
  const n = nextCampaign(w),
    nine = n.armies.find((a) => a.cohorts.some((c) => c.origin === "red9"))!;
  expect(nine.position.y).toBeGreaterThanOrEqual(280);
  expect(nine.name).toContain("独立牵制");
});
