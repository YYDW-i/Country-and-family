import { it, expect } from "vitest";
import { createWorld } from "../src/core/world";
import { issueOrder } from "../src/core/commands";
import { step } from "../src/core/engine";
import { settleFriendlyPositions } from "../src/systems/spacing";
import { distance, passable } from "../src/systems/map";
it("逐支下达同点军令也会预留分散落点并全部抵达", () => {
  const w = createWorld();
  w.armies = w.armies.filter((a) => a.factionId === "sheng");
  w.map.cells.fill("plain");
  for (const a of w.armies)
    expect(issueOrder(w, "sheng", [a.id], "move", { x: 45, y: 60 }).ok).toBe(
      true,
    );
  const targets = w.armies.map((a) => a.orders[0].destination!);
  expect(
    new Set(targets.map((p) => `${Math.floor(p.x)},${Math.floor(p.y)}`)).size,
  ).toBe(6);
  for (let i = 0; i < 1200; i++) step(w);
  for (let i = 0; i < w.armies.length; i++)
    expect(distance(w.armies[i].position, targets[i])).toBeLessThan(0.5);
});
it("多军团同一点行军分配不同落点，全程不挤在同一格并抵达", () => {
  const w = createWorld();
  w.armies = w.armies.filter((a) => a.factionId === "sheng");
  w.map.cells.fill("plain");
  issueOrder(
    w,
    "sheng",
    w.armies.map((a) => a.id),
    "move",
    { x: 45, y: 60 },
  );
  const targets = w.armies.map((a) => a.orders[0].path.at(-1)!);
  expect(
    new Set(targets.map((p) => `${Math.floor(p.x)},${Math.floor(p.y)}`)).size,
  ).toBe(6);
  for (let i = 0; i < 1000; i++) {
    step(w);
    const cells = w.armies.map(
      (a) => `${Math.floor(a.position.x)},${Math.floor(a.position.y)}`,
    );
    expect(new Set(cells).size).toBe(6);
  }
  for (let i = 0; i < w.armies.length; i++)
    expect(
      distance(w.armies[i].position, targets[i]),
      JSON.stringify(
        w.armies.map((a, j) => ({
          id: a.id,
          p: a.position,
          target: targets[j],
          head: a.orders[0]?.path[0],
        })),
      ),
    ).toBeLessThan(0.5);
});
it("多军团可排队通过桥渡，不会挤在桥上或原地死锁", () => {
  const w = createWorld();
  w.map.facilities.find((f) => f.id === "city")!.position = { x: 120, y: 10 };
  w.armies = w.armies.filter((a) => a.factionId === "sheng");
  expect(
    issueOrder(
      w,
      "sheng",
      w.armies.map((a) => a.id),
      "move",
      { x: 90, y: 60 },
    ).ok,
  ).toBe(true);
  for (let i = 0; i < 4000; i++) step(w);
  expect(
    w.armies.every((a) => a.position.x > 80),
    JSON.stringify(w.armies.map((a) => ({ id: a.id, p: a.position }))),
  ).toBe(true);
}, 20000);
it("旧存档式重叠分散到可通行位置，敌我之间接战也保持间距", () => {
  const w = createWorld();
  w.armies[1].position = { ...w.armies[0].position };
  w.armies[6].position = { ...w.armies[0].position };
  settleFriendlyPositions(w);
  expect(
    distance(w.armies[0].position, w.armies[1].position),
  ).toBeGreaterThanOrEqual(3.59);
  expect(w.armies.every((a) => passable(w.map, a.position))).toBe(true);
  expect(
    distance(w.armies[6].position, w.armies[0].position),
  ).toBeGreaterThanOrEqual(2);
});
