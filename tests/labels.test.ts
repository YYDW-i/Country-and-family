import { it, expect } from "vitest";
import { armyMarker, markerHit, COUNT_ZOOM } from "../src/rendering/labels";

it("远处仅留细条，近处数字大小有上限，未知敌军不估造人数", () => {
  for (const zoom of [0.6, 2, 4, COUNT_ZOOM - 0.1]) {
    const m = armyMarker(zoom, 1, 300, true);
    expect(m.fontSize).toBe(0);
    expect(m.total).toBe(m.height);
  }
  expect(armyMarker(COUNT_ZOOM, 1, 300, true).fontSize).toBeGreaterThan(0);
  expect(armyMarker(34, 1, 300, true).fontSize).toBeLessThanOrEqual(14);
  expect(armyMarker(34, 1, 300, false).fontSize).toBe(0);
});
it("头顶标记跟随军阵收拢，紧密接敌时不会移到远处", () => {
  for (const zoom of [4, 6, 12, 34]) {
    for (const scale of [0.35, 0.5, 1]) {
      const m = armyMarker(zoom, scale, 300, true);
      expect(-m.y - m.total).toBeLessThanOrEqual(2.48 * zoom * scale + 3);
      expect(m.width).toBeLessThanOrEqual(
        Math.max(6, Math.round(4.6 * zoom * scale)),
      );
    }
  }
});
it("视口上沿翻转，点选区紧跟实际显示位置，取消旧番号热区", () => {
  const origin = { x: 20, y: 11 },
    zoom = 14;
  for (const top of [3, 300]) {
    const marker = armyMarker(zoom, 1, top, true);
    expect(marker.y > 0).toBe(top === 3);
    expect(
      markerHit(
        { x: 20, y: 11 + (marker.y + marker.total / 2) / zoom },
        origin,
        zoom,
        marker,
      ),
    ).toBe(true);
    expect(markerHit({ x: 20, y: 3 }, origin, zoom, marker)).toBe(false);
  }
});
