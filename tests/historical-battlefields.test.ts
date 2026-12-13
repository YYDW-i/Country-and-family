import { expect, it } from "vitest";
import { createWorld } from "../src/core/world";
import { findPath, passable } from "../src/systems/map";
import { serialize, deserialize } from "../src/persistence/save";
import { checkVictory } from "../src/systems/campaign";
import { readFileSync } from "node:fs";
import { nextCampaign } from "../src/systems/growth";
import { deployHistoricalFriends } from "../src/history/cartography";
import { distance } from "../src/systems/map";
import { step } from "../src/core/engine";
const ids = [
  "ruijin",
  "xiangjiang",
  "zunyi",
  "chishui1",
  "chishui2",
  "chishui3",
  "chishui4",
  "jinsha",
  "dadu",
  "luding",
  "snow",
  "lazikou",
  "wuqi",
];
it("腊子口封闭正面木桥后，东侧攀登线仍能经上游真正过河", () => {
  const w = createWorld("lm-lazikou"),
    meta = w.map.battlefield!;
  for (let y = 170; y <= 190; y++)
    for (let x = 170; x <= 220; x++)
      if (w.map.cells[y * w.map.size + x] === "bridge")
        w.map.cells[y * w.map.size + x] = "river";
  const path = findPath(w.map, meta.entry, meta.arrival);
  expect(path.length).toBeGreaterThan(0);
  expect(path.some((p) => p.y < 110 && p.x > 220)).toBe(true);
});
it("乌江三个渡点各有本地守军，正常步进不会集体向西换防", () => {
  const w = createWorld("lm-zunyi");
  const guards = w.armies.filter(
    (a) => a.factionId === "shuo" && a.ai?.role === "guard",
  );
  for (const cr of w.map.battlefield!.crossings) {
    const guard = guards.find((a) =>
      w.map.facilities.some(
        (f) => f.id === a.ai?.objectiveId && f.name === cr.name,
      ),
    );
    expect(guard, cr.name).toBeTruthy();
    const center = {
      x: (cr.banks[0].x + cr.banks[1].x) / 2,
      y: (cr.banks[0].y + cr.banks[1].y) / 2,
    };
    expect(distance(guard!.position, center), cr.name).toBeLessThan(30);
  }
  for (let i = 0; i < 800; i++) step(w);
  for (const a of guards) {
    const f = w.map.facilities.find((f) => f.id === a.ai?.objectiveId)!;
    expect(distance(a.position, f.position)).toBeLessThan(30);
  }
});
it.each(["chishui3", "luding"])(
  "%s 大量分兵至120支后连续转场，集结不会溢出或丢兵",
  (id) => {
    const w = createWorld(`lm-${id}`),
      a = w.armies[0],
      original = a.cohorts[0].count;
    const n = 115,
      each = Math.floor(original / n);
    const split = Array.from({ length: n }, (_, i) => {
      const b = structuredClone(a),
        count = i === n - 1 ? original - each * (n - 1) : each;
      b.id = `capacity-${i}`;
      b.name = `分队${i}`;
      b.cohorts[0].id = `capacity-cohort-${i}`;
      b.cohorts[0].count = count;
      b.cohorts[0].battleStartCount = count;
      b.initialStrength = count;
      b.formationStrength = count;
      return b;
    });
    w.armies = [...split, ...w.armies.slice(1)];
    deployHistoricalFriends(w);
    const saved = deserialize(serialize(w));
    saved.phase = "report";
    saved.result = { winner: "sheng", reason: "大量分兵转场验证", tick: 0 };
    const next = nextCampaign(saved),
      own = next.armies.filter((a) => a.factionId === "sheng");
    expect(own).toHaveLength(120);
    expect(
      own.reduce((n, a) => n + a.cohorts.reduce((m, c) => m + c.count, 0), 0),
    ).toBe(w.longMarch!.initialStrength);
    for (let i = 0; i < own.length; i++)
      for (let j = 0; j < i; j++)
        expect(
          distance(own[i].position, own[j].position),
        ).toBeGreaterThanOrEqual(3.6);
    expect(() => deserialize(serialize(next))).not.toThrow();
  },
  30000,
);
it("十三章使用逐章编绘数据和真实地名，不再是同一竖河模板", () => {
  const maps = ids.map((id) => createWorld(`lm-${id}`).map);
  for (const m of maps) {
    expect(m.battlefield?.revision).toBe(2);
    expect(m.battlefield?.sources.length).toBeGreaterThan(0);
    expect(m.battlefield?.landmarks.length).toBeGreaterThanOrEqual(3);
  }
  for (let i = 1; i < maps.length; i++) {
    const difference = maps[0].cells.filter(
      (c, j) => c !== maps[i].cells[j],
    ).length;
    expect(difference).toBeGreaterThan(20000);
  }
});
it("十三章均保留真实敌军和独立任务，连续转场后敌军仍在", () => {
  let w = createWorld("lm-ruijin");
  for (let i = 0; i < 13; i++) {
    const foes = w.armies.filter((a) => a.factionId === "shuo");
    expect(foes.length).toBeGreaterThanOrEqual(2);
    expect(
      foes.every(
        (a) =>
          a.cohorts.some((c) => c.count > 0) &&
          a.ai?.objectiveId &&
          a.orders.length > 0,
      ),
    ).toBe(true);
    expect(foes.some((a) => a.ai?.objectiveId !== "west")).toBe(true);
    w = deserialize(serialize(w));
    if (i < 12) {
      w.result = { winner: "sheng", reason: "章节衔接验证", tick: w.tick };
      w.phase = "report";
      w = nextCampaign(w);
    }
  }
});
it("旧版真实卷宗保留地形、位置、战损和旧任务，转场才换新图", () => {
  const text = readFileSync("tests/fixtures/longmarch-v21.save.json", "utf8"),
    old = JSON.parse(JSON.parse(text).payload),
    w = deserialize(text);
  expect(w.map.battlefield).toBeUndefined();
  expect(w.armies.map((a) => a.position)).toEqual(
    old.armies.map((a: { position: unknown }) => a.position),
  );
  expect(deserialize(serialize(w)).map.cells).toEqual(w.map.cells);
  for (const a of w.armies.filter((a) => a.factionId === "sheng"))
    a.position = { x: 310, y: 190 };
  checkVictory(w);
  expect(w.result?.winner).toBe("sheng");
  const next = nextCampaign(w);
  expect(next.map.battlefield?.revision).toBe(2);
  expect(
    next.armies.filter((a) => a.factionId === "shuo").length,
  ).toBeGreaterThan(0);
});
it("途经检查点必须完成，吴起抵达后仍须持续守备且近敌会中断", () => {
  const w = createWorld("lm-snow"),
    meta = w.map.battlefield!;
  for (const a of w.armies.filter((a) => a.factionId === "sheng"))
    a.position = { ...meta.arrival };
  checkVictory(w);
  expect(w.result).toBeNull();
  for (const z of meta.checkpoints) {
    w.armies[0].position = {
      x: (z.polygon[0].x + z.polygon[2].x) / 2,
      y: (z.polygon[0].y + z.polygon[2].y) / 2,
    };
    checkVictory(w);
  }
  w.armies[0].position = { ...meta.arrival };
  checkVictory(w);
  expect(w.result?.winner).toBe("sheng");
  const q = createWorld("lm-wuqi"),
    city = q.map.facilities.find((f) => f.id === "city")!;
  q.armies[0].position = { ...city.position };
  q.longMarch!.holdTicks = 598;
  checkVictory(q);
  expect(q.result).toBeNull();
  const foe = q.armies.find((a) => a.factionId === "shuo")!;
  const pos = { ...foe.position };
  foe.position = { x: city.position.x + 5, y: city.position.y };
  checkVictory(q);
  expect(q.longMarch!.holdTicks).toBe(0);
  foe.position = pos;
  q.longMarch!.holdTicks = 599;
  checkVictory(q);
  expect(q.result?.winner).toBe("sheng");
});
it("损坏的历史几何、检查点记录和敌军任务拒绝读取", () => {
  for (const damage of [
    (w: ReturnType<typeof createWorld>) =>
      (w.map.battlefield!.rivers[0].points[0].x = Infinity),
    (w: ReturnType<typeof createWorld>) =>
      (w.longMarch!.reachedObjectives = ["伪造检查点"]),
    (w: ReturnType<typeof createWorld>) =>
      (w.armies.find((a) => a.ai)!.ai!.objectiveId = "无效目标"),
  ]) {
    const w = createWorld("lm-ruijin");
    damage(w);
    expect(() => deserialize(serialize(w))).toThrow();
  }
});
it("于都南渡、湘江西渡、金沙江北渡、泸定桥西夺东是不同进军轴", () => {
  const meta = (id: string) => createWorld(`lm-${id}`).map.battlefield!;
  expect(meta("ruijin").arrival.y).toBeGreaterThan(meta("ruijin").entry.y);
  expect(meta("xiangjiang").arrival.x).toBeLessThan(meta("xiangjiang").entry.x);
  expect(meta("jinsha").arrival.y).toBeLessThan(meta("jinsha").entry.y);
  expect(meta("luding").arrival.x).toBeGreaterThan(
    meta("luding").crossings[0].banks[0].x,
  );
  expect(
    meta("luding").rivers[0].points.at(-1)!.y -
      meta("luding").rivers[0].points[0].y,
  ).toBeGreaterThan(300);
});
it("金沙江失败渡点不造桥、安顺摆渡与泸定铁索桥分开表现", () => {
  const j = createWorld("lm-jinsha").map.battlefield!;
  expect(j.crossings.map((c) => c.name)).not.toContain("龙街渡");
  expect(j.crossings.map((c) => c.name)).not.toContain("洪门渡");
  expect(j.landmarks.some((p) => p.name.includes("龙街"))).toBe(true);
  expect(createWorld("lm-dadu").map.battlefield!.crossings[0].kind).toBe(
    "ferry",
  );
  expect(createWorld("lm-luding").map.battlefield!.crossings[0].kind).toBe(
    "bridge",
  );
});
it("四渡后南渡乌江、雪山草地与吴起川道不再靠旧横坐标判胜", () => {
  const fourth = createWorld("lm-chishui4").map.battlefield!;
  expect(fourth.rivers.map((r) => r.name)).toEqual(
    expect.arrayContaining(["赤水河", "乌江"]),
  );
  expect(
    createWorld("lm-snow").map.battlefield!.landmarks.some((p) =>
      p.name.includes("松潘"),
    ),
  ).toBe(true);
  expect(createWorld("lm-wuqi").map.battlefield!.palette).toBe("loess");
  const w = createWorld("lm-ruijin");
  for (const a of w.armies.filter((a) => a.factionId === "sheng"))
    a.position = { x: 310, y: 190 };
  checkVictory(w);
  expect(w.result).toBeNull();
});
it("新出生点与目标可达，新图和历史资料完整保存恢复", () => {
  for (const id of ids) {
    const w = createWorld(`lm-${id}`),
      a = w.armies.find((a) => a.factionId === "sheng")!;
    for (const a of w.armies) expect(passable(w.map, a.position)).toBe(true);
    expect(
      findPath(w.map, a.position, w.map.battlefield!.arrival).length,
    ).toBeGreaterThan(0);
    expect(deserialize(serialize(w)).map.battlefield).toEqual(
      w.map.battlefield,
    );
  }
});
