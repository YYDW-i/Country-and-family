import { describe, expect, it } from "vitest";
import { createWorld, strength } from "../src/core/world";
import { issueAttack, issueOrder } from "../src/core/commands";
import { step } from "../src/core/engine";
import { autoEngage } from "../src/systems/engagement";
import { updateIntelligence } from "../src/systems/intelligence";
import { resolveCombat } from "../src/systems/combat";

function battlefield() {
  const w = createWorld();
  w.armies = [w.armies[0], w.armies[6]];
  w.map.cells.fill("plain");
  w.difficulty = "easy";
  const [a, b] = w.armies;
  a.position = { x: 30, y: 60 };
  b.position = { x: 32, y: 60 };
  issueOrder(w, "shuo", [b.id], "defend");
  updateIntelligence(w);
  return { w, a, b };
}

describe("玩家军令优先", () => {
  it("行军遭遇可见敌军不改为自动追击，沿原目的地推进并还击", () => {
    const { w, a, b } = battlefield();
    w.armies[1].position = { x: 31.5, y: 61.5 };
    updateIntelligence(w);
    expect(issueOrder(w, "sheng", [a.id], "move", { x: 30, y: 44 }).ok).toBe(
      true,
    );
    const orderId = a.orders[0].id;
    const before = strength(b);
    for (let i = 0; i < 20; i++) step(w);
    expect(a.orders[0].id).toBe(orderId);
    expect(a.orders[0].kind).toBe("move");
    expect(a.orders[0].targetArmyId).toBeUndefined();
    expect(a.position.y).toBeLessThan(59.6);
    expect(strength(b)).toBeLessThan(before);
  });

  it("交战中的新行军令立即接替自动进攻，脱离接触也不回头追击", () => {
    const { w, a } = battlefield();
    step(w);
    expect(a.status).toBe("fighting");
    expect(a.orders[0].source).toBe("auto");
    expect(issueOrder(w, "sheng", [a.id], "move", { x: 20, y: 60 }).ok).toBe(
      true,
    );
    expect(a.status).toBe("marching");
    const order = a.orders[0];
    for (let i = 0; i < 100; i++) step(w);
    expect(a.position.x).toBeLessThan(27);
    expect(a.orders[0].id).toBe(order.id);
    expect(a.orders[0].source).toBe("manual");
    expect(a.orders[0].targetArmyId).toBeUndefined();
  });

  it("旧档缺source的行军令也保留优先级", () => {
    const { w, a } = battlefield();
    w.armies[1].position = { x: 31.5, y: 61.5 };
    updateIntelligence(w);
    issueOrder(w, "sheng", [a.id], "move", { x: 30, y: 45 });
    delete a.orders[0].source;
    const orderId = a.orders[0].id;
    for (let i = 0; i < 20; i++) step(w);
    expect(a.orders[0].id).toBe(orderId);
    expect(a.position.y).toBeLessThan(59.6);
  });

  it("Shift行军队列不被接敌覆盖，按两个目的地顺序执行", () => {
    const { w, a } = battlefield();
    issueOrder(w, "sheng", [a.id], "move", { x: 29, y: 60 });
    issueOrder(w, "sheng", [a.id], "move", { x: 29, y: 44 }, true);
    const [first, second] = a.orders.map((o) => o.id);
    step(w);
    expect(a.orders.map((o) => o.id)).toEqual([first, second]);
    for (let i = 0; i < 65; i++) step(w);
    expect(a.orders[0].id).toBe(second);
    expect(a.position.y).toBeLessThan(59.6);
  });

  it("自动目标失去视野后，即使没有其他敌军也先恢复排队行军", () => {
    const { w, a, b } = battlefield();
    step(w);
    issueOrder(w, "sheng", [a.id], "move", { x: 30, y: 44 }, true);
    const queuedId = a.orders[1].id;
    b.position = { x: 115, y: 115 };
    updateIntelligence(w);
    for (let i = 0; i < 20; i++) step(w);
    expect(a.orders[0].id).toBe(queuedId);
    expect(a.orders[0].kind).toBe("move");
    expect(a.position.y).toBeLessThan(59.6);
  });

  it("自动目标覆灭后先执行后续行军，不被另一支可见敌军插队", () => {
    const { w, a, b } = battlefield();
    const enemy = structuredClone(b);
    enemy.id = "n-other";
    enemy.cohorts.forEach((c) => (c.id += "-other"));
    enemy.position = { x: 35, y: 60 };
    w.armies.push(enemy);
    step(w);
    issueOrder(w, "sheng", [a.id], "move", { x: 20, y: 60 }, true);
    const queuedId = a.orders[1].id;
    b.cohorts.forEach((c) => (c.count = 0));
    updateIntelligence(w);
    step(w);
    expect(a.orders[0].id).toBe(queuedId);
    expect(a.orders[0].kind).toBe("move");
    expect(a.position.x).toBeLessThan(30);
  });

  it("手动指定目标保持锁定，同时保留其他命令队列", () => {
    const { w, a, b } = battlefield();
    const enemy = structuredClone(b);
    enemy.id = "n-far";
    enemy.cohorts.forEach((c) => (c.id += "-far"));
    enemy.position = { x: 35, y: 60 };
    w.armies.push(enemy);
    updateIntelligence(w);
    issueAttack(w, "sheng", [a.id], enemy.id);
    issueOrder(w, "sheng", [a.id], "move", { x: 20, y: 60 }, true);
    const ids = a.orders.map((o) => o.id);
    autoEngage(w);
    expect(a.orders.map((o) => o.id)).toEqual(ids);
    expect(a.orders[0].targetArmyId).toBe(enemy.id);
  });

  it("手动指定远处敌军时，路旁敌军的自动还击不阻止接近指定目标", () => {
    const { w, a, b } = battlefield();
    b.position = { x: 30, y: 62 };
    const target = structuredClone(b);
    target.id = "n-target";
    target.cohorts.forEach((c) => (c.id += "-target"));
    target.position = { x: 39, y: 60 };
    w.armies.push(target);
    updateIntelligence(w);
    expect(issueAttack(w, "sheng", [a.id], target.id).ok).toBe(true);
    for (let i = 0; i < 40; i++) step(w);
    expect(a.orders[0].targetArmyId).toBe(target.id);
    expect(a.position.x).toBeGreaterThan(31);
  });

  it("向区域进攻遇敌自动接战时仍保留随后排队的行军令", () => {
    const { w, a } = battlefield();
    issueOrder(w, "sheng", [a.id], "attack", { x: 45, y: 60 });
    issueOrder(w, "sheng", [a.id], "move", { x: 45, y: 44 }, true);
    const queuedId = a.orders[1].id;
    autoEngage(w);
    expect(a.orders[0].source).toBe("auto");
    expect(a.orders.some((o) => o.id === queuedId)).toBe(true);
  });

  it("撤退命令可在近战接触时立即移动并在射程内还击", () => {
    const { w, a, b } = battlefield();
    resolveCombat(w);
    const before = strength(b);
    issueOrder(w, "sheng", [a.id], "retreat", { x: 20, y: 60 });
    for (let i = 0; i < 20; i++) step(w);
    expect(a.position.x).toBeLessThan(29.7);
    expect(a.orders[0].kind).toBe("retreat");
    expect(strength(b)).toBeLessThan(before);
  });
});
