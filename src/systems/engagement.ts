import type { Army, Faction, World } from "../core/types";
import { strength } from "../core/world";
import { issueOrder } from "../core/commands";
import balance from "../../data/balance.json";
import { distance } from "./map";
import { updateIntelligence } from "./intelligence";
import { attackRange, isRangedInfantry } from "./tactics";

function closestEnemy(w: World, a: Army, radius = balance.vision.radius) {
  return Object.values(w.intelligence[a.factionId])
    .filter(
      (c) =>
        c.current &&
        !c.destroyed &&
        c.kind !== "facility" &&
        c.factionId !== a.factionId &&
        distance(a.position, c.position) <= radius,
    )
    .sort(
      (x, y) =>
        distance(x.position, a.position) - distance(y.position, a.position) ||
        x.id.localeCompare(y.id),
    )[0];
}

export const marching = (a: Army, tick: number) =>
  (a.marchUntil ?? -1) >= tick ||
  a.orders[0]?.kind === "move" ||
  a.orders[0]?.kind === "forcedMarch";

// Only an explicit player action may break the ceasefire before it expires.
export function breakMarch(
  w: World,
  faction: Faction,
  ids: string[],
  intent: "attack" | "skill",
) {
  if (w.phase !== "battle" || w.result)
    return { ok: false, message: "开战后才能进攻" };
  const troops = w.armies.filter(
    (a) =>
      ids.includes(a.id) &&
      a.factionId === faction &&
      strength(a) &&
      a.status !== "routed" &&
      marching(a, w.tick),
  );
  if (!troops.length) return { ok: false, message: "请点击敌军指定目标" };
  updateIntelligence(w);
  let engaged = 0;
  for (const a of troops) {
    const enemy = closestEnemy(
      w,
      a,
      intent === "skill" ? attackRange(w, a) : undefined,
    );
    if (!enemy && intent === "skill") continue;
    if (
      enemy &&
      issueOrder(w, faction, [a.id], "attack", enemy.position, false, enemy.id)
        .ok
    ) {
      engaged++;
    } else {
      a.orders = [];
      delete a.marchUntil;
      a.status = "idle";
    }
  }
  return {
    ok: true,
    message: engaged
      ? "已就近进攻，点击敌军可改换目标"
      : "行军已停止，待敌接近或点选目标",
  };
}

export function autoEngage(w: World) {
  for (const a of [...w.armies].sort((a, b) => a.id.localeCompare(b.id))) {
    if (!strength(a) || a.status === "routed" || a.orders[0]?.kind === "ambush")
      continue;
    if ((a.marchUntil ?? -1) >= w.tick || a.orders[0]?.targetSiteId) continue;
    let order = a.orders[0];
    if (
      order?.targetArmyId &&
      w.intelligence[a.factionId][order.targetArmyId]?.destroyed
    ) {
      a.orders.shift();
      a.status = "idle";
      order = a.orders[0];
    }
    // A move is an instruction to reach a position, not permission to chase.
    // Missing source in older saves is also a player's explicit command.
    if (order && (order.kind !== "attack" || order.targetSiteId)) continue;
    const locked = order?.targetArmyId
      ? w.intelligence[a.factionId][order.targetArmyId]
      : undefined;
    if (order?.targetArmyId && order.source !== "auto") continue;
    if (
      locked?.current &&
      (!isRangedInfantry(a) ||
        distance(a.position, locked.position) <= attackRange(w, a))
    )
      continue;
    const target = closestEnemy(
      w,
      a,
      locked?.current ? attackRange(w, a) : undefined,
    );
    if (locked?.current && !target) continue;
    if (order?.targetArmyId) {
      if (!target && a.orders.length === 1) continue;
      a.orders.shift();
      a.status = "idle";
      order = a.orders[0];
      if (
        order &&
        (order.targetArmyId || order.targetSiteId || order.kind !== "attack")
      )
        continue;
    }
    if (!target) continue;
    const previous = a.orders;
    const result = issueOrder(
      w,
      a.factionId,
      [a.id],
      "attack",
      target.position,
      false,
      target.id,
      false,
    );
    if (result.ok) {
      a.orders[0].source = "auto";
      // Area attacks may pause to fight; resume their route and preserve every
      // subsequent command once that automatic target is gone.
      a.orders.push(
        ...previous.map((o) => ({ ...o, state: "queued" as const })),
      );
    }
  }
}
