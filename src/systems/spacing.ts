import type { Army, Point, World } from "../core/types";
import { strength } from "../core/world";
import { distance, findPath, passable, terrainSpeed, terrainAt } from "./map";
import balance from "../../data/balance.json";
export const FRIENDLY_SEPARATION = balance.movement.friendlySeparation;
export const OPPOSING_SEPARATION = 2;
export function canStand(
  w: World,
  a: Army,
  p: Point,
  ignore: ReadonlySet<string> = new Set(),
  reserved: Point[] = [],
  planning = false,
) {
  return (
    passable(w.map, p) &&
    reserved.every((q) => distance(p, q) >= FRIENDLY_SEPARATION - 1e-7) &&
    w.armies.every(
      (b) =>
        b.id === a.id ||
        ignore.has(b.id) ||
        !strength(b) ||
        (planning &&
          b.factionId !== a.factionId &&
          !w.intelligence[a.factionId][b.id]?.current) ||
        distance(p, b.position) >=
          (b.factionId === a.factionId
            ? FRIENDLY_SEPARATION
            : OPPOSING_SEPARATION) -
            1e-7,
    )
  );
}
export function destinationReservations(
  w: World,
  a: Army,
  exclude: ReadonlySet<string> = new Set(),
) {
  return w.armies
    .filter(
      (b) =>
        b.id !== a.id &&
        !exclude.has(b.id) &&
        !!b.orders.at(-1)?.path.length &&
        b.factionId === a.factionId &&
        strength(b) > 0,
    )
    .map((b) => b.orders.at(-1)?.destination ?? b.orders.at(-1)?.path.at(-1))
    .filter((p): p is Point => !!p);
}
export function findFreePosition(
  w: World,
  a: Army,
  target: Point,
  reserved: Point[] = [],
  ignore: ReadonlySet<string> = new Set(),
  slotSpacing = FRIENDLY_SEPARATION,
  planning = false,
): Point | null {
  const available = (p: Point) =>
    canStand(w, a, p, ignore, reserved, planning) &&
    reserved.every((q) => distance(p, q) >= slotSpacing - 1e-7);
  if (available(target)) return { ...target };
  for (let ring = 1; ring <= 32; ring++) {
    const radius =
        ring *
        (planning && slotSpacing === FRIENDLY_SEPARATION ? 1.2 : slotSpacing),
      points = Array.from({ length: Math.max(6, ring * 6) }, (_, i) => {
        const angle = (i * Math.PI * 2) / Math.max(6, ring * 6);
        return {
          x: target.x + Math.cos(angle) * radius,
          y: target.y + Math.sin(angle) * radius,
        };
      }).sort(
        (x, y) =>
          distance(x, a.position) - distance(y, a.position) ||
          x.x - y.x ||
          x.y - y.y,
      );
    for (const p of points) if (available(p)) return p;
  }
  return null;
}
// Leave the central approach free for other reinforcements. On cramped sites
// the outer files form a perimeter instead of displacing existing defenders.
export function garrisonPosition(
  w: World,
  a: Army,
  target: Point,
  reserved: Point[],
) {
  const angle = Math.atan2(a.position.y - target.y, a.position.x - target.x);
  for (const radius of [2.85, 0, 4.4, 6.6, 8.5, 10.5]) {
    for (let i = 0; i < (radius ? 24 : 1); i++) {
      const theta =
        angle + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 12;
      const p = {
        x: target.x + radius * Math.cos(theta),
        y: target.y + radius * Math.sin(theta),
      };
      if (
        canStand(w, a, p, new Set(), reserved, true) &&
        passable(w.map, { x: (target.x + p.x) / 2, y: (target.y + p.y) / 2 })
      )
        return p;
    }
  }
  return findFreePosition(w, a, target, reserved, new Set(), undefined, true);
}
// A garrison can stand right on the objective. Keep the siege order while
// closing to melee distance, then step onto the tile once the guard falls.
export function siegePosition(
  w: World,
  a: Army,
  target: Point,
  reserved: Point[] = [],
  defender?: Army,
) {
  if (!defender && canStand(w, a, target, new Set(), reserved, true))
    return { ...target };
  const guard =
    defender ??
    w.armies.find(
      (b) =>
        a.factionId !== b.factionId &&
        strength(b) &&
        w.intelligence[a.factionId][b.id]?.current &&
        distance(b.position, target) < OPPOSING_SEPARATION,
    );
  if (guard) {
    const angle = Math.atan2(
      a.position.y - guard.position.y,
      a.position.x - guard.position.x,
    );
    for (let i = 0; i < 24; i++) {
      const theta =
        angle + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 12;
      const p = {
        x: guard.position.x + 2.15 * Math.cos(theta),
        y: guard.position.y + 2.15 * Math.sin(theta),
      };
      if (
        canStand(w, a, p, new Set(), reserved, true) &&
        passable(w.map, {
          x: (guard.position.x + p.x) * 0.5,
          y: (guard.position.y + p.y) * 0.5,
        })
      )
        return p;
    }
  }
  return findFreePosition(w, a, target, reserved, new Set(), undefined, true);
}
// Traverse the exact cells crossed by a shortcut. At a grid corner both
// neighbours must be open, so a diagonal cannot slip between peaks or banks.
function directCost(w: World, a: Army, p: Point, q: Point) {
  const dx = q.x - p.x,
    dy = q.y - p.y,
    len = Math.hypot(dx, dy);
  if (!len) return 0;
  for (const b of w.armies) {
    if (a === b || a.id === b.id || !strength(b)) continue;
    const friendly = a.factionId === b.factionId;
    if (!friendly && !w.intelligence[a.factionId][b.id]?.current) continue;
    const t = Math.max(
      0,
      Math.min(
        1,
        ((b.position.x - p.x) * dx + (b.position.y - p.y) * dy) / (len * len),
      ),
    );
    if (
      Math.hypot(p.x + t * dx - b.position.x, p.y + t * dy - b.position.y) <
      (friendly ? FRIENDLY_SEPARATION : OPPOSING_SEPARATION) - 1e-7
    )
      return Infinity;
  }
  let x = Math.floor(p.x),
    y = Math.floor(p.y),
    cost = 0,
    t = 0;
  const sx = Math.sign(dx),
    sy = Math.sign(dy);
  while (t < 1) {
    const speed = terrainSpeed[w.map.cells[y * w.map.size + x]];
    if (!speed) return Infinity;
    const tx = dx ? (x + (dx > 0 ? 1 : 0) - p.x) / dx : Infinity;
    const ty = dy ? (y + (dy > 0 ? 1 : 0) - p.y) / dy : Infinity;
    const end = Math.min(1, tx, ty);
    cost += ((end - t) * len) / speed;
    if (end >= 1) break;
    if (
      Math.abs(tx - ty) < 1e-8 &&
      (!passable(w.map, { x: x + sx, y }) || !passable(w.map, { x, y: y + sy }))
    )
      return Infinity;
    if (tx <= ty) x += sx;
    if (ty <= tx) y += sy;
    t = end;
  }
  return cost;
}
export function clearRunup(w: World, a: Army, to: Point) {
  return Number.isFinite(directCost(w, a, a.position, to));
}
function smoothPath(w: World, a: Army, from: Point, path: Point[]) {
  // On open ground even a long diagonal should follow one bearing. Keep the
  // weighted route when a road or a ford makes the detour worthwhile.
  if (path.length > 12) {
    let total = 0,
      previous = from;
    for (const p of path) {
      total += distance(previous, p) / terrainSpeed[terrainAt(w.map, p)];
      previous = p;
    }
    if (directCost(w, a, from, previous) <= total * 1.08) return [previous];
  }
  const out: Point[] = [];
  for (let i = 0; i < path.length;) {
    let best = i,
      cost = 0,
      prev = from;
    const max = Math.min(i + 12, path.length);
    for (let j = i; j < max; j++) {
      const p = path[j];
      cost += distance(prev, p) / terrainSpeed[terrainAt(w.map, p)];
      prev = p;
    }
    for (let j = max - 1; j > i; j--) {
      if (directCost(w, a, from, path[j]) <= cost * 1.08) {
        best = j;
        break;
      }
      cost -=
        distance(path[j - 1], path[j]) /
        terrainSpeed[terrainAt(w.map, path[j])];
    }
    from = path[best];
    out.push(from);
    i = best + 1;
  }
  return out;
}
export function pathForArmy(
  w: World,
  a: Army,
  from: Point,
  to: Point,
  smooth = false,
) {
  // Rasterize known exclusion zones once per search instead of checking
  // every army at each A* edge. Pathfinding visits cell centers only.
  const n = w.map.size,
    blocked = new Uint8Array(n * n);
  for (const b of w.armies) {
    if (a.id === b.id || !strength(b)) continue;
    const friendly = b.factionId === a.factionId;
    if (!friendly && !w.intelligence[a.factionId][b.id]?.current) continue;
    const r = (friendly ? FRIENDLY_SEPARATION : OPPOSING_SEPARATION) - 1e-7;
    const { x, y } = b.position;
    for (let j = Math.max(0, Math.floor(y - r)); j < n && j + 0.5 < y + r; j++)
      for (
        let i = Math.max(0, Math.floor(x - r));
        i < n && i + 0.5 < x + r;
        i++
      )
        if ((i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 < r * r)
          blocked[j * n + i] = 1;
  }
  const path = findPath(
    w.map,
    from,
    to,
    (p) => !!blocked[Math.floor(p.y) * n + Math.floor(p.x)],
  );
  const route = path.length ? path : findPath(w.map, from, to);
  return smooth ? smoothPath(w, a, from, route) : route;
}
export function engagementPath(
  w: World,
  a: Army,
  target: Point,
  range: number,
  assigned: Point[] = [],
): { destination: Point; path: Point[] } | null {
  if (
    distance(a.position, target) <= range &&
    canStand(w, a, a.position, new Set(), [], true) &&
    (range > 3 ||
      terrainAt(w.map, {
        x: (a.position.x + target.x) / 2,
        y: (a.position.y + target.y) / 2,
      }) !== "river")
  )
    return { destination: { ...a.position }, path: [] };
  const reserved = [...assigned, ...destinationReservations(w, a)],
    candidates: Point[] = [];
  const facing = Math.atan2(a.position.y - target.y, a.position.x - target.x);
  for (const radius of [
    // A retreating target can move between intelligence updates. Aim a
    // fraction inside melee reach so pursuit doesn't stop just short.
    range <= 3
      ? Math.max(OPPOSING_SEPARATION + 0.05, range - 0.2)
      : range * 0.99,
    range * 0.75,
    range + FRIENDLY_SEPARATION,
    range + FRIENDLY_SEPARATION * 2,
  ])
    for (let i = 0; i < 24; i++) {
      const angle = facing + (i * Math.PI * 2) / 24;
      const p = {
        x: target.x + Math.cos(angle) * radius,
        y: target.y + Math.sin(angle) * radius,
      };
      if (
        canStand(w, a, p, new Set(), reserved, true) &&
        (range > 3 ||
          radius > range ||
          terrainAt(w.map, {
            x: (p.x + target.x) / 2,
            y: (p.y + target.y) / 2,
          }) !== "river")
      )
        candidates.push(p);
    }
  candidates.sort((x, y) => {
    const xIn = distance(x, target) <= range ? 0 : 1,
      yIn = distance(y, target) <= range ? 0 : 1;
    return (
      xIn - yIn ||
      distance(x, a.position) - distance(y, a.position) ||
      x.x - y.x ||
      x.y - y.y
    );
  });
  for (const p of candidates) {
    const path = pathForArmy(w, a, a.position, p);
    if (path.length) return { destination: p, path };
  }
  return null;
}
export function attemptStep(
  w: World,
  a: Army,
  p: Point,
  stepSize: number,
): Point | null {
  if (canStand(w, a, p)) return p;
  const angle = Math.atan2(p.y - a.position.y, p.x - a.position.x),
    blocker = w.armies
      .filter(
        (b) =>
          b.id !== a.id &&
          strength(b) > 0 &&
          distance(b.position, a.position) < FRIENDLY_SEPARATION + 0.5,
      )
      .sort((x, y) => x.id.localeCompare(y.id))[0];
  const turns =
    blocker && a.id.localeCompare(blocker.id) > 0
      ? [Math.PI / 2, -Math.PI / 2, Math.PI, Math.PI / 4, -Math.PI / 4]
      : [Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2];
  for (const turn of turns) {
    const q = {
      x: a.position.x + Math.cos(angle + turn) * stepSize,
      y: a.position.y + Math.sin(angle + turn) * stepSize,
    };
    if (canStand(w, a, q)) return q;
  }
  return null;
}
export function settleFriendlyPositions(w: World) {
  let changed = false;
  const originals = new Map(w.armies.map((a) => [a.id, { ...a.position }])),
    moved: Army[] = [];
  for (const faction of ["sheng", "shuo"] as const) {
    const reserved: Point[] = [],
      friends = w.armies
        .filter((a) => a.factionId === faction && strength(a) > 0)
        .sort((a, b) => a.id.localeCompare(b.id)),
      ignore = new Set(friends.map((a) => a.id));
    for (const a of friends) {
      const p = findFreePosition(w, a, originals.get(a.id)!, reserved, ignore);
      if (p) {
        if (distance(p, a.position) > 1e-7) {
          a.position = p;
          moved.push(a);
          changed = true;
        }
        reserved.push(p);
      }
    }
  }
  for (const a of moved) {
    const o = a.orders[0];
    if (
      o &&
      ["move", "forcedMarch", "attack", "charge", "retreat"].includes(o.kind)
    )
      o.path = pathForArmy(w, a, a.position, o.destination ?? o.target);
  }
  return changed;
}
