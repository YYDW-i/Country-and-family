import { describe, it, expect } from "vitest";
import { cities, neighbors, codes, type State } from "../src/kingdoms/atlas";
import {
  createRealm,
  propose,
  goodwill,
  offerGift,
  attackOptions,
  beginBattle,
  finishCampaignBattle,
  endSeason,
  ended,
  autoDefend,
  active,
  checkRealm,
  canAttack,
  fortify,
  campaignName,
  strengthAt,
} from "../src/kingdoms/realm";
import { serialize, deserialize } from "../src/persistence/save";
import { finishBattle } from "../src/systems/campaign";
import { step } from "../src/core/engine";
import { buildFort, raiseArmy, reorganize } from "../src/systems/economy";

describe("景元三年舆图", () => {
  it.each(["standard", "routed"] as const)(
    "世界攻守双方在 %s 下均可修筑战场工事并存读",
    (mode) => {
      const realm = createRealm("shu");
      const w = beginBattle(realm, "汉中", "长安");
      w.economy!.recruitment = mode;
      w.phase = "battle";
      const p = { x: 41, y: 66 };
      expect(buildFort(w, "sheng", p, 0.8).ok).toBe(true);
      expect(w.economy!.accounts.sheng.money).toBe(730);
      expect(buildFort(w, "sheng", p).ok).toBe(false);
      expect(buildFort(w, "shuo", { x: 182, y: 128 }).ok).toBe(true);
      const copy = deserialize(serialize(w));
      expect(copy.economy!.forts).toHaveLength(2);
      expect(copy.economy!.forts[0].angle).toBeCloseTo(0.8);
      expect(copy.economy!.accounts.sheng.money).toBe(730);
      expect(copy.theater?.realm.gold.shu).toBe(1100);
      if (mode === "routed") {
        expect(raiseArmy(copy, "sheng", "archers", 100).ok).toBe(false);
        expect(reorganize(copy, "sheng", copy.armies[0].id).ok).toBe(false);
      }
    },
  );
  it("三都、边镇与对外通道按 262 年设定，每座城有可达军道", () => {
    const game = createRealm("shu");
    for (const [name, id] of Object.entries({
      洛阳: "wei",
      成都: "shu",
      建业: "wu",
      汉中: "shu",
      武都: "shu",
      永安: "shu",
      襄阳: "wei",
      寿春: "wei",
      西陵: "wu",
      交趾: "wu",
      辽东: "wei",
      敦煌: "wei",
    }))
      expect(game.owner[name]).toBe(id);
    const seen = new Set(["成都"]);
    for (const name of seen)
      for (const adjacent of neighbors(name)) seen.add(adjacent);
    expect(seen.size).toBe(cities.length);
    for (const name of seen) expect(game.owner[name]).toBeTruthy();
    for (const k of codes)
      expect(attackOptions(createRealm(k)).length).toBeGreaterThan(1);
    expect(canAttack(game, "成都", "建业")).toBe(false);
    expect(canAttack(game, "永安", "西陵")).toBe(true);
    expect(canAttack(game, "成都", "汉中")).toBe(false);
  });
  it("使节赠礼提高会盟意愿，签约后两国不能互攻，共伐支持实际战场，盟约到期", () => {
    const game = createRealm("shu");
    const initial = goodwill(game, "wei");
    expect(propose(game, "wei", "joint")).toBe(false);
    expect(offerGift(game, "wei")).toBe(true);
    expect(goodwill(game, "wei")).toBeGreaterThan(initial);
    const alone = beginBattle(game, "汉中", "长安");
    expect(propose(game, "wu", "joint")).toBe(true);
    expect(canAttack(game, "永安", "西陵")).toBe(false);
    expect(() => beginBattle(game, "永安", "西陵")).toThrow();
    expect(
      beginBattle(game, "汉中", "长安").economy!.accounts.sheng.money,
    ).toBeGreaterThan(alone.economy!.accounts.sheng.money);
    expect(propose(game, "wei", "truce")).toBe(false);
    while (game.pact && game.season < 10) endSeason(game);
    expect(game.pact).toBeUndefined();
    checkRealm(game);
  });
  it("城防与钱粮会变化，双方电脑各自决策，并可应战", () => {
    const game = createRealm("wei");
    const power = strengthAt(game, "襄阳"),
      money = game.gold.wei;
    expect(fortify(game, "襄阳")).toBe(true);
    expect(strengthAt(game, "襄阳")).toBeGreaterThan(power);
    expect(game.gold.wei).toBeLessThan(money);
    expect(fortify(game, "成都")).toBe(false);
    endSeason(game);
    expect(game.news.some((n) => n.includes("蜀"))).toBe(true);
    expect(game.news.some((n) => n.includes("吴"))).toBe(true);
    expect(game.threat).toBeDefined();
    {
      const { from, to } = game.threat!;
      const defense = beginBattle(game, from, to, true);
      expect(defense.training?.victory).toBe("defend");
      finishBattle(defense, "shuo", "守城失利");
      const next = finishCampaignBattle(defense);
      expect(next.owner[to]).toBe(game.owner[from]);
      expect(next.threat).toBeUndefined();
    }
    checkRealm(game);
  });
  it.each(codes)("执掌 %s 推演季节、解盟与自动守城，每次均可存读", (id) => {
    const r = createRealm(id);
    for (let i = 0; i < 100 && !ended(r); i++) {
      endSeason(r);
      checkRealm(r);
      autoDefend(r);
      checkRealm(JSON.parse(JSON.stringify(r)));
    }
  });
  it.each(codes)(
    "从 %s 出兵使用单机军营与模拟，存档恢复后结算城市与季节",
    (id: State) => {
      const game = createRealm(id);
      const { from, to } = attackOptions(game)[0];
      const world = beginBattle(game, from, to);
      expect(world.phase).toBe("camp");
      expect(world.training?.victory).toBe("capture");
      expect(world.identity?.sheng).toBeDefined();
      expect(campaignName(world)).toContain(to);
      expect(() => finishCampaignBattle(world)).toThrow();
      const copy = deserialize(serialize(world));
      copy.phase = "battle";
      step(copy);
      finishBattle(copy, "sheng", "攻克城池");
      const next = finishCampaignBattle(deserialize(serialize(copy)));
      expect(next.owner[to]).toBe(id);
      expect(next.season).toBe(1);
      expect(game.owner[to]).not.toBe(id);
      checkRealm(next);
      const bad = structuredClone(copy);
      bad.theater!.to = "不存在";
      expect(() => deserialize(serialize(bad))).toThrow();
    },
  );
  it("夺取国都后归并该国，其余城池不能重复作战", () => {
    const g = createRealm("shu");
    g.owner["长安"] = "shu";
    const w = beginBattle(g, "长安", "洛阳");
    finishBattle(w, "sheng", "胜");
    const next = finishCampaignBattle(w);
    expect(active(next, "wei")).toBe(false);
    expect(next.owner["洛阳"]).toBe("shu");
    expect(offerGift(next, "wei")).toBe(false);
    checkRealm(next);
  });
});
