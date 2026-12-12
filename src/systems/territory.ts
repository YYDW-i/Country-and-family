import type { Army, Faction, Point, World } from "../core/types";
import { strength } from "../core/world";
import { distance, passable, terrainAt } from "./map";
import balance from "../../data/balance.json";
import { isConcealed } from "./ambush";
export function controlAt(w: World, p: Point): Faction | "contested" | null {
  let sheng = false,
    shuo = false;
  for (const a of w.armies) {
    if (
      strength(a) &&
      a.status !== "routed" &&
      !isConcealed(a) &&
      distance(a.position, p) <= 8
    ) {
      if (a.factionId === "sheng") sheng = true;
      else shuo = true;
    }
  }
  return sheng && shuo ? "contested" : sheng ? "sheng" : shuo ? "shuo" : null;
}
export function controlGrid(w: World) {
  const n = w.map.size,
    grid = new Uint8Array(n * n);
  for (const a of w.armies) {
    if (!strength(a) || a.status === "routed" || isConcealed(a)) continue;
    for (
      let y = Math.max(0, Math.floor(a.position.y - 8));
      y < Math.min(n, a.position.y + 9);
      y++
    )
      for (
        let x = Math.max(0, Math.floor(a.position.x - 8));
        x < Math.min(n, a.position.x + 9);
        x++
      ) {
        if (distance(a.position, { x: x + 0.5, y: y + 0.5 }) <= 8)
          grid[y * n + x] |= a.factionId === "sheng" ? 1 : 2;
      }
  }
  return grid;
}
export function reachable(
  w: World,
  faction: Faction,
  from: Point,
  grid = controlGrid(w),
): Uint8Array {
  const n = w.map.size,
    visited = new Uint8Array(n * n),
    queue = new Int32Array(n * n);
  if (!passable(w.map, from)) return visited;
  const start = Math.floor(from.y) * n + Math.floor(from.x);
  let head = 0,
    tail = 1;
  queue[0] = start;
  visited[start] = 1;
  while (head < tail) {
    const id = queue[head++],
      x = id % n,
      y = Math.floor(id / n);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx,
        ny = y + dy,
        nid = ny * n + nx;
      if (
        nx < 0 ||
        ny < 0 ||
        nx >= n ||
        ny >= n ||
        visited[nid] ||
        !passable(w.map, { x: nx, y: ny })
      )
        continue;
      const control = grid[nid];
      if (control === 3 || control === (faction === "sheng" ? 2 : 1)) continue;
      visited[nid] = 1;
      queue[tail++] = nid;
    }
  }
  return visited;
}
export function connected(w: World, faction: Faction, from: Point, to: Point) {
  return (
    passable(w.map, to) &&
    !!reachable(w, faction, from)[
      Math.floor(to.y) * w.map.size + Math.floor(to.x)
    ]
  );
}
export function directionalModifier(a: Army, b: Army) {
  const angle = Math.atan2(
    a.position.y - b.position.y,
    a.position.x - b.position.x,
  );
  return Math.cos(angle - b.facing) < -0.5
    ? balance.combat.rearBonus
    : Math.abs(Math.cos(angle - b.facing)) < 0.5
      ? balance.combat.flankBonus
      : 1;
}
export function terrainDefense(w: World, a: Army) {
  const t = terrainAt(w.map, a.position);
  return t === "forest" ? 1.12 : t === "hill" ? 1.18 : t === "marsh" ? 0.85 : 1;
}
