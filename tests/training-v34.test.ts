import { expect, it } from "vitest";
import { issueAttack, issueOrder, issueSiteAttack } from "../src/core/commands";
import { step } from "../src/core/engine";
import { strength } from "../src/core/world";
import { receiveAction } from "../src/online/actions";
import { updateIntelligence } from "../src/systems/intelligence";
import { distance } from "../src/systems/map";
import { createTraining } from "../src/systems/training";

function rangeDrill(gap: number) {
  const w = createTraining("linchuan", "annihilate", 128, "normal");
  const [bow, enemy, reserve] = [w.armies[2], w.armies[6], w.armies[7]];
  w.map.cells.fill("plain");
  w.armies = [bow, enemy];
  w.phase = "battle";
  w.duel = true;
  bow.position = { x: 40, y: 60 };
  enemy.position = { x: 40 + gap, y: 60 };
  issueOrder(w, "shuo", [enemy.id], "defend");
  updateIntelligence(w);
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) step(w);
  };
  return { w, bow, enemy, reserve, run };
}

it.each(["move", "forcedMarch"] as const)(
  "%s 途中点进攻立即开火，下一道点名军令优先",
  (kind) => {
    const { w, bow, enemy, reserve, run } = rangeDrill(13);
    reserve.position = { x: 54, y: 65 };
    w.armies.push(reserve);
    issueOrder(w, "sheng", [bow.id], kind, { x: 24, y: 60 });
    run(4);
    expect(bow.combat).toBeUndefined();
    expect(receiveAction(w, "sheng", { op: "engage", ids: [bow.id] }).ok).toBe(
      true,
    );
    run(1);
    expect(bow.combat?.targetArmyId).toBe(enemy.id);
    expect(bow.combat?.tick).toBe(5);
    expect(issueAttack(w, "sheng", [bow.id], reserve.id).ok).toBe(true);
    run(1);
    expect(bow.combat?.targetArmyId).toBe(reserve.id);
  },
);

it("提前到达后可用手动齐射打破停火，自动战技仍须等待", () => {
  const { w, bow, enemy, run } = rangeDrill(19);
  issueOrder(w, "sheng", [bow.id], "move", { x: 40.1, y: 60 });
  run(10);
  expect(bow.orders).toHaveLength(0);
  expect(bow.combat).toBeUndefined();
  expect(receiveAction(w, "sheng", { op: "skill", ids: [bow.id] }).ok).toBe(
    true,
  );
  run(1);
  expect(bow.combat?.targetArmyId).toBe(enemy.id);
  expect(bow.combat?.skillName).toBe("万箭齐发");
});

it("近身骑兵从行军改为点名进攻，先攻击再考虑助跑", () => {
  const { w, bow: rider, enemy, run } = rangeDrill(2.5);
  rider.cohorts.forEach((c) => (c.troopType = "lightCavalry"));
  issueOrder(w, "sheng", [rider.id], "move", { x: 30, y: 60 });
  expect(issueAttack(w, "sheng", [rider.id], enemy.id).ok).toBe(true);
  run(1);
  expect(rider.combat?.targetArmyId).toBe(enemy.id);
  expect(rider.combat?.tick).toBe(1);
});

it("没有可见敌军时提前开启战技不擅自取消沿途行军", () => {
  const { w, bow, run } = rangeDrill(40);
  issueOrder(w, "sheng", [bow.id], "move", { x: 28, y: 60 });
  expect(receiveAction(w, "sheng", { op: "skill", ids: [bow.id] }).ok).toBe(
    true,
  );
  run(5);
  expect(bow.position.x).toBeLessThan(40);
  expect(bow.orders[0].kind).toBe("move");
});

it("弓阵背靠河岸时站定还击，再下急行军令可以立刻停射转向", () => {
  const { w, bow, enemy, run } = rangeDrill(6);
  for (let row = 0; row < 128; row++) w.map.cells[row * 128 + 39] = "river";
  run(10);
  expect(bow.position).toEqual({ x: 40, y: 60 });
  expect(bow.combat?.targetArmyId).toBe(enemy.id);
  issueOrder(w, "sheng", [bow.id], "forcedMarch", { x: 40, y: 46 });
  run(10);
  expect(bow.position.y).toBeLessThan(60);
  expect(bow.combat?.tick).toBe(10);
});

it("自动追击不越过射程内的新敌，点名远敌仍执行", () => {
  const { w, bow, enemy, reserve, run } = rangeDrill(23);
  run(2);
  expect(bow.orders[0].targetArmyId).toBe(enemy.id);
  reserve.position = { x: 54, y: 60 };
  w.armies.push(reserve);
  issueOrder(w, "shuo", [reserve.id], "defend");
  updateIntelligence(w);
  const start = { ...bow.position };
  run(15);
  expect(bow.position).toEqual(start);
  expect(bow.combat?.targetArmyId).toBe(reserve.id);
  expect(issueAttack(w, "sheng", [bow.id], enemy.id).ok).toBe(true);
  run(15);
  expect(bow.orders[0].targetArmyId).toBe(enemy.id);
  expect(bow.position.x).toBeGreaterThan(start.x);
});

it("贴身时边射边退至安全距离，防御时不离开原位", () => {
  const { w, bow, enemy, run } = rangeDrill(6);
  const before = strength(enemy);
  run(240);
  expect(distance(bow.position, enemy.position)).toBeGreaterThanOrEqual(12);
  expect(distance(bow.position, enemy.position)).toBeLessThan(13);
  expect(strength(enemy)).toBeLessThan(before);
  expect(bow.combat?.tick).toBe(240);
  const held = { ...bow.position };
  issueOrder(w, "sheng", [bow.id], "defend");
  enemy.position.x = held.x + 5;
  run(20);
  expect(bow.position).toEqual(held);
  expect(bow.combat?.tick).toBe(260);
});

it("自动齐射在21格驻足，冷却后只走到普攻射程边缘", () => {
  const { bow, enemy, run } = rangeDrill(21);
  run(40);
  expect(bow.position.x).toBe(40);
  expect(bow.combat?.skillName).toBe("万箭齐发");
  run(180);
  expect(distance(bow.position, enemy.position)).toBeGreaterThan(15.8);
  expect(bow.combat?.tick).toBe(220);
});

it("攻营遇到射程内守军当步停下，清敌后继续攻城", () => {
  const { w, bow, enemy, run } = rangeDrill(15);
  const city = w.map.facilities.find((f) => f.id === "city")!;
  city.position = { ...enemy.position };
  expect(issueSiteAttack(w, "sheng", [bow.id], city.id).ok).toBe(true);
  run(9);
  expect(bow.combat?.targetArmyId).toBe(enemy.id);
  expect(bow.position.x).toBe(40);
  enemy.cohorts.forEach((c) => (c.count = 0));
  updateIntelligence(w);
  run(12);
  expect(bow.position.x).toBeGreaterThan(40);
});
