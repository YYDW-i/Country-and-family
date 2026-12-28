import type { World, TroopType } from "../core/types";
import { average, strength } from "../core/world";
import { armyInitialStrength } from "./rally";
import units from "../../data/units.json";
import { settleFriendlyPositions } from "./spacing";
import { battlePool, headcount, service } from "../kingdoms/register";
export const trainingTroopTypes: readonly TroopType[] = [
  "lightInfantry",
  "heavyInfantry",
  "spearmen",
  "archers",
  "lightCavalry",
  "heavyCavalry",
];
export interface ArmySetup {
  armyId: string;
  troopType: TroopType;
  count: number;
  veteranPercent: number;
  training: number;
}
export function applyArmySetup(
  w: World,
  configs: ArmySetup[],
): { ok: boolean; message: string } {
  if (w.longMarch)
    return {
      ok: false,
      message: "长征使用史实建制与连续兵员，不开放免费军营配置",
    };
  if (w.training && (w.result || w.phase !== "camp" || w.tick !== 0))
    return { ok: false, message: "仅可在训练开始前配置双方军团" };
  if (!["camp", "report"].includes(w.phase))
    return { ok: false, message: "战役中不能修改军营配置" };
  const ids = new Set<string>();
  if (w.theater) {
    const own = w.armies.filter((a) => a.factionId === "sheng");
    if (configs.some((c) => !own.some((a) => a.id === c.armyId)))
      return { ok: false, message: "敌军由对方兵籍决定，不能手动修改" };
    const pool = battlePool(w.theater, "sheng");
    const planned = own.reduce(
      (n, a) =>
        n + (configs.find((c) => c.armyId === a.id)?.count ?? strength(a)),
      0,
    );
    if (planned > headcount(pool))
      return {
        ok: false,
        message:
          "出战人数超过兵籍上限 " + headcount(pool) + " 人，请减少出战人数",
      };
    configs = configs.map((c) => ({ ...c, ...service(pool) }));
  }
  for (const c of configs) {
    if (
      !w.armies.some(
        (a) => a.id === c.armyId && (w.training || a.factionId === "sheng"),
      ) ||
      ids.has(c.armyId) ||
      !Object.hasOwn(units, c.troopType) ||
      (w.training && !trainingTroopTypes.includes(c.troopType)) ||
      !Number.isInteger(c.count) ||
      c.count < 1 ||
      c.count > 100000 ||
      !Number.isFinite(c.veteranPercent) ||
      c.veteranPercent < 0 ||
      c.veteranPercent > 100 ||
      !Number.isFinite(c.training) ||
      c.training < 0 ||
      c.training > 100
    )
      return {
        ok: false,
        message: "配置无效：人数须为1–100000整数，老兵比例与训练度为0–100",
      };
    ids.add(c.armyId);
  }
  for (const c of configs) {
    const a = w.armies.find((a) => a.id === c.armyId)!,
      initial = c.count !== strength(a) ? c.count : armyInitialStrength(a),
      equipment = average(a, "equipment") || 76,
      v = Math.round((c.count * c.veteranPercent) / 100),
      cohorts = [
        {
          id: `setup-${++w.nextOrder}-v`,
          troopType: c.troopType,
          count: v,
          training: c.training,
          experience: 55,
          equipment,
          engagement: 0,
          battleStartCount: v,
          battleStartExperience: 55,
        },
        {
          id: `setup-${++w.nextOrder}-r`,
          troopType: c.troopType,
          count: c.count - v,
          training: c.training,
          experience: 18,
          equipment,
          engagement: 0,
          battleStartCount: c.count - v,
          battleStartExperience: 18,
        },
      ];
    a.cohorts = cohorts.filter((g) => g.count > 0);
    a.initialStrength = c.count;
    a.formationStrength = initial;
    delete a.strengthRoutTriggered;
    delete a.rallyBlockedSupportIds;
    a.lossCarry = 0;
    a.orders = [];
    a.status = "idle";
    a.morale = 86;
    a.organization = 92;
    a.stamina = 100;
    a.food = w.economy?.rations.capacity ?? 100;
    delete a.supplyPaused;
    delete a.marchUntil;
    delete a.skill;
    delete a.charge;
    delete a.ambush;
    delete a.combat;
  }
  if (configs.length) settleFriendlyPositions(w);
  return {
    ok: true,
    message: configs.length
      ? `已应用${configs.length}支军团配置，无需资源或训练等待`
      : "已保留当前军团配置",
  };
}
