import type { Army, World } from "../core/types";
import { strength, average, clamp } from "../core/world";
import { distance, terrainAt } from "./map";
import units from "../../data/units.json";
import balance from "../../data/balance.json";
import { directionalModifier, terrainDefense } from "./territory";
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
export function resolveCombat(w: World) {
  const live = w.armies
      .filter((a) => strength(a) > 0)
      .sort((a, b) => a.id.localeCompare(b.id)),
    damage = new Map<string, number>(),
    engaged = new Set<string>();
  for (const a of live) {
    if (a.status === "routed") continue;
    const targets = live.filter(
      (b) =>
        b.factionId !== a.factionId &&
        distance(a.position, b.position) <=
          units[a.cohorts[0].troopType].range &&
        (units[a.cohorts[0].troopType].range > 3 ||
          terrainAt(w.map, {
            x: (a.position.x + b.position.x) / 2,
            y: (a.position.y + b.position.y) / 2,
          }) !== "river"),
    );
    for (const b of targets) {
      engaged.add(a.id);
      engaged.add(b.id);
      const defense =
        (b.status === "defending" || b.orders[0]?.kind === "defend" ? 1.3 : 1) *
        terrainDefense(w, b);
      const type = units[b.cohorts[0].troopType];
      const loss =
        ((battlePower(a) * balance.combat.casualtyRate) /
          Math.max(1, targets.length) /
          defense) *
        (100 / (50 + type.defense)) *
        directionalModifier(a, b);
      damage.set(b.id, (damage.get(b.id) ?? 0) + loss);
    }
  }
  for (const a of live) {
    const hits = damage.get(a.id) ?? 0;
    if (engaged.has(a.id)) {
      a.lossCarry += hits;
      const loss = Math.floor(a.lossCarry);
      a.lossCarry -= loss;
      inflictLosses(a, loss);
      a.morale = clamp(a.morale - hits * balance.combat.moraleLoss);
      a.organization = clamp(
        a.organization - hits * balance.combat.organizationLoss,
      );
      a.stamina = clamp(a.stamina - 0.015);
      for (const c of a.cohorts) c.engagement += 1;
      if (
        a.morale < balance.combat.routMorale ||
        a.organization < balance.combat.routOrganization ||
        strength(a) < a.initialStrength * 0.12
      ) {
        a.status = "routed";
        a.orders = [];
      } else if (a.status !== "retreating") a.status = "fighting";
    } else if (a.status === "fighting")
      a.status = a.orders.length ? "marching" : "idle";
  }
}
