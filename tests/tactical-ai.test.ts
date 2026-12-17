import { describe, expect, it } from "vitest";
import { createWorld, strength } from "../src/core/world";
import type { Army, World } from "../src/core/types";
import { updateAI } from "../src/systems/ai";
import { updateIntelligence } from "../src/systems/intelligence";
import { distance, findPath, terrainAt } from "../src/systems/map";
import { updateAmbush } from "../src/systems/ambush";
import { issueOrder } from "../src/core/commands";
import { FRIENDLY_SEPARATION } from "../src/systems/spacing";

const ai = (a: Army, role: "main" | "flank" | "guard" = "main") =>
  Object.assign(a, {
    ai: {
      role,
      decisionAt: 0,
      splitUsed: false,
      recovering: false,
      ambushUntil: 0,
    },
  });
function fixture() {
  const w = createWorld();
  w.map.cells.fill("plain");
  w.armies = [w.armies[0], w.armies[6]];
  w.armies[0].position = { x: 20, y: 60 };
  w.armies[1].position = { x: 70, y: 60 };
  w.tick = 0;
  updateIntelligence(w);
  return w;
}
function refresh(w: World, tick = w.tick) {
  w.tick = tick;
  updateIntelligence(w);
  updateAI(w);
}

describe("战术AI", () => {
  it("弱军持续撤退到补给地，中途状态略好不反复重下进攻令", () => {
    const w = fixture(),
      a = ai(w.armies[1]);
    a.organization = 30;
    refresh(w);
    expect(a.orders[0].kind).toBe("retreat");
    const id = a.orders[0].id;
    a.organization = 42;
    a.food = 35;
    refresh(w, 120);
    expect(a.orders[0].id).toBe(id);
    expect(a.ai.recovering).toBe(true);
    a.position = { ...w.map.facilities.find((f) => f.id === "city")!.position };
    a.orders = [];
    refresh(w, 240);
    expect(a.orders[0].kind).toBe("rest");
    Object.assign(a, { organization: 75, morale: 80, stamina: 85, food: 80 });
    refresh(w, 480);
    expect(a.ai.recovering).toBe(false);
    expect(a.orders[0].kind).toBe("attack");
  });

  it("只按己方当前观察部署，隐藏敌军移动不改变决策", () => {
    const original = fixture(),
      hidden = original.armies[0];
    original.map.cells.fill("forest");
    issueOrder(original, "sheng", [hidden.id], "ambush");
    for (let i = 0; i < 20; i++) updateAmbush(original, hidden);
    updateIntelligence(original);
    const moved = structuredClone(original);
    moved.armies[0].position = { x: 68, y: 60 };
    updateIntelligence(moved);
    updateAI(original);
    updateAI(moved);
    expect(moved.armies[1].orders).toEqual(original.armies[1].orders);
    expect(moved.aiLog).toEqual(original.aiLog);
  });

  it("守备队在无近敌的山林设伏，准备期间不反复下令", () => {
    const w = fixture(),
      a = ai(w.armies[1], "guard");
    w.map.cells[60 * w.map.size + 70] = "hill";
    refresh(w);
    expect(a.orders[0].kind).toBe("ambush");
    expect(a.ambush?.phase).toBe("preparing");
    const id = a.orders[0].id;
    refresh(w, 120);
    expect(a.orders[0].id).toBe(id);
  });

  it("潜伏队仅在可见敌进入10格时主动侧翼伏击", () => {
    const w = fixture(),
      a = ai(w.armies[1], "guard");
    w.map.cells.fill("forest");
    refresh(w);
    for (let i = 0; i < 20; i++) updateAmbush(w, a);
    expect(a.ambush?.phase).toBe("hidden");
    w.armies[0].position = { x: 80.1, y: 60 };
    refresh(w, 120);
    expect(a.ambush?.phase).toBe("hidden");
    w.armies[0].position = { x: 80, y: 60 };
    refresh(w, 180);
    expect(a.ambush?.phase).toBe("attacking");
    expect(a.orders[0].targetArmyId).toBe(w.armies[0].id);
    expect(a.position).toEqual({ x: 70, y: 60 });
  });

  it("近敌或交战时不会冒险重新埋伏", () => {
    const w = fixture(),
      a = ai(w.armies[1], "guard");
    w.map.cells.fill("forest");
    w.armies[0].position = { x: 75, y: 60 };
    refresh(w);
    expect(a.orders[0].kind).toBe("attack");
    expect(a.ambush).toBeUndefined();
  });

  it("久候无敌的伏兵恢复机动，不在下一轮立即重新设伏", () => {
    const w = fixture(),
      a = ai(w.armies[1], "guard");
    w.map.cells.fill("forest");
    refresh(w);
    for (let i = 0; i < 20; i++) updateAmbush(w, a);
    refresh(w, 1200);
    expect(a.ambush).toBeUndefined();
    expect(a.orders[0].kind).toBe("attack");
    const id = a.orders[0].id;
    refresh(w, 1320);
    expect(a.orders[0].id).toBe(id);
    expect(a.orders[0].kind).toBe("attack");
  });

  it("包抄队先走侧翼且在机动途中保持军令", () => {
    const w = fixture(),
      a = ai(w.armies[1], "flank");
    w.armies[0].position = { x: 56, y: 60 };
    refresh(w);
    expect(a.orders[0].kind).toBe("move");
    expect(Math.abs(a.orders[0].target.y - 60)).toBeGreaterThan(4);
    const id = a.orders[0].id;
    refresh(w, 60);
    expect(a.orders[0].id).toBe(id);
    expect(w.aiLog.some((entry) => entry.task.includes("侧翼"))).toBe(true);
    a.position = { ...a.orders[0].target };
    a.orders = [];
    refresh(w, 300);
    expect(a.orders[0].kind).toBe("attack");
    expect(a.orders[0].targetArmyId).toBe(w.armies[0].id);
  });

  it("多队根据共同可见敌军集中打击易受攻击目标", () => {
    const w = fixture(),
      first = ai(w.armies[1]);
    first.position = { x: 70, y: 60 };
    w.armies[0].position = { x: 60, y: 60 };
    w.armies[0].cohorts.forEach((c) => (c.count = 100));
    const friend = ai(structuredClone(first));
    friend.id = "n-second";
    friend.position = { x: 72, y: 66 };
    friend.cohorts.forEach((c) => (c.id += "-friend"));
    const other = structuredClone(w.armies[0]);
    other.id = "s-strong";
    other.position = { x: 65, y: 65 };
    other.cohorts.forEach((c) => {
      c.id += "-other";
      c.count = 2200;
    });
    w.armies.push(friend, other);
    refresh(w);
    expect(first.orders[0].targetArmyId).toBe(w.armies[0].id);
    expect(friend.orders[0].targetArmyId).toBe(w.armies[0].id);
  });

  it("远离敌军时有限分兵，兵员、初始基准和交战分组守恒且无瞬移", () => {
    const w = fixture(),
      a = ai(w.armies[1]);
    a.cohorts[0].engagement = 80;
    a.cohorts[1].engagement = 120;
    const before = structuredClone(a),
      total = strength(a);
    refresh(w, 1200);
    const friends = w.armies.filter((b) => b.factionId === "shuo");
    expect(friends).toHaveLength(2);
    const detachment = friends.find((b) => b.id !== a.id)!;
    expect(friends.reduce((n, b) => n + strength(b), 0)).toBe(total);
    expect(friends.reduce((n, b) => n + b.initialStrength, 0)).toBe(
      before.initialStrength,
    );
    expect(friends.reduce((n, b) => n + b.formationStrength!, 0)).toBe(
      before.formationStrength,
    );
    expect(
      friends.flatMap((b) => b.cohorts).reduce((n, c) => n + c.engagement, 0),
    ).toBe(200);
    expect(distance(a.position, detachment.position)).toBeGreaterThanOrEqual(
      FRIENDLY_SEPARATION,
    );
    expect(distance(a.position, detachment.position)).toBeLessThanOrEqual(7);
    expect(
      findPath(w.map, a.position, detachment.position).length,
    ).toBeGreaterThan(0);
    expect(terrainAt(w.map, detachment.position)).not.toBe("river");
    expect(detachment.orders.length).toBeGreaterThan(0);
    expect(w.aiLog.some((entry) => entry.task.includes("分兵"))).toBe(true);
    for (let tick = 1320; tick <= 6000; tick += 120) refresh(w, tick);
    expect(w.armies.filter((b) => b.factionId === "shuo")).toHaveLength(2);
  });

  it("交战、近敌、空间封闭与军团上限时不分兵", () => {
    for (const mode of ["fighting", "near", "blocked", "limit"]) {
      const w = fixture(),
        a = ai(w.armies[1]);
      if (mode === "fighting") a.status = "fighting";
      if (mode === "near") w.armies[0].position = { x: 76, y: 60 };
      if (mode === "blocked") {
        w.map.cells.fill("mountain");
        w.map.cells[60 * 128 + 70] = "plain";
        w.map.cells[60 * 128 + 20] = "plain";
      }
      if (mode === "limit") {
        for (let i = 0; i < 15; i++) {
          const friend = ai(structuredClone(a));
          friend.id = "n-extra-" + i;
          friend.position = {
            x: 85 + (i % 4) * 5,
            y: 15 + Math.floor(i / 4) * 5,
          };
          friend.cohorts.forEach((c) => (c.id += friend.id));
          w.armies.push(friend);
        }
      }
      const before = w.armies.length;
      refresh(w, 1200);
      expect(w.armies.length, mode).toBe(before);
    }
  });

  it("缺少预设设施也能安全决策，游戏已结束不再改令", () => {
    const w = fixture();
    w.map.facilities = [];
    expect(() => refresh(w)).not.toThrow();
    const before = structuredClone(w.armies[1].orders);
    w.result = { winner: "sheng", reason: "完成", tick: 0 };
    w.armies[1].food = 0;
    refresh(w, 1200);
    expect(w.armies[1].orders).toEqual(before);
  });

  it("补给点全部失去时，疲弱的交战部队仍按已见敌情尝试脱离", () => {
    const w = fixture(),
      a = ai(w.armies[1]);
    w.map.facilities = [];
    w.armies[0].position = { x: 75, y: 60 };
    a.status = "fighting";
    a.organization = 30;
    refresh(w);
    expect(a.orders[0]?.kind).toBe("retreat");
    expect(a.orders[0].target.x).toBeLessThan(a.position.x);
    const id = a.orders[0].id;
    refresh(w, 120);
    expect(a.orders[0].id).toBe(id);
  });
});
