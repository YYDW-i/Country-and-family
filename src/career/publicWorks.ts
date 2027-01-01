import { z } from "zod";
import type { CountyIndicators } from "./types";

export const developmentCap = 1000;
export const artisanLimit = 12;
export const retainer = 2;
export const sitePay = 4;
export const buildingNames = [
  "水渠",
  "商栈",
  "矿场",
  "农具坊",
  "商埠",
  "冶炼坊",
  "书院",
  "义仓",
  "民居",
] as const;
export type Building = (typeof buildingNames)[number];
export const industries = ["farm", "market", "mine", "school"] as const;
export type Industry = (typeof industries)[number];
export const labels = {
  farm: "农业",
  market: "商业",
  mine: "矿业",
  school: "文教",
};
const output = z.int().min(0).max(developmentCap);
const craftsmen = z.int().min(0).max(artisanLimit);
const type = z.enum(buildingNames);
const work = z.strictObject({
  progress: z.int().min(0).max(1000),
  workers: craftsmen,
});
export const districtSchema = z.strictObject({
  farm: output,
  market: output,
  mine: output,
  school: output.optional(),
  population: z.int().min(0).max(100000000).optional(),
  // Store tenths of a point so a small monthly rate never rounds away.
  fractions: z
    .partialRecord(z.enum(industries), z.int().min(0).max(9))
    .optional(),
  crafts: craftsmen,
  // Existing saves only record the names of completed first-tier buildings.
  works: z.array(type).max(buildingNames.length),
  levels: z.partialRecord(type, z.int().min(1).max(4)).optional(),
  projects: z.partialRecord(type, work).optional(),
});
export type District = z.infer<typeof districtSchema>;

type Plan = {
  art: number;
  description: string;
  benefit: string;
  indicator?: keyof CountyIndicators;
  industry?: Industry;
};
export const plans: Record<Building, Plan> = {
  水渠: {
    art: 0,
    description: "开支渠引水入田，减轻旱季灌溉之忧。",
    benefit: "河工",
    indicator: "waterworks",
  },
  商栈: {
    art: 1,
    description: "为行商备置客舍与货仓，方便各地货物流转。",
    benefit: "民生",
    indicator: "livelihood",
  },
  矿场: {
    art: 2,
    description: "整修矿井与运道，添置巡守。",
    benefit: "治安",
    indicator: "security",
  },
  农具坊: {
    art: 0,
    description: "请铁匠打制犁铧，教乡民改良农具。",
    benefit: "农业",
    industry: "farm",
  },
  商埠: {
    art: 1,
    description: "加宽码头，疏通来往船只的卸货水道。",
    benefit: "商业",
    industry: "market",
  },
  冶炼坊: {
    art: 2,
    description: "修筑高炉，改进选矿、洗矿与冶炼。",
    benefit: "矿业",
    industry: "mine",
  },
  书院: {
    art: 3,
    description: "广置藏书，延请山长讲学。",
    benefit: "文教",
    industry: "school",
  },
  义仓: {
    art: 0,
    description: "丰年入仓，青黄不接时平粜以济乡民。",
    benefit: "民生",
  },
  民居: { art: 1, description: "安置流民，招徕邻里落户。", benefit: "人口" },
};
export function builtLevel(d: District, name: Building) {
  return d.levels?.[name] ?? (d.works.includes(name) ? 1 : 0);
}
export function allocated(d: District) {
  return Object.values(d.projects ?? {}).reduce((n, p) => n + p.workers, 0);
}
export function payroll(d: District) {
  return d.crafts * retainer + allocated(d) * (sitePay - retainer);
}
export function buildingEffect(name: Building, level: number) {
  const amount = [0, 1, 3, 6, 10][level];
  const plan = plans[name];
  const income = plan.indicator ? amount * 8 : 0;
  const growth = plan.industry ? [0, 3, 7, 12, 20][level] : 0;
  const gain = plan.indicator
    ? amount * (name === "水渠" ? 10 : 5)
    : name === "义仓"
      ? level
      : amount * 20;
  return {
    income,
    growth,
    gain,
    detail: !level
      ? "尚未建成"
      : plan.indicator
        ? plan.benefit + "累计 +" + gain + "，月入 +" + income + " 两"
        : plan.benefit +
          "每月 +" +
          (plan.industry ? growth / 10 : gain) +
          (name === "民居" ? " 人" : ""),
  };
}
export function construction(d: District, name: Building, workers: number) {
  const current = builtLevel(d, name);
  const level = Math.min(4, current + 1);
  const project = d.projects?.[name];
  const labor = [0, 8, 18, 36, 60][level];
  const cost = project || current === 4 ? 0 : [0, 60, 100, 160, 240][level];
  const progress = project?.progress ?? 0;
  const available = d.crafts - allocated(d) + (project?.workers ?? 0);
  const months =
    workers && current < 4 ? Math.ceil((labor - progress) / workers) : 0;
  return { current, level, project, labor, cost, progress, available, months };
}
export function allocate(d: District, name: Building, workers: number) {
  if (
    !buildingNames.includes(name) ||
    !Number.isSafeInteger(workers) ||
    workers < 0
  )
    throw Error("工程或工匠人数无效");
  const { project, current, available, progress, level, months } = construction(
    d,
    name,
    workers,
  );
  if (current >= 4) throw Error("此项工程已达四级");
  if (!workers && !project?.workers) throw Error("此项工程未在施工");
  if (workers > available) throw Error("空闲工匠不足，请先调减其他工程人手");
  if (project?.workers === workers) throw Error("工匠人数未变");
  (d.projects ??= {})[name] = { progress, workers };
  return (
    name +
    " " +
    level +
    " 级" +
    (workers
      ? "，调派 " + workers + " 名工匠，预计 " + months + " 月后竣工"
      : "已停工，进度保留，工匠已回坊")
  );
}
export function validateDistrict(d: District) {
  if (
    new Set(d.works).size !== d.works.length ||
    allocated(d) > d.crafts ||
    buildingNames.some((name) => {
      const { current, project, labor } = construction(d, name, 0);
      return (
        (current && !d.works.includes(name)) ||
        (project && (current >= 4 || project.progress >= labor))
      );
    })
  )
    throw Error("营造册中的等级、人力或工期有误");
}
export function progressWorks(d: District, indicators: CountyIndicators) {
  const completed: string[] = [];
  for (const name of buildingNames) {
    const { current, project, level, labor } = construction(d, name, 0);
    if (!project?.workers) continue;
    project.progress += project.workers;
    if (project.progress < labor) continue;
    delete d.projects![name];
    if (!current) d.works.push(name);
    (d.levels ??= {})[name] = level;
    const key = plans[name].indicator;
    if (key)
      indicators[key] = Math.min(
        100,
        indicators[key] +
          buildingEffect(name, level).gain -
          buildingEffect(name, current).gain,
      );
    completed.push(name + " " + level + " 级");
  }
  return completed;
}
