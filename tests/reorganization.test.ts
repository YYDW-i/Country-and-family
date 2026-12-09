import { expect, it } from "vitest";
import { createWorld, strength, average, veterans } from "../src/core/world";
import { issueOrder } from "../src/core/commands";
import {
  splitBattleArmy,
  mergeBattleArmies,
  mergeProblem,
  attributeKeys,
} from "../src/systems/reorganization";
import { distance, passable } from "../src/systems/map";
import { FRIENDLY_SEPARATION } from "../src/systems/spacing";
import { serialize, deserialize } from "../src/persistence/save";
import { step } from "../src/core/engine";
import { nextCampaign } from "../src/systems/growth";
import type { World } from "../src/core/types";

function splitOptions(w: World) {
  const a = w.armies[0];
  return {
    frontName: "玄甲前队",
    rearName: "玄甲后队",
    frontCounts: Object.fromEntries(
      a.cohorts.map((c) => [c.id, Math.floor(c.count / 2)]),
    ),
    frontAttributes: Object.fromEntries(attributeKeys.map((k) => [k, a[k]])),
  };
}
function pair() {
  const w = createWorld(),
    a = w.armies[0],
    b = structuredClone(a);
  b.id = "other";
  b.name = "玄甲别部";
  b.position = { x: 36, y: 45 };
  b.cohorts.forEach((c, i) => (c.id = `other-${i}`));
  w.armies.splice(1, 0, b);
  return { w, a, b };
}
it("偏向老兵组拆分时，两队军团战损与分组战损一致", () => {
  const w = createWorld(),
    a = w.armies[0];
  a.cohorts[0].count -= 100;
  const opts = splitOptions(w);
  opts.frontCounts = Object.fromEntries(
    a.cohorts.map((c, i) => [c.id, i === 0 ? c.count : 0]),
  );
  const rear = splitBattleArmy(w, a.id, opts);
  for (const army of w.armies.filter((x) => [a.id, rear].includes(x.id)))
    expect(army.initialStrength - strength(army)).toBe(
      army.cohorts.reduce(
        (n, c) => n + (c.battleStartCount ?? c.count) - c.count,
        0,
      ),
    );
});
it("交战军没有显式命令时，合军仍自动交战而不继承另一军的撤退", () => {
  const { w, a, b } = pair();
  a.status = "fighting";
  issueOrder(w, "sheng", [b.id], "retreat", { x: 18, y: 60 });
  mergeBattleArmies(w, [a.id, b.id], "玄甲合军");
  expect(w.armies[0].status).toBe("fighting");
  expect(w.armies[0].orders).toEqual([]);
});
it("多次分离后继承下一战，所有军团仍在合法部署区域并可存读档", () => {
  const w = createWorld();
  for (let i = 0; i < 15; i++) {
    let done = false;
    for (const a of w.armies
      .filter((a) => a.factionId === "sheng" && strength(a) > 1)
      .sort((a, b) => strength(b) - strength(a))) {
      const opts = {
        frontName: `前军${i}`,
        rearName: `后军${i}`,
        frontCounts: Object.fromEntries(
          a.cohorts.map((c) => [c.id, Math.floor(c.count / 2)]),
        ),
        frontAttributes: Object.fromEntries(
          attributeKeys.map((k) => [k, a[k]]),
        ),
      };
      try {
        splitBattleArmy(w, a.id, opts);
        done = true;
        break;
      } catch {
        /* Another army may have a free rear cell. */
      }
    }
    expect(done).toBe(true);
  }
  w.result = { winner: "sheng", reason: "测试继承", tick: w.tick };
  w.phase = "report";
  const next = nextCampaign(w),
    own = next.armies.filter((a) => a.factionId === "sheng");
  expect(own).toHaveLength(21);
  for (const a of own) {
    expect(passable(next.map, a.position)).toBe(true);
    expect(a.position.x).toBeLessThanOrEqual(48);
    expect(a.position.y).toBeLessThanOrEqual(116);
    for (const b of own.filter((b) => b.id !== a.id))
      expect(distance(a.position, b.position)).toBeGreaterThanOrEqual(
        FRIENDLY_SEPARATION - 1e-7,
      );
  }
  expect(() => deserialize(serialize(next))).not.toThrow();
});
it("120支我军继承东安保留全部幸存者且总数不超过存档容量", () => {
  const w = createWorld("cangling"),
    template = w.armies[0],
    enemies = w.armies.filter((a) => a.factionId === "shuo");
  w.armies = Array.from({ length: 120 }, (_, i) => {
    const a = structuredClone(template);
    a.id = `many-${i}`;
    a.name = `军团${i}`;
    a.cohorts.forEach((c, j) => (c.id = `many-${i}-${j}`));
    return a;
  }).concat(enemies);
  const opts = splitOptions(w),
    before = JSON.stringify(w);
  expect(() => splitBattleArmy(w, w.armies[0].id, opts)).toThrow("120");
  expect(JSON.stringify(w)).toBe(before);
  w.result = { winner: "sheng", reason: "满编继承", tick: 0 };
  w.phase = "report";
  const n = nextCampaign(w);
  expect(n.armies.filter((a) => a.factionId === "sheng")).toHaveLength(120);
  expect(n.armies).toHaveLength(128);
  expect(() => deserialize(serialize(n))).not.toThrow();
  for (const a of n.armies.filter((a) => a.factionId === "sheng"))
    expect(
      passable(n.map, a.position) && a.position.x <= 48 && a.position.y <= 116,
    ).toBe(true);
});
it("战中拆分逐组守恒、前队保留方阵军令，后队合法分散并默认撤退", () => {
  const w = createWorld(),
    a = w.armies[0];
  issueOrder(w, "sheng", [a.id], "defend");
  a.cohorts[0].count -= 100;
  a.lossCarry = 0.7;
  const before = structuredClone(a),
    opts = splitOptions(w);
  const id = splitBattleArmy(w, a.id, opts),
    front = w.armies.find((x) => x.id === a.id)!,
    rear = w.armies.find((x) => x.id === id)!;
  expect(strength(front) + strength(rear)).toBe(strength(before));
  expect(front.orders).toEqual(before.orders);
  expect(front.status).toBe("defending");
  expect(front.position).toEqual(before.position);
  expect(rear.orders[0].kind).toBe("retreat");
  expect(rear.status).toBe("retreating");
  expect(rear.orders[0].path.length).toBeGreaterThan(0);
  expect(passable(w.map, rear.position)).toBe(true);
  for (const f of w.armies.filter(
    (x) => x.factionId === "sheng" && x.id !== rear.id,
  ))
    expect(distance(f.position, rear.position)).toBeGreaterThanOrEqual(
      FRIENDLY_SEPARATION - 1e-7,
    );
  expect(rear.position.x).toBeLessThan(front.position.x);
  expect(front.initialStrength + rear.initialStrength).toBe(
    before.initialStrength,
  );
  expect(front.lossCarry + rear.lossCarry).toBeCloseTo(before.lossCarry);
  expect(veterans(front) + veterans(rear)).toBe(veterans(before));
  for (const key of ["training", "experience", "equipment"] as const)
    expect(
      (average(front, key) * strength(front) +
        average(rear, key) * strength(rear)) /
        strength(before),
    ).toBeCloseTo(average(before, key));
  expect(
    front.cohorts.reduce((n, c) => n + (c.battleStartCount ?? 0), 0) +
      rear.cohorts.reduce((n, c) => n + (c.battleStartCount ?? 0), 0),
  ).toBe(
    before.cohorts.reduce((n, c) => n + (c.battleStartCount ?? c.count), 0),
  );
  expect(deserialize(serialize(w))).toEqual(w);
});
it("拆分可分配士气等属性但不可凭空增益，前队继续原指定攻击", () => {
  const w = createWorld(),
    a = w.armies[0];
  a.morale = 60;
  a.food = 50;
  issueOrder(w, "sheng", [a.id], "attack", { x: 50, y: 45 });
  a.orders[0].targetArmyId = "n0";
  a.status = "fighting";
  const before = structuredClone(a),
    opts = splitOptions(w);
  opts.frontAttributes.morale = 80;
  opts.frontAttributes.food = 70;
  const id = splitBattleArmy(w, a.id, opts),
    front = w.armies[0],
    rear = w.armies.find((a) => a.id === id)!;
  expect(front.orders).toEqual(before.orders);
  expect(front.status).toBe("fighting");
  expect(rear.morale).toBeCloseTo(40);
  expect(rear.food).toBeCloseTo(30);
  for (const k of attributeKeys)
    expect(front[k] * strength(front) + rear[k] * strength(rear)).toBeCloseTo(
      before[k] * strength(before),
    );
});
it("无效分配、空队、重复番号、非战役及兵团数量上限整笔拒绝", () => {
  for (const kind of ["empty", "fraction", "gain", "name", "phase", "limit"]) {
    const w = createWorld(),
      a = w.armies[0],
      opts = splitOptions(w);
    if (kind === "empty") for (const c of a.cohorts) opts.frontCounts[c.id] = 0;
    if (kind === "fraction") opts.frontCounts[a.cohorts[0].id] = 1.5;
    if (kind === "gain") opts.frontAttributes.food = 0;
    if (kind === "name") opts.rearName = opts.frontName;
    if (kind === "phase") w.phase = "camp";
    if (kind === "limit")
      while (w.armies.length < 128)
        w.armies.push({ ...structuredClone(a), id: `copy-${w.armies.length}` });
    const before = JSON.stringify(w);
    expect(() => splitBattleArmy(w, a.id, opts)).toThrow();
    expect(JSON.stringify(w)).toBe(before);
  }
});
it("狭窄地形无后方空位时拒绝拆分，不隔河或穿山生成军团", () => {
  const w = createWorld(),
    a = w.armies[0];
  w.map.cells.fill("mountain");
  w.map.cells[Math.floor(a.position.y) * 128 + Math.floor(a.position.x)] =
    "plain";
  const before = JSON.stringify(w);
  expect(() => splitBattleArmy(w, a.id, splitOptions(w))).toThrow("后方");
  expect(JSON.stringify(w)).toBe(before);
});
it("合并人数相加、属性人数加权平均、任一交战优先继承其位置与军令", () => {
  const { w, a, b } = pair();
  b.cohorts.forEach((c) => {
    c.count = Math.floor(c.count / 2);
    c.battleStartCount = c.count;
  });
  b.initialStrength = strength(b);
  a.morale = 40;
  b.morale = 100;
  a.food = 20;
  b.food = 80;
  issueOrder(w, "sheng", [b.id], "attack", { x: 50, y: 45 });
  b.orders[0].targetArmyId = "n0";
  b.status = "fighting";
  const order = structuredClone(b.orders),
    pos = { ...b.position },
    count = strength(a) + strength(b),
    baseline = a.initialStrength + b.initialStrength;
  a.lossCarry = 0.7;
  b.lossCarry = 0.8;
  expect(mergeProblem(w, [a.id, b.id])).toBe("");
  const id = mergeBattleArmies(w, [a.id, b.id], "玄甲合军"),
    merged = w.armies.find((a) => a.id === id)!;
  expect(strength(merged)).toBe(count);
  expect(merged.initialStrength).toBe(baseline);
  expect(merged.morale).toBeCloseTo(60);
  expect(merged.food).toBeCloseTo(40);
  expect(merged.status).toBe("fighting");
  expect(merged.orders).toEqual(order);
  expect(merged.position).toEqual(pos);
  expect(merged.lossCarry).toBeCloseTo(1.5);
  expect(w.armies.some((a) => a.id === b.id)).toBe(false);
  expect(deserialize(serialize(w))).toEqual(w);
});
it("合并重定向敌方当前及排队军令，不泄漏未可见的旧报", () => {
  const { w, a, b } = pair(),
    enemy = w.armies.find((x) => x.id === "n0")!;
  issueOrder(w, "shuo", [enemy.id], "attack", b.position);
  enemy.orders[0].targetArmyId = b.id;
  enemy.orders.push({
    ...structuredClone(enemy.orders[0]),
    id: "queue",
    state: "queued",
  });
  w.intelligence.shuo[b.id] = {
    id: b.id,
    name: b.name,
    position: { x: 36, y: 45 },
    facing: 0,
    count: 4000,
    type: "heavyInfantry",
    seenAt: 0,
    level: "basic",
    current: false,
    factionId: "sheng",
  };
  const old = structuredClone(w.intelligence.shuo[b.id]);
  mergeBattleArmies(w, [a.id, b.id], "玄甲合军");
  expect(
    w.armies
      .find((x) => x.id === enemy.id)!
      .orders.every((o) => o.targetArmyId === a.id),
  ).toBe(true);
  expect(w.intelligence.shuo[b.id]).toEqual(old);
  expect(() => deserialize(serialize(w))).not.toThrow();
});
it("合并拒绝不同兵种、过远、同军、溃散、不可短距离连通及过多兵员组", () => {
  for (const kind of ["type", "far", "same", "routed", "blocked", "cohorts"]) {
    const { w, a, b } = pair();
    if (kind === "type") b.cohorts[0].troopType = "archers";
    if (kind === "far") b.position.x += 10;
    if (kind === "routed") b.status = "routed";
    if (kind === "blocked")
      for (let y = 0; y < 128; y++) w.map.cells[y * 128 + 34] = "river";
    if (kind === "cohorts")
      while (b.cohorts.length < 255)
        b.cohorts.push({ ...b.cohorts[0], id: `group-${b.cohorts.length}` });
    const ids = kind === "same" ? [a.id, a.id] : [a.id, b.id],
      before = JSON.stringify(w);
    expect(mergeProblem(w, ids)).not.toBe("");
    expect(() => mergeBattleArmies(w, ids, "合军")).toThrow();
    expect(JSON.stringify(w)).toBe(before);
  }
});
it("分合不能刷新骑兵冲锋冷却，分合后仍能推进并存读档", () => {
  const w = createWorld(),
    a = w.armies.find((a) => a.id === "s3")!;
  w.tick = 100;
  a.charge = {
    orderId: "old-charge",
    phase: "cooldown",
    progress: 100,
    runup: 4,
    readyAt: 600,
    impactUntil: 0,
  };
  const opts = {
    frontName: a.name,
    rearName: "骁骑后队",
    frontCounts: Object.fromEntries(a.cohorts.map((c) => [c.id, c.count / 2])),
    frontAttributes: Object.fromEntries(attributeKeys.map((k) => [k, a[k]])),
  };
  const rearId = splitBattleArmy(w, a.id, opts);
  expect(w.armies.find((a) => a.id === rearId)!.charge!.readyAt).toBe(600);
  const id = mergeBattleArmies(w, [a.id, rearId], "骁骑合军");
  expect(w.armies.find((a) => a.id === id)!.charge!.readyAt).toBe(600);
  for (let i = 0; i < 30; i++) step(w);
  expect(() => deserialize(serialize(w))).not.toThrow();
});
