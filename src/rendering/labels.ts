import type { Point } from "../core/types";
export function layoutArmyHeaders(
  points: { id: string; position: Point; enemy: boolean }[],
  selected: string[] = [],
  scale = 1,
  viewport?: { top: number; bottom: number },
) {
  const compact = scale < 1;
  const result = new Map<string, number>(),
    boxes: { x: number; y: number }[] = [];
  for (const p of [...points].sort(
    (a, b) =>
      Number(selected.includes(b.id)) - Number(selected.includes(a.id)) ||
      b.position.y - a.position.y ||
      a.id.localeCompare(b.id),
  )) {
    const { x, y } = p.position;
    const base = y - (p.enemy ? 8.55 : 5.55) - 3.5 * scale;
    // Keep labels close at high zoom. Try below the formation when the
    // top edge would clip the name, including after panning while paused.
    const preferred = compact ? y - 2.6 - 3.5 * scale : base;
    const fits = (top: number) =>
      points.every(
        (other) =>
          other.id === p.id ||
          Math.abs(x - other.position.x) >
            (compact && x > other.position.x ? 6.3 : 3.9) * scale + 2.5 ||
          top + 3.5 * scale < other.position.y - 2.5 ||
          top > other.position.y + 2.5,
      ) &&
      boxes.every(
        (b) =>
          Math.abs(x - b.x) >= (compact ? 10.2 : 7.8) * scale ||
          Math.abs(top - b.y) >= 3.7 * scale,
      );
    let top = preferred;
    const visible = viewport && y >= viewport.top && y <= viewport.bottom;
    if (visible) {
      while (top >= viewport.top && !fits(top)) top -= 4 * scale;
      if (top < viewport.top) {
        let below = y + 2.9;
        while (below + 3.5 * scale <= viewport.bottom && !fits(below))
          below += 4 * scale;
        if (below + 3.5 * scale <= viewport.bottom) top = below;
      }
    }
    for (let i = 0; i <= points.length * 4 && !fits(top); i++) top -= 4 * scale;
    const extra = top - base;
    result.set(p.id, extra);
    boxes.push({ x, y: base + extra });
  }
  return result;
}
