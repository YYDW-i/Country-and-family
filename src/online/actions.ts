import { z } from "zod";
import { recordReview, orderLabels } from "../systems/review";
import type { Faction, World } from "../core/types";
import {
  issueOrder,
  issueAttack,
  setAttackRoute,
  issueAmbushAttack,
  issueSiteAttack,
  issueGarrison,
} from "../core/commands";
import { activateSkill } from "../systems/tactics";
import { breakMarch } from "../systems/engagement";
import { MAX_WAYPOINTS } from "../systems/supplyRoutes";
import {
  toggleSupply,
  dispatchConvoy,
  setSupplyRoute,
  buildFort,
  reorganize,
  shareFood,
  raiseArmy,
  regroup,
  RECRUIT_TYPES,
} from "../systems/economy";
import {
  splitBattleArmy,
  mergeBattleArmies,
  issueMergeRendezvous,
} from "../systems/reorganization";

const id = z.string().min(1).max(96);
const ids = z
  .array(id)
  .min(1)
  .max(128)
  .refine((list) => new Set(list).size === list.length);
const point = z.object({
  x: z.number().min(0).lt(256),
  y: z.number().min(0).lt(256),
});
const name = z.string().trim().min(1).max(24);
const schema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("order"),
    ids,
    kind: z.enum([
      "move",
      "forcedMarch",
      "rest",
      "defend",
      "ambush",
      "retreat",
      "charge",
      "attack",
    ]),
    point: point.optional(),
    append: z.boolean().optional(),
  }),
  z.object({
    op: z.literal("target"),
    ids,
    id,
    kind: z.enum(["attack", "charge", "ambushAttack"]),
    append: z.boolean().optional(),
  }),
  z.object({
    op: z.literal("garrison"),
    ids,
    id,
    append: z.boolean().optional(),
  }),
  z.object({ op: z.literal("site"), ids, id, append: z.boolean().optional() }),
  z.object({ op: z.literal("skill"), ids }),
  z.object({ op: z.literal("engage"), ids }),
  z.object({ op: z.literal("fort"), point, angle: z.number().min(-7).max(7) }),
  z.object({
    op: z.literal("raise"),
    type: z.enum(RECRUIT_TYPES),
    count: z.int().min(1).max(100000),
    site: id.optional(),
  }),
  z.object({ op: z.literal("cart"), id }),
  z.object({ op: z.literal("regroup"), id, count: z.int().min(1).max(100000) }),
  z.object({ op: z.literal("supply"), id }),
  z.object({ op: z.literal("rally"), id }),
  z.object({ op: z.literal("share"), id, to: id }),
  z.object({
    op: z.literal("route"),
    id,
    via: z.array(point).max(MAX_WAYPOINTS),
  }),
  z.object({
    op: z.literal("attackRoute"),
    id,
    orderId: id,
    via: z.array(point).max(MAX_WAYPOINTS),
  }),
  z.object({
    op: z.literal("split"),
    id,
    options: z.object({
      frontName: name,
      rearName: name,
      frontCounts: z.record(id, z.int().nonnegative()),
      frontAttributes: z.record(id, z.number()),
    }),
  }),
  z.object({ op: z.literal("merge"), ids, name }),
  z.object({ op: z.literal("meet"), ids }),
]);
export type Action = z.infer<typeof schema>;
export type Reply = { ok: boolean; message: string; id?: string };
export type Submit = (action: Action) => Reply;
// The desk always sees its own home as "west". Coordinates stay north-up.
export function siteId(side: Faction, id: string) {
  if (side === "sheng") return id;
  return id === "west" ? "city" : id === "city" ? "west" : id;
}
export function receiveAction(w: World, side: Faction, input: unknown): Reply {
  const result = schema.safeParse(input);
  const bad = { ok: false, message: "军令无效或已失效" };
  if (!result.success || w.result || !w.duel) return bad;
  const a = result.data;
  if (
    w.phase !== "battle" &&
    !(
      w.phase === "deployment" &&
      a.op === "order" &&
      a.kind === "move" &&
      a.point
    )
  )
    return bad;
  if (
    "ids" in a &&
    a.ids.some(
      (id) =>
        !w.armies.some(
          (u) =>
            u.id === id &&
            u.factionId === side &&
            (!("append" in a && a.append) || u.orders.length < 24),
        ),
    )
  )
    return bad;
  if (
    a.op === "order" &&
    (a.kind === "charge" ||
      a.kind === "attack" ||
      (["move", "forcedMarch"].includes(a.kind) && !a.point))
  )
    return bad;
  if (a.op === "order" && a.kind === "retreat")
    a.point = w.map.facilities.find(
      (f) => f.id === siteId(side, "west"),
    )!.position;
  if (
    a.op === "order" &&
    w.phase === "deployment" &&
    a.point &&
    a.point.x > w.map.size
  )
    return bad;
  if (a.op === "target" && !w.intelligence[side][a.id]?.current) return bad;
  try {
    const result = executeAction(w, side, a);
    if (result.ok && w.phase === "battle") {
      const ids = "ids" in a ? a.ids : "id" in a ? [a.id] : [];
      const names = w.armies
        .filter((u) => u.factionId === side && ids.includes(u.id))
        .map((u) => u.name);
      const who =
        names.length > 2
          ? names[0] + "等" + names.length + "军"
          : names.join("、");
      const detail =
        a.op === "order"
          ? orderLabels[a.kind]
          : a.op === "target"
            ? (a.kind === "ambushAttack" ? "伏击" : orderLabels[a.kind]) +
              w.intelligence[side][a.id]?.name
            : result.message;
      recordReview(w, (who ? who + " · " : "") + detail, "order", side);
    }
    return result;
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "指令执行失败",
    };
  }
}
export function executeAction(w: World, side: Faction, a: Action): Reply {
  switch (a.op) {
    case "order":
      return issueOrder(w, side, a.ids, a.kind, a.point, a.append);
    case "target":
      return a.kind === "ambushAttack"
        ? issueAmbushAttack(w, side, a.ids, a.id)
        : issueAttack(w, side, a.ids, a.id, a.append, a.kind);
    case "garrison":
      return issueGarrison(w, side, a.ids, siteId(side, a.id), a.append);
    case "site":
      return issueSiteAttack(w, side, a.ids, siteId(side, a.id), a.append);
    case "engage":
      return breakMarch(w, side, a.ids, "attack");
    case "skill": {
      const result = activateSkill(w, side, a.ids);
      if (result.ok) breakMarch(w, side, a.ids, "skill");
      return result;
    }
    case "fort":
      return buildFort(w, side, a.point, a.angle);
    case "raise":
      return raiseArmy(
        w,
        side,
        a.type,
        a.count,
        a.site && siteId(side, a.site),
      );
    case "cart":
      return dispatchConvoy(w, side, a.id);
    case "regroup":
      return regroup(w, side, a.id, a.count);
    case "supply":
      return toggleSupply(w, side, a.id);
    case "rally":
      return reorganize(w, side, a.id);
    case "share":
      return shareFood(w, side, a.id, a.to);
    case "route":
      return setSupplyRoute(w, side, a.id, a.via);
    case "attackRoute":
      return setAttackRoute(w, side, a.id, a.orderId, a.via);
    case "split":
      splitBattleArmy(w, a.id, a.options, side);
      return { ok: true, message: "军团已分离" };
    case "merge":
      return {
        ok: true,
        id: mergeBattleArmies(w, a.ids, a.name, side),
        message: "军团已合并",
      };
    case "meet":
      return issueMergeRendezvous(w, a.ids, side);
  }
}
