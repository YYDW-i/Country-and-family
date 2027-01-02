import { officeFunds } from "../src/career/mandate";
import { describe, expect, it } from "vitest";
import { createCareer } from "../src/career/engine";
import { createWorld, strength } from "../src/core/world";
import {
  initializeMilitary,
  getMilitary,
  applyMilitaryOffice,
  requestMilitaryFunding,
  trainMilitaryArmy,
  replenishMilitaryArmy,
  beginCareerBattle,
  startCareerBattle,
  stepCareerBattle,
  issueCareerBattleOrder,
  checkpointCareerBattle,
  settleCareerBattle,
  returnToCivilOffice,
  validateMilitary,
} from "../src/career/military";
import type { CareerState } from "../src/career/types";
const start = () => {
  const s = initializeMilitary(
    createCareer({
      name: "林守",
      gender: "male",
      background: "soldier",
      focus: "leadership",
      seed: 42,
    }),
  );
  s.treasury.national = 120000;
  return s;
};
function commander() {
  const s = start();
  s.player.rankId = "rank-2";
  s.player.positionId = "warehouse-assistant";
  s.player.tenure = 6;
  s.player.abilities.leadership = 65;
  s.player.abilities.administration = 60;
  s.player.trust = 65;
  s.player.completedTasks = 8;
  return applyMilitaryOffice(s, "command");
}
function ready() {
  const s = commander();
  s.ap = 3;
  return beginCareerBattle(s);
}
describe("自由军职与授权战役", () => {
  it("初始军费不增发，军需从九可申请且不保留双重职位", () => {
    const s = start();
    expect(s.treasury.military).toBe(0);
    const n = applyMilitaryOffice(s, "supply");
    expect(n.player.positionId).toBeNull();
    expect(getMilitary(n).formerCivil?.positionId).toBe("clerk");
    expect(getMilitary(n).office?.authorizedArmyIds).toEqual([]);
    expect(() => beginCareerBattle(n)).toThrow(/授权|领军/);
    expect(s.player.positionId).toBe("clerk");
  });
  it("官品不能替代军职任书，领军须统率与任期，从八只有一支", () => {
    const s = start();
    s.player.rankId = "rank-17";
    expect(() => beginCareerBattle(s)).toThrow(/军职|授权/);
    s.player.rankId = "rank-2";
    expect(() => applyMilitaryOffice(s, "command")).toThrow(/统率|任期|任用/);
    const n = commander();
    expect(getMilitary(n).office?.authorizedArmyIds).toHaveLength(1);
    expect(() => beginCareerBattle(n, [getMilitary(n).armies[1].id])).toThrow(
      /授权/,
    );
  });
  it("军费不受任书月额度限制，从有限国库等额转入，同月不重领", () => {
    const s = commander();
    s.ap = 3;
    const n = requestMilitaryFunding(s, 300);
    expect(n.treasury.national).toBe(s.treasury.national - 300);
    expect(officeFunds(n)).toBe(officeFunds(s) + 300);
    expect(n.treasury.household).toBe(s.treasury.household);
    expect(n.ap).toBe(2);
    expect(requestMilitaryFunding(n, 300)).toBe(n);
    expect(officeFunds(requestMilitaryFunding(s, 3000))).toBe(
      officeFunds(s) + 3000,
    );
    expect(() => requestMilitaryFunding(s, 999999)).toThrow(/国库/);
    s.treasury.national = 1;
    expect(() => requestMilitaryFunding(s, 300)).toThrow(/国库/);
  });
  it("训练和补员真实消耗钱粮及AP，每军团每月各一次，不读取训练营", () => {
    let s = commander();
    s.ap = 3;
    s.treasury.county = 1000;
    const id = getMilitary(s).office!.authorizedArmyIds[0],
      a = getMilitary(s).armies.find((a) => a.id === id)!;
    a.cohorts[0].count -= 100;
    const before = structuredClone(s);
    s = trainMilitaryArmy(s, id);
    expect(s.ap).toBe(2);
    expect(officeFunds(s)).toBeLessThan(officeFunds(before));
    expect(getMilitary(s).stores.food).toBeLessThan(
      getMilitary(before).stores.food,
    );
    expect(trainMilitaryArmy(s, id)).toBe(s);
    s = replenishMilitaryArmy(s, id, 50);
    expect(s.ap).toBe(1);
    expect(getMilitary(s).stores.recruits).toBe(
      getMilitary(before).stores.recruits - 50,
    );
    expect(strength(getMilitary(s).armies.find((a) => a.id === id)!)).toBe(
      strength(a) + 50,
    );
    expect(replenishMilitaryArmy(s, id, 50)).toBe(s);
    expect(() => replenishMilitaryArmy(s, id, 999999)).toThrow();
  });
  it("军职不再为旧的文职急件预留时段", () => {
    const s = commander();
    s.ap = 1;
    const expansion = s.expansion as unknown as {
      government: { dockets: unknown[] };
    };
    expansion.government ??= { dockets: [] };
    expansion.government.dockets = [
      { urgent: true, status: "pending", month: s.month },
    ];
    expect(requestMilitaryFunding(s, 100).ap).toBe(0);
  });
  it("独立小剧本只包含授权友军，军令包装拒绝未授权军团", () => {
    const s = ready(),
      p = getMilitary(s).pending!;
    expect(p.request.mode).toBe("free");
    expect(p.request.id).toMatch(/^free-/);
    expect(p.world.mode).toBeUndefined();
    expect(
      p.world.armies.filter((a) => a.factionId === "sheng").map((a) => a.id),
    ).toEqual(p.request.armyIds);
    expect(() => issueCareerBattleOrder(s, ["s1"], "defend")).toThrow(/授权/);
    expect(() => settleCareerBattle(s, p.request.id)).toThrow(/结束|战果/);
  });
  it("固定步暂停存读保留命令队列、随机状态与未来演算", () => {
    let s = startCareerBattle(ready()),
      id = getMilitary(s).pending!.request.armyIds[0];
    s = issueCareerBattleOrder(s, [id], "defend");
    s = stepCareerBattle(s, 150);
    const snap = checkpointCareerBattle(s);
    expect(getMilitary(snap).pending!.paused).toBe(true);
    expect(getMilitary(snap).pending!.world.accumulator).toBe(0);
    const loaded = JSON.parse(JSON.stringify(snap)) as CareerState;
    validateMilitary(getMilitary(loaded), loaded);
    expect(stepCareerBattle(loaded, 20)).toEqual(stepCareerBattle(snap, 20));
    expect(getMilitary(loaded).pending!.world.armies[0].orders[0].kind).toBe(
      "defend",
    );
  });
  it("真实守关胜利与战损只结算一次，军功与政绩分离", () => {
    let s = startCareerBattle(ready());
    const p = getMilitary(s).pending!,
      id = p.request.armyIds[0];
    s = issueCareerBattleOrder(s, [id], "defend");
    s = stepCareerBattle(s, p.request.maxTicks);
    expect(getMilitary(s).pending!.world.result?.winner).toBe("sheng");
    const n = settleCareerBattle(s, p.request.id),
      r = getMilitary(n).reports[0];
    expect(r.won).toBe(true);
    expect(r.armies[0].before).toBe(r.armies[0].survivors + r.armies[0].losses);
    expect(n.player.militaryMerit).toBeGreaterThan(s.player.militaryMerit);
    expect(n.player.merit).toBe(s.player.merit);
    expect(settleCareerBattle(n, p.request.id)).toBe(n);
    expect(getMilitary(n).pending).toBeNull();
    validateMilitary(getMilitary(n), n);
  }, 20000);
  it("撤离丢失目标产生真实失败，失败记履历而不发胜利军功", () => {
    let s = ready();
    const p = getMilitary(s).pending!,
      id = p.request.armyIds[0];
    s = issueCareerBattleOrder(s, [id], "move", { x: 23, y: 100 });
    s = startCareerBattle(s);
    s = stepCareerBattle(s, p.request.maxTicks);
    const n = settleCareerBattle(s, p.request.id);
    expect(getMilitary(n).reports[0].won).toBe(false);
    expect(n.player.militaryMerit).toBe(s.player.militaryMerit);
    expect(n.history.at(-1)?.text).toMatch(/失利/);
    expect(settleCareerBattle(n, p.request.id)).toBe(n);
  }, 20000);
  it("拒绝训练营World、伪造授权、NaN与重复结算ID", () => {
    const s = ready();
    const p = getMilitary(s).pending!;
    p.world = createWorld("cangling");
    expect(() => validateMilitary(getMilitary(s), s)).toThrow();
    const n = ready();
    getMilitary(n).pending!.request.authorization.armyIds.push("s7");
    expect(() => validateMilitary(getMilitary(n), n)).toThrow();
    const b = start();
    getMilitary(b).stores.food = NaN;
    expect(() => validateMilitary(getMilitary(b), b)).toThrow();
    const c = start();
    getMilitary(c).settledRequestIds = ["free-1", "free-1"];
    expect(() => validateMilitary(getMilitary(c), c)).toThrow();
  });
  it("返文职需要真实空缺和政务资格，移交军权并保留原履历", () => {
    const s = commander();
    s.ap = 3;
    expect(() => returnToCivilOffice(s, "invented")).toThrow(/空缺|任命/);
    s.appointments = [
      {
        id: "civil-return",
        positionId: "warehouse-assistant",
        rankId: "rank-2",
        month: s.month,
        expiresMonth: s.month + 2,
        kind: "reappointment",
      },
    ];
    s.player.abilities.administration = 0;
    expect(() => returnToCivilOffice(s, "civil-return")).toThrow(/政务|资格/);
    s.player.abilities.administration = 60;
    const n = returnToCivilOffice(s, "civil-return");
    expect(n.player.positionId).toBe("warehouse-assistant");
    expect(getMilitary(n).office).toBeNull();
    expect(getMilitary(n).formerCivil?.positionId).toBe("warehouse-assistant");
    expect(n.history.length).toBeGreaterThan(s.history.length);
  });
});

it("自由军职战场由任所府库承付，空库不会领到训练营的初始钱款", () => {
  const s = commander();
  s.treasury.county = 37;
  const p = getMilitary(beginCareerBattle(s)).pending!;
  expect(p.world.economy!.accounts.sheng).toEqual({ money: 37, income: 0 });
  expect(p.world.training!.opening!.sheng.money).toBe(37);
  expect(officeFunds(s)).toBe(37);
});
