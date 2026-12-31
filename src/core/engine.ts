import { occupies, guardedSites, isGuard } from "../systems/structures";
import { recordReview } from "../systems/review";
import { captureFrame, FRAME_INTERVAL } from "../systems/battleHighlights";
import { MAX_MORALE } from "../systems/rations";
import type { World } from "./types";
import { clamp, strength } from "./world";
import units from "../../data/units.json";
import { distance, terrainAt, terrainSpeed } from "../systems/map";
import { resolveCombat, canStrike } from "../systems/combat";
import { updateLogistics } from "../systems/logistics";
import { updateIntelligence } from "../systems/intelligence";
import { updateAI } from "../systems/ai";
import { checkOutcome, updateControl } from "../systems/campaign";
import {
  activeSkill,
  attackRange,
  prepareCharge,
  isRangedInfantry,
} from "../systems/tactics";
import { autoTactics, rangedStep } from "../systems/autoTactics";
import { finishPathPoint, refreshAttackRoute } from "../systems/attackRoutes";
import { autoEngage } from "../systems/engagement";
import {
  canStand,
  siegePosition,
  destinationReservations,
  findFreePosition,
  attemptStep,
  engagementPath,
  pathForArmy,
} from "../systems/spacing";
import balance from "../../data/balance.json";
import { updateAmbush, isConcealed, flankApproach } from "../systems/ambush";
export function step(w: World) {
  if (w.phase !== "battle" || w.result) return;
  if (!w.duel && !w.review?.length) recordReview(w, "开战部署", "sample");
  if (!w.duel && !w.review?.[0].footage) captureFrame(w);
  w.tick++;
  if (
    w.tick % 10 === 1 ||
    w.armies.some((a) => a.ambush?.phase === "preparing")
  )
    updateIntelligence(w);
  let visibilityChanged = false;
  for (const a of w.armies)
    visibilityChanged = updateAmbush(w, a) || visibilityChanged;
  if (visibilityChanged) updateIntelligence(w);
  autoEngage(w);
  if (w.mode === "training" || (w.training && !w.duel)) autoTactics(w);
  const forced = new Set<string>();
  const moved = new Set<string>();
  const armiesById = new Map(w.armies.map((a) => [a.id, a]));
  for (const a of [...w.armies].sort((a, b) => a.id.localeCompare(b.id))) {
    if (!strength(a)) continue;
    const order = a.orders[0];
    if (
      isConcealed(a) ||
      (a.ambush?.phase === "preparing" && !order?.path.length)
    )
      continue;
    const chargingUp = prepareCharge(w, a);
    if (!order) continue;
    const march = order.kind === "move" || order.kind === "forcedMarch";
    const site = order.targetSiteId
      ? w.map.facilities.find((f) => f.id === order.targetSiteId)
      : undefined;
    if (
      order.garrisonId &&
      !w.map.facilities.some(
        (f) => f.id === order.garrisonId && f.owner === a.factionId,
      )
    ) {
      a.orders.shift();
      a.status = "idle";
      delete a.marchUntil;
      w.events.push({
        tick: w.tick,
        factionId: a.factionId,
        text: a.name + "进驻目标已失守，请重新下令。",
      });
      continue;
    }
    if (site?.owner === a.factionId) {
      a.orders.shift();
      a.status = "idle";
      continue;
    }
    const queued = order.state === "queued";
    if (queued) {
      if (march) a.marchUntil = w.tick + 99;
      else delete a.marchUntil;
      if (
        !order.targetArmyId &&
        (march || ["attack", "retreat"].includes(order.kind))
      )
        order.path = pathForArmy(
          w,
          a,
          a.position,
          order.destination ?? order.target,
          march || !!site,
        );
    }
    order.state = "active";
    if (site && (w.tick % 10 === 0 || isRangedInfantry(a))) {
      const goal = order.destination ?? site.position;
      const defenders = site.owner
        ? w.armies.filter(
            (b) =>
              w.intelligence[a.factionId][b.id]?.current && isGuard(w, site, b),
          )
        : [];
      if (defenders.some((b) => canStrike(w, a, b))) {
        order.path = [];
        order.destination = { ...a.position };
      } else if (
        w.tick % 10 === 0 &&
        (defenders.length || !occupies(a, site))
      ) {
        const guard = defenders.sort(
          (b, c) =>
            distance(a.position, b.position) - distance(a.position, c.position),
        )[0];
        const occupied = !canStand(w, a, goal, new Set(), [], true);
        const retarget = guard
          ? distance(goal, guard.position) > attackRange(w, a)
          : distance(goal, site.position) > 0.01 &&
            canStand(w, a, site.position, new Set(), [], true);
        if (retarget || occupied || !order.path.length) {
          const free = siegePosition(
            w,
            a,
            site.position,
            destinationReservations(w, a),
            guard,
          );
          if (free && distance(free, a.position) > 0.01) {
            order.destination = { ...free };
            order.path = pathForArmy(w, a, a.position, free, true);
          }
        }
      }
    }
    if (
      march &&
      !order.garrisonId &&
      order.destination &&
      distance(order.target, order.destination) <= 4 &&
      distance(a.position, order.destination) < 4 &&
      w.tick % 10 === 0 &&
      !canStand(w, a, order.destination, new Set(), [], true)
    ) {
      const free = findFreePosition(
        w,
        a,
        order.target,
        [],
        new Set(),
        undefined,
        true,
      );
      if (free && distance(free, order.target) <= 4) {
        order.destination = free;
        order.path = pathForArmy(w, a, a.position, free, true);
      }
    }
    const targetArmy = order.targetArmyId && armiesById.get(order.targetArmyId);
    const preferred = targetArmy && canStrike(w, a, targetArmy);
    if (order.targetArmyId) {
      const contact = w.intelligence[a.factionId][order.targetArmyId];
      if (
        contact?.destroyed ||
        (!contact?.current &&
          !order.path.length &&
          !order.runupUntil &&
          !order.attackVia)
      ) {
        a.orders.shift();
        a.status = "idle";
        continue;
      }
      if (order.attackVia) refreshAttackRoute(w, a, order, queued);
      else if (
        contact?.current &&
        !order.runupUntil &&
        (queued ||
          distance(contact.position, order.target) > 0.5 ||
          (!preferred &&
            (!order.path.length ||
              (w.tick % 30 === 0 &&
                !!order.destination &&
                (distance(order.destination, contact.position) >
                  attackRange(w, a) ||
                  !canStand(w, a, order.destination, new Set(), [], true)))) &&
            a.ambush?.phase !== "attacking" &&
            w.tick % 10 === 0))
      ) {
        // Visible melee contacts can move between reports. On the last step
        // close on their current position, never on a hidden army's location.
        const close =
          targetArmy &&
          !preferred &&
          !isConcealed(targetArmy) &&
          distance(a.position, targetArmy.position) < 4;
        order.target = { ...(close ? targetArmy.position : contact.position) };
        const approach =
          a.ambush?.phase === "attacking"
            ? flankApproach(w, a, contact)
            : engagementPath(w, a, order.target, attackRange(w, a));
        if (approach) {
          order.destination = approach.destination;
          order.path = approach.path;
        }
      }
    }
    const canFight =
      preferred ||
      (a.status === "fighting" &&
        w.armies.some(
          (b) => canStrike(w, a, b) && distance(a.position, b.position) <= 2.3,
        ));
    if (
      order.targetArmyId &&
      preferred &&
      !["defend", "rest", "retreat"].includes(order.kind)
    ) {
      const c = w.intelligence[a.factionId][order.targetArmyId];
      if (c?.current)
        a.facing = Math.atan2(
          c.position.y - a.position.y,
          c.position.x - a.position.x,
        );
    }
    const movingOnCommand =
      !!site ||
      order.kind === "move" ||
      order.kind === "forcedMarch" ||
      order.kind === "retreat" ||
      (order.kind === "attack" &&
        order.targetArmyId !== undefined &&
        !preferred);
    if (a.status === "fighting" && (!canFight || movingOnCommand))
      a.status = "marching";
    if (a.status !== "fighting" && a.status !== "routed")
      a.status =
        order.kind === "rest"
          ? "resting"
          : order.kind === "defend"
            ? "defending"
            : order.kind === "retreat"
              ? "retreating"
              : "marching";
    const stride = () =>
      (units[a.cohorts[0].troopType].mobility / 900) *
      terrainSpeed[terrainAt(w.map, a.position)] *
      (activeSkill(w, a)?.speed ?? 1) *
      (0.5 + a.stamina * 0.005);
    if (
      preferred &&
      targetArmy &&
      isRangedInfantry(a) &&
      order.kind === "attack" &&
      !a.ambush &&
      a.stamina > 0 &&
      w.intelligence[a.factionId][targetArmy.id]?.current
    ) {
      // Drop the old approach line when in range, including after a volley.
      order.path = [];
      const next = rangedStep(w, a, targetArmy.position, stride());
      if (next) {
        a.position = next;
        moved.add(a.id);
        a.stamina = clamp(a.stamina - 0.002);
      }
      order.destination = { ...a.position };
    } else if (
      a.stamina > 0 &&
      order.path.length &&
      (a.status !== "fighting" || movingOnCommand) &&
      !preferred &&
      !chargingUp
    ) {
      const before = { ...a.position },
        previousFacing = a.facing;
      let remaining =
        stride() *
        (order.kind === "forcedMarch" ? 1.6 : 1) *
        (a.status === "retreating" ? 0.7 : 1);
      if (a.charge?.phase === "charging")
        remaining *= balance.charge.speedMultiplier;
      const reroute = () => {
        if (w.tick % 20 !== 0) return;
        if (order.attackVia) refreshAttackRoute(w, a, order, true);
        else
          order.path = pathForArmy(
            w,
            a,
            a.position,
            order.destination ?? order.target,
            march || !!site,
          );
      };
      while (remaining > 0 && order.path.length) {
        const p = order.path[0],
          d = distance(a.position, p);
        if (d < 1e-7) {
          finishPathPoint(order);
          continue;
        }
        const length = Math.min(d, remaining),
          desired = {
            x: a.position.x + ((p.x - a.position.x) / d) * length,
            y: a.position.y + ((p.y - a.position.y) / d) * length,
          };
        const next = attemptStep(w, a, desired, length);
        if (!next) {
          reroute();
          break;
        }
        const direct = distance(next, desired) < 1e-7;
        a.facing = Math.atan2(next.y - a.position.y, next.x - a.position.x);
        a.position = next;
        remaining -= length;
        if (direct && d <= length + 1e-7) finishPathPoint(order);
        if (!direct) {
          reroute();
          remaining = 0;
        }
      }
      const traveled = distance(before, a.position);
      if (traveled > 1e-8) {
        moved.add(a.id);
        if (order.kind === "forcedMarch") {
          forced.add(a.id);
          a.stamina = clamp(a.stamina - 0.06);
          a.organization = clamp(a.organization - 0.025);
        } else a.stamina = clamp(a.stamina - 0.002);
        if (order.kind === "retreat")
          a.morale = Math.max(0, a.morale - traveled * 0.4);
        else if (
          targetArmy &&
          (order.kind === "attack" || order.kind === "charge") &&
          w.intelligence[a.factionId][targetArmy.id]?.current &&
          (targetArmy.status === "retreating" ||
            targetArmy.status === "routed" ||
            targetArmy.orders[0]?.kind === "retreat") &&
          !isConcealed(targetArmy) &&
          strength(targetArmy)
        ) {
          const gain =
            distance(before, targetArmy.position) -
            distance(a.position, targetArmy.position);
          if (gain > 0) a.morale = Math.min(MAX_MORALE, a.morale + gain * 0.8);
        }
      }
      if (a.charge?.phase === "charging") {
        if (Math.cos(a.facing - previousFacing) < 0.5) a.charge.runup = 0;
        a.charge.runup += distance(before, a.position);
      }
    }
    if (
      !order.path.length &&
      !order.targetArmyId &&
      !site &&
      ["move", "forcedMarch", "attack", "retreat"].includes(order.kind)
    ) {
      if (order.garrisonId && a.orders.length === 1) {
        const home = w.map.facilities.find((f) => f.id === order.garrisonId)!;
        if (!isGuard(w, home, a) && home.type === "pass") {
          order.path = pathForArmy(w, a, a.position, home.position, true);
          continue;
        }
        order.kind = "defend";
        order.target = order.destination = { ...a.position };
        order.issuedAt = w.tick;
        if (!isGuard(w, home, a)) delete order.garrisonId;
        delete a.marchUntil;
        a.status = "defending";
        continue;
      }
      a.orders.shift();
      const next = a.orders[0];
      a.status = next
        ? next.kind === "rest"
          ? "resting"
          : next.kind === "defend"
            ? "defending"
            : next.kind === "retreat"
              ? "retreating"
              : "marching"
        : "idle";
      if (next && !["move", "forcedMarch"].includes(next.kind))
        delete a.marchUntil;
    }
  }
  const protectedSites = guardedSites(w);
  const engaged = resolveCombat(w);
  updateControl(w, protectedSites);
  updateLogistics(w, moved, engaged, forced);
  if (w.duel || w.tick % 10 === 0) updateIntelligence(w);
  if (!w.duel) {
    if (
      w.tick %
        (w.difficulty === "easy" ? 240 : w.difficulty === "hard" ? 60 : 120) ===
      0
    )
      updateAI(w);
    else if (w.economy && w.tick % 30 === 0) updateAI(w, "shuo", true);
  }
  if (w.tick % 60 === 0) recordReview(w, "整点战况", "sample");
  checkOutcome(w);
  if (w.tick % FRAME_INTERVAL === 0 && !w.result) {
    for (const side of w.duel
      ? (["sheng", "shuo"] as const)
      : (["sheng"] as const)) {
      const clip = captureFrame(w, undefined, side);
      const points = w.duel ? w.duelReviews?.[side] : w.review;
      if (clip && points?.at(-1)?.tick !== w.tick)
        recordReview(w, clip.title + " · " + clip.detail, "event", side);
    }
  }
  w.events = w.events.slice(-100);
}
export function advance(
  w: World,
  realSeconds: number,
  speed: number,
  paused: boolean,
) {
  if (paused || w.phase !== "battle" || w.result) return;
  w.accumulator += Math.max(0, realSeconds) * speed;
  while (w.accumulator >= 0.1 - 1e-9) {
    w.accumulator = Math.max(0, w.accumulator - 0.1);
    step(w);
  }
  w.accumulator = Math.round(w.accumulator * 1e9) / 1e9;
}
