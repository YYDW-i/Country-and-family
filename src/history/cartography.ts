import type {
  Army,
  GameMap,
  MapZone,
  Point,
  World,
  Terrain,
  Facility,
} from "../core/types";
import { historicalBattlefields } from "./battlefields";
import { passable, distance, findPath, terrainAt } from "../systems/map";
import { FRIENDLY_SEPARATION } from "../systems/spacing";
export function inRegion(p: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i],
      b = poly[j];
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  }
  return inside;
}
const middle = (a: Point, b: Point) => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});
export function buildHistoricalMap(id: string): GameMap {
  const plan = historicalBattlefields[id],
    meta = structuredClone(plan.map),
    n = 384,
    cells: Terrain[] = new Array(n * n).fill(
      meta.palette === "southern" ? "plain" : "hill",
    );
  const disc = (p: Point, r: number, t: Terrain) => {
    for (
      let y = Math.max(1, Math.floor(p.y - r));
      y < Math.min(n - 1, p.y + r + 1);
      y++
    )
      for (
        let x = Math.max(1, Math.floor(p.x - r));
        x < Math.min(n - 1, p.x + r + 1);
        x++
      )
        if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) <= r) cells[y * n + x] = t;
  };
  const stroke = (points: Point[], width: number, t: Terrain) => {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i],
        steps = Math.max(1, Math.ceil(distance(a, b) * 2));
      for (let k = 0; k <= steps; k++)
        disc(
          {
            x: a.x + ((b.x - a.x) * k) / steps,
            y: a.y + ((b.y - a.y) * k) / steps,
          },
          width / 2,
          t,
        );
    }
  };
  for (const a of plan.terrain)
    for (let y = 1; y < n - 1; y++)
      for (let x = 1; x < n - 1; x++)
        if (inRegion({ x: x + 0.5, y: y + 0.5 }, a.polygon))
          cells[y * n + x] = a.terrain;
  for (const r of meta.roads) stroke(r.points, r.width, "road");
  for (const r of meta.rivers) stroke(r.points, r.width, "river");
  for (const c of meta.crossings) {
    stroke(c.banks, 5, "bridge");
    disc(c.banks[0], 3, "road");
    disc(c.banks[1], 3, "road");
  }
  for (let x = 0; x < n; x++) {
    cells[x] = "mountain";
    cells[(n - 1) * n + x] = "mountain";
    cells[x * n] = "mountain";
    cells[x * n + n - 1] = "mountain";
  }
  const nearest = (p: Point) => {
    const candidates: Point[] = [];
    for (
      let y = Math.max(1, Math.floor(p.y) - 15);
      y < Math.min(n - 1, p.y + 16);
      y++
    )
      for (
        let x = Math.max(1, Math.floor(p.x) - 15);
        x < Math.min(n - 1, p.x + 16);
        x++
      ) {
        const t = cells[y * n + x];
        if (!["mountain", "river"].includes(t))
          candidates.push({ x: x + 0.5, y: y + 0.5 });
      }
    const v = candidates.sort((a, b) => distance(p, a) - distance(p, b))[0];
    if (!v) throw new Error(`史图位置不可通行：${id}`);
    return v;
  };
  meta.entry = nearest(meta.entry);
  meta.arrival = nearest(meta.arrival);
  const first = meta.crossings[0],
    second = meta.crossings[1];
  const flank = meta.checkpoints[0]
    ? middle(meta.checkpoints[0].polygon[0], meta.checkpoints[0].polygon[2])
    : (meta.landmarks.find((l) => l.kind === "battle")?.position ?? {
        x: meta.entry.x + 15,
        y: meta.entry.y + 15,
      });
  const facilities: Facility[] = [
    {
      id: "west",
      name: "红军集结地域",
      type: "camp",
      position: meta.entry,
      owner: "sheng",
      food: id === "snow" ? 800 : 7000,
      capture: 0,
    },
    {
      id: "city",
      name: meta.objectives[0].name,
      type: id === "wuqi" ? "city" : "pass",
      position: meta.arrival,
      owner: id === "wuqi" ? "sheng" : "shuo",
      food: 1500,
      capture: 0,
    },
    {
      id: "north",
      name: first?.name ?? "主线接近路",
      type: first ? "bridge" : "pass",
      position: first ? nearest(middle(...first.banks)) : nearest(meta.entry),
      owner: null,
      food: 0,
      capture: 0,
    },
    {
      id: "south",
      name: second?.name ?? "掩护阵地",
      type: second ? "bridge" : "pass",
      position: second
        ? nearest(middle(...second.banks))
        : nearest({ x: meta.entry.x + 14, y: meta.entry.y + 5 }),
      owner: null,
      food: 0,
      capture: 0,
    },
    {
      id: "pass",
      name:
        meta.checkpoints[0]?.name ??
        meta.landmarks.find((l) => l.kind === "battle")?.name ??
        "侧翼通路",
      type: "pass",
      position: nearest(flank),
      owner: id === "snow" ? null : "shuo",
      food: 500,
      capture: 0,
    },
  ];
  if (id === "xiangjiang") {
    facilities[4].name = "新圩阻击地域";
    facilities[4].position = nearest({ x: 330, y: 310 });
  }
  if (id === "zunyi") {
    const crossing = meta.crossings[2];
    Object.assign(facilities[4], {
      name: crossing.name,
      position: nearest(middle(...crossing.banks)),
      type: "bridge",
      owner: null,
      food: 0,
    });
  }
  if (id === "lazikou") {
    facilities[4].name = "东侧碉堡高地";
    facilities[4].position = nearest({ x: 254, y: 152 });
  }
  if (id === "snow") {
    facilities[4].name = "松潘封锁线";
    facilities[4].position = nearest({ x: 315, y: 190 });
    facilities[4].owner = "shuo";
  }
  return { id: `lm-${id}`, size: n, cells, facilities, battlefield: meta };
}
function entrySlots(map: GameMap, entry: Point): Point[] {
  const n = map.size,
    start = Math.floor(entry.y) * n + Math.floor(entry.x),
    seen = new Set([start]),
    queue = [start],
    slots: Point[] = [];
  for (let i = 0; i < queue.length && i < 25000; i++) {
    const at = queue[i],
      x = at % n,
      y = Math.floor(at / n),
      p = { x: x + 0.5, y: y + 0.5 };
    if (distance(p, entry) > 95) continue;
    if (passable(map, p) && map.cells[at] !== "bridge") slots.push(p);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx,
        ny = y + dy,
        k = ny * n + nx;
      if (
        nx <= 0 ||
        ny <= 0 ||
        nx >= n - 1 ||
        ny >= n - 1 ||
        seen.has(k) ||
        !passable(map, { x: nx, y: ny }) ||
        map.cells[k] === "bridge"
      )
        continue;
      seen.add(k);
      queue.push(k);
    }
  }
  return slots.sort(
    (a, b) => distance(a, entry) - distance(b, entry) || a.y - b.y || a.x - b.x,
  );
}
export const ASSEMBLY_RADIUS = 30;
export function marchAssembly(map: GameMap, army: Army) {
  const entries = historicalBattlefields[map.id.slice(3)]?.originEntries;
  const special = Object.entries(entries ?? {}).find(([o]) =>
    army.cohorts.some((c) => c.origin === o && c.count > 0),
  );
  return special?.[1] ?? map.battlefield!.entry;
}

