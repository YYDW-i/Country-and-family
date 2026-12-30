import { surrounded } from "./pressure";
import { siteDefense, isGuard } from "./structures";
import { updateIntelligence } from "./intelligence";
import { MAX_MORALE } from "./rations";
import type { Army, World } from "../core/types";
import { strength, average, clamp } from "../core/world";
import { distance, terrainAt } from "./map";
import units from "../../data/units.json";
import balance from "../../data/balance.json";
import { directionalModifier, terrainDefense } from "./territory";
import {
  attackRange,
  activeSkill,
  defenseFormation,
  activateImpact,
  chargeMultiplier,
} from "./tactics";
import { routStrengthLine } from "./rally";
import { isConcealed, ambushBonus, cancelAmbush } from "./ambush";
import { fortDefense } from "./economy";
export function inflictLosses(a: Army, amount: number) {
  const n = strength(a),
    loss = Math.min(n, Math.max(0, Math.floor(amount)));
  if (!n || !loss) return;
  const shares = a.cohorts.map((c, i) => ({
    i,
    loss: Math.floor((loss * c.count) / n),
    remainder: ((loss * c.count) / n) % 1,
  }));
  let left = loss - shares.reduce((s, c) => s + c.loss, 0);
  for (const c of [...shares].sort(
    (a, b) => b.remainder - a.remainder || a.i - b.i,
  )) {
    if (left > 0 && a.cohorts[c.i].count > c.loss) {
      c.loss++;
      left--;
    }
  }
  for (const c of shares) a.cohorts[c.i].count -= c.loss;
  if (!strength(a)) {
    cancelAmbush(a);
    a.status = "idle";
    a.autoResting = false;
    a.guardResting = false;
    delete a.encircled;
    a.orders = [];
    delete a.charge;
    delete a.combat;
  }
}
export function battlePower(a: Army, capacity = 100) {
  const n = strength(a);
  if (!n) return 0;
  const ability =
    a.cohorts.reduce((s, c) => s + c.count * units[c.troopType].attack, 0) / n;
  return (
    ((Math.min(n, balance.combat.capacity) * ability) / 100) *
    (0.55 + average(a, "training") * 0.006) *
    (0.75 + average(a, "experience") * 0.005) *
    (1 + (a.morale - 100) * 0.0085) *
    (0.3 + a.organization * 0.007) *
    (0.5 + a.stamina * 0.005) *
    (0.5 + (a.food / capacity) * 0.5) *
    (0.7 + average(a, "equipment") * 0.003)
  );
}
function readyToFight(w: World, a: Army) {
  return (
    (a.marchUntil ?? -1) < w.tick &&
    !a.orders[0]?.runupUntil &&
    !a.orders[0]?.attackVia &&
    !isConcealed(a) &&
    (!w.economy || a.food > 0) &&
    a.status !== "routed" &&
    a.orders[0]?.kind !== "ambush" &&
    strength(a) > 0
  );
}
export function canStrike(w: World, a: Army, b: Army) {
  const range = attackRange(w, a);
  return (
    a.factionId !== b.factionId &&
    Math.abs(a.position.x - b.position.x) <= range &&
    Math.abs(a.position.y - b.position.y) <= range &&
    readyToFight(w, a) &&
    !isConcealed(b) &&
    strength(b) > 0 &&
    distance(a.position, b.position) <= range &&
    (range > 3 ||
      terrainAt(w.map, {
        x: (a.position.x + b.position.x) / 2,
        y: (a.position.y + b.position.y) / 2,
      }) !== "river")
  );
}
export function resolveCombat(w: World) {
  const live = w.armies
    .filter((a) => strength(a) > 0)
    .sort((a, b) => a.id.localeCompare(b.id));
  const pressure = new Map<string, number>();
  function pressureFactor(b: Army) {
    if (!pressure.has(b.id)) {
      b.encircled = surrounded(w, b);
      pressure.set(b.id, b.encircled ? balance.combat.pincerDefense : 1);
    }
    return pressure.get(b.id)!;
  }
  const damage = new Map<string, number>(),
    attackers = new Set<string>(),
    feedback = new Map<string, NonNullable<Army["combat"]>>();
  const defense = (target: Army) =>
    Math.max(defenseFormation(target), activeSkill(w, target)?.defense ?? 1) *
    terrainDefense(w, target) *
    fortDefense(w, target) *
    siteDefense(w, target) *
    pressureFactor(target);
  const armor = (target: Army) =>
    100 / (50 + units[target.cohorts[0].troopType].defense);
  // Collect only this tick's actual attackers, including area hits. Live is
  // sorted by ID, so equally distant attackers have a stable tie break.
  const threats = new Map<Army, Army>();
  function hit(a: Army, b: Army, loss: number) {
    damage.set(b.id, (damage.get(b.id) ?? 0) + loss);
    if (loss <= 0 || b.orders[0]?.kind !== "defend") return;
    const other = threats.get(b);
    if (
      !other ||
      distance(a.position, b.position) < distance(other.position, b.position)
    )
      threats.set(b, a);
  }
  for (const a of live) {
    if (a.status === "routed") continue;
    // live is already in ID order, so equal distances keep the same tie break.
    const targetSite = a.orders[0]?.targetSiteId;
    const site = targetSite
      ? w.map.facilities.find((f) => f.id === targetSite)
      : undefined;
    let foundGuard = false;
    let b: Army | undefined,
      nearest = Infinity;
    for (const other of live) {
      if (!canStrike(w, a, other)) continue;
      if (other.id === a.orders[0]?.targetArmyId) {
        b = other;
        break;
      }
      const guard = !!site && isGuard(w, site, other);
      if (foundGuard && !guard) continue;
      const d = distance(a.position, other.position);
      if ((guard && !foundGuard) || d < nearest) {
        foundGuard = guard;
        b = other;
        nearest = d;
      }
    }
    if (!b) continue;
    attackers.add(a.id);
    activateImpact(w, a);
    const surprise = ambushBonus(w, a, b),
      directionMultiplier = Math.max(
        directionalModifier(a, b),
        surprise > 1 ? balance.combat.flankBonus : 1,
      ),
      special = activeSkill(w, a),
      defenseMultiplier = defense(b),
      charge = chargeMultiplier(w, a);
    const power =
      battlePower(a, w.economy?.rations.capacity) *
      balance.combat.casualtyRate *
      (special?.attack ?? 1);
    let loss =
      (power / defenseMultiplier) *
      armor(b) *
      directionMultiplier *
      charge *
      surprise;
    hit(a, b, loss);
    if (special?.extra) {
      const targets = live
        .filter(
          (t) =>
            t !== b &&
            canStrike(w, a, t) &&
            distance(t.position, b!.position) <= 5,
        )
        .sort(
          (x, y) =>
            distance(x.position, b!.position) -
            distance(y.position, b!.position),
        )
        .slice(0, special.extra);
      for (const t of targets) {
        const splash = (power * 0.45 * armor(t)) / defense(t);
        hit(a, t, splash);
        loss += splash;
      }
    }
    feedback.set(a.id, {
      tick: w.tick,
      targetArmyId: b.id,
      targetName: b.name,
      outgoing: loss,
      incoming: 0,
      direction:
        directionMultiplier > 1.2
          ? "rear"
          : directionMultiplier > 1
            ? "flank"
            : "front",
      directionMultiplier,
      chargeMultiplier: charge,
      ambushMultiplier: surprise,
      ...(special
        ? { skillName: special.name, skillMultiplier: special.attack }
        : {}),
      defenseMultiplier,
    });
  }
  // A defending army without a normal strike can return fire once. This
  // neither extends target acquisition nor triggers skills or further reactions.
  for (const [a, b] of threats) {
    if (attackers.has(a.id) || !readyToFight(w, a)) continue;
    const defenseMultiplier = defense(b);
    const loss =
      (battlePower(a, w.economy?.rations.capacity) *
        balance.combat.casualtyRate *
        balance.combat.returnFire *
        armor(b)) /
      defenseMultiplier;
    damage.set(b.id, (damage.get(b.id) ?? 0) + loss);
    attackers.add(a.id);
    feedback.set(a.id, {
      tick: w.tick,
      targetArmyId: b.id,
      targetName: b.name,
      outgoing: loss,
      incoming: 0,
      direction: "front",
      directionMultiplier: 1,
      chargeMultiplier: 1,
      ambushMultiplier: 1,
      defenseMultiplier,
    });
  }
  const engaged = new Set(attackers);
  const defeated = new Set<string>();
  for (const a of live) {
    const hits = damage.get(a.id) ?? 0;
    if (attackers.has(a.id) || hits > 0) {
      if (hits > 0 && a.ambush?.phase === "preparing") {
        cancelAmbush(a);
        a.orders = [];
        a.status = "idle";
        w.events.push({
          tick: w.tick,
          factionId: a.factionId,
          text: `${a.name}设伏遭攻击打断，恢复普通行动。`,
        });
      }
      a.lossCarry += hits;
      const loss = Math.floor(a.lossCarry);
      a.lossCarry -= loss;
      inflictLosses(a, loss);
      engaged.add(a.id);
      if (!strength(a)) {
        defeated.add(a.id);
        continue;
      }
      a.morale = clamp(
        a.morale - hits * balance.combat.moraleLoss,
        0,
        MAX_MORALE,
      );
      a.organization = clamp(
        a.organization - hits * balance.combat.organizationLoss,
      );
      a.stamina = clamp(a.stamina - 0.015);
      for (const c of a.cohorts) c.engagement++;
      const report = feedback.get(a.id);
      if (report) {
        report.incoming = hits;
        a.combat = report;
      }
      const lowStrength = strength(a) < routStrengthLine(a);
      if (!lowStrength) a.strengthRoutTriggered = false;
      if (
        a.morale < balance.combat.routMorale ||
        a.organization < balance.combat.routOrganization ||
        (lowStrength && !a.strengthRoutTriggered)
      ) {
        if (lowStrength) a.strengthRoutTriggered = true;
        a.status = "routed";
        cancelAmbush(a);
        a.orders = [];
      } else if (a.orders[0]?.kind === "defend") a.status = "defending";
      else if (a.status !== "retreating" && attackers.has(a.id))
        a.status = "fighting";
      else if (a.status === "fighting")
        a.status = a.orders.length ? "marching" : "idle";
    } else if (a.status === "fighting")
      a.status = a.orders.length ? "marching" : "idle";
  }
  // Resolve all hits first, so simultaneous losses are independent of ID order.
  if (defeated.size)
    for (const a of live) {
      const hit = feedback.get(a.id);
      if (
        hit &&
        defeated.has(hit.targetArmyId) &&
        strength(a) &&
        a.status !== "routed"
      ) {
        a.morale = Math.min(MAX_MORALE, a.morale + 12);
        w.events.push({
          tick: w.tick,
          factionId: a.factionId,
          text: a.name + "歼灭" + hit.targetName + "，士气振奋。",
        });
      }
    }
  if (defeated.size) updateIntelligence(w);
  return engaged;
}
