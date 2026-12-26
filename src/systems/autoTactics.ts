import type { World, Army, Point } from "../core/types";
import { strength } from "../core/world";
import { distance } from "./map";
import { activateSkill, attackRange, specialty } from "./tactics";
import {
  canStand,
  clearRunup,
  engagementPath,
  destinationReservations,
} from "./spacing";
import balance from "../../data/balance.json";
import units from "../../data/units.json";

// One short step leaves the attack order and any Shift queue intact. Never
// trade distance from the target for a closer encounter with another enemy.
export function rangedStep(w: World, a: Army, target: Point, stride: number) {
  const gap = distance(a.position, target);
  const range = units[a.cohorts[0].troopType].range;
  const safe = range * 0.75;
  if (gap >= safe || !stride) return;
  // Drawing and firing slows the retreat. Close pressure disrupts it further.
  const speed = stride * (gap < range * 0.25 ? 0.2 : 0.5);
  const away = Math.atan2(a.position.y - target.y, a.position.x - target.x);
  const enemies = Object.values(w.intelligence[a.factionId]).filter(
    (c) =>
      c.current &&
      !c.destroyed &&
      c.kind !== "facility" &&
      distance(a.position, c.position) <= safe + 1,
  );
  for (const turn of [0, 1, -1, 2, -2]) {
    const angle = away + (turn * Math.PI) / 6;
    const next = {
      x: a.position.x + Math.cos(angle) * speed,
      y: a.position.y + Math.sin(angle) * speed,
    };
    if (
      canStand(w, a, next) &&
      clearRunup(w, a, next) &&
      enemies.every(
        (c) =>
          distance(next, c.position) >=
          Math.min(gap, distance(a.position, c.position)),
      )
    )
      return next;
  }
}

// Detach along a clear lane. Do not teleport through a river, a wall of
// friendly troops or a congested approach in order to start a charge.
function withdrawForRunup(w: World, a: Army, target: Point, required: number) {
  const angle = Math.atan2(a.position.y - target.y, a.position.x - target.x);
  const reserved = destinationReservations(w, a);
  for (const turn of [0, 1, -1, 2, -2, 3, -3]) {
    const theta = angle + (turn * Math.PI) / 8;
    const r = required + 3.5;
    const p = {
      x: target.x + Math.cos(theta) * r,
      y: target.y + Math.sin(theta) * r,
    };
    if (!canStand(w, a, p, new Set(), reserved, true)) continue;
    if (clearRunup(w, a, p)) return p;
  }
}
function charge(w: World, a: Army) {
  const o = a.orders[0];
  if (
    !o.targetArmyId ||
    o.kind !== "attack" ||
    (a.charge?.readyAt ?? 0) > w.tick
  )
    return;
  const contact = w.intelligence[a.factionId][o.targetArmyId];
  const cancel = () => {
    if (o.runupUntil) {
      o.path = [];
      delete o.runupUntil;
      delete o.destination;
    }
    a.charge = {
      phase: "cooldown",
      readyAt: w.tick + 100,
      progress: 0,
      runup: 0,
      orderId: o.id,
      impactUntil: 0,
    };
  };
  if (!contact?.current || a.stamina < 45 || a.organization < 35) {
    if (o.runupUntil) cancel();
    return;
  }
  const p = contact.position,
    range = attackRange(w, a);
  const required = balance.charge.runupDistance + Math.max(3, range);
  const d = distance(a.position, p);
  if (o.runupUntil && w.tick >= o.runupUntil) return cancel();
  if (d < required || (o.runupUntil && o.path.length && d < required + 2.5)) {
    if (o.runupUntil && o.path.length) return;
    if (o.runupUntil) return cancel();
    // A fresh manual attack must land before an automatic withdrawal.
    if (
      o.source === "manual" &&
      (a.combat?.targetArmyId !== o.targetArmyId || a.combat.tick <= o.issuedAt)
    )
      return;
    const lane = withdrawForRunup(w, a, p, required);
    if (!lane) return cancel();
    o.runupUntil = w.tick + 210;
    o.destination = lane;
    o.path = [lane];
    return;
  }
  const approach = engagementPath(w, a, p, range);
  if (!approach) return cancel();
  delete o.runupUntil;
  o.kind = "charge";
  o.target = { ...p };
  o.destination = approach.destination;
  o.path = approach.path;
  // Reuse the locked order, but start a fresh cycle of preparation.
  delete a.charge;
}
export function autoTactics(w: World) {
  for (const a of w.armies) {
    const o = a.orders[0];
    if (
      !o ||
      !["attack", "defend"].includes(o.kind) ||
      o.attackVia ||
      a.ambush ||
      (a.marchUntil ?? -1) >= w.tick ||
      a.status === "routed" ||
      !a.food ||
      !strength(a)
    )
      continue;
    const skill = specialty(a);
    if (!skill) {
      charge(w, a);
      continue;
    }
    if (!a.stamina || (a.skill?.readyAt ?? 0) > w.tick) continue;
    const radius = skill.range || attackRange(w, a) + 0.4;
    const intel = w.intelligence[a.factionId];
    const target = o.targetArmyId ? intel[o.targetArmyId] : undefined;
    const inRange =
      (target?.current && distance(a.position, target.position) <= radius) ||
      Object.values(intel).some(
        (c) =>
          c.kind !== "facility" &&
          c.current &&
          !c.destroyed &&
          distance(a.position, c.position) <= radius,
      );
    if (inRange) activateSkill(w, a.factionId, [a.id]);
  }
}
