import { answer } from "./studyPath";
import { march } from "./frontierPlay";
import { prepare } from "../src/career/origins";
import { describe, it, expect } from "vitest";
import {
  startPath,
  submitPaper,
  appoint,
  concludePatrol,
  honours,
  EXAMS,
  foundation,
} from "../src/career/origins";
import { patrol, fight } from "../src/career/skirmish";
import { previewRoutine } from "./legacyRoutine";
import { advanceFullMonth } from "../src/career/fullCareer";
import { appointmentCandidates } from "../src/career/engine";
import { deserializeCareer, serializeCareer } from "../src/career/persistence";
import { saveDocketDraft } from "../src/career/government";
import {
  beginCareerBattle,
  stepCareerBattle,
  startCareerBattle,
  settleCareerBattle,
  checkpointCareerBattle,
  homeArmy,
  fieldReport,
  getMilitary,
  applyMilitaryOffice,
} from "../src/career/military";
import {
  attributeKeys,
  splitBattleArmy,
  mergeBattleArmies,
} from "../src/systems/reorganization";
import { trainingRules } from "../src/systems/training";
import { raiseArmy } from "../src/systems/economy";
import { withdrawFromField } from "../src/career/military";
import type { CareerState } from "../src/career/types";

const opts = {
  name: "陆青",
  background: "scholar",
  focus: "administration",
  gender: "female",
} as const;
const reload = (s: CareerState) => deserializeCareer(serializeCareer(s));
function graduate(final = 0) {
  let s = answer(startPath(opts, "civil"), 0, 0);
  for (let i = 0; i < EXAMS.length; i++) s = answer(s, i === 10 ? final : 0);
  return appoint(reload(s));
}
let veteran: CareerState;
function commander() {
  veteran ??= appoint(march(startPath(opts, "martial"), reload));
  return reload(veteran);
}
describe("自由生涯的两种起点", () => {
  it("无任书期不可跳关、调兵或月结，重考保有生员功名", () => {
    let s = reload(startPath(opts, "civil"));
    expect(s.player.positionId).toBeNull();
    expect(() => appoint(s)).toThrow();
    expect(() => advanceFullMonth(s, 1)).toThrow();
    expect(() => applyMilitaryOffice(s, "supply")).toThrow();
    const base = foundation(s);
    s = answer(s, 0, 0);
    expect(foundation(s)).toBeGreaterThan(base);
    for (let i = 0; i < 4; i++) s = answer(s);
    for (let i = 0; i < 3; i++) s = answer(s, 2);
    expect(reload(s).prologue).toMatchObject({
      retries: 1,
      marks: Array(3).fill(expect.any(Number)),
    });
    expect(() => submitPaper(s, null, [0, 0, 1, 2])).toThrow();
  });
  it("一甲三名、二三甲与任书，殿试不黜落", () => {
    for (const [score, title] of [
      [100, "状元"],
      [96, "榜眼"],
      [93, "探花"],
      [85, "二甲 · 进士出身"],
      [74, "三甲 · 同进士出身"],
    ] as const)
      expect(honours(Array(11).fill(score)).title).toBe(title);
    const top = reload(graduate()),
      normal = reload(graduate(2));
    expect(top.player).toMatchObject({
      rankId: "rank-5",
      positionId: "magistrate",
      trust: 65,
    });
    expect(normal.player).toMatchObject({
      rankId: "rank-5",
      positionId: "magistrate",
    });
    expect(normal.tasks).toHaveLength(1);
    expect(normal.expansion!.government.dockets.map((d) => d.officeId)).toEqual(
      ["magistrate", "magistrate"],
    );
    expect(normal.expansion!.government.reports).toHaveLength(0);
    expect(normal.prologue).toBeUndefined();
    expect(() => appoint(top)).toThrow();
  });
  it("出战需要章首抉择，修习和关卡不能越级，粮车被毁必须重战", () => {
    const s = startPath(opts, "martial");
    expect(() => prepare(s, "start")).toThrow();
    expect(() => prepare(s, "drill", 0)).toThrow();
    const a = prepare(s, "choice", 1);
    expect(() => prepare(a, "choice", 0)).toThrow();
    const p = reload(prepare(a, "start")).prologue;
    expect(p).toMatchObject({ battle: { arrows: 10 } });
    const b = patrol(3, 0);
    b.x = 120;
    b.y = 1070;
    b.durability = 32;
    for (let i = 0; i < 900; i++)
      fight(b, { dx: 0, dy: 0, strike: false, guard: false, dash: false });
    expect(b.durability).toBe(0);
    expect(b.won).toBe(false);
  });
  it("只靠被动等待会战败，格挡、闪避和受伤后重试有效", () => {
    const s = startPath(opts, "martial"),
      b = patrol(0, 0);
    if (s.prologue?.path !== "martial") throw Error();
    expect(() => appoint(s)).toThrow();
    const idle = { dx: 0, dy: 0, strike: false, guard: false, dash: false };
    for (let i = 0; i < 900; i++) fight(b, idle);
    expect(b.hp).toBe(0);
    s.prologue.battle = b;
    expect(concludePatrol(s).prologue).toMatchObject({
      stage: 0,
      attempts: 1,
      battle: null,
    });
    for (const action of ["guard", "dash"]) {
      const battle = patrol(0, 0),
        e = battle.enemies[0];
      Object.assign(e, { x: 188, y: 575, wind: 1, aim: { x: 150, y: 575 } });
      fight(battle, { ...idle, [action]: true });
      expect(battle.hp).toBe(100);
      if (action === "guard") expect(e.hp).toBe(0);
      else expect(battle.x).toBeLessThan(155);
    }
  });
  it("走完雁门十二战后才获领军权，月结无空降文职", () => {
    const s = commander();
    expect(s.player).toMatchObject({
      positionId: null,
      rankId: "rank-2",
      militaryMerit: 9,
    });
    expect(getMilitary(s).office).toMatchObject({
      role: "command",
      level: 2,
      authorizedArmyIds: ["free-army-0"],
    });
    expect(reload(advanceFullMonth(s, 1)).tasks).toHaveLength(0);
  });
});
describe("常务代办", () => {
  it("常务同堂办结，季结预览不改原档，一年后按新任书判断考绩", () => {
    let s = graduate(2);
    const one = previewRoutine(s, 0);
    expect(s.ap).toBe(4);
    expect(one.next.ap).toBe(4);
    expect(one.receipts).toHaveLength(3);
    expect(previewRoutine(one.next, 0).receipts).toHaveLength(0);
    const season = previewRoutine(s, 3, true);
    expect(season.next.month).toBe(4);
    expect(season.cost).toBe(89);
    for (let k = 0; k < 4; k++) s = reload(previewRoutine(s, 3).next);
    expect(s.month).toBe(13);
    expect(s.player.completedTasks).toBe(36);
    expect(appointmentCandidates(s).some((o) => o.kind === "promotion")).toBe(
      false,
    );
    expect(previewRoutine(s, 3).next.month).toBe(16);
  });
  it("停在未提交的草稿和考评，不抢签也不逾期", () => {
    let s = graduate();
    const r = previewRoutine(s, 3);
    expect(r.next.month).toBe(4);
    expect(r.next.player.discipline).toBe(0);
    s = saveDocketDraft(s, s.expansion!.government.dockets[0].id, {
      order: ["grant"],
    });
    const preview = previewRoutine(s, 3);
    expect(preview.next.month).toBe(1);
    expect(preview.next.expansion!.government.dockets[0].draft.order).toEqual([
      "grant",
    ]);
  });
});
describe("领军与训练营共用规则", () => {
  it("主动收兵只记一次失利并解除锁月", () => {
    const s = stepCareerBattle(
      startCareerBattle(beginCareerBattle(commander())),
      20,
    );
    const bank = s.treasury.county;
    const wallet = getMilitary(s).pending!.world.economy!.accounts.sheng;
    wallet.money -= 17;
    const n = reload(withdrawFromField(s));
    expect(n.treasury.county).toBe(bank - 17);
    expect(getMilitary(n).reports[0]).toMatchObject({
      won: false,
      militaryMerit: 0,
      tick: 20,
    });
    expect(n.player.militaryMerit).toBe(9);
    expect(advanceFullMonth(n, 1).month).toBe(2);
  });
  it.each([
    ["linchuan", "capture", 256],
    ["cangling", "defend", 128],
    ["dongan", "annihilate", 384],
  ] as const)("军令与完整战时经济 %s", (scenario, victory, size) => {
    const s = beginCareerBattle(commander(), undefined, {
      scenario,
      victory,
      size,
      difficulty: "easy",
      days: 2,
    });
    const w = getMilitary(reload(s)).pending!.world;
    expect(w.training).toEqual({
      ...trainingRules(scenario, victory, 2),
      opening: {
        sheng: { money: 1000, income: 0 },
        shuo: { money: 1000, income: 60 },
      },
    });
    expect(w.economy?.accounts).toEqual(w.training!.opening);
    expect(w.map.size).toBe(size);
    expect(w.economy?.accounts.sheng.money).toBe(1000);
    expect(w.difficulty).toBe("easy");
    expect(w.mode).toBeUndefined();
    getMilitary(s).pending!.request.maxTicks = 1;
    expect(() => serializeCareer(s)).toThrow();
  });
  it("战场新募、拆分和合并后，原兵归建守恒，可读档", () => {
    const s = startCareerBattle(beginCareerBattle(commander()));
    const p = getMilitary(s).pending!,
      w = p.world,
      a = w.armies[0];
    const rear = splitBattleArmy(w, a.id, {
      frontName: "前锋",
      rearName: "后卫",
      frontCounts: { [a.cohorts[0].id]: 360 },
      frontAttributes: Object.fromEntries(attributeKeys.map((k) => [k, a[k]])),
    });
    p.selected = [rear];
    expect(raiseArmy(w, "sheng", "lightInfantry").ok).toBe(true);
    const saved = reload(checkpointCareerBattle(s));
    expect(getMilitary(saved).pending!.selected).toEqual([rear]);
    const back = w.armies.find((b) => b.id === rear)!;
    back.cohorts[0].count -= 10;
    back.position = { x: a.position.x + 4, y: a.position.y };
    back.status = "idle";
    mergeBattleArmies(w, [a.id, rear], "归营");
    p.selected = [a.id];
    expect(homeArmy(w, p.request.initialArmies[0]).cohorts[0].count).toBe(590);
    reload(checkpointCareerBattle(s));
  });
  it("实战报告与归建经验一致，军功触发晋升，不能重复领奖", () => {
    const start = beginCareerBattle(commander());
    const s = stepCareerBattle(startCareerBattle(start), 1440);
    const p = getMilitary(s).pending!,
      view = fieldReport(p.world);
    expect(view.result?.winner).toBe("sheng");
    const n = reload(settleCareerBattle(s, p.request.id));
    expect(getMilitary(n).armies[0].cohorts[0].experience).toBeCloseTo(
      view.armies[0].cohorts[0].experience,
    );
    expect(n.player.rankId).toBe("rank-3");
    expect(settleCareerBattle(n, p.request.id)).toBe(n);
  });
});
