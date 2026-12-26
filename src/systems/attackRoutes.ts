import type { Army, ArmyOrder, Point, World } from "../core/types";
import { strength } from "../core/world";
import { distance } from "./map";
import { attackRange } from "./tactics";
import {
  canStand,
  engagementPath,
  findFreePosition,
  FRIENDLY_SEPARATION,
  pathForArmy,
} from "./spacing";
import { MAX_ROUTE_STEPS, MAX_WAYPOINTS, validPoint } from "./supplyRoutes";

export function editableAttack(a: Army, o: ArmyOrder) {
  return (
    !!o.targetArmyId &&
    o.source !== "auto" &&
    (o.kind === "attack" || o.kind === "charge") &&
    o.id !== a.ambush?.orderId &&
    a.status !== "routed" &&
    strength(a) > 0
  );
}

// Approach from the last waypoint, even if the attacker is already in range.
// A lost contact only provides a search location, never an enemy position.
function plan(
  w: World,
  a: Army,
  from: Point,
  via: Point[],
  target: Point,
  visible: boolean,
) {
  const path: Point[] = [];
  for (const p of via) {
    const leg = pathForArmy(w, a, from, p, true);
    if (!leg.length || path.length + leg.length > MAX_ROUTE_STEPS) return;
    path.push(...leg);
    from = p;
  }
  const end = visible
    ? engagementPath(w, { ...a, position: from }, target, attackRange(w, a))
    : {
        destination: { ...target },
        path: pathForArmy(w, a, from, target, true),
      };
  if (!end || path.length + end.path.length > MAX_ROUTE_STEPS) return;
  return {
    target: { ...target },
    destination: end.destination,
    path: path.concat(end.path),
  };
}

export function attackRoutePreview(
  w: World,
  a: Army,
  order: ArmyOrder,
  via: Point[],
) {
  const contact = w.intelligence[a.factionId][order.targetArmyId!];
  if (
    !contact?.current ||
    contact.destroyed ||
    contact.kind === "facility" ||
    contact.factionId === a.factionId ||
    !Array.isArray(via) ||
    via.length > MAX_WAYPOINTS ||
    !via.every(
      (p) => validPoint(w.map, p) && canStand(w, a, p, new Set(), [], true),
    )
  )
    return;
  const previous = a.orders[a.orders.indexOf(order) - 1];
  const from = previous?.destination ?? previous?.target ?? a.position;
  return plan(w, a, from, via, contact.position, true);
}

// Recompute from the army's actual position when a queued order activates or
// a march is blocked. A moving contact must never cut across remaining stops.
export function refreshAttackRoute(
  w: World,
  a: Army,
  o: ArmyOrder,
  force = false,
) {
  const via = o.attackVia!;
  const contact = w.intelligence[a.factionId][o.targetArmyId!];
  const target = contact?.position ?? o.target;
  const stop = via[0];
  if (
    (force || w.tick % 10 === 0) &&
    distance(a.position, stop) < 5 &&
    !canStand(w, a, stop, new Set(), [], true)
  ) {
    const near = findFreePosition(w, a, stop, [], new Set(), undefined, true);
    if (near && distance(near, stop) <= FRIENDLY_SEPARATION + 1e-7) {
      via[0] = near;
      force = true;
    }
  }
  if (!force && o.path.length) {
    if (
      distance(o.target, target) <= 0.5 &&
      (contact?.current ||
        (o.destination && distance(o.destination, target) < 1e-6))
    )
      return;
    // Reuse the legs to the player's stops. Recomputing up to eight long
    // paths on every sighting is expensive on 384-cell historical maps.
    const last = via.at(-1)!;
    let i = o.path.length - 1;
    while (i >= 0 && distance(last, o.path[i]) > 1e-7) i--;
    if (i >= 0) {
      const end = plan(w, a, last, [], target, !!contact?.current);
      if (end && i + 1 + end.path.length <= MAX_ROUTE_STEPS) {
        end.path = o.path.slice(0, i + 1).concat(end.path);
        Object.assign(o, end);
        return;
      }
    }
  }
  const next = plan(w, a, a.position, via, target, !!contact?.current);
  if (next) Object.assign(o, next);
  else {
    o.target = { ...target };
    o.path = pathForArmy(w, a, a.position, via[0], true);
  }
}

export function finishPathPoint(o: ArmyOrder) {
  const reached = o.path.shift()!;
  if (o.attackVia && distance(o.attackVia[0], reached) < 1e-7) {
    o.attackVia.shift();
    if (!o.attackVia.length) delete o.attackVia;
  }
}
