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
  it("男主开局，属性、考日与地点分别拦截，不能用考历跳过赶路", () => {
    let s = start();
    expect(s.player.gender).toBe("male");
    expect(() => start(15)).toThrow();
    expect(() => journey(s, "wait")).toThrow();
    s = answer(s, 0, 0);
    expect(plan(s).c.day).toBe(4);
    expect(() => submitPaper(s, null, [0, 1, 2, 3])).toThrow();
    s = answer(s);
    expect(plan(s).i).toBe(1);
    expect(() => journey(s, "wait")).toThrow();
    expect(() => submitPaper(s, null, [1])).toThrow();
    expect(plan(load(journey(s, "travel"))).route[1][0]).toBe("抚州府署");
  });
  it("两京十三省有不同路程，皆可按期进京并保留籍贯", () => {
    expect(lands).toHaveLength(15);
    for (let h = 0; h < 15; h++) {
      const s = step(start(h), 7);
      expect(plan(s).travel).toBe(lands[h][6]);
      const t = load(step(s, 4));
      expect(t.player.age).toBe(21);
      expect(
        appoint(t).history.some((e) => e.text.includes(lands[h][0] + "籍")),
      ).toBe(true);
    }
  }, 20000);
  it("秋闱春闱相隔一年，各三场相隔三日，封闱时不能回书斋或离场", () => {
    expect([4, 5, 6, 7, 8, 9, 10].map((i) => schedule(i, 0))).toEqual([
      218, 221, 224, 398, 401, 404, 434,
    ]);
    let s = step(start(), 5);
    expect(plan(s).remaining).toBe(3);
    expect(() => answer(s, 0, 0)).toThrow();
    expect(() => journey(s, "term")).toThrow();
    expect(() => journey(s, "travel")).toThrow();
    s = step(s, 3);
    expect(plan(s).remaining).toBe(3);
    expect(dateText(plan(s).date)).toContain("丑年 二月12日");
    expect(() => submitPaper(s, null, [7, 14])).toThrow();
  });
  it("失期须等下年，乡试错过要重新取得科试资格，可随塾快进", () => {
    let s = journey(answer(start(), 0, 0), "wait");
    s = answer(s, 0, 0);
    expect(plan(s).remaining).toBe(356);
    s = journey(s, "term");
    expect(plan(s).ok).toBe(true);
    let a = journey(step(start(), 4), "travel");
    a = journey(a, "wait");
    a = answer(a, 0, 0);
    expect(plan(load(a)).i).toBe(3);
    expect(plan(a).remaining).toBeGreaterThan(900);
  });
  it("迷阵禁止隔墙跳格，九宫可还原，墨雨评分按护盾与每一波重算", () => {
    const maze = answer(start());
    expect(() => labyrinth(maze, [41])).toThrow();
    const seal = answer(maze);
    expect(sealGame(seal, [0, 2, 4]).quality).toEqual(1);
    const sky = answer(seal),
      waves = rain(sky, []).waves;
    const all = waves.map((v) => v.gold),
      miss = waves.map((v) => (v.gold + 2) % 5);
    expect(rain(sky, all).quality).toBe(1);
    expect(rain(sky, miss).quality).toBe(0);
    expect(() => submitPaper(journey(sky, "wait"), null, [0])).toThrow();
  });
  it("旧卷可续考，性别与科名保留，新卷日期与已封场次一致", () => {
    const s = oldSave(step(start(), 5), (r) => {
      delete r.prologue.calendar;
      r.player.gender = "female";
    });
    expect(s.player.gender).toBe("female");
    expect(plan(s).i).toBe(5);
    expect(archiveChapter(s).journeyDate).toContain("八月12日");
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
      day: 5,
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
      camp: { day: 6, bond: 1, kit: [false, false, false] },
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
