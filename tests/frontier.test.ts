import { describe, it, expect } from "vitest";
import {
  patrol,
  fight,
  dist,
  blocked,
  wardActive,
  objective,
} from "../src/career/skirmish";
import { missions, traceAt } from "../src/career/frontier";
import {
  startPath,
  prepare,
  concludePatrol,
  appoint,
} from "../src/career/origins";
import { serializeCareer, deserializeCareer } from "../src/career/persistence";
import { march, play } from "./frontierPlay";

const rest = { dx: 0, dy: 0, strike: false, guard: false, dash: false };
const fresh = () =>
  startPath(
    {
      name: "边关客",
      gender: "male",
      focus: "leadership",
      background: "soldier",
    },
    "martial",
  );
describe("雁门军的哨战", () => {
  it("寻齐十二件物证，拜将授职后仍能从履历读到昭雪结局", () => {
    const all = march(
      fresh(),
      (s) => deserializeCareer(serializeCareer(s)),
      true,
    );
    expect(all.prologue).toMatchObject({
      traces: missions.map((_, index) => index),
    });
    expect(
      appoint(all).history.find((e) => e.id === "frontier-debut")?.text,
    ).toContain("哨兵沉冤得雪");
  });
  it("鏖战可通过闪避、格挡与弓刀组合走完十二场", () => {
    const end = appoint(march(prepare(fresh(), "hard")));
    expect(end.expansion?.military.office?.role).toBe("command");
  });
  it("全部目标和物证都在可通行区域，自动寻路会经桥渡河", () => {
    for (const [stage, m] of missions.entries()) {
      const t = traceAt(stage);
      expect(blocked(stage, t.x, t.y)).toBe(false);
      for (const [x, y] of m.points) expect(blocked(stage, x, y)).toBe(false);
    }
    const b = patrol(1, 0),
      target = { x: 860, y: 570 };
    let bridge = false;
    for (let i = 0; i < 450 && dist(b, target) > 1; i++) {
      fight(b, { ...rest, target });
      expect(blocked(1, b.x, b.y)).toBe(false);
      if (b.x > 660 && b.x < 770 && (b.y < 390 || b.y > 770)) bridge = true;
    }
    expect(bridge).toBe(true);
    expect(dist(b, target)).toBeLessThan(1);
  });
  it("火矢不可格挡，离开落点或闪避可以毫发无伤", () => {
    for (const dash of [true, false]) {
      const b = patrol(5, 0);
      b.volley = { x: b.x, y: b.y, time: 1 };
      fight(b, { ...rest, dash, guard: true });
      expect(b.hp).toBe(dash ? 100 : 73);
    }
  });
  it("救人后伤兵同行，离开队伍不能独自通关", () => {
    const b = patrol(1, 0);
    expect(wardActive(b)).toBe(false);
    b.enemies.forEach((e) => (e.hp = 0));
    Object.assign(b, objective(b));
    fight(b, rest);
    expect(wardActive(b)).toBe(true);
    expect(b.point).toBe(1);
    b.enemies.forEach((e) => (e.hp = 0));
    Object.assign(b, objective(b));
    fight(b, rest);
    expect(b.point).toBe(1);
    for (let i = 0; i < 400 && b.point === 1; i++) fight(b, rest);
    expect(b.point).toBe(2);
  });
  it("阵中存档逐帧复现，修习、路线与难度不可篡改", () => {
    const s = prepare(prepare(prepare(fresh(), "choice", 1), "hard"), "start");
    const p = s.prologue;
    if (p?.path !== "martial" || !p.battle) throw Error();
    const b = p.battle;
    for (let i = 0; i < 64; i++) fight(b, { ...rest, dx: 1, shoot: true });
    const r = deserializeCareer(serializeCareer(s)).prologue;
    if (r?.path !== "martial" || !r.battle) throw Error();
    for (let i = 0; i < 40; i++) {
      fight(b, { ...rest, guard: true, strike: true });
      fight(r.battle, { ...rest, guard: true, strike: true });
    }
    expect(r.battle).toEqual(b);
    expect(b.hard).toBe(true);
    expect(() => prepare(s, "hard")).toThrow();
    p.drills[1] = 3;
    expect(() => serializeCareer(s)).toThrow();
  });
  it("第四战后仍是伍长，无法接掌战场指挥权", () => {
    let s = fresh();
    for (let i = 0; i < 4; i++) {
      if (i % 3 === 0) s = prepare(s, "choice", 0);
      s = prepare(s, "start");
      if (s.prologue?.path !== "martial" || !s.prologue.battle) throw Error();
      play(s.prologue.battle);
      s = concludePatrol(s);
    }
    expect(s.player.militaryMerit).toBe(2);
    expect(() => appoint(s)).toThrow();
    expect(s.expansion?.military.office).toBeNull();
  });
});
