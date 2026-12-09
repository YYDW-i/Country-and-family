import { describe, it, expect } from "vitest";
import { createWorld, strength } from "../src/core/world";
import { findPath, screenToWorld, worldToScreen } from "../src/systems/map";
import { advance } from "../src/core/engine";
import { issueOrder } from "../src/core/commands";
describe("V0.1 地图与固定时间", () => {
  it("十二军团与合法兵员边界", () => {
    const w = createWorld();
    expect(w.armies).toHaveLength(12);
    expect(w.map.cells).toHaveLength(16384);
    for (const a of w.armies) {
      expect(strength(a)).toBeGreaterThan(0);
      for (const c of a.cohorts) expect(c.training).toBeGreaterThanOrEqual(0);
    }
  });
  it("镜头坐标转换可逆", () => {
    const camera = { x: 30, y: -20, zoom: 2 };
    expect(
      screenToWorld(worldToScreen({ x: 12, y: 9 }, camera), camera),
    ).toEqual({ x: 12, y: 9 });
  });
  it("河流只能从桥渡通过且山峰不可达", () => {
    const w = createWorld();
    const path = findPath(w.map, { x: 50, y: 64 }, { x: 80, y: 64 });
    expect(path.length).toBeGreaterThan(0);
    expect(
      path.every(
        (p) => w.map.cells[Math.floor(p.y) * 128 + Math.floor(p.x)] !== "river",
      ),
    ).toBe(true);
    expect(findPath(w.map, { x: 20, y: 60 }, { x: 2, y: 2 })).toEqual([]);
  });
  it("暂停不推进，倍速同游戏时长一致", () => {
    const a = createWorld(),
      b = createWorld();
    advance(a, 10, 1, true);
    expect(a.tick).toBe(0);
    issueOrder(a, "sheng", ["s0"], "move", { x: 40, y: 60 });
    issueOrder(b, "sheng", ["s0"], "move", { x: 40, y: 60 });
    advance(a, 10, 1, false);
    advance(b, 5, 2, false);
    expect(a).toEqual(b);
  });
  it("追加路线、替换路线与拒绝敌军命令", () => {
    const w = createWorld();
    expect(issueOrder(w, "sheng", ["s0"], "move", { x: 30, y: 60 }).ok).toBe(
      true,
    );
    issueOrder(w, "sheng", ["s0"], "move", { x: 40, y: 60 }, true);
    expect(w.armies[0].orders.length).toBe(2);
    issueOrder(w, "sheng", ["s0"], "move", { x: 35, y: 60 });
    expect(w.armies[0].orders.length).toBe(1);
    expect(issueOrder(w, "sheng", ["n0"], "move", { x: 20, y: 60 }).ok).toBe(
      false,
    );
  });
});
