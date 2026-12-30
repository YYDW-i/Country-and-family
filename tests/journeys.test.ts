import { describe, it, expect } from "vitest";
import {
  startPath,
  appoint,
  submitPaper,
  prepare,
  concludePatrol,
} from "../src/career/origins";
import {
  journey,
  idle,
  here,
  worldMonth,
  admit,
  bookTrip,
  cancelTrip,
  timeOf,
  plan,
  lands,
  dateText,
  schedule,
} from "../src/career/journey";
import { campDay, roster } from "../src/career/campLife";
import {
  serializeCareer,
  deserializeCareer,
  archiveChapter,
} from "../src/career/persistence";
import { rain, labyrinth, sealGame } from "../src/career/trials";
import { fight, patrol } from "../src/career/skirmish";
import type { CareerState } from "../src/career/types";
import { advanceFullMonth } from "../src/career/fullCareer";
import { answer } from "./studyPath";
import { play } from "./frontierPlay";

const opts = {
  name: "林回",
  background: "scholar",
  focus: "administration",
  gender: "female",
} as const;
const start = (home = 8) => startPath({ ...opts, home }, "civil");
const load = (s: CareerState) => deserializeCareer(serializeCareer(s));
function step(s: CareerState, n: number) {
  for (let j = 0; j < n; j++) s = answer(s);
  return s;
}
function oldSave(s: CareerState, edit: (p: any) => void) {
  const env = JSON.parse(serializeCareer(s)),
    body = JSON.parse(env.payload);
  edit(body);
  env.payload = JSON.stringify(body);
  let n = 2166136261;
  for (let i = 0; i < env.payload.length; i++)
    n = Math.imul(n ^ env.payload.charCodeAt(i), 16777619);
  env.checksum = (n >>> 0).toString(16);
  return deserializeCareer(JSON.stringify(env));
}
describe("按籍赴试", () => {
  it("男主开局，属性、考月与地点分别拦截，不能用考历跳过赶路", () => {
    let s = start();
    expect(s.player.gender).toBe("male");
    expect(() => start(15)).toThrow();
    expect(() => journey(s, "wait")).toThrow();
    s = answer(s, 0, 0);
    expect(plan(s).c.day).toBe(0);
    expect(s.ap).toBe(3);
    const rightMonth = journey(s, "wait");
    expect(plan(rightMonth).ok).toBe(true);
    expect(() => admit(rightMonth, 1)).toThrow();
    expect(() => submitPaper(rightMonth, null, [0, 1, 2, 3])).toThrow();
    const admitted = load(admit(rightMonth, 0));
    expect(submitPaper(admitted, null, [0, 1, 2, 3]).ap).toBe(3);
    expect(() => submitPaper(s, null, [0, 1, 2, 3])).toThrow();
    s = answer(s);
    expect(plan(s).i).toBe(1);
    expect(() => journey(s, "wait")).toThrow();
    expect(() => submitPaper(s, null, [1])).toThrow();
    expect(plan(load(journey(s, "travel"))).route[1][0]).toBe("抚州府署");
  });
  it("两京十三省按月跨城，皆可按期进京并保留籍贯", () => {
    expect(lands).toHaveLength(15);
    for (let h = 0; h < 15; h++) {
      const s = step(start(h), 7);
      expect(plan(s).travel).toBe(1);
      const t = load(step(s, 4));
      expect(t.player.age).toBe(21);
      expect(
        appoint(t).history.some((e) => e.text.includes(lands[h][0] + "籍")),
      ).toBe(true);
    }
  }, 20000);
  it("殿试后于次月清晨履新，首月可以升堂", () => {
    const s = step(start(), 11);
    const debut = load(appoint(s));
    expect(worldMonth(debut)).toBe(16);
    expect(debut.ap).toBe(4);
    expect(worldMonth(advanceFullMonth(debut, 1))).toBe(17);
  });
  it("晌午开始乡试，末卷结算自动进入九月，不能提前离闱", () => {
    const arrival = idle(journey(step(start(), 4), "travel"), true);
    const twoLeft = answer(idle(arrival));
    expect(twoLeft.ap).toBe(2);
    expect(() => idle(twoLeft, true)).toThrow();
    expect(() => bookTrip(twoLeft, "capital")).toThrow();
    const next = load(step(twoLeft, 2));
    expect(next.ap).toBe(4);
    expect(worldMonth(next)).toBe(9);
    expect(plan(next).i).toBe(7);
  });
  it("秋闱春闱相隔一年，同月连考每卷一段，封闱时不能回书斋或离场", () => {
    expect([4, 5, 6, 7, 8, 9, 10].map((i) => schedule(i, 0))).toEqual([
      218, 221, 224, 398, 401, 404, 434,
    ]);
    let s = step(start(), 5);
    expect(plan(s).remaining).toBe(0);
    expect(plan(s).needed).toBe(2);
    expect(s.ap).toBe(3);
    expect(() => answer(s, 0, 0)).toThrow();
    expect(() => journey(s, "term")).toThrow();
    expect(() => journey(s, "travel")).toThrow();
    s = step(s, 3);
    expect(plan(s).remaining).toBe(0);
    expect(plan(s).needed).toBe(2);
    expect(s.ap).toBe(3);
    expect(dateText(plan(s).date)).toContain("丑年 二月12日");
    expect(() => submitPaper(s, null, [7, 14])).toThrow();
  });
  it("错过考月须等下一科，乡试错过须重取科试资格", () => {
    let s = journey(answer(start(), 0, 0), "wait");
    s = idle(s, true);
    expect(plan(s).remaining).toBe(11);
    s = journey(s, "wait");
    expect(plan(s).ok).toBe(true);
    let a = idle(journey(step(start(), 4), "travel"), true);
    expect(plan(a).needed).toBe(3);
    expect(plan(idle(a)).ok).toBe(true);
    expect(plan(idle(idle(a))).ok).toBe(false);
    a = idle(a, true);
    expect(plan(load(a)).i).toBe(3);
    expect(plan(a).remaining).toBe(34);
  });
  it("跨城登记只扣一次，存读、撤销和跨年抵达保留四个时段", () => {
    const s = start();
    let a = load(bookTrip(s, "capital"));
    expect(here(a).name).toBe("临川县");
    expect(a.ap).toBe(3);
    expect(() => bookTrip(a, "post-2")).toThrow();
    expect(here(idle(cancelTrip(a), true)).name).toBe("临川县");
    expect(timeOf(a)).toBe("晌午");
    a = idle(a);
    expect(timeOf(a)).toBe("黄昏");
    a = idle(a);
    expect(timeOf(a)).toBe("黑夜");
    a = load(idle(a));
    expect(timeOf(a)).toBe("清晨");
    expect(here(a).name).toBe("京师");
    expect(a.voyage?.to).toBeUndefined();
    for (let i = 0; i < 10; i++) a = idle(a, true);
    expect(worldMonth(a)).toBe(12);
    a = idle(bookTrip(a, "county-8"), true);
    expect(a.player.age).toBe(s.player.age + 1);
    expect(worldMonth(a)).toBe(13);
    expect(here(a).id).toBe("county-8");
  });
  it("迷阵禁止隔墙跳格，九宫可还原，墨雨评分按护盾与每一波重算", () => {
    const maze = answer(start());
    expect(() => labyrinth(maze, [41])).toThrow();
    const seal = answer(maze);
    expect(sealGame(seal, [0, 2, 4]).quality).toEqual(1);
    const sky = answer(seal),
      g = rain(sky, []);
    const moves = g.waves
      .flatMap((w) => Array(g.period).fill(w.gold * 20 + 10 + 88 * 101))
      .concat(Array(50).fill(8888));
    expect(rain(sky, moves).quality).toBe(1);
    expect(
      rain(
        sky,
        moves.map(() => 0),
      ).quality,
    ).toBeLessThan(0.3);
    expect(() => submitPaper(journey(sky, "wait"), null, [0])).toThrow();
  });
  it("旧卷可续考，性别与科名保留，新卷日期与已封场次一致", () => {
    const s = oldSave(step(start(), 5), (r) => {
      delete r.voyage;
      delete r.prologue.calendar;
      r.player.gender = "female";
    });
    expect(s.player.gender).toBe("female");
    expect(plan(s).i).toBe(5);
    expect(archiveChapter(s).journeyDate).toContain("八月 · 晌午");
    expect(plan(answer(load(s))).i).toBe(6);
    expect(() =>
      oldSave(s, (r) => {
        r.prologue.calendar.day = 6;
      }),
    ).toThrow();
  });
});
describe("营中一日与哨队", () => {
  const soldier = (post = 3) =>
    startPath({ ...opts, post, home: 7 }, "martial");
  const idle = { dx: 0, dy: 0, guard: false, strike: false, dash: false };
  it("投军地和籍贯独立，营中各项收益落在下场，消耗后只保留情谊", () => {
    let s = campDay(soldier(9), 3);
    expect(() => campDay(s, 3)).toThrow();
    s = campDay(campDay(campDay(s, 0), 1), 2);
    expect(() => campDay(s, 0)).toThrow();
    s = load(prepare(prepare(s, "choice", 1), "start"));
    if (s.prologue?.path !== "martial" || !s.prologue.battle) throw Error();
    expect(s.prologue.camp).toMatchObject({
      home: 7,
      post: 9,
      day: 6,
      bond: 1,
    });
    expect(s.prologue.battle).toMatchObject({
      arrows: 17,
      hp: 118,
      party: [{ hp: 66 }],
    });
    expect(() => campDay(s, 2)).toThrow();
    play(s.prologue.battle);
    expect(load(concludePatrol(s)).prologue).toMatchObject({
      camp: { day: 7, bond: 1, kit: [false, false, false] },
    });
  });
  it("随军人数随军阶增长，伍长才能传令，友军能接敌并造成伤害", () => {
    for (const stage of [0, 3, 6, 9]) {
      const b = patrol(stage, 0);
      expect(b.party).toHaveLength(stage / 3 + 1);
      fight(b, { ...idle, switchOrder: true });
      expect(b.order).toBe(stage ? "突击" : "随行");
    }
    expect(roster(6)).not.toContain("陆青");
    expect(roster(9)).toContain("陆青");
    const b = patrol(0, 0);
    Object.assign(b.enemies[0], { x: 98, y: 519, hp: 1 });
    b.party[0].cool = 0;
    fight(b, idle);
    expect(b.assists).toBe(1);
    expect(b.kills).toBe(1);
  });
  it("旧哨战补同伴，保留敌军和体力，拒绝伪造编制与战力", () => {
    const t = prepare(prepare(soldier(), "choice", 0), "start");
    const s = oldSave(t, (r) => {
      delete r.prologue.camp;
      for (const k of ["party", "order", "assists", "speed"])
        delete r.prologue.battle[k];
    });
    expect(load(s).prologue).toMatchObject({
      battle: { party: [{ hp: 46 }], hp: 120 },
    });
    expect(() =>
      oldSave(s, (r) =>
        r.prologue.battle.party.push(r.prologue.battle.party[0]),
      ),
    ).toThrow();
    expect(() =>
      oldSave(s, (r) => {
        r.prologue.battle.party[0].max = 2000;
      }),
    ).toThrow();
  });
});
