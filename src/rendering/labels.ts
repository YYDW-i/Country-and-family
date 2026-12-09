import type { Point } from "../core/types";
export function layoutArmyHeaders(
  points: { id: string; position: Point; enemy: boolean }[],
  selected: string[] = [],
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
    const x = p.position.x - 3.9,
      base = p.position.y + (p.enemy ? -12.05 : -9.05);
    for (let i = 0; i <= points.length * 2; i++) {
      if (
        boxes.every(
          (b) =>
            Math.abs(x - b.x) >= 7.8 || Math.abs(base + extra - b.y) >= 3.7,
        )
      )
        break;
      extra -= 4;
    }
    result.set(p.id, extra);
    boxes.push({ x, y: base + extra });
  }
  return result;
}
