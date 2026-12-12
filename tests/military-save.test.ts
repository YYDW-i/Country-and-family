import { describe, expect, it } from "vitest";
import type { CareerState } from "../src/career/types";
import { createFullCareer, advanceFullMonth } from "../src/career/fullCareer";
import { onGovernmentAppointment } from "../src/career/government";
import { serializeCareer, deserializeCareer } from "../src/career/persistence";
import {
  applyMilitaryOffice,
  requestMilitaryFunding,
  procureMilitaryFood,
  getMilitary,
  beginCareerBattle,
  startCareerBattle,
  issueCareerBattleOrder,
  stepCareerBattle,
  checkpointCareerBattle,
  settleCareerBattle,
  returnToCivilOffice,
  validateMilitary,
  trainMilitaryArmy,
} from "../src/career/military";

function officer(): CareerState {
  const s = createFullCareer({
    name: "何守隘",
    gender: "female",
    background: "soldier",
    focus: "leadership",
    seed: 56,
  });
  // An eligible serving official at the start of a military appointment window.
  s.player.rankId = "rank-2";
  s.player.positionId = "warehouse-assistant";
  s.player.tenure = 6;
  s.player.completedTasks = 8;
  s.player.abilities.leadership = 65;
  s.player.abilities.administration = 60;
  s.player.trust = 65;
  return s;
}
function enter(): CareerState {
  return onGovernmentAppointment(applyMilitaryOffice(officer(), "command"));
}
function roundtrip(s: CareerState): CareerState {
  const n = deserializeCareer(serializeCareer(s));
  expect(n).toEqual(s);
  return n;
}

describe("完整生涯军役卷宗整合", () => {
  it("军职、有限拨款、部署、方阵及排队军令、报告、一次结算全阶段保存往返", () => {
    let s = roundtrip(enter());
    expect(s.player.positionId).toBeNull();
    s = roundtrip(requestMilitaryFunding(s, 300));
    expect(s.treasury.national).toBe(119700);
    s = roundtrip(checkpointCareerBattle(beginCareerBattle(s)));
    const id = getMilitary(s).pending!.request.armyIds[0],
      requestId = getMilitary(s).pending!.request.id;
    expect(() => advanceFullMonth(s, s.month)).toThrow(/战役|锁定/);
    s = startCareerBattle(s);
    s = issueCareerBattleOrder(s, [id], "defend");
    s = issueCareerBattleOrder(s, [id], "move", { x: 23, y: 50 }, true);
    s = stepCareerBattle(s, 123);
    const world = getMilitary(s).pending!.world;
    expect(world.armies[0].orders.map((o) => o.kind)).toEqual([
      "defend",
      "move",
    ]);
    expect(world.armies[0].orders[1].state).toBe("queued");
    expect(world.armies[0].initialStrength).toBe(600);
    const before = checkpointCareerBattle(s),
      loaded = roundtrip(before);
    expect(getMilitary(loaded).pending!.world).toEqual(world);
    expect(getMilitary(loaded).pending!.world.rng).toBe(world.rng);
    expect(getMilitary(loaded).pending!.selected).toEqual([id]);
    const a = stepCareerBattle(before, 1677),
      b = stepCareerBattle(loaded, 1677);
    expect(a).toEqual(b);
    expect(getMilitary(a).pending!.phase).toBe("report");
    s = roundtrip(checkpointCareerBattle(a));
    expect(() => advanceFullMonth(s, s.month)).toThrow(/战役|锁定/);
    s = roundtrip(settleCareerBattle(s, requestId));
    expect(getMilitary(s).pending).toBeNull();
    expect(roundtrip(settleCareerBattle(s, requestId))).toEqual(s);
    const next = advanceFullMonth(s, s.month);
    expect(next.month).toBe(s.month + 1);
    roundtrip(next);
  });

  it("真实失败报告可原样保存，读档不会回战前或重领军功", () => {
    let s = beginCareerBattle(enter());
    const p = getMilitary(s).pending!,
      id = p.request.armyIds[0];
    s = issueCareerBattleOrder(s, [id], "move", { x: 23, y: 100 });
    s = stepCareerBattle(startCareerBattle(s), p.request.maxTicks);
    const loaded = roundtrip(checkpointCareerBattle(s));
    expect(getMilitary(loaded).pending!.world.result?.winner).toBe("shuo");
    const settled = roundtrip(settleCareerBattle(loaded, p.request.id));
    expect(settled.player.militaryMerit).toBe(0);
    expect(getMilitary(settled).reports[0].won).toBe(false);
    expect(settleCareerBattle(settled, p.request.id)).toBe(settled);
  });

  it("终章后拒绝军职申请、拨款采购训练、出征及返文职", () => {
    const s = enter();
    s.expansion!.life.ending = {
      kind: "retired",
      month: s.month,
      dynasty: "",
      era: "",
      title: "退隐",
      paragraphs: ["卸任归田"],
    };
    expect(() => applyMilitaryOffice(s, "command")).toThrow(/终章/);
    expect(() => requestMilitaryFunding(s, 100)).toThrow(/终章/);
    expect(() => procureMilitaryFood(s, 100)).toThrow(/终章/);
    expect(() => trainMilitaryArmy(s, getMilitary(s).armies[0].id)).toThrow(
      /终章/,
    );
    expect(() => beginCareerBattle(s)).toThrow(/终章/);
    expect(() => returnToCivilOffice(s, "invalid")).toThrow(/终章/);
  });

  it("严格拒绝伪造胜利、未授权友军、免费仓库资源和军职越权卷宗", () => {
    const base = beginCareerBattle(enter());
    const extra = structuredClone(base);
    const e = getMilitary(extra).pending!;
    const friend = structuredClone(e.world.armies[0]);
    friend.id = "free-army-7";
    e.world.armies.push(friend);
    expect(() => serializeCareer(extra)).toThrow();
    const falseWin = startCareerBattle(structuredClone(base)),
      p = getMilitary(falseWin).pending!;
    p.phase = "report";
    p.world.phase = "report";
    p.world.result = { winner: "sheng", tick: p.world.tick, reason: "伪造" };
    expect(() => settleCareerBattle(falseWin, p.request.id)).toThrow();
    const supply = structuredClone(base);
    getMilitary(supply).pending!.world.resources.sheng.recruits = 8000;
    expect(() => serializeCareer(supply)).toThrow();
    const invalid = enter();
    getMilitary(invalid).office!.level = 0;
    getMilitary(invalid).office!.id = `mil-office-${invalid.month}-command-0`;
    getMilitary(invalid).office!.monthlyBudget = 600;
    getMilitary(invalid).office!.authorizedArmyIds = [];
    expect(() => validateMilitary(getMilitary(invalid), invalid)).toThrow();
  });
});
