import type { World } from "../core/types";
import { strength } from "../core/world";
import { issueOrder } from "../core/commands";
import balance from "../../data/balance.json";
import { distance } from "./map";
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
    if (
      order?.targetArmyId &&
      (order.source !== "auto" ||
        w.intelligence[a.factionId][order.targetArmyId]?.current)
    )
      continue;
    const candidates = Object.values(w.intelligence[a.factionId])
      .filter(
        (c) =>
          c.current &&
          !c.destroyed &&
          c.kind !== "facility" &&
          c.factionId !== a.factionId &&
          distance(a.position, c.position) <= balance.vision.radius,
      )
      .sort(
        (x, y) =>
          distance(x.position, a.position) - distance(y.position, a.position) ||
          x.id.localeCompare(y.id),
      );
    if (order?.targetArmyId) {
      if (!candidates.length && a.orders.length === 1) continue;
      a.orders.shift();
      a.status = "idle";
      order = a.orders[0];
      if (
        order &&
        (order.targetArmyId || order.targetSiteId || order.kind !== "attack")
      )
        continue;
    }
    const target = candidates[0];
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
