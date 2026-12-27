import linchuan from "../../data/maps/linchuan.json";
import cangling from "../../data/maps/cangling.json";
import dongan from "../../data/maps/dongan.json";
import type { Camera, GameMap, Point, Terrain } from "../core/types";
export const terrainSpeed: Record<Terrain, number> = {
  plain: 1,
  road: 1.3,
  hill: 0.75,
  forest: 0.6,
  mountain: 0,
  marsh: 0.4,
  river: 0,
  bridge: 1,
};
export const distance = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.y - b.y);
export const screenToWorld = (p: Point, c: Camera): Point => ({
  x: (p.x - c.x) / c.zoom,
  y: (p.y - c.y) / c.zoom,
});
export const worldToScreen = (p: Point, c: Camera): Point => ({
  x: p.x * c.zoom + c.x,
  y: p.y * c.zoom + c.y,
});
export function terrainAt(map: GameMap, p: Point): Terrain {
  return map.cells[Math.floor(p.y) * map.size + Math.floor(p.x)] ?? "mountain";
}
export function passable(map: GameMap, p: Point) {
  return (
    p.x >= 0 &&
    p.y >= 0 &&
    p.x < map.size &&
    p.y < map.size &&
    terrainSpeed[terrainAt(map, p)] > 0
  );
}
// Reuse A* scratch buffers. A signed search stamp distinguishes open/closed
// cells without clearing the entire map for each short path.
function buffers(size: number) {
  return {
    costs: new Float64Array(size),
    parent: new Int32Array(size),
    seen: new Int32Array(size),
    stamp: 0,
  };
}
const searches = new WeakMap<GameMap, ReturnType<typeof buffers>>();
export function findPath(
  map: GameMap,
  from: Point,
  to: Point,
  blocked?: (p: Point) => boolean,
  metric: "time" | "distance" = "time",
): Point[] {
  if (!passable(map, from) || !passable(map, to)) return [];
  const n = map.size,
    s = Math.floor(from.y) * n + Math.floor(from.x),
    goal = Math.floor(to.y) * n + Math.floor(to.x);
  if (s === goal) return [{ ...to }];
  let scratch = searches.get(map);
  if (!scratch || scratch.stamp >= 0x7fffffff) {
    scratch = buffers(n * n);
    searches.set(map, scratch);
  }
  const { costs, parent, seen } = scratch,
    stamp = ++scratch.stamp;
  seen[s] = stamp;
  const heap: { id: number; score: number }[] = [];
  const push = (id: number, score: number) => {
    let i = heap.length;
    heap.push({ id, score });
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p].score <= score) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const first = heap[0],
      last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      while (true) {
        let j = i * 2 + 1;
        if (j >= heap.length) break;
        if (j + 1 < heap.length && heap[j + 1].score < heap[j].score) j++;
        if (heap[i].score <= heap[j].score) break;
        [heap[i], heap[j]] = [heap[j], heap[i]];
        i = j;
      }
    }
    return first.id;
  };
  costs[s] = 0;
  push(s, 0);
  while (heap.length) {
    const id = pop();
    if (seen[id] === -stamp) continue;
    if (id === goal) {
      const path: Point[] = [{ ...to }];
      let p = parent[id];
      while (p !== s && p >= 0) {
        path.push({ x: (p % n) + 0.5, y: Math.floor(p / n) + 0.5 });
        p = parent[p];
      }
      return path.reverse();
    }
    seen[id] = -stamp;
    const x = id % n,
      y = Math.floor(id / n);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx,
        ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const next = ny * n + nx,
        sp = terrainSpeed[map.cells[next]];
      if (
        !sp ||
        seen[next] === -stamp ||
        (blocked && next !== goal && blocked({ x: nx + 0.5, y: ny + 0.5 }))
      )
        continue;
      const g = costs[id] + (metric === "distance" ? 1 : 1 / sp);
      if (seen[next] !== stamp || g < costs[next]) {
        seen[next] = stamp;
        parent[next] = id;
        costs[next] = g;
        push(
          next,
          g +
            (Math.abs(nx - (goal % n)) + Math.abs(ny - Math.floor(goal / n))) /
              1.3,
        );
      }
    }
  }
  return [];
}
export const riverX = (y: number) =>
  64 + Math.sin(y * 0.075) * 7 + Math.sin(y * 0.16) * 2;
export function makeMap(id = "linchuan", size = 128): GameMap {
  if (![128, 256, 384].includes(size)) throw new Error("地图尺寸不支持");
  const maps: Record<string, GameMap> = {
    linchuan: linchuan as GameMap,
    cangling: cangling as GameMap,
    dongan: dongan as GameMap,
  };
  if (!maps[id]) throw new Error("地图ID无效");
  const original = structuredClone(maps[id]);
  return scaleMap(original, size);
}
export function scaleMap(original: GameMap, size: number): GameMap {
  if (size === original.size) return original;
  const ratio = size / original.size;
  return {
    ...original,
    size,
    cells: Array.from(
      { length: size * size },
      (_, i) =>
        original.cells[
          Math.floor(Math.floor(i / size) / ratio) * original.size +
            Math.floor((i % size) / ratio)
        ],
    ),
    facilities: original.facilities.map((f) => ({
      ...f,
      position: { x: f.position.x * ratio, y: f.position.y * ratio },
    })),
  };
}
