import { baseSite, HQ_HP } from "./structures";
import type { Army, Faction, OrderKind, Point, World } from "../core/types";
import { strength } from "../core/world";
import {
  issueOrder,
  issueSiteAttack,
  issueAttack,
  issueAmbushAttack,
} from "../core/commands";
import { distance } from "./map";
import { observe } from "./intelligence";
import { ambushTerrain, isConcealed } from "./ambush";
import { canStand, pathForArmy } from "./spacing";
import balance from "../../data/balance.json";
import {
  specialty,
  activateSkill,
  attackRange,
  isRangedInfantry,
} from "./tactics";
import { allScenarios as scenarios } from "../history/catalog";
import {
  marchEnemyObjective,
  nextMarchPatrolObjective,
} from "../history/enemyDeployment";
import {
  detachForManeuver,
  localWithdrawal,
  nearbyRefuge,
  recordDecision,
  selectVisibleTarget,
  stateFor,
  trainingObjective,
} from "./aiTactics";

export function random(w: World) {
  w.rng = (Math.imul(w.rng, 1664525) + 1013904223) >>> 0;
  return w.rng / 4294967296;
}
function order(
  w: World,
  a: Army,
  kind: OrderKind,
  target: Point,
  task: string,
  targetId?: string,
) {
  const current = a.orders[0];
  if (targetId && kind === "attack") {
    const skill = specialty(a);
    if (
      skill &&
      distance(a.position, target) <= (skill.range || attackRange(w, a) + 1) &&
      (a.skill?.readyAt ?? 0) <= w.tick
    )
      activateSkill(w, a.factionId, [a.id]);
  }
  if (
    current?.kind === kind &&
    current.targetArmyId === targetId &&
    (targetId || distance(current.target, target) < 3)
  )
    return true;
  const result = targetId
    ? issueAttack(w, a.factionId, [a.id], targetId)
    : issueOrder(w, a.factionId, [a.id], kind, target);
  if (result.ok) {
    if (targetId && isRangedInfantry(a)) a.orders[0].source = "auto";
    recordDecision(w, a, task);
  }
  return result.ok;
}
export function updateAI(
  w: World,
  faction: Faction = "shuo",
  emergencyOnly = false,
) {
  if (w.phase !== "battle" || w.result) return;
  const home = w.economy && baseSite(w, faction);
  const lost = home && home.owner !== faction;
  if (
    emergencyOnly &&
    (!home ||
      (!lost &&
        w.economy!.bases[faction].hp === HQ_HP &&
        !Object.values(w.intelligence[faction]).some(
          (c) =>
            c.current &&
            !c.destroyed &&
            c.kind !== "facility" &&
            distance(c.position, home.position) < 14,
        )))
  )
    return;
  const view = observe(w, faction),
    scenario = scenarios.find((s) => s.id === w.scenarioId),
    visible = view.contacts.filter(
      (c) =>
        c.current &&
        !c.destroyed &&
        c.kind !== "facility" &&
        c.factionId !== faction,
    ),
    ownIds = view.armies.map((a) => a.id);
  const raiders = home
    ? visible.filter((c) => distance(c.position, home.position) < 14)
    : [];
  const defenders = new Set<string>();
  if (home) {
    const ready = view.armies.filter(
      (a) => strength(a) && a.status !== "routed" && a.food > 0,
    );
    const score = (a: Army) =>
      distance(a.position, home.position) +
      (a.stamina < 10 ? 18 : 0) +
      (strength(a) < 300 ? 12 : 0);
    ready.sort((a, b) => score(a) - score(b) || strength(b) - strength(a));
    const attacked =
      w.economy!.bases[faction].hp < HQ_HP &&
      !ready.some((a) => distance(a.position, home.position) < 5);
    if (!lost && !attacked && !raiders.length) {
      // Keep a reserve without taking the first search column off its objective.
      const guardIds = new Set(
        view.armies
          .filter((a, i) => (a.ai ? a.ai.role === "guard" : i % 3 === 1))
          .map((a) => a.id),
      );
      ready.sort(
        (a, b) => Number(guardIds.has(b.id)) - Number(guardIds.has(a.id)),
      );
    }
    const count = lost
      ? Math.max(2, Math.ceil(ready.length * 0.6), raiders.length + 1)
      : attacked || raiders.length
        ? Math.max(2, raiders.length + 1)
        : !emergencyOnly &&
            w.training?.victory === "annihilate" &&
            ready.length >= 4
          ? 1
          : 0;
    for (const a of ready.slice(0, count)) defenders.add(a.id);
  }
  const capacity = w.economy?.rations.capacity ?? 100;
  // Planning uses this observation; actual friendly entities are resolved by own ID only.
  for (let i = 0; i < ownIds.length; i++) {
    const a = w.armies.find((b) => b.id === ownIds[i])!;
    if (!strength(a) || a.status === "routed" || a.orders[0]?.garrisonId)
      continue;
    if (home && defenders.has(a.id)) {
      const state = stateFor(a, i);
      const nearby = distance(a.position, home.position) < 4.8;
      const raider = selectVisibleTarget(
        a,
        raiders.filter((c) => distance(c.position, home.position) < 6),
      );
      const task = lost ? "收复大本营，恢复收入和粮道" : "回防大本营，保护粮道";
      const acted = lost
        ? a.orders[0]?.targetSiteId === home.id ||
          issueSiteAttack(w, faction, [a.id], home.id).ok
        : distance(a.position, home.position) < 14 && raider
          ? order(w, a, "attack", raider.position, task, raider.id)
          : nearby
            ? order(w, a, "defend", a.position, task)
            : order(w, a, "move", home.position, task);
      if (acted) {
        state.decisionAt = w.tick + 30;
        continue;
      }
    }
    if (emergencyOnly) continue;
    const state = stateFor(a, i),
      training = w.training && trainingObjective(w.training, view, a, i),
      historical = Boolean(w.longMarch && faction === "shuo"),
      historicalObjective = historical
        ? marchEnemyObjective(view, a, state)
        : undefined,
      target = selectVisibleTarget(
        a,
        historical && state.role !== "flank" && historicalObjective
          ? visible.filter(
              (c) =>
                (state.role !== "guard" &&
                  distance(a.position, c.position) <= 24) ||
                distance(historicalObjective.position, c.position) <= 28,
            )
          : visible,
      ),
      nearest = visible.reduce(
        (n, c) => Math.min(n, distance(a.position, c.position)),
        Infinity,
      ),
      objectiveId =
        faction === "shuo"
          ? scenario?.kind === "defend"
            ? scenario.target
            : "west"
          : scenario?.target,
      objective =
        historicalObjective?.position ??
        training?.position ??
        view.map.facilities.find((f) => f.id === objectiveId)?.position ??
        view.map.facilities.find((f) => f.owner !== faction)?.position ??
        a.position;
    const weak =
      a.organization < 35 ||
      a.morale < 30 ||
      a.food < capacity * 0.2 ||
      a.stamina < 35;
    if (weak) state.recovering = true;
    if (state.recovering) {
      if (
        a.organization >= 65 &&
        a.morale >= 55 &&
        a.food >= capacity * 0.45 &&
        a.stamina >= 70
      ) {
        state.recovering = false;
        state.decisionAt = 0;
      } else {
        const refuge = nearbyRefuge({ ...w, map: view.map }, faction, a);
        if (refuge && distance(a.position, refuge) > 6)
          order(w, a, "retreat", refuge, "撤退补给：恢复后再参战");
        else if (nearest < 10 && target) {
          if (a.orders[0]?.kind !== "retreat" || !a.orders[0].path.length) {
            const escape = localWithdrawal(w, a, target);
            if (escape)
              order(w, a, "retreat", escape, "补给点不可用，按可见敌情脱离");
          }
        } else if (a.status !== "fighting")
          order(w, a, "rest", a.position, "就地休整：等待组织/士气/携粮恢复");
        else if (refuge) order(w, a, "retreat", refuge, "撤离交战区");
        state.decisionAt = w.tick + 120;
        continue;
      }
    }
    if (isConcealed(a)) {
      const close = visible
        .filter(
          (c) =>
            distance(a.position, c.position) <= balance.ambush.triggerDistance,
        )
        .sort(
          (x, y) =>
            distance(a.position, x.position) - distance(a.position, y.position),
        )[0];
      if (close && issueAmbushAttack(w, faction, [a.id], close.id).ok) {
        recordDecision(w, a, "主动伏击可见敌军侧翼");
        state.decisionAt = w.tick + 300;
      } else if (w.tick >= state.ambushUntil) {
        if (order(w, a, "attack", objective, "结束潜伏，恢复机动")) {
          state.ambushUntil = w.tick + 1200;
          state.decisionAt = w.tick + 240;
        }
      }
      continue;
    }
    if (
      a.ambush?.phase === "preparing" ||
      a.ambush?.phase === "attacking" ||
      a.ambush?.phase === "impact"
    )
      continue;
    if (w.tick < state.decisionAt && a.orders.length) continue;
    // Do not split away the force already holding a historical choke point.
    const child =
      (historical || training?.defending) &&
      state.role !== "flank" &&
      distance(a.position, objective) <= 14
        ? null
        : detachForManeuver(w, a, visible);
    if (child) {
      const angle =
        Math.atan2(objective.y - a.position.y, objective.x - a.position.x) +
        Math.PI / 2;
      const offset = {
        x: objective.x + Math.cos(angle) * 9,
        y: objective.y + Math.sin(angle) * 9,
      };
      if (!order(w, child, "move", offset, "支队侧翼机动"))
        order(w, child, "attack", objective, "支队掩护主力前进");
      stateFor(child).decisionAt = w.tick + 240;
    }
    if (
      state.role === "guard" &&
      (!training ||
        (training.defending && distance(a.position, objective) <= 8)) &&
      (!historical || distance(a.position, objective) <= 12) &&
      nearest > 8 &&
      a.status !== "fighting" &&
      w.tick >= state.ambushUntil
    ) {
      if (
        ambushTerrain(w, a.position) &&
        order(w, a, "ambush", a.position, "山林设伏，隐蔽待敌")
      ) {
        state.ambushUntil = w.tick + 1200;
        state.decisionAt = w.tick + 120;
        continue;
      }
      const terrainSlots: Point[] = [];
      for (let y = -6; y <= 6; y += 2)
        for (let x = -6; x <= 6; x += 2) {
          const p = { x: a.position.x + x, y: a.position.y + y };
          if (
            ambushTerrain(w, p) &&
            canStand(w, a, p) &&
            visible.every((c) => distance(c.position, p) > 8)
          )
            terrainSlots.push(p);
        }
      terrainSlots.sort(
        (x, y) => distance(x, objective) - distance(y, objective),
      );
      const cover = terrainSlots.find(
        (p) => pathForArmy(w, a, a.position, p).length,
      );
      if (cover && order(w, a, "ambush", cover, "前往山林布设伏兵")) {
        state.ambushUntil = w.tick + 1200;
        state.decisionAt = w.tick + 240;
        continue;
      }
      const crossing = view.map.facilities
        .filter((f) => f.type === "bridge" && f.owner === faction)
        .sort(
          (x, y) =>
            distance(a.position, x.position) - distance(a.position, y.position),
        )[0];
      if (
        !target &&
        crossing &&
        distance(a.position, crossing.position) <= 10
      ) {
        order(w, a, "defend", a.position, "守备桥渡，阻断通路");
        state.decisionAt = w.tick + 240;
        continue;
      }
    }
    if (target) {
      const range = attackRange(w, a);
      if (
        state.role === "flank" &&
        nearest > range + 6 &&
        a.status !== "fighting"
      ) {
        const side = i % 2 ? 1 : -1,
          angle = target.facing + (side * Math.PI) / 2,
          flank = {
            x: target.position.x + Math.cos(angle) * (range + 4),
            y: target.position.y + Math.sin(angle) * (range + 4),
          };
        if (
          distance(a.position, flank) > 3 &&
          order(w, a, "move", flank, "侧翼包抄可见目标")
        ) {
          state.decisionAt = w.tick + 240;
          continue;
        }
      }
      order(w, a, "attack", target.position, "集火拦截可见敌军", target.id);
    } else if (training) {
      const site = w.map.facilities.find(
        (f) => f.position.x === objective.x && f.position.y === objective.y,
      );
      if (
        site &&
        w.economy &&
        site.owner !== faction &&
        site.type !== "bridge"
      ) {
        if (a.orders[0]?.targetSiteId !== site.id)
          issueSiteAttack(w, faction, [a.id], site.id);
      } else if (training.defending && distance(a.position, objective) <= 4.5)
        order(w, a, "defend", a.position, "守备目标，等待接敌");
      else
        order(
          w,
          a,
          "attack",
          objective,
          training.defending
            ? "回防据点与渡口"
            : w.training?.victory === "annihilate"
              ? "沿据点搜索敌军"
              : "推进至守备目标",
        );
    } else if (historical && historicalObjective) {
      if (state.role !== "flank" && distance(a.position, objective) <= 12) {
        order(w, a, "defend", a.position, "守备任务通路，等待接敌");
      } else if (
        state.role === "flank" &&
        distance(a.position, objective) <= 8
      ) {
        const next = nextMarchPatrolObjective(view, historicalObjective);
        if (next) {
          state.objectiveId = next.id;
          order(w, a, "attack", next.position, "沿公开通路机动巡察");
        } else order(w, a, "defend", a.position, "控制任务通路");
      } else if (state.role === "guard")
        order(w, a, "move", objective, "守备回位，恢复通路阻击");
      else order(w, a, "attack", objective, "机动拦截任务通路");
    } else {
      order(w, a, "attack", objective, "机动夺取战役目标");
    }
    state.decisionAt = w.tick + 120;
  }
}
