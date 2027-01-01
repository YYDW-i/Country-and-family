import { districts, getMandate, levelOfOffice, policies } from "./mandate";
import type { Ability, CareerState, CountyIndicators } from "./types";

type Effect =
  keyof CountyIndicators | "income" | "food" | "training" | "school";
export const duties: Record<Effect, string> = {
  income: "月税额",
  food: "每月军粮",
  training: "训练熟练度",
  school: "每月文教",
  livelihood: "每月民生",
  security: "每月治安",
  waterworks: "每月河工",
  education: "每月教育",
};
export type Job = {
  name: string;
  rank: number;
  ability: Ability;
  bonus: Effect;
  effect: string;
  military: boolean;
  district?: string;
};
function post(
  name: string,
  rank: number,
  ability: Ability,
  bonus: Effect,
  district?: string,
  military = false,
): Job {
  return {
    name,
    rank,
    ability,
    bonus,
    effect: duties[bonus],
    military,
    district,
  };
}
const registry = post("书吏", 0, "administration", "income");
const inspector = post("巡检", 1, "insight", "security");
const teacher = post("教谕", 2, "learning", "school");
const judge = post("通判", 7, "administration", "income");
const adviser = post("参议", 10, "insight", "waterworks");
const secretary = post("秘书", 3, "learning", "school");
const rooms = (rank: number) => [
  post("吏房主事", rank, "social", "livelihood"),
  post("户房主事", rank, "administration", "income"),
  post("礼房主事", rank, "learning", "school"),
  post("兵房主事", rank, "leadership", "security"),
  post("刑房主事", rank, "insight", "security"),
  post("工房主事", rank, "administration", "waterworks"),
];
export const ministryDuties: Record<string, [Ability, Effect]> = {
  吏部: ["social", "livelihood"],
  户部: ["administration", "income"],
  礼部: ["learning", "school"],
  兵部: ["leadership", "security"],
  刑部: ["insight", "security"],
  工部: ["administration", "waterworks"],
};

// Each civil patent grants its own offices. A new patent never inherits a
// lower tier's powers merely because it is higher in the promotion order.
export function allowedJobs(s: CareerState, martial: boolean): Job[] {
  if (martial) {
    const rank = s.expansion?.military.office?.level ?? -1;
    return [
      post("监军", 1, "leadership", "training", undefined, true),
      post("粮官", 3, "administration", "food", undefined, true),
      post("营中巡哨", 5, "insight", "security", undefined, true),
      post("军需参谋", 9, "administration", "food", undefined, true),
      post("中军副将", 12, "leadership", "training", undefined, true),
    ].filter((j) => j.rank < rank);
  }
  const level = levelOfOffice(s);
  if (level < 1) return [];
  if (level === 1) return [registry];
  if (level === 2) return [registry, post("仓吏", 1, "insight", "livelihood")];
  if (level === 3)
    return [registry, inspector, post("典史", 2, "insight", "security")];
  if (level === 4)
    return [
      post("主簿", 3, "administration", "income"),
      teacher,
      inspector,
      registry,
    ];
  if (level === 5)
    return [
      post("县丞", 4, "social", "livelihood"),
      post("主簿", 3, "administration", "income"),
      teacher,
      inspector,
      registry,
      ...rooms(2).filter((j) => /户房|工房/.test(j.name)),
    ];
  if (level < 11) return [level > 7 ? judge : secretary, ...rooms(4), registry];
  if (level === 16 || level === 14) {
    const ministry = policies[getMandate(s).portfolio]?.[0];
    if (!ministry)
      return [post("主事", 7, "administration", "income"), secretary];
    const duty = ministryDuties[ministry];
    return [
      post(ministry + "左侍郎", 12, ...duty),
      post(ministry + "右侍郎", 12, ...duty),
      post(ministry + "郎中", 9, ...duty),
      post(ministry + "员外郎", 8, ...duty),
      post(ministry + "主事", 7, ...duty),
      post(ministry + "司务", 0, ...duty),
    ];
  }
  if (level === 17)
    return [
      post("内阁首辅", 16, "administration", "income"),
      post("内阁次辅", 15, "insight", "security"),
      post("文渊阁大学士", 15, "learning", "school"),
      post("武英殿大学士", 15, "leadership", "security"),
      ...policies.map(([name]) =>
        post(name + "尚书", 16, ...ministryDuties[name]),
      ),
      post("大理寺卿", 13, "insight", "security"),
      post("左都御史", 15, "insight", "security"),
      post("大都督", 16, "leadership", "security"),
      post("主事", 7, "administration", "income"),
      ...Array.from(new Set(districts(s).map((d) => d.province)), (province) =>
        post(province + "巡抚", 13, "social", "livelihood"),
      ),
    ];

  const territory = districts(s);
  const counties = territory.map((d) =>
    post(
      d.name.replace(/县$/, "") + "县令",
      5,
      "administration",
      "livelihood",
      d.id,
    ),
  );
  if (level === 11 || level === 12)
    return [...counties, judge, secretary, ...rooms(6)];
  const states = Array.from(
    new Set(territory.map((d) => d.stateName)),
    (name) =>
      post(
        name + "知州",
        11,
        "insight",
        "security",
        territory.find((d) => d.stateName === name)?.id,
      ),
  );
  const governors =
    level === 15
      ? Array.from(new Set(territory.map((d) => d.province)), (province) =>
          post(
            province + "巡抚",
            13,
            "social",
            "livelihood",
            territory.find((d) => d.province === province)?.id,
          ),
        )
      : [];
  return [
    ...governors,
    ...states,
    ...counties,
    adviser,
    secretary,
    ...rooms(level === 15 ? 10 : 8),
    post("布政使", 12, "administration", "income"),
    post("按察使", 12, "insight", "security"),
    post("提学使", 10, "learning", "school"),
  ];
}
export const officeJobs = (s: CareerState) => [
  ...allowedJobs(s, false),
  ...allowedJobs(s, true),
];
export const staffLimit = (s: CareerState) => {
  const level = levelOfOffice(s);
  const quota =
    level >= 17
      ? 72
      : level >= 16
        ? 64
        : level >= 15
          ? 56
          : level >= 13
            ? 40
            : level >= 11
              ? 28
              : level >= 5
                ? 16
                : 12;
  return Math.max(quota, 2 * officeJobs(s).length);
};
export function jobBonus(s: CareerState, job: Job) {
  const entry = s.expansion?.government?.bureau?.staff.find(
    (a) => a.job === job.name && a.martial === job.military,
  );
  if (!entry) return 0;
  const p = s.people.find((x) => x.id === entry.id);
  return p ? Math.floor(p.abilities[job.ability] / 20) : 0;
}
