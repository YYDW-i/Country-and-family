import type { HistoricalMap, Point } from "../core/types";
// Optional metadata is validated independently so V2.1 terrain stays untouched.
export function validateHistoricalMap(
  m: HistoricalMap | undefined,
  size: number,
): void {
  if (m === undefined) return;
  const fail = () => {
    throw new Error("历史地图资料损坏");
  };
  const str = (v: unknown) =>
    typeof v === "string" && v.length > 0 && v.length <= 2000;
  const point = (p: Point) =>
    p &&
    Number.isFinite(p.x) &&
    Number.isFinite(p.y) &&
    p.x >= 0 &&
    p.y >= 0 &&
    p.x <= size &&
    p.y <= size;
  const list = (v: unknown, min: number, max: number) =>
    Array.isArray(v) && v.length >= min && v.length <= max;
  if (
    !m ||
    m.revision !== 2 ||
    m.northUp !== true ||
    !["southern", "highland", "loess"].includes(m.palette) ||
    !str(m.title) ||
    !str(m.explanation) ||
    !point(m.entry) ||
    !point(m.arrival)
  )
    fail();
  if (
    !list(m.sources, 1, 20) ||
    !m.sources.every((v) => str(v) && /^https:\/\//.test(v))
  )
    fail();
  for (const lines of [m.rivers, m.roads]) {
    if (!list(lines, 0, 40)) fail();
    for (const r of lines)
      if (
        !str(r.name) ||
        !Number.isFinite(r.width) ||
        r.width <= 0 ||
        r.width > 30 ||
        !list(r.points, 2, 200) ||
        !r.points.every(point)
      )
        fail();
  }
  if (!list(m.crossings, 0, 30) || !list(m.landmarks, 1, 80)) fail();
  for (const c of m.crossings)
    if (
      !str(c.id) ||
      !str(c.name) ||
      !["bridge", "ferry", "ford"].includes(c.kind) ||
      !list(c.banks, 2, 2) ||
      !c.banks.every(point)
    )
      fail();
  for (const l of m.landmarks)
    if (
      !str(l.name) ||
      !point(l.position) ||
      !["town", "ridge", "battle", "note"].includes(l.kind)
    )
      fail();
  for (const zones of [m.objectives, m.checkpoints]) {
    if (
      !list(zones, zones === m.objectives ? 1 : 0, 20) ||
      new Set(zones.map((z) => z.id)).size !== zones.length
    )
      fail();
    for (const z of zones)
      if (
        !str(z.id) ||
        !str(z.name) ||
        !list(z.polygon, 3, 50) ||
        !z.polygon.every(point)
      )
        fail();
  }
}
