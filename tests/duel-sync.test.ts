import { it, expect } from "vitest";
import { Duel, viewFor, seatObservation } from "../src/online/duel";
import { changes, applyChanges } from "../src/online/delta";
import { OnlineMotion } from "../src/rendering/onlineMotion";
import { observe } from "../src/systems/intelligence";
import { createTraining } from "../src/systems/training";
const copy = <T>(x: T) => JSON.parse(JSON.stringify(x)) as T;
function setup() {
  const w = createTraining("linchuan", "capture", 256);
  const d = new Duel(w);
  d.prepare(0);
  d.start("sheng", 1);
  d.start("shuo", 1);
  return { w, d };
}
it("两方复用各自已过滤的快照，显示情报与再次观察一致", () => {
  const { w } = setup();
  for (const side of ["sheng", "shuo"] as const) {
    const world = viewFor(w, side);
    const s = seatObservation(world);
    expect(s.map.cells).toBe(world.map.cells);
    expect(s).toEqual(observe(world, "sheng"));
  }
});
it("逐帧重建与整帧完全一致，动作期间不重发地形和整条路径", () => {
  const { w, d } = setup();
  const view = () => viewFor(w, "shuo", false);
  let base = view(),
    prior = copy(base);
  expect(base.map.cells).toHaveLength(0);
  let bytes = 0,
    full = 0;
  for (let i = 1; i <= 80; i++) {
    if (i === 2)
      d.submit("shuo", { op: "site", id: "city", ids: [base.armies[0].id] });
    if (i === 30)
      d.submit("shuo", {
        op: "raise",
        site: "west",
        count: 500,
        type: "archers",
      });
    if (i === 50)
      d.submit("shuo", {
        op: "order",
        ids: [base.armies[0].id],
        kind: "defend",
      });
    d.pump(1 + 50 * i);
    const next = view(),
      delta = changes(base, next)!;
    const patched = applyChanges(prior, copy(delta));
    expect(prior).toEqual(copy(base));
    expect(patched).toEqual(copy(next));
    bytes += JSON.stringify(delta).length;
    full += JSON.stringify(next).length;
    base = next;
    prior = copy(next);
  }
  expect(bytes).toBeLessThan(full * 0.5);
  expect(base.armies.length).toBe(7);
});
it("空值、删除、数组替换和变化路径不会污染上一帧", () => {
  const a = { a: 42, b: null, old: 12, list: [{ n: 1 }, { n: 4 }] };
  const b = { a: null, b: { count: 3 }, list: [{ n: 2 }, { n: 4 }] };
  const c = { ...b, list: [] };
  expect(applyChanges(a, copy(changes(a, b)))).toEqual(b);
  expect(applyChanges(b, copy(changes(b, c)))).toEqual(c);
  expect(a.list[0].n).toBe(1);
  expect(() => applyChanges(a, { list: { "100": [null] } })).toThrow();
  expect(() => applyChanges(a, { list: { length: [66] } })).toThrow();
  expect(() => applyChanges(a, { constructor: {} })).toThrow();
});
it("显示位置随渲染帧前进，不外推、不修改判定，掉帧、失去视野及终局立即同步", () => {
  const { w } = setup(),
    motion = new OnlineMotion();
  const a = observe(w, "sheng");
  const contact = {
    ...Object.values(w.intelligence.sheng)[0],
    id: "e",
    current: true,
    position: { x: 40, y: 20 },
  };
  a.contacts = [contact];
  const b = structuredClone(a);
  b.tick++;
  const x = a.armies[0].position.x;
  b.armies[0].position.x += 1;
  b.contacts[0].position.x++;
  motion.sample(a, 0);
  expect(motion.sample(b, 50).armies[0].position.x).toBe(x);
  for (const dt of [10, 25, 40]) {
    const view = motion.sample(b, 50 + dt);
    expect(view.armies[0].position.x).toBeCloseTo(x + dt / 50);
    expect(view.contacts[0].position.x).toBeCloseTo(40 + dt / 50);
  }
  expect(b.armies[0].position.x).toBe(x + 1);
  const c = structuredClone(b);
  c.tick++;
  c.contacts[0].current = false;
  expect(motion.sample(c, 98).contacts[0].position.x).toBe(41);
  expect(motion.sample(c, 160)).toBe(c);
  expect(motion.sample({ ...c, tick: 25 }, 1400).armies[0]).toBe(c.armies[0]);
  expect(motion.sample({ ...b, phase: "report" }, 1410).armies[0]).toBe(
    b.armies[0],
  );
});
it.each(["sheng", "shuo"] as const)(
  "确认退出后按 %s 认输结算，重复退出无效",
  (side) => {
    const { d, w } = setup();
    d.pump(502);
    d.concede(side);
    d.concede(side === "sheng" ? "shuo" : "sheng");
    expect(viewFor(w, side).result?.winner).toBe("shuo");
    expect(w.armies.every((a) => a.history.length === 1)).toBe(true);
  },
);
