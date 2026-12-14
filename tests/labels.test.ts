import { it, expect } from "vitest";
import { layoutArmyHeaders } from "../src/rendering/labels";
it("远景放大字号后保留足够的碰撞间距", () => {
  const offsets = layoutArmyHeaders(
    [
      { id: "s0", position: { x: 20, y: 30 }, enemy: false },
      { id: "s1", position: { x: 31, y: 30 }, enemy: false },
    ],
    ["s0"],
    1.8,
  );
  expect(offsets.get("s0")).toBe(0);
  expect(offsets.get("s1")).toBeLessThanOrEqual(-3.7 * 1.8);
});
it("密集接敌时头顶兵力信息错开，互不覆盖且保持在军团上方", () => {
  const points = [
    { id: "s0", position: { x: 30, y: 60 }, enemy: false },
    { id: "s1", position: { x: 33.6, y: 60 }, enemy: false },
    { id: "n0", position: { x: 32, y: 60 }, enemy: true },
  ];
  const offsets = layoutArmyHeaders(points, ["s0"]);
  expect(offsets.get("s0")).toBe(0);
  const boxes = points.map((p) => ({
    x: p.position.x - 3.9,
    y: p.position.y + (p.enemy ? -12.05 : -9.05) + offsets.get(p.id)!,
  }));
  for (let i = 0; i < boxes.length; i++) {
    expect(boxes[i].y + 3.7).toBeLessThan(60);
    for (let j = i + 1; j < boxes.length; j++)
      expect(
        Math.abs(boxes[i].x - boxes[j].x) >= 7.8 ||
          Math.abs(boxes[i].y - boxes[j].y) >= 3.7,
      ).toBe(true);
  }
});
