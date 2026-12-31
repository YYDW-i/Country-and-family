import type { Army, Faction, Observation, World } from "../core/types";
import { strength } from "../core/world";
import { distance, terrainAt } from "./map";
import balance from "../../data/balance.json";
import { isConcealed } from "./ambush";

// Army.combat retains the last strike even after the armies disengage.
export function recentCombat(combat: Army["combat"], tick: number) {
  return combat && combat.tick <= tick && tick - combat.tick <= 30
    ? combat
    : undefined;
}

export function updateIntelligence(w: World) {
  for (const faction of ["sheng", "shuo"] as const) {
    const contacts = w.intelligence[faction];
    for (const c of Object.values(contacts)) c.current = false;
    const friends = w.armies.filter(
      (a) => a.factionId === faction && strength(a) > 0,
    );
    for (const enemy of w.armies.filter(
      (a) => a.factionId !== faction && strength(a) === 0,
    )) {
      const c = contacts[enemy.id];
      if (
        c &&
        friends.some(
          (a) => distance(a.position, enemy.position) <= balance.vision.radius,
        )
      ) {
        c.current = false;
        c.destroyed = true;
        c.count = 0;
        c.seenAt = w.tick;
      }
    }
    for (const enemy of w.armies.filter(
      (a) => a.factionId !== faction && strength(a) > 0,
    )) {
      if (isConcealed(enemy)) continue;
      const d = Math.min(
        ...friends.map(
          (a) =>
            distance(a.position, enemy.position) /
            (terrainAt(w.map, enemy.position) === "forest" ? 0.75 : 1),
        ),
      );
      if (d > balance.vision.radius) continue;
      const level =
        d <= balance.vision.detailRadius
          ? "detailed"
          : d <= balance.vision.basicRadius
            ? "basic"
            : "vague";
      const observedCount =
        level === "detailed"
          ? strength(enemy)
          : level === "basic"
            ? Math.max(500, Math.round(strength(enemy) / 500) * 500)
            : null;
      const combat = level === "detailed" && recentCombat(enemy.combat, w.tick);
      contacts[enemy.id] = {
        status: level === "detailed" ? enemy.status : undefined,
        food: w.economy && level === "detailed" ? enemy.food : undefined,
        morale: level === "detailed" ? enemy.morale : undefined,
        organization: level === "detailed" ? enemy.organization : undefined,
        combat: combat ? { ...combat } : undefined,
        maxCount: Math.max(
          contacts[enemy.id]?.maxCount ?? 0,
          observedCount ?? 0,
        ),
        intent: level === "detailed" ? enemy.orders[0]?.kind : undefined,
        postedAt:
          level === "detailed" &&
          enemy.orders[0]?.kind === "defend" &&
          enemy.orders[0].garrisonId
            ? enemy.orders[0].issuedAt
            : undefined,
        formation:
          level === "detailed" ? enemy.orders[0]?.kind === "defend" : undefined,
        chargeProgress:
          level === "detailed" ? enemy.charge?.progress : undefined,
        id: enemy.id,
        name: level === "vague" ? "不明军团" : enemy.name,
        position: { ...enemy.position },
        facing: enemy.facing,
        count: observedCount,
        type: level === "vague" ? null : enemy.cohorts[0].troopType,
        seenAt: w.tick,
        level,
        current: true,
        factionId: enemy.factionId,
      };
    }
    for (const f of w.map.facilities) {
      const key = `facility-${f.id}`,
        known = contacts[key];
      if (
        f.owner === faction ||
        known?.owner === faction ||
        friends.some(
          (a) => distance(a.position, f.position) <= balance.vision.radius,
        )
      ) {
        contacts[key] = {
          id: key,
          name: f.name,
          position: { ...f.position },
          facing: 0,
          count: null,
          type: null,
          seenAt: w.tick,
          level: "detailed",
          current: true,
          factionId: f.owner ?? faction,
          kind: "facility",
          owner: f.owner,
        };
      }
    }
  }
}
export function observe(
  w: World,
  faction: Faction,
  includeTerrain = true,
): Observation {
  // Terrain consists solely of strings. Copy its flat array separately from
  // the mutable orders, contacts and facility data.
  const snapshot: Observation = structuredClone({
    ...(w.identity && { identity: w.identity }),
    tick: w.tick,
    scenarioId: w.scenarioId,
    map: {
      ...w.map,
      cells: [],
      facilities: w.map.facilities.map((f) => ({
        ...f,
        owner:
          w.intelligence[faction][`facility-${f.id}`]?.owner ??
          (w.intelligence[faction][`facility-${f.id}`]?.kind === "facility"
            ? null
            : f.id === "west"
              ? "sheng"
              : f.id === "city"
                ? "shuo"
                : w.scenarioId === "cangling" && f.id === "pass"
                  ? "sheng"
                  : (f.origin ?? null)),
        besieged: f.owner === faction ? f.besieged : undefined,
        incomeShare: f.owner === faction ? f.incomeShare : undefined,
        hp: w.intelligence[faction]["facility-" + f.id]?.current
          ? f.hp
          : undefined,
        capture: w.intelligence[faction][`facility-${f.id}`]?.current
          ? f.capture
          : 0,
        food: f.owner === faction ? f.food : 0,
      })),
    },
    armies: w.armies.filter((a) => a.factionId === faction),
    contacts: Object.values(w.intelligence[faction]).filter(
      (c) => c.kind !== "facility" && !c.destroyed,
    ),
    events: w.events.filter((e) => !e.factionId || e.factionId === faction),
    resources: w.resources[faction],
    phase: w.phase,
    result: w.result,
    difficulty: w.difficulty,
  });
  if (includeTerrain) snapshot.map.cells = w.map.cells.slice();
  return snapshot;
}
