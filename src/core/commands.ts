import { fortified } from "../systems/structures";
import { canDeployMarch } from "../history/cartography";
import { orderLabels, recordReview } from "../systems/review";
import type { Faction, OrderKind, Point, World } from "./types";
import { passable } from "../systems/map";
import { strength } from "./world";
import { updateIntelligence } from "../systems/intelligence";
import { attackRoutePreview, editableAttack } from "../systems/attackRoutes";
import { attackRange, isCavalry } from "../systems/tactics";
import balance from "../../data/balance.json";

import {
  ambushTerrain,
  nearbyKnownEnemy,
  cancelAmbush,
  isConcealed,
  flankApproach,
} from "../systems/ambush";
import {
  findFreePosition,
  siegePosition,
  garrisonPosition,
  destinationReservations,
  pathForArmy,
  engagementPath,
  canStand,
} from "../systems/spacing";
export function issueOrder(
  w: World,
  faction: Faction,
  ids: string[],
  kind: OrderKind,
  target?: Point,
  append = false,
  targetArmyId?: string,
  record = true,
  targetSiteId?: string,
  garrisonId?: string,
): { ok: boolean; message: string } {
  const site = targetSiteId
    ? w.map.facilities.find((f) => f.id === targetSiteId)
    : undefined;
  if (targetSiteId) {
    if (
      !site ||
      !fortified(w, site) ||
      kind !== "attack" ||
      targetArmyId ||
      site.owner === faction ||
      w.phase !== "battle"
    )
      return { ok: false, message: "请选择敌方营寨、城池或待攻关隘" };
    target = site.position;
  }
  if (garrisonId) {
    const home = w.map.facilities.find((f) => f.id === garrisonId);
    if (
      !home ||
      !fortified(w, home) ||
      home.owner !== faction ||
      kind !== "move" ||
      w.phase !== "battle" ||
      targetArmyId
    )
      return { ok: false, message: "只能进驻己方营寨、城池或关隘" };
    if (home.type === "pass") {
      if (ids.length !== 1)
        return { ok: false, message: "一座关隘只能进驻一支军团，请单选" };
      const guard = w.armies.find(
        (a) =>
          a.factionId === faction &&
          a.id !== ids[0] &&
          strength(a) &&
          a.orders.some((o) => o.garrisonId === home.id),
      );
      if (guard)
        return {
          ok: false,
          message: `${home.name}已有${guard.name}驻守或前往，请先调离`,
        };
    }
    target = home.position;
  }
  if (w.result) return { ok: false, message: "战役已经结束" };
  if (targetArmyId) {
    const c = w.intelligence[faction][targetArmyId];
    if (
      !["attack", "charge"].includes(kind) ||
      !c?.current ||
      c.destroyed ||
      c.kind === "facility" ||
      c.factionId === faction
    )
      return { ok: false, message: "目标必须是当前可见敌军" };
  }
  const armies = ids.map((id) => w.armies.find((a) => a.id === id));
  if (
    !armies.length ||
    armies.some((a) => !a || a.factionId !== faction || strength(a) === 0)
  )
    return { ok: false, message: "请选择可指挥的我方军团" };
  if (w.phase === "camp" || w.phase === "report")
    return { ok: false, message: "请先完成军营整备，进入部署" };
  if (kind === "charge") {
    if (!targetArmyId) return { ok: false, message: "冲锋需要锁定可见敌军" };
    for (const a of armies) {
      if (!isCavalry(a!)) return { ok: false, message: "仅骑兵可蓄力冲锋" };
      if (a!.stamina < 45 || a!.organization < 35 || a!.status === "fighting")
        return { ok: false, message: "冲锋需要体力≥45、组织≥35，且未陷入交战" };
      if (
        (a!.charge?.readyAt ?? 0) > w.tick ||
        ["preparing", "charging"].includes(a!.charge?.phase ?? "")
      )
        return { ok: false, message: "冲锋正在执行或冷却，不能重复刷新" };
      if (
        target &&
        Math.hypot(target.x - a!.position.x, target.y - a!.position.y) <
          balance.charge.runupDistance + Math.max(3, attackRange(w, a!))
      )
        return {
          ok: false,
          message:
            a!.cohorts[0].troopType === "mountedRifles"
              ? "骑射突击需至少11格距离"
              : "助跑距离不足，请与敌军拉开至少7格",
        };
    }
  }
  if (w.phase === "deployment") {
    const scale = w.map.size / 128;
    const east = w.duel && faction === "shuo";
    const outside = (x: number) =>
      !w.longMarch && (east ? x < 80 * scale : x > 48 * scale);
    const offset = east ? -4.5 : 4.5;
    if (
      kind !== "move" ||
      !target ||
      outside(target.x) ||
      (!w.longMarch && (target.y < 12 * scale || target.y > 116 * scale)) ||
      !passable(w.map, target)
    )
      return {
        ok: false,
        message: w.longMarch
          ? "仅可在本军集结区内右键部署，不能越过桥渡"
          : east
            ? "仅可部署于东侧划定区域的可通行地形"
            : "仅可部署于西侧划定区域的可通行地形",
      };
    const deploying = new Set(ids),
      occupied: Point[] = [];
    for (let i = 0; i < armies.length; i++) {
      const p = {
        x: target.x + (i % 3) * offset,
        y: target.y + Math.floor(i / 3) * 4.5,
      };
      if (w.longMarch && !canDeployMarch(w.map, armies[i]!, p))
        return {
          ok: false,
          message: "请在各军集结区以内、同岸可通行的地面分别部署",
        };
      if (
        outside(p.x) ||
        (!w.longMarch && p.y > 116 * scale) ||
        !canStand(w, armies[i]!, p, deploying, occupied)
      )
        return { ok: false, message: "编队部署空间不足" };
      occupied.push(p);
    }
    armies.forEach((a, i) => {
      a!.position = {
        x: target.x + (i % 3) * offset,
        y: target.y + Math.floor(i / 3) * 4.5,
      };
      a!.orders = [];
    });
    if (w.longMarch) updateIntelligence(w);
    return { ok: true, message: "军团部署完成，点击开始战役出征" };
  }
  for (const a of armies) {
    if (a!.status === "routed")
      return { ok: false, message: "溃散军团须重新集结" };
    if (a!.status === "fighting" && kind === "rest")
      return { ok: false, message: "交战中无法休整，请先撤退" };
  }
  if (kind === "ambush") {
    if (append)
      return {
        ok: false,
        message: "埋伏是持续待命军令，请直接下令，不追加队列",
      };
    const view = { ...w, intelligence: structuredClone(w.intelligence) };
    updateIntelligence(view);
    for (const a of armies) {
      if (
        a!.status === "fighting" ||
        !ambushTerrain(w, target ?? a!.position) ||
        nearbyKnownEnemy(view, a!) ||
        nearbyKnownEnemy(view, a!, target ?? a!.position)
      )
        return {
          ok: false,
          message: "须在丘陵山地或森林设伏，脱离交战且当前/目标8格内无已见敌军",
        };
    }
  }
  const orders = [],
    reserved: Point[] = [];
  for (const a of armies) {
    const army = a!,
      pos = target ?? army.position;
    const from =
      append && army.orders.length
        ? (army.orders.at(-1)!.destination ?? army.orders.at(-1)!.target)
        : army.position;
    if (!passable(w.map, pos))
      return { ok: false, message: "目标不可达：河流须经桥渡，山峰无法通行" };
    let destination = { ...pos },
      path: Point[] = [];
    if (targetArmyId) {
      const approach = engagementPath(
        w,
        army,
        pos,
        attackRange(w, army),
        reserved,
      );
      if (!approach)
        return { ok: false, message: "敌军附近无可通行的接敌位置" };
      destination = approach.destination;
      path = approach.path;
      reserved.push(destination);
    } else if (kind === "ambush") {
      if (
        !canStand(w, army, pos, new Set(), [], true) ||
        reserved.some(
          (p) =>
            Math.hypot(p.x - pos.x, p.y - pos.y) <
            balance.movement.friendlySeparation,
        )
      )
        return { ok: false, message: "该处设伏空间不足，请选择空闲丘陵或森林" };
      path = pathForArmy(w, army, from, pos);
      reserved.push(pos);
      if (!path.length) return { ok: false, message: "设伏地点不可达" };
      if (Math.hypot(from.x - pos.x, from.y - pos.y) < 1e-7) path = [];
    } else if (
      ["move", "forcedMarch", "attack", "charge", "retreat"].includes(kind)
    ) {
      const pending = destinationReservations(w, army, new Set(ids));
      const moving = kind === "move" || kind === "forcedMarch";
      const slots = [...reserved, ...pending];
      // Keep the formation spacing for a shared destination. A lone army
      // looking for a nearby alternative should not jump a full formation.
      const spread =
        !site &&
        (reserved.length > 0 ||
          pending.some((p) => Math.hypot(p.x - pos.x, p.y - pos.y) < 1));
      const gate =
        garrisonId &&
        w.map.facilities.some((f) => f.id === garrisonId && f.type === "pass");
      if (gate && !canStand(w, army, pos, new Set(), slots, true))
        return { ok: false, message: "关门有部队阻挡，请先清空站位" };
      const free = gate
        ? { ...pos }
        : garrisonId
          ? garrisonPosition(w, army, pos, slots)
          : site
            ? siegePosition(w, army, pos, slots)
            : findFreePosition(
                w,
                army,
                pos,
                slots,
                new Set(),
                spread
                  ? balance.movement.destinationSpacing
                  : balance.movement.friendlySeparation,
                true,
              );
      if (!free) return { ok: false, message: "附近没有足够的军团站位空间" };
      destination = free;
      path = pathForArmy(w, army, from, free, moving || !!site);
      reserved.push(free);
    }
    if (
      !targetArmyId &&
      ["move", "forcedMarch", "attack", "charge", "retreat"].includes(kind) &&
      !path.length
    )
      return { ok: false, message: "目标不可达：河流须经桥渡，山峰无法通行" };
    orders.push({ army, pos, path, destination });
  }
  let visibilityChanged = false;
  for (const { army, pos, path, destination } of orders) {
    const previous = army.status;
    const queued = append && army.orders.length > 0;
    const order = {
      id: `order-${++w.nextOrder}`,
      kind,
      destination,
      source: "manual" as const,
      ...(targetArmyId ? { targetArmyId } : {}),
      ...(site ? { targetSiteId: site.id } : {}),
      ...(garrisonId ? { garrisonId } : {}),
      target: { ...pos },
      issuedAt: w.tick,
      path,
      state: "active" as const,
    };
    if (append)
      army.orders.push({ ...order, state: queued ? "queued" : "active" });
    else if (
      kind === "defend" &&
      army.orders[0]?.kind === "defend" &&
      army.orders[0].garrisonId
    )
      army.orders = [army.orders[0]];
    else army.orders = [order];
    if (queued) continue;
    if (kind === "move" || kind === "forcedMarch")
      army.marchUntil = w.tick + 100;
    else delete army.marchUntil;
    army.autoResting = false;
    army.guardResting = false;
    visibilityChanged = isConcealed(army) || visibilityChanged;
    cancelAmbush(army);
    if (kind === "ambush") {
      army.ambush = {
        phase: "preparing",
        orderId: order.id,
        progress: 0,
        expiresAt: 0,
        impactUntil: 0,
      };
      if (army.charge) {
        army.charge.phase = "cooldown";
        army.charge.impactUntil = 0;
      }
    }
    army.status =
      kind === "rest"
        ? "resting"
        : kind === "retreat"
          ? "retreating"
          : kind === "move" || kind === "forcedMarch"
            ? "marching"
            : previous === "fighting"
              ? "fighting"
              : kind === "defend"
                ? "defending"
                : "marching";
  }
  if (visibilityChanged) updateIntelligence(w);
  if (record && faction === "sheng") {
    const who =
      armies.length > 2
        ? armies[0]!.name + "等" + armies.length + "军"
        : armies.map((a) => a!.name).join("、");
    const where = site
      ? site.name
      : targetArmyId
        ? w.intelligence[faction][targetArmyId].name
        : target
          ? "（" + Math.floor(target.x) + "，" + Math.floor(target.y) + "）"
          : "";
    recordReview(
      w,
      who +
        (append ? "追加" : " · ") +
        (garrisonId ? "进驻" : orderLabels[kind]) +
        where,
    );
  }
  return { ok: true, message: `${armies.length}支军团已接令` };
}
export function issueGarrison(
  w: World,
  faction: Faction,
  ids: string[],
  id: string,
  append = false,
) {
  const result = issueOrder(
    w,
    faction,
    ids,
    "move",
    undefined,
    append,
    undefined,
    true,
    undefined,
    id,
  );
  return result.ok
    ? {
        ok: true,
        message:
          "进驻" +
          w.map.facilities.find((f) => f.id === id)!.name +
          "，抵达后自动防御",
      }
    : result;
}
export function issueSiteAttack(
  w: World,
  faction: Faction,
  ids: string[],
  id: string,
  append = false,
) {
  const result = issueOrder(
    w,
    faction,
    ids,
    "attack",
    undefined,
    append,
    undefined,
    true,
    id,
  );
  if (!result.ok) return result;
  return {
    ok: true,
    message:
      "已锁定攻打 · " +
      w.map.facilities.find((f) => f.id === id)!.name +
      "，击破后进驻据点格",
  };
}
export function issueAmbushAttack(
  w: World,
  faction: Faction,
  ids: string[],
  targetId: string,
) {
  const selected = new Set(ids),
    draft: World = {
      ...w,
      armies: w.armies.map((a) =>
        selected.has(a.id) ? structuredClone(a) : a,
      ),
      intelligence: structuredClone(w.intelligence),
    };
  updateIntelligence(draft);
  const c = draft.intelligence[faction][targetId],
    armies = ids.map((id) => draft.armies.find((a) => a.id === id));
  if (
    w.phase !== "battle" ||
    w.result ||
    !ids.length ||
    new Set(ids).size !== ids.length ||
    armies.some((a) => !a || a.factionId !== faction || !isConcealed(a))
  )
    return { ok: false, message: "请选择已经隐蔽的存活我方军团" };
  if (
    !c?.current ||
    c.destroyed ||
    c.kind === "facility" ||
    c.factionId === faction ||
    armies.some(
      (a) =>
        Math.hypot(a!.position.x - c.position.x, a!.position.y - c.position.y) >
        balance.ambush.triggerDistance,
    )
  )
    return { ok: false, message: "伏击须指定10格内当前可见敌军" };
  const reserved: Point[] = [],
    plans: NonNullable<ReturnType<typeof flankApproach>>[] = [];
  for (const a of armies) {
    const plan = flankApproach(draft, a!, c, reserved);
    if (!plan)
      return {
        ok: false,
        message: "敌军侧翼没有短途可达的接敌位置，仍保持隐蔽",
      };
    plans.push(plan);
    reserved.push(plan.destination);
  }
  const result = issueOrder(
    draft,
    faction,
    ids,
    "attack",
    c.position,
    false,
    targetId,
    false,
  );
  if (!result.ok) return result;
  armies.forEach((a, i) => {
    const o = a!.orders[0];
    o.path = plans[i].path;
    o.destination = plans[i].destination;
    a!.ambush = {
      phase: "attacking",
      orderId: o.id,
      progress: 100,
      targetArmyId: targetId,
      expiresAt: w.tick + balance.ambush.approachTicks,
      impactUntil: 0,
    };
  });
  for (const a of armies)
    Object.assign(
      w.armies.find((b) => b.id === a!.id)!,
      a,
    );
  w.nextOrder = draft.nextOrder;
  if (faction === "sheng")
    recordReview(w, armies.map((a) => a!.name).join("、") + "伏击" + c.name);
  updateIntelligence(w);
  w.events.push({
    tick: w.tick,
    factionId: faction,
    text: `${armies.map((a) => a!.name).join("、")}现身伏击${c.name}，向侧翼接敌，首次接触突袭×1.30。`,
  });
  return {
    ok: true,
    message: `伏击 → ${c.name}：现身绕侧，接敌后3秒突袭×1.30、至少侧击×1.12`,
  };
}
export function setAttackRoute(
  w: World,
  faction: Faction,
  id: string,
  orderId: string,
  via: Point[],
) {
  const a = w.armies.find((u) => u.id === id && u.factionId === faction);
  const order = a?.orders.find((o) => o.id === orderId);
  if (
    w.phase !== "battle" ||
    w.result ||
    !a ||
    !order ||
    !editableAttack(a, order)
  )
    return { ok: false, message: "军令已改变，请重新锁定要进攻的敌军" };
  const contact = w.intelligence[faction][order.targetArmyId!];
  if (!contact?.current || contact.destroyed)
    return { ok: false, message: "目标已脱离视野，保留原军令" };
  const route = attackRoutePreview(w, a, order, via);
  if (!route)
    return { ok: false, message: "攻击路线不通，请检查途经点和接敌位置" };

  Object.assign(order, route);
  order.source = "manual";
  if (via.length) {
    order.attackVia = via.map(({ x, y }) => ({ x, y }));
    order.kind = "attack";
    if (a.orders[0] === order) {
      a.status = "marching";
      if (a.charge?.orderId === order.id) {
        a.charge.phase = "cooldown";
        a.charge.impactUntil = 0;
      }
    }
  } else delete order.attackVia;
  delete order.runupUntil;
  const message =
    a.name +
    (via.length
      ? " · 攻击路线经 " + via.length + " 点绕向"
      : " · 清空攻击路线，直接进攻") +
    contact.name;
  if (faction === "sheng") recordReview(w, message);
  return { ok: true, message };
}

export function issueAttack(
  w: World,
  faction: Faction,
  ids: string[],
  targetId: string,
  append = false,
  kind: "attack" | "charge" = "attack",
) {
  updateIntelligence(w);
  const contact = w.intelligence[faction][targetId];
  if (
    !contact ||
    !contact.current ||
    contact.destroyed ||
    contact.kind === "facility" ||
    contact.factionId === faction
  )
    return {
      ok: false,
      message: "只能锁定当前可见的敌军，旧报不能作为实时目标",
    };
  const result = issueOrder(
    w,
    faction,
    ids,
    kind,
    contact.position,
    append,
    targetId,
  );
  return result.ok
    ? {
        ok: true,
        message: `${ids.map((id) => w.armies.find((a) => a.id === id)?.name).join("、")} → ${kind === "charge" ? "冲锋" : "进攻"} ${contact.name}`,
      }
    : result;
}
