import type { Point } from "../core/types";
export function layoutArmyHeaders(
  points: { id: string; position: Point; enemy: boolean }[],
  selected: string[] = [],
  scale = 1,
) {
  const result = new Map<string, number>(),
    boxes: { x: number; y: number }[] = [];
  for (const p of [...points].sort(
    (a, b) =>
      Number(selected.includes(b.id)) - Number(selected.includes(a.id)) ||
      b.position.y - a.position.y ||
      a.id.localeCompare(b.id),
  )) {
    let extra = 0;
    const x = p.position.x,
      base = p.position.y + (p.enemy ? -8.55 : -5.55) - 3.5 * scale;
    for (let i = 0; i <= points.length * 4; i++) {
      if (
        points.every(
          (other) =>
            other.id === p.id ||
            Math.abs(x - other.position.x) > 3.9 * scale + 2.5 ||
            base + extra + 3.5 * scale < other.position.y - 2.5 ||
            base + extra > other.position.y + 2.5,
        ) &&
        boxes.every(
          (b) =>
            Math.abs(x - b.x) >= 7.8 * scale ||
            Math.abs(base + extra - b.y) >= 3.7 * scale,
        )
      )
        break;
      extra -= 4 * scale;
    }
    result.set(p.id, extra);
    boxes.push({ x, y: base + extra });
  }
  return result;
}
