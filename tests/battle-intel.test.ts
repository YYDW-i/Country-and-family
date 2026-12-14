import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { createWorld } from "../src/core/world";
import { resolveCombat } from "../src/systems/combat";
import { observe, updateIntelligence } from "../src/systems/intelligence";
import { BattleFeed, EnemyIntel } from "../src/ui/BattleIntel";

function skirmish() {
  const w = createWorld();
  const [ally, enemy] = [w.armies[0], w.armies[6]];
  w.armies = [ally, enemy];
  w.map.cells.fill("plain");
  w.tick = 100;
  enemy.position = { x: ally.position.x + 2, y: ally.position.y };
  enemy.facing = Math.PI / 2;
  resolveCombat(w);
  updateIntelligence(w);
  const snapshot = () => observe(w, "sheng");
  const list = () =>
    renderToStaticMarkup(
      createElement(EnemyIntel, { s: snapshot(), onTarget() {} }),
    );
  const feed = () =>
    renderToStaticMarkup(createElement(BattleFeed, { s: snapshot() }));
  return { w, ally, enemy, snapshot, list, feed };
}

it("详细侦察同步双方真实状态与交战对象，溃散后仍可识别受击一方", () => {
  const { w, ally, enemy, snapshot, list } = skirmish();
  expect(snapshot().contacts[0]).toMatchObject({
    status: "fighting",
    morale: enemy.morale,
    organization: enemy.organization,
    combat: { targetArmyId: ally.id },
  });
  expect(observe(w, "shuo").contacts[0].combat?.direction).toBe("flank");
  enemy.morale = 1;
  resolveCombat(w);
  updateIntelligence(w);
  expect(list()).toContain("崩溃");
  expect(list()).toContain(ally.name);
  expect(list()).toContain("士气");
  expect(list()).toContain("组织");
  expect(list()).toContain('aria-label="攻击 铁浮屠"');
});

it("基础与模糊情报不提供详细军情，模糊时不从攻击记录还原敌军名称", () => {
  const { w, ally, enemy, snapshot, list, feed } = skirmish();
  for (const range of [15, 20]) {
    enemy.position.x = ally.position.x + range;
    updateIntelligence(w);
    const contact = snapshot().contacts[0];
    expect(contact.status).toBeUndefined();
    expect(contact.combat).toBeUndefined();
    expect(contact.morale).toBeUndefined();
    expect(contact.organization).toBeUndefined();
    expect(list()).not.toContain("士气");
  }
  expect(list()).toContain("不明军团");
  expect(list() + feed()).not.toContain(enemy.name);
});

it("隐蔽后旧报静止且不能锁定，地图不再播报隐蔽敌军", () => {
  const { w, enemy, snapshot, list, feed } = skirmish();
  const seen = snapshot().contacts[0];
  enemy.ambush = {
    phase: "hidden",
    orderId: "hidden",
    progress: 100,
    expiresAt: 0,
    impactUntil: 0,
  };
  enemy.position.x += 1;
  enemy.morale = 21;
  enemy.combat!.directionMultiplier = 8;
  w.tick++;
  updateIntelligence(w);
  expect(snapshot().contacts[0]).toEqual({ ...seen, current: false });
  expect(list()).toContain("旧报");
  expect(list()).not.toContain("攻击 铁浮屠");
  expect(feed()).toBe("");
});

it("侧翼与伏击乘算，反向冲锋使用敌军结算，过期自动退场", () => {
  const { w, ally, enemy, feed } = skirmish();
  expect(feed()).toContain("侧翼");
  expect(feed()).toContain("+12%");
  ally.combat!.ambushMultiplier = 1.3;
  enemy.combat!.chargeMultiplier = 1.6;
  updateIntelligence(w);
  const report = feed();
  expect(report).toContain("玄甲军");
  expect(report).toContain("铁浮屠");
  expect(report).toContain("伏击");
  expect(report).toContain("+45.6%");
  expect(report).toContain("冲锋");
  expect(report).toContain("+60%");
  w.tick += 31;
  expect(feed()).toBe("");
});

it("背后袭击按受击方朝向结算，战报按攻击者到目标的方向显示", () => {
  const { w, enemy, feed } = skirmish();
  enemy.facing = 0;
  resolveCombat(w);
  updateIntelligence(w);
  const text = feed().replace(/<[^>]+>/g, "");
  expect(text).toContain("玄甲军→铁浮屠背后袭击伤害 +25%");
  expect(text).toContain("铁浮屠→玄甲军正面攻击");
  expect(text).not.toContain("伤害 +0%");
});

it("旧档缺少状态、敌方战报或伏击倍率时仍可选敌和查看己方方向加成", () => {
  const { w, ally, enemy, list, feed } = skirmish();
  const c = w.intelligence.sheng[enemy.id];
  delete c.status;
  delete c.combat;
  delete c.morale;
  delete c.organization;
  delete ally.combat!.ambushMultiplier;
  expect(list()).toContain('aria-label="攻击 铁浮屠"');
  expect(list()).not.toMatch(/NaN|undefined/);
  expect(feed()).toContain("+12%");
});
