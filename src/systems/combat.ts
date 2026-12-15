import type { Army, World } from "../core/types";
import { strength, average, clamp } from "../core/world";
import { distance, terrainAt } from "./map";
import units from "../../data/units.json";
import balance from "../../data/balance.json";
import { directionalModifier, terrainDefense } from "./territory";
import { defenseFormation, activateImpact, chargeMultiplier } from "./tactics";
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
  if (!strength(a)) cancelAmbush(a);
}
export function battlePower(a: Army) {
  const n = strength(a);
  if (!n) return 0;
  const ability =
    a.cohorts.reduce((s, c) => s + c.count * units[c.troopType].attack, 0) / n;
  return (
    ((Math.min(n, balance.combat.capacity) * ability) / 100) *
    (0.55 + average(a, "training") * 0.006) *
    (0.75 + average(a, "experience") * 0.005) *
    (0.3 + a.morale * 0.007) *
    (0.3 + a.organization * 0.007) *
    (0.5 + a.stamina * 0.005) *
    (0.5 + a.food * 0.005) *
    (0.7 + average(a, "equipment") * 0.003)
  );
}
export function canStrike(w: World, a: Army, b: Army) {
  const range = units[a.cohorts[0].troopType].range;
  return (
    a.factionId !== b.factionId &&
    Math.abs(a.position.x - b.position.x) <= range &&
    Math.abs(a.position.y - b.position.y) <= range &&
    !isConcealed(a) &&
    (!w.economy || (a.food > 0 && a.status !== "routed")) &&
    !isConcealed(b) &&
    a.orders[0]?.kind !== "ambush" &&
    strength(a) > 0 &&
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
  const damage = new Map<string, number>(),
    attackers = new Set<string>(),
    feedback = new Map<string, NonNullable<Army["combat"]>>();
  for (const a of live) {
    if (a.status === "routed") continue;
    // live is already in ID order, so equal distances keep the same tie break.
    let b: Army | undefined,
      nearest = Infinity;
    for (const other of live) {
      if (!canStrike(w, a, other)) continue;
      if (other.id === a.orders[0]?.targetArmyId) {
        b = other;
        break;
      }
      const d = distance(a.position, other.position);
      if (d < nearest) {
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
      defenseMultiplier =
        defenseFormation(b) * terrainDefense(w, b) * fortDefense(w, b),
      charge = chargeMultiplier(w, a);
    const loss =
      ((battlePower(a) * balance.combat.casualtyRate) / defenseMultiplier) *
      (100 / (50 + units[b.cohorts[0].troopType].defense)) *
      directionMultiplier *
      charge *
      surprise;
    damage.set(b.id, (damage.get(b.id) ?? 0) + loss);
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
      defenseMultiplier,
    });
  }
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
      a.morale = clamp(a.morale - hits * balance.combat.moraleLoss);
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
      } else if (a.status !== "retreating" && attackers.has(a.id))
        a.status = "fighting";
      else if (a.status === "fighting")
        a.status = a.orders.length ? "marching" : "idle";
    } else if (a.status === "fighting")
      a.status = a.orders.length ? "marching" : "idle";
  }
}
