import type { GameMap, Point } from "../core/types";
import { distance, findPath, passable, terrainSpeed } from "./map";

export const MAX_WAYPOINTS = 8;
export const MAX_ROUTE_STEPS = 8192;
const cell = (map: GameMap, p: Point) =>
  Math.floor(p.y) * map.size + Math.floor(p.x);

export function validPoint(map: GameMap, p: Point) {
  return (
    !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && passable(map, p)
  );
}

// Carts move at constant speed. A breadth-first tree covers all destinations
// from a headquarters, including those on the other bank of an impassable river.
// Terrain is static during play. Nothing in this cache depends on unit positions.
const roots = new WeakMap<GameMap, Map<number, Int32Array>>();
function fromBase(map: GameMap, base: Point, to: Point): Point[] {
  const start = cell(map, base),
    target = cell(map, to),
    n = map.size;
  let trees = roots.get(map);
  if (!trees) {
    trees = new Map();
    roots.set(map, trees);
  }
  let parent = trees.get(start);
  if (!parent) {
    parent = new Int32Array(n * n).fill(-1);
    const queue = new Int32Array(n * n);
    queue[0] = start;
    parent[start] = start;
    let tail = 1;
    for (let i = 0; i < tail; i++) {
      const j = queue[i],
        x = j % n;
      for (const k of [x ? j - 1 : -1, x < n - 1 ? j + 1 : -1, j - n, j + n]) {
        if (parent[k] !== -1 || !terrainSpeed[map.cells[k]]) continue;
        parent[k] = j;
        queue[tail++] = k;
      }
    }
    trees.set(start, parent);
  }
  if (parent[target] < 0) return [];
  const path = [{ ...to }];
  for (let i = parent[target]; i !== start; i = parent[i]) {
    path.push({ x: (i % n) + 0.5, y: Math.floor(i / n) + 0.5 });
  }
  return path.reverse();
}

export function supplyPath(
  map: GameMap,
  base: Point,
  waypoints: Point[],
  to: Point,
) {
  if (
    !Array.isArray(waypoints) ||
    waypoints.length > MAX_WAYPOINTS ||
    ![base, ...waypoints, to].every((p) => validPoint(map, p))
  )
    return [];
  const path = [{ ...base }];
  for (const stop of [...waypoints, to]) {
    const from = path.at(-1)!;
    const leg =
      path.length === 1 ? fromBase(map, base, stop) : findPath(map, from, stop);
    if (!leg.length || leg.length + path.length > MAX_ROUTE_STEPS) return [];
    for (const p of leg) path.push(p);
  }
  return path;
}

// Limit short local transactions to a passable route. Reject distant pairs
// before asking the pathfinder, particularly when the map has multiple banks.
export function withinReach(
  map: GameMap,
  from: Point,
  to: Point,
  radius: number,
) {
  if (distance(from, to) > radius + 1e-7) return false;
  const path = findPath(map, from, to, (p) => distance(from, p) > radius * 2);
  if (!path.length) return false;
  let length = 0;
  for (const p of path) {
    length += distance(from, p);
    from = p;
  }
  return length <= radius * 2 + 1e-7;
}
