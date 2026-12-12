import { it, expect } from "vitest";
import { makeMap, findPath } from "../src/systems/map";
import { createWorld } from "../src/core/world";
import { serialize, deserialize } from "../src/persistence/save";
import { connected } from "../src/systems/territory";

it("256格大地图扩展真实地形、设施与军团，保留128格旧布局", () => {
  const old = createWorld(),
    w = createWorld("linchuan", 1948, 256);
  expect(w.map.size).toBe(256);
  expect(w.map.cells).toHaveLength(65536);
  expect(w.armies[0].position.x).toBe(old.armies[0].position.x * 2);
  expect(w.map.facilities[0].position.x).toBe(
    old.map.facilities[0].position.x * 2,
  );
  expect(makeMap().size).toBe(128);
});
it("大地图128格之外寻路、补给连通与存档不会截断", () => {
  const w = createWorld("linchuan", 1948, 256);
  w.map.cells.fill("plain");
  w.armies[0].position = { x: 220, y: 230 };
  expect(
    findPath(w.map, { x: 210, y: 230 }, { x: 250, y: 240 }).length,
  ).toBeGreaterThan(0);
  expect(connected(w, "sheng", { x: 210, y: 230 }, { x: 250, y: 240 })).toBe(
    true,
  );
  const restored = deserialize(serialize(w));
  expect(restored.map.size).toBe(256);
  expect(restored.armies[0].position.x).toBe(220);
  expect(deserialize(serialize(createWorld())).map.size).toBe(128);
});
it("拒绝任意超大尺寸和越界档，避免无界内存开销", () => {
  expect(() => makeMap("linchuan", 1024)).toThrow();
  const w = createWorld("linchuan", 1948, 256);
  w.armies[0].position.x = 256;
  expect(() => deserialize(serialize(w))).toThrow();
});
it("384格地图使用紧凑卷宗，三个槽位不被地形重复文本挤满", () => {
  const w = createWorld("lm-ruijin"),
    text = serialize(w);
  expect(text.length).toBeLessThan(500000);
  expect(deserialize(text).map.cells).toEqual(w.map.cells);
});
