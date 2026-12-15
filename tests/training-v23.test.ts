import { expect, it } from "vitest";
import { average, createWorld, strength, veterans } from "../src/core/world";
import { checkVictory } from "../src/systems/campaign";
import {
  createTraining,
  trainingMission,
  trainingRules,
} from "../src/systems/training";
import { nextCampaign, settleBattle } from "../src/systems/growth";
import { applyArmySetup } from "../src/systems/setup";
import { updateAI } from "../src/systems/ai";
import { updateIntelligence } from "../src/systems/intelligence";
import { initEconomy } from "../src/systems/economy";
import { deserialize, serialize } from "../src/persistence/save";
import { fundsDraft, readFunds } from "../src/ui/TrainingFunds";
import { nextLongMarch } from "../src/history/campaign";

it("军团全部断粮时，有条件运粮可继续等待，无钱无收入无在途粮车才判败", () => {
  const march = createWorld("lm-ruijin");
  initEconomy(march);
  for (const w of [createTraining("linchuan", "defend", 128), march]) {
    w.phase = "battle";
    for (const a of w.armies.filter((a) => a.factionId === "sheng")) {
      a.food = 0;
      a.status = "routed";
    }
    checkVictory(w);
    expect(w.result).toBeNull();
    w.economy!.accounts.sheng = { money: 0, income: 0 };
    checkVictory(w);
    expect(w.result?.winner).toBe("shuo");
  }
});

it.each(["linchuan", "cangling", "dongan"])(
  "%s 可切换三种目标，独立战报无下一关",
  (id) => {
    for (const size of [128, 256]) {
      const w = createTraining(id, "capture", size, "hard");
      expect(w.phase).toBe("camp");
      expect(w.map.size).toBe(size);
      expect(w.difficulty).toBe("hard");
      expect(w.training?.limit).toBe(20160);
      const city = w.map.facilities.find((f) => f.id === "city")!;
      expect(trainingMission(w).description).toContain(city.name);
      w.phase = "battle";
      checkVictory(w);
      expect(w.result).toBeNull();
      city.owner = "sheng";
      checkVictory(w);
      expect(w.result?.winner).toBe("sheng");
      settleBattle(w);
      expect(() => nextCampaign(w)).toThrow("独立对局");
      expect(applyArmySetup(w, [])).toMatchObject({ ok: false });

      const defense = createTraining(id, "defend", size);
      defense.phase = "battle";
      const target = defense.map.facilities.find(
        (f) => f.id === defense.training?.target,
      )!;
      expect(target.owner).toBe("sheng");
      defense.tick = 14399;
      checkVictory(defense);
      expect(defense.result).toBeNull();
      const lost = structuredClone(defense);
      lost.map.facilities.find((f) => f.id === target.id)!.owner = "shuo";
      checkVictory(lost);
      expect(lost.result?.winner).toBe("shuo");
      defense.tick++;
      checkVictory(defense);
      expect(defense.result?.winner).toBe("sheng");

      const clear = createTraining(id, "annihilate", size);
      clear.phase = "battle";
      clear.map.facilities.find((f) => f.id === "city")!.owner = "sheng";
      const foes = clear.armies.filter((a) => a.factionId === "shuo");
      for (const a of foes) a.status = "routed";
      checkVictory(clear);
      expect(clear.result).toBeNull();
      clear.tick = 43200;
      const timeout = structuredClone(clear);
      checkVictory(timeout);
      expect(timeout.result?.winner).toBe("shuo");
      for (const a of foes) for (const c of a.cohorts) c.count = 0;
      checkVictory(clear);
      expect(clear.result?.winner).toBe("sheng");
    }
  },
);

it("双方整军校验整批生效，军费与胜利方式可回读，拒绝伪造剧本", () => {
  const w = createTraining("dongan", "annihilate");
  const player = {
    armyId: "s0",
    troopType: "archers" as const,
    count: 5000,
    veteranPercent: 60,
    training: 90,
  };
  const enemy = {
    ...player,
    armyId: "n7",
    count: 100000,
    veteranPercent: 100,
    training: 0,
  };
  expect(applyArmySetup(w, [player, { ...enemy, count: 100001 }]).ok).toBe(
    false,
  );
  expect(strength(w.armies[0])).toBe(4200);
  expect(applyArmySetup(w, [player, enemy]).ok).toBe(true);
  const funds = fundsDraft(w);
  funds.sheng.money = "0";
  funds.shuo.income = "999999";
  initEconomy(w, readFunds(funds)!);
  const restored = deserialize(serialize(w));
  expect(restored.training).toEqual(w.training);
  expect(fundsDraft(restored)).toEqual(funds);
  expect(veterans(restored.armies[0])).toBe(3000);
  const other = restored.armies.find((a) => a.id === "n7")!;
  expect(average(other, "training")).toBe(0);
  expect(other.cohorts[0].troopType).toBe("archers");
  expect(veterans(other)).toBe(100000);
  for (const value of ["", "1.1", "-1", "1000000", "NaN", "Infinity"]) {
    funds.sheng.money = value;
    expect(readFunds(funds)).toBeNull();
  }
  w.training!.target = "city";
  expect(() => deserialize(serialize(w))).toThrow("训练目标");
  expect(() => trainingRules("lm-ruijin", "capture")).toThrow();
});

it("无接触时 AI 按玩家指定的守备据点行动，全歼只依据观察所得搜索", () => {
  for (const victory of ["defend", "annihilate"] as const) {
    const w = createTraining("cangling", victory, 128);
    w.phase = "battle";
    const changed = structuredClone(w);
    changed.armies[0].position = { x: 15, y: 12 };
    for (const current of [w, changed]) {
      updateIntelligence(current);
      updateAI(current);
    }
    const orders = (world: typeof w) =>
      world.armies.filter((a) => a.factionId === "shuo").map((a) => a.orders);
    expect(orders(w)).toEqual(orders(changed));
    const goal = w.map.facilities.find(
      (f) => f.id === (victory === "defend" ? "pass" : "west"),
    )!;
    expect(orders(w)[0][0].target).toEqual(goal.position);
  }
});

it("长征不开放军营，转场仅继承余额与收入，旧档不自动启用经济", () => {
  const w = createWorld("lm-ruijin");
  expect(nextLongMarch(w).economy).toBeUndefined();
  initEconomy(w, {
    sheng: { money: 320, income: 54 },
    shuo: { money: 928, income: 0 },
  });
  w.economy!.forts.push({
    factionId: "sheng",
    position: { x: 32, y: 70 },
    angle: 0,
    progress: 0,
    hp: 360,
  });
  expect(applyArmySetup(w, []).ok).toBe(false);
  const next = nextLongMarch(w);
  expect(next.economy?.accounts).toEqual(w.economy?.accounts);
  expect(next.economy?.forts).toEqual([]);
  next.economy!.accounts.sheng.money = 500;
  expect(w.economy?.accounts.sheng.money).toBe(320);
  expect(next.longMarch?.stage).toBe(1);
});
