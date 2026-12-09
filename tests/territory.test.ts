import { it, expect } from "vitest";
import { createWorld } from "../src/core/world";
import {
  controlAt,
  connected,
  directionalModifier,
} from "../src/systems/territory";
it("控制区可争夺，部队移动后更新", () => {
  const w = createWorld();
  w.armies = [w.armies[0], w.armies[6]];
  w.armies[0].position = { x: 30, y: 60 };
  w.armies[1].position = { x: 31, y: 60 };
  expect(controlAt(w, { x: 30, y: 60 })).toBe("contested");
  w.armies[1].position = { x: 100, y: 60 };
  expect(controlAt(w, { x: 30, y: 60 })).toBe("sheng");
});
it("补给连通性不能穿过敌方封锁或山峰", () => {
  const w = createWorld();
  expect(connected(w, "sheng", { x: 23, y: 70 }, { x: 30, y: 60 })).toBe(true);
  expect(connected(w, "sheng", { x: 23, y: 70 }, { x: 2, y: 2 })).toBe(false);
});
it("侧后方攻击产生有界方向修正", () => {
  const w = createWorld(),
    a = w.armies[0],
    b = w.armies[6];
  b.position = { x: 30, y: 60 };
  b.facing = 0;
  a.position = { x: 29, y: 60 };
  expect(directionalModifier(a, b)).toBe(1.25);
  a.position = { x: 31, y: 60 };
  expect(directionalModifier(a, b)).toBe(1);
});
