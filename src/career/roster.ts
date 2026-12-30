import { createWorld } from "../core/world";
import type { Army } from "../core/types";
import type { MilitaryState } from "./militaryTypes";
const limitFor = (level: number) =>
  level < 2 ? 0 : Math.min(8, 1 + Math.floor((level - 2) / 2));
export function makeRoster(seed: number): Army[] {
  const template = createWorld("dongan", seed).armies.filter(
    (a) => a.factionId === "sheng",
  );
  return template.map((a, i) => ({
    ...a,
    id: `free-army-${i}`,
    name: [
      "守隘营",
      "长风营",
      "穿云营",
      "骁骑营",
      "武卫营",
      "虎贲营",
      "镇远营",
      "神策营",
    ][i],
    cohorts: [
      {
        id: `free-cohort-${i}`,
        troopType: a.cohorts[0].troopType,
        count: 600,
        training: 45,
        experience: 10,
        equipment: 65,
        engagement: 0,
      },
    ],
    position: { x: 23, y: 70 },
    initialStrength: 600,
    formationStrength: 600,
    food: 0,
    history: [],
    founded: "朝廷边军现役编制",
  }));
}

export const regularCount = 8;
export const raisedLimit = (level: number) =>
  level < 2 ? 0 : Math.min(4, 1 + Math.floor((level - 2) / 4));
export const raisedCount = (m: MilitaryState) => m.armies.length - regularCount;
export function authorizedIds(m: MilitaryState, level: number) {
  return [
    ...m.armies.slice(0, limitFor(level)),
    ...m.armies.slice(regularCount, regularCount + raisedLimit(level)),
  ].map((a) => a.id);
}
export function raiseCorps(
  m: MilitaryState,
  seed: number,
  month: number,
  sourceId?: string,
) {
  const office = m.office;
  const source = m.armies.find(
    (a) => a.id === sourceId && office?.authorizedArmyIds.includes(a.id),
  );
  if (office?.role !== "command" || !source)
    throw Error("请选授权军营作为兵种范本。");
  if (raisedCount(m) >= raisedLimit(office.level))
    throw Error("任书所准新营已满，升任后可再组建。");
  if (m.stores.recruits < 100 || m.stores.food < 100)
    throw Error("编军需后备百人、军粮百份。");
  const n = m.armies.length;
  const name = "新编第" + (raisedCount(m) + 1) + "营";
  const a = makeRoster(seed)[0];
  a.id = "free-army-" + n;
  a.name = name;
  a.founded = "第" + month + "月奉令募兵成营";
  a.cohorts = [
    {
      id: "free-cohort-" + n,
      troopType: source.cohorts[0].troopType,
      count: 100,
      training: 35,
      experience: 0,
      equipment: 60,
      engagement: 0,
    },
  ];
  a.initialStrength = a.formationStrength = 100;
  m.armies.push(a);
  m.stores.recruits -= 100;
  m.stores.food -= 100;
  office.authorizedArmyIds = authorizedIds(m, office.level);
  return name + "依" + source.name + "兵种另立，已调后备百人、军粮百份";
}
