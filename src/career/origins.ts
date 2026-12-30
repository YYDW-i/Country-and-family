import {
  calendar,
  oldCalendar,
  area,
  homeDefault,
  plan,
  markDate,
  checkCalendar,
  finishPhase,
  resumeJourney,
  lands,
  seasonDate,
} from "./journey";
import { practical } from "./trials";
import { enlistment, enlist } from "./campLife";
import { z } from "zod";
import { POSITIONS, RANKS } from "./catalog";
import { generateTasks } from "./engine";
import { createFullCareer } from "./fullCareer";
import { onGovernmentAppointment } from "./government";
import { commissionSoldier } from "./military";
import {
  decisions,
  ended,
  patrol,
  skills,
  skirmishSchema,
  maximum,
} from "./skirmish";
import { missions, meritAt, rankOf, ranks, letters } from "./frontier";
import type { Ability, CareerState, CreateCareerOptions } from "./types";

export const EXAMS = [
  [
    "县试",
    "县署 · 童试第一关",
    "由知县主持。辨明句读，取得赴府应试的资格。",
    "准赴府试",
  ],
  [
    "府试",
    "府学 · 童试第二关",
    "知府考察经义。思考一句话在日常生活中怎么做。",
    "准赴院试",
  ],
  [
    "院试",
    "学宫 · 童试第三关",
    "提学官考校。过关即入学，成为生员，俗称秀才。",
    "生员",
  ],
  [
    "科试",
    "学宫 · 乡试资格",
    "提学官考选生员。合格者才可赴省城应秋闱。",
    "准赴乡试",
  ],
  [
    "乡试 · 首场",
    "省城贡院 · 秋八月",
    "三年一科，先试经义。三场合评，逢初九、十二、十五入场。",
    "",
  ],
  [
    "乡试 · 二场",
    "省城贡院 · 秋八月",
    "试文书与判断。次序关乎一县百姓的生计。",
    "",
  ],
  [
    "乡试 · 三场",
    "省城贡院 · 秋八月",
    "试策问。三场合格登桂榜，第一名为解元。",
    "举人",
  ],
  [
    "会试 · 首场",
    "京师礼部 · 次年春",
    "各省举人汇聚京师，共试三场。先考经义。",
    "",
  ],
  ["会试 · 二场", "京师礼部 · 春闱", "试拟公文，先分清轻重缓急。", ""],
  [
    "会试 · 三场",
    "京师礼部 · 春闱",
    "试经世之策。录取称贡士，第一名为会元。",
    "贡士",
  ],
  ["殿试", "大殿 · 御前策问", "天子问治国之道。只定甲第，不再黜落。", "进士"],
] as const;
export const STUDIES = [
  ["校勘经书", "学识", "learning"],
  ["沙盘理政", "政务", "administration"],
  ["辨义明理", "洞察", "insight"],
] as const;
type Puzzle = {
  title: string;
  options: string[];
  note: string;
  order: boolean;
};
const sort = (title: string, words: string, note: string): Puzzle => ({
  title,
  options: words.split("／"),
  note,
  order: true,
});
const choose = (
  title: string,
  best: string,
  next: string,
  last: string,
  note: string,
): Puzzle => ({ title, options: [best, next, last], note, order: false });
const books = [
  sort(
    "《论语》· 学习之道",
    "学而／时习之／不亦／说乎",
    "温习有时，学而有得，因而喜悦。",
  ),
  sort("《大学》· 修身", "修身／齐家／治国／平天下", "由己及人，由家而国。"),
  sort(
    "《论语》· 师友",
    "三人行／必有我师焉／择其善者而从之／其不善者而改之",
    "先言师友，再说效法和自省。",
  ),
  sort(
    "《孟子》· 得道",
    "天时／不如地利／地利／不如人和",
    "从天时推及地利，最后归于人和。",
  ),
  sort(
    "《论语》· 知与行",
    "知之者／不如好之者／好之者／不如乐之者",
    "从知晓，到喜好，再到以此为乐。",
  ),
];
const affairs = [
  sort(
    "堤坝将溃，按救急先后排定四道手令",
    "鸣锣示警／疏散沿岸百姓／清点安置人数／按册发给口粮",
    "先保人命，再依安置名册发粮。",
  ),
  sort(
    "赈粮自仓至户，排定留凭手续",
    "核定户数／依户开票／凭票领粮／回收凭票销账",
    "户数决定票数，领粮后凭票销账。",
  ),
  sort(
    "两县争水，按证据拟定分水章程",
    "勘察水源／按流量拟草案／两县会签定稿／张榜施行",
    "先勘察，后立约，最后公布。",
  ),
  sort(
    "修复驿路，请按工序拟牒",
    "查明损毁／据损毁估价／照价发包／查验交工",
    "估价与验收都要有据可查。",
  ),
];
const lessons = [
  choose(
    "何者最合“知之为知之，不知为不知”？",
    "在呈文中标明存疑的数字，另请勘验",
    "先不呈报，等所有疑点都查清",
    "依照往年数目补齐空栏",
    "如实区分所知与未知，不耽误急报。",
  ),
  choose(
    "何者最合“君子和而不同”？",
    "说明分歧，再就共同目标议定办法",
    "各行其是，暂不相争",
    "随声附和以免冲突",
    "能与人合作，也保有自己的判断。",
  ),
  choose(
    "“民为贵，社稷次之”如何用于荒年？",
    "暂停非急工役，开仓赈饥并留种粮",
    "只缓征今年的田赋",
    "加派劳役，先把牌楼竣工",
    "既解燃眉之急，也顾明春播种。",
  ),
  choose(
    "河道改流，两岸均有良田。当先做什么？",
    "同勘上下游，测算两岸损益并公示",
    "先听取本县乡绅的陈情",
    "只按短期税收多寡裁断",
    "流域水利不可把风险转嫁给邻县。",
  ),
  choose(
    "守将报捷，粮册却少了两成。如何处置？",
    "核对军令、运单与实收，再分赏罚",
    "先补足守军军粮，待战后复核",
    "为鼓舞士气，径销全部缺额",
    "奖功与核账并行，给前线留下供给和凭证。",
  ),
];
const syllabus: Partial<Record<number, Puzzle>> = {
  0: sort("《论语》· 文之谥", "敏而／好学／不耻／下问", "向学不分尊卑。"),
  4: sort(
    "《孟子》· 推恩",
    "老吾老／以及人之老／幼吾幼／以及人之幼",
    "由家中的长幼推及众人。",
  ),
  10: choose(
    "边境旱灾，国库仅够三月。如何让民安、兵足、国用可继？",
    "先赈急户，分段雇民修渠，核实军需再调邻仓",
    "暂免灾区一年赋税，鼓励富户施粥",
    "优先足兵，按户加派同额军粮",
    "上策兼顾眼前救济、恢复生产与军粮来源。",
  ),
};
export const originSchema = z.discriminatedUnion("path", [
  z.strictObject({
    path: z.literal("civil"),
    calendar,
    marks: z.array(z.int().min(0).max(100)).max(EXAMS.length),
    study: z.tuple([
      z.int().nonnegative(),
      z.int().nonnegative(),
      z.int().nonnegative(),
    ]),
    retries: z.int().nonnegative(),
    feedback: z.string().max(320),
  }),
  z.strictObject({
    path: z.literal("martial"),
    version: z.literal(2),
    camp: enlistment,
    stage: z.int().min(0).max(missions.length),
    drills: skills,
    choices: decisions,
    hard: z.boolean(),
    kills: z.int().nonnegative(),
    traces: z.array(z.int().nonnegative()).max(missions.length),
    battle: skirmishSchema.nullable(),
    attempts: z.int().nonnegative(),
    feedback: z.string().max(320),
  }),
]);
export type Origin = z.infer<typeof originSchema>;
export type Scholar = Extract<Origin, { path: "civil" }>;
export function validateOrigin(s: CareerState) {
  const p = originSchema.parse(s.prologue);
  if (
    !s.expansion ||
    s.month !== 1 ||
    s.player.positionId ||
    s.expansion.military.office ||
    s.expansion.military.pending ||
    s.tasks.length ||
    s.appointments.length ||
    s.expansion.government.dockets.length
  )
    throw Error("启程卷宗已有任书或公务");
  if (p.path === "martial") {
    const b = p.battle,
      chosen = Math.ceil((p.stage + (b ? 1 : 0)) / 3);
    if (
      p.camp.tales.length > p.stage + 1 ||
      p.camp.bond !== p.camp.tales.filter((n) => !n).length ||
      p.camp.day <= p.camp.tales.length ||
      p.traces.some(
        (k, i) => k >= p.stage || (i > 0 && p.traces[i - 1] >= k),
      ) ||
      s.player.militaryMerit !== meritAt(p.stage) ||
      p.choices.length < chosen ||
      p.choices.length > Math.min(rankOf(p.stage) + 1, 4) ||
      p.drills.reduce((a, v) => a + v, 0) > p.stage
    )
      throw Error("军旅履历不符");
    if (b) {
      const mission = missions[p.stage],
        spec = mission?.points[b.point],
        start = patrol(
          b.stage,
          p.attempts,
          p.drills,
          p.choices,
          p.hard,
          p.camp,
        );
      if (
        b.stage !== p.stage ||
        !spec ||
        b.choices.join() !== p.choices.join() ||
        b.drills.join() !== p.drills.join() ||
        b.hard !== p.hard ||
        (b.party.length === 1 && b.order !== "随行") ||
        b.party.length !== start.party.length ||
        b.party.some((v, j) => v.max !== start.party[j].max || v.hp > v.max) ||
        b.speed !== start.speed ||
        b.assists > b.kills ||
        b.maxHp !== start.maxHp ||
        b.hp > b.maxHp ||
        b.capacity !== start.capacity ||
        b.durability > b.capacity ||
        b.enemies.map((e) => e.kind).join("") !== spec[2] ||
        b.enemies.some(
          (e) => e.max !== maximum(e.kind, b.stage, b.hard) || e.hp > e.max,
        ) ||
        b.kills !==
          mission.points
            .slice(0, b.point)
            .reduce((n, q) => n + q[2].length, 0) +
            b.enemies.filter((e) => !e.hp).length ||
        (b.won &&
          (!b.hp ||
            b.enemies.some((e) => e.hp) ||
            b.point !== mission.points.length - 1 ||
            (!!b.capacity && !b.durability)))
      )
        throw Error("哨战关卡不符");
    }
  }
  if (p.path === "civil") checkCalendar(p, s);
  if (p.path === "civil")
    for (const [i, m] of p.marks.entries())
      if (!passed(p.marks.slice(0, i + 1), i) || m < 24)
        throw Error("科名与应试记录不符");
}
export function startPath(options: CreateCareerOptions, path: Origin["path"]) {
  const s = createFullCareer({ ...options, gender: "male" });
  const home = area.parse(options.home ?? (path === "civil" ? homeDefault : 3));
  s.player.positionId = null;
  s.ui.scene = "town";
  s.tasks = [];
  s.appointments = [];
  const g = s.expansion!.government;
  g.termOfficeId = null;
  g.dockets = [];
  s.prologue =
    path === "civil"
      ? {
          path,
          calendar: oldCalendar(0, home),
          marks: [],
          retries: 0,
          study: [0, 0, 0],
          feedback: "",
        }
      : {
          path,
          version: 2,
          camp: enlist(home, area.parse(options.post ?? 3)),
          stage: 0,
          attempts: 0,
          battle: null,
          feedback: "",
          drills: [0, 0, 0, 0],
          choices: [],
          hard: false,
          kills: 0,
          traces: [],
        };
  resumeJourney(s);
  return s;
}
function boost(s: CareerState, k: Ability, n: number) {
  s.player.abilities[k] = Math.min(100, s.player.abilities[k] + n);
}
export function paper(p: Scholar, study: number | null) {
  const puzzle =
    study === null
      ? syllabus[p.marks.length]
      : [books, affairs, lessons][study][
          p.study[study] % [books, affairs, lessons][study].length
        ];
  if (!puzzle) throw Error("没有待交的试卷");
  const n = puzzle.options.length;
  const seed =
    (study === null ? p.marks.length + p.retries : p.study[study]) + 1;
  const choices = puzzle.options.map(
    (_, i) => (seed + (seed % 2 ? -i : i) + n) % n,
  );
  if (puzzle.order && choices.every((v, i) => v === i)) choices.reverse();
  return { ...puzzle, choices };
}
export function foundation(s: CareerState) {
  const a = s.player.abilities;
  return Math.min(
    40,
    Math.round((a.learning * 2 + a.administration + a.insight) / 5),
  );
}
export const threshold = [60, 60, 64, 66, 68, 68, 68, 73, 73, 73, 0];
function mean(marks: number[], end: number) {
  return Math.round(marks.slice(end - 3, end).reduce((n, m) => n + m, 0) / 3);
}
function passed(marks: number[], i: number) {
  return i < 4
    ? marks[i] >= threshold[i]
    : i === 6 || i === 9
      ? mean(marks, i + 1) >= threshold[i]
      : true;
}
export function degrees(m: number[]) {
  return (
    [
      m.length >= 3 && "生员",
      m.length >= 7 && (mean(m, 7) >= 95 ? "解元" : "举人"),
      m.length >= 10 && (mean(m, 10) >= 95 ? "会元" : "贡士"),
    ]
      .filter(Boolean)
      .join(" · ") || "童生"
  );
}
export function honours(m: number[]) {
  if (m.length !== EXAMS.length) throw Error("尚未完成殿试");
  const score = Math.round(
    m[10] * 0.6 + mean(m, 10) * 0.25 + mean(m, 7) * 0.15,
  );
  const title =
    score >= 98
      ? "状元"
      : score >= 95
        ? "榜眼"
        : score >= 92
          ? "探花"
          : score >= 78
            ? "二甲 · 进士出身"
            : "三甲 · 同进士出身";
  const first = score >= 92;
  return {
    score,
    triple: title === "状元" && mean(m, 7) >= 95 && mean(m, 10) >= 95,
    title,
    first,
    award: first ? "一甲 · 进士及第" : "金榜题名",
    office: 5,
  };
}
function written(p: Scholar, study: number | null, picks: number[]) {
  if (study !== null && (!Number.isInteger(study) || study < 0 || study > 2))
    throw Error("没有这门课业");
  const q = paper(p, study);
  if (
    picks.length !== (q.order ? q.options.length : 1) ||
    new Set(picks).size !== picks.length ||
    !picks.every((i) => q.choices.includes(i))
  )
    throw Error("请先完成试题");
  const quality = q.order
    ? picks.filter((v, i) => v === i).length / 4
    : [1, 0.55, 0][picks[0]];
  return {
    quality,
    note:
      quality === 1
        ? q.note
        : "可取之解为「" +
          (q.order ? q.options.join(" → ") : q.options[0]) +
          "」。" +
          q.note,
  };
}
export function submitPaper(
  state: CareerState,
  study: number | null,
  picks: number[],
) {
  const s = structuredClone(state),
    p = s.prologue;
  if (p?.path !== "civil" || p.marks.length >= EXAMS.length)
    throw Error("当前不能交卷");
  const info = plan(s);
  if (study === null && (!info.ok || s.voyage?.admitted !== info.i))
    throw Error("考期、地点或课业尚不符合入场要求");
  const { quality, note } =
    study !== null || [0, 4].includes(info.i)
      ? written(p, study, picks)
      : practical(s, picks);
  if (study !== null) {
    if (info.locked) throw Error("封场期间不可离席研习");
    const missed = info.remaining === 0 && s.ap === 1;
    const [, , key] = STUDIES[study],
      old = s.player.abilities[key];
    boost(s, key, quality === 1 ? 7 : 3);
    p.study[study]++;
    p.feedback =
      STUDIES[study][1] +
      " +" +
      (s.player.abilities[key] - old) +
      " · " +
      note +
      (missed ? " 此期已过，请查下科考期。" : "");
    finishPhase(s);
    return s;
  }
  const i = p.marks.length,
    score = Math.min(
      100,
      Math.max(24, foundation(s)) + Math.round(60 * quality),
    );
  p.marks.push(score);
  boost(
    s,
    i % 3 === 0 ? "learning" : i % 3 === 1 ? "insight" : "administration",
    3,
  );
  const group = i === 6 || i === 9;
  const result =
    EXAMS[i][0] +
    " " +
    score +
    " 分" +
    (group ? " · 三场均分 " + mean(p.marks, i + 1) : "");
  const pass = passed(p.marks, i);
  if (!pass) {
    p.marks.splice(group ? i - 2 : i);
    p.retries++;
    p.feedback = result + " · 未取，保留功名与所学，请查下科考期。" + note;
  } else p.feedback = result + " · " + (EXAMS[i][3] || "已封卷") + "。" + note;
  markDate(p, i, pass);
  finishPhase(s);
  return s;
}
export type Soldier = Extract<Origin, { path: "martial" }>;
export function prepare(
  state: CareerState,
  action: "choice" | "drill" | "hard" | "start",
  index = 0,
) {
  const s = structuredClone(state),
    p = s.prologue;
  if (p?.path !== "martial" || p.battle || p.stage === missions.length)
    throw Error("当前不能整备");
  const chapter = rankOf(p.stage);
  if (action === "choice") {
    if (p.choices.length !== chapter || (index !== 0 && index !== 1))
      throw Error("此事已有定论");
    p.choices.push(index);
    finishPhase(s);
  } else if (action === "drill") {
    if (
      !(p.drills[index] < 3) ||
      p.drills.reduce((v, n) => v + n, 0) >= p.stage
    )
      throw Error("没有可用的修习点");
    p.drills[index]++;
    finishPhase(s);
  } else if (action === "hard") p.hard = !p.hard;
  else {
    if (p.choices.length !== chapter + 1) throw Error("请先与同袍商议");
    p.battle = patrol(p.stage, p.attempts, p.drills, p.choices, p.hard, p.camp);
  }
  return s;
}
export function concludePatrol(state: CareerState) {
  const s = structuredClone(state),
    p = s.prologue;
  if (p?.path !== "martial" || !p.battle || !ended(p.battle))
    throw Error("哨战尚未结束");
  const b = p.battle;
  if (b.won) {
    const m = missions[p.stage],
      chapter = rankOf(p.stage);
    if (b.found) p.traces.push(p.stage);
    p.kills += b.kills;
    p.stage++;
    p.attempts = 0;
    const promoted = chapter !== rankOf(p.stage);
    boost(s, "leadership", promoted ? 2 : 1);
    s.player.militaryMerit = meritAt(p.stage);
    p.feedback = m.end + (promoted ? " 晋为" + ranks[chapter + 1] + "。" : "");
    if (p.stage % 3 === 1)
      p.feedback += " " + letters[chapter].echo[p.choices[chapter]];
  } else {
    p.attempts++;
    p.feedback =
      (!b.hp ? "同袍把你背回了营地。" : "守护目标已失，撤回营地重整。") +
      " 再战体力 +" +
      Math.min(p.attempts * 10, 30) +
      "，保留已得战功。";
  }
  finishPhase(s);
  p.camp.kit = [false, false, false];
  p.battle = null;
  return s;
}
export function appoint(state: CareerState) {
  const s = structuredClone(state),
    p = s.prologue;
  if (!p) throw Error("已授官");
  s.ui.scene = "town";
  const family = s.expansion!.life;
  const home =
    family.residence ??
    "county-" + (p.path === "civil" ? p.calendar.home : p.camp.home);
  family.residence = home === "county-8" ? "linchuan" : home;
  if (s.voyage) {
    s.voyage.city = "linchuan";
    delete s.voyage.to;
    delete s.voyage.admitted;
    delete s.voyage.metThisMonth;
  }
  if (p.path === "martial") {
    if (p.stage !== missions.length || p.battle)
      throw Error("须历经四章十二战");
    return commissionSoldier(s);
  }
  // Arrive on the first available morning. An afternoon appointment must not
  // create urgent cases after the clerks have already gone home.
  if (s.ap !== 4) {
    s.ap = 1;
    finishPhase(s);
  }
  const h = honours(p.marks),
    role = POSITIONS[h.office];
  delete s.prologue;
  s.player.rankId = role.rankId;
  s.player.positionId = role.id;
  s.player.trust = role.minTrust + (h.first ? 5 : 0);
  s.player.abilities.administration = Math.max(
    s.player.abilities.administration,
    role.minAbility,
  );
  s.history.push({
    id: "civil-debut",
    month: 1,
    kind: "appointment",
    text:
      lands[p.calendar.home][0] +
      "籍，" +
      seasonDate(s) +
      "题名 · " +
      degrees(p.marks) +
      " · " +
      (h.triple ? "连中三元 · 状元" : h.title) +
      "，授" +
      RANKS[h.office].name +
      role.name,
  });
  generateTasks(s);
  s.tasks = s.tasks.slice(0, 1);
  return onGovernmentAppointment(s);
}
