import type { Faction, OrderKind, Point, World } from "./types";
import { passable } from "../systems/map";
import { strength } from "./world";
import { updateIntelligence } from "../systems/intelligence";
import { isCavalry } from "../systems/tactics";
import balance from "../../data/balance.json";
import units from "../../data/units.json";
import {
  findFreePosition,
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
): { ok: boolean; message: string } {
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
          balance.charge.runupDistance + 3
      )
        return { ok: false, message: "助跑距离不足，请与敌军拉开至少7格" };
    }
  }
  if (w.phase === "deployment") {
    if (
      kind !== "move" ||
      !target ||
      target.x > 48 ||
      target.y < 12 ||
      target.y > 116 ||
      !passable(w.map, target)
    )
      return { ok: false, message: "仅可部署于西岸划定区域的可通行地形" };
    const deploying = new Set(ids),
      occupied: Point[] = [];
    for (let i = 0; i < armies.length; i++) {
      const p = {
        x: target.x + (i % 3) * 4.5,
        y: target.y + Math.floor(i / 3) * 4.5,
      };
      if (
        p.x > 48 ||
        p.y > 116 ||
        !canStand(w, armies[i]!, p, deploying, occupied)
      )
        return { ok: false, message: "编队部署空间不足" };
      occupied.push(p);
    }
    armies.forEach((a, i) => {
      a!.position = {
        x: target.x + (i % 3) * 4.5,
        y: target.y + Math.floor(i / 3) * 4.5,
      };
      a!.orders = [];
    });
    return { ok: true, message: "军团部署完成，点击开始战役出征" };
  }
  for (const a of armies) {
    if (a!.status === "routed")
      return { ok: false, message: "溃散军团须重新集结" };
    if (a!.status === "fighting" && kind === "rest")
      return { ok: false, message: "交战中无法休整，请先撤退" };
  }
  const orders = [],
    reserved: Point[] = [];
  for (const a of armies) {
    const army = a!,
      pos = target ?? army.position;
    const from =
      append && army.orders.length ? army.orders.at(-1)!.target : army.position;
    if (!passable(w.map, pos))
      return { ok: false, message: "目标不可达：河流须经桥渡，山峰无法通行" };
    let destination = { ...pos },
      path: Point[] = [];
    if (targetArmyId) {
      const approach = engagementPath(
        w,
        army,
        pos,
        units[army.cohorts[0].troopType].range,
      );
      if (!approach)
        return { ok: false, message: "敌军附近无可通行的接敌位置" };
      destination = approach.destination;
      path = approach.path;
    } else if (["move", "attack", "charge", "retreat"].includes(kind)) {
      const free = findFreePosition(
        w,
        army,
        pos,
        [...reserved, ...destinationReservations(w, army, new Set(ids))],
        new Set(),
        balance.movement.destinationSpacing,
      );
      if (!free) return { ok: false, message: "附近没有足够的军团站位空间" };
      destination = free;
      path = pathForArmy(w, army, from, free);
      reserved.push(free);
    }
    if (
      !targetArmyId &&
      ["move", "attack", "charge", "retreat"].includes(kind) &&
      !path.length
    )
      return { ok: false, message: "目标不可达：河流须经桥渡，山峰无法通行" };
    orders.push({ army, pos, path, destination });
  }
  for (const { army, pos, path, destination } of orders) {
    const previous = army.status;
    const queued = append && army.orders.length > 0;
    const order = {
      id: `order-${++w.nextOrder}`,
      kind,
      destination,
      source: "manual" as const,
      ...(targetArmyId ? { targetArmyId } : {}),
      target: { ...pos },
      issuedAt: w.tick,
      path,
      state: "active" as const,
    };
    if (append)
      army.orders.push({ ...order, state: queued ? "queued" : "active" });
    else army.orders = [order];
    if (queued) continue;
    army.status =
      kind === "rest"
        ? "resting"
        : kind === "retreat"
          ? "retreating"
          : previous === "fighting"
            ? "fighting"
            : kind === "defend"
              ? "defending"
              : "marching";
  }
  return { ok: true, message: `${armies.length}支军团已接令` };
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