// Use a fixed start on the original bank. Repeated deployment orders must
// never let a column hop over a crossing or move straight onto a checkpoint.
export function canDeployMarch(map: GameMap, army: Army, p: Point) {
  if (!map.battlefield || army.factionId !== "sheng") return false;
  const origin = marchAssembly(map, army);
  const outside = (q: Point) =>
    distance(origin, q) > ASSEMBLY_RADIUS || terrainAt(map, q) === "bridge";
  if (
    outside(p) ||
    [...map.battlefield.checkpoints, ...map.battlefield.objectives].some(
      (zone) => inRegion(p, zone.polygon),
    )
  )
    return false;
  return findPath(map, origin, p, outside).length > 0;
}

export function deployHistoricalFriends(w: World) {
  const cache = new Map<string, Point[]>(),
    reserved: Point[] = [];
  for (const a of w.armies.filter(
    (a) => a.factionId === "sheng" && a.cohorts.some((c) => c.count > 0),
  )) {
    const preferred = marchAssembly(w.map, a),
      key = `${preferred.x},${preferred.y}`;
    if (!cache.has(key)) cache.set(key, entrySlots(w.map, preferred));
    const slots = cache.get(key)!;
    // Preserve readable default formations, but support the full legal split
    // capacity on a constrained starting bank without painting or crossing it.
    const point =
      slots.find((p) => reserved.every((q) => distance(p, q) >= 10.5)) ??
      slots.find((p) =>
        reserved.every((q) => distance(p, q) >= FRIENDLY_SEPARATION + 0.3),
      );
    if (!point) throw new Error(`历史集结区域无法展开${a.name}`);
    a.position = { ...point };
    a.facing = Math.atan2(
      w.map.battlefield!.arrival.y - point.y,
      w.map.battlefield!.arrival.x - point.x,
    );
    reserved.push(point);
  }
}
export function reachedZone(w: World, a: Army, zone: MapZone) {
  return (
    a.status !== "routed" &&
    a.cohorts.some((c) => c.count > 0) &&
    !a.ambush?.phase.match(/hidden|preparing/) &&
    inRegion(a.position, zone.polygon)
  );
}
export function historicalReady(w: World, a: Army) {
  return w.map.battlefield!.objectives.some((z) => reachedZone(w, a, z));
}
export function updateHistoricalObjectives(w: World) {
  const meta = w.map.battlefield;
  if (!meta || !w.longMarch) return;
  const reached = (w.longMarch.reachedObjectives ??= []);
  for (const z of meta.checkpoints) {
    if (reached.includes(z.id)) continue;
    if (w.armies.some((a) => a.factionId === "sheng" && reachedZone(w, a, z)))
      reached.push(z.id);
    else break;
  }
  if (w.scenarioId === "lm-wuqi") {
    const city = w.map.facilities.find((f) => f.id === "city")!;
    const held =
      city.owner === "sheng" &&
      w.armies.some(
        (a) => a.factionId === "sheng" && reachedZone(w, a, meta.objectives[0]),
      ) &&
      !w.armies.some(
        (a) =>
          a.factionId === "shuo" &&
          a.status !== "routed" &&
          a.cohorts.some((c) => c.count > 0) &&
          distance(a.position, city.position) < 9,
      );
    w.longMarch.holdTicks = held ? (w.longMarch.holdTicks ?? 0) + 1 : 0;
  }
}
