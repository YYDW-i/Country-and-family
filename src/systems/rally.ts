import type { Army, World } from "../core/types";
import { strength } from "../core/world";
import { distance, findPath } from "./map";
import balance from "../../data/balance.json";
import { isConcealed } from "./ambush";
import { baseSite } from "./structures";
import { updateIntelligence } from "./intelligence";

export const armyInitialStrength = (a: Army) =>
  a.formationStrength ?? a.initialStrength;
export const routStrengthLine = (a: Army) =>
  armyInitialStrength(a) * balance.combat.routStrengthRatio;
export const returneeCount = (a: Army) =>
  a.cohorts.reduce((n, c) => n + (c.returnees ?? 0), 0);
// Escaped troops awaiting regrouping are alive, but not on the field.
export const armyLosses = (
  a: Army,
  field = strength(a),
  reserve = returneeCount(a),
) => Math.max(0, a.initialStrength - field - reserve);

// Combat removes casualties first. Only a morale/organization collapse
// dissolves the remaining formation. Nobody left on the field enters the pool.
function disperse(w: World, a: Army) {
  const e = w.economy!;
  const home = baseSite(w, a.factionId)?.owner === a.factionId;
  const survivors = strength(a);
  let odd = 0;
  for (const c of a.cohorts) {
    const half = Math.floor((c.count + odd) / 2);
    odd = (c.count + odd) % 2;
    c.battleStartCount ??= c.count;
    if (home && half) c.returnees = half;
    c.count = 0;
  }
  a.orders = [];
  a.autoResting = a.guardResting = false;
  delete a.ambush;
  delete a.combat;
  delete a.charge;
  delete a.skill;
  delete a.marchUntil;
  delete a.encircled;
  delete a.supplyPaused;
  delete a.rallyBlockedSupportIds;
  delete e.routes[a.id];
  e.convoys = e.convoys.filter((c) => c.armyId !== a.id);
  w.events.push({
    tick: w.tick,
    factionId: a.factionId,
    text:
      a.name +
      "崩溃，余部" +
      survivors +
      "人离散。" +
      (home
        ? returneeCount(a) + "人逃回大本营，可花军费收拢。"
        : "大本营已失守，无人归营。"),
  });
}
function shortConnection(w: World, from: Army, to: Army) {
  const path = findPath(w.map, from.position, to.position);
  if (!path.length) return false;
  let length = 0,
    last = from.position;
  for (const p of path) {
    length += distance(last, p);
    last = p;
  }
  return length <= balance.rally.maxPathLength + 1e-7;
}
function restore(w: World, a: Army, supporter?: Army) {
  a.status = "idle";
  a.orders = [];
  delete a.combat;
  if (a.charge) {
    a.charge.phase = "cooldown";
    a.charge.impactUntil = 0;
  }
  if (supporter) {
    a.organization = balance.rally.organization;
    a.morale = balance.rally.morale;
  }
  w.events.push({
    tick: w.tick,
    factionId: a.factionId,
    text: supporter
      ? `${supporter.name}支援${a.name}，重新集结：组织50、士气100，可再次作战。`
      : `${a.name}重新集结，已恢复指挥。`,
  });
}
export function updateRally(w: World) {
  if (w.phase !== "battle" || w.result) return;
  if (w.economy?.recruitment === "routed") {
    let changed = false;
    for (const a of w.armies) {
      if (a.status !== "routed" || !a.food || !strength(a)) continue;
      if (
        a.morale < balance.combat.routMorale ||
        a.organization < balance.combat.routOrganization
      ) {
        disperse(w, a);
        changed = true;
      }
    }
    if (changed) updateIntelligence(w);
  }
  // Snapshot excludes initially routed armies; a newly restored army cannot chain-rally this tick.
  const available = w.armies.filter(
    (a) =>
      strength(a) > 0 &&
      a.status !== "routed" &&
      !isConcealed(a) &&
      (!w.economy || a.food > 0),
  );
  for (const a of [...w.armies].sort((a, b) => a.id.localeCompare(b.id))) {
    if (!strength(a) || (w.economy && a.food === 0)) continue;
    if (strength(a) >= routStrengthLine(a)) a.strengthRoutTriggered = false;
    if (a.status !== "routed" && !a.rallyBlockedSupportIds?.length) continue;
    const near = available.filter(
      (b) =>
        b.id !== a.id &&
        b.factionId === a.factionId &&
        distance(a.position, b.position) <= balance.rally.supportRadius + 1e-7,
    );
    const connected = near.filter((b) => shortConnection(w, a, b));
    if (a.rallyBlockedSupportIds)
      a.rallyBlockedSupportIds = a.rallyBlockedSupportIds.filter((id) =>
        connected.some((b) => b.id === id),
      );
    if (a.status !== "routed") continue;
    const supporters = connected.filter(
      (b) => !a.rallyBlockedSupportIds?.includes(b.id),
    );
    if (supporters.length) {
      // Block the whole present group, so two adjacent allies cannot alternate free morale refreshes.
      a.rallyBlockedSupportIds = [
        ...new Set([
          ...(a.rallyBlockedSupportIds ?? []),
          ...connected.map((b) => b.id),
        ]),
      ];
      if (strength(a) < routStrengthLine(a)) a.strengthRoutTriggered = true;
      restore(
        w,
        a,
        supporters.sort(
          (b, c) =>
            distance(a.position, b.position) -
              distance(a.position, c.position) || b.id.localeCompare(c.id),
        )[0],
      );
    } else if (
      a.morale > balance.rally.naturalMorale &&
      a.organization > balance.rally.naturalOrganization
    ) {
      if (strength(a) < routStrengthLine(a)) a.strengthRoutTriggered = true;
      restore(w, a);
    }
  }
}
