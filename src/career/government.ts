import { spendStrength } from "./vitality";
import { validateParties } from "./parties";
import {
  debit,
  installMandate,
  settleMandate,
  mandateSchema,
  getMandate,
} from "./mandate";
import { civilPath, nextCivil } from "./catalog";
import { POSITIONS, RANKS } from "./catalog";
import { affairs, affairsSchema } from "./aid";
import { grade } from "./grades";
import { fullOfficeName, districts } from "./mandate";
import { travelCities } from "./journey";
import {
  applyStaff,
  bureauSchema,
  reconcileStaff,
  validateBureau,
} from "./departments";
import { checkDuty, clockIn } from "./workday";
import { specialtyEffects } from "./life";
import type { Duty } from "./lifeTypes";
import type {
  AppointmentOffer,
  CareerState,
  CountyIndicators,
  Position,
} from "./types";
import type {
  CountyId,
  DocketKind,
  DocketPayload,
  GovernmentDocket,
  GovernmentFollowup,
  GovernmentRecord,
  GovernmentReport,
  GovernmentState,
  LocationId,
  WorkbenchGroup,
} from "./governmentTypes";

export const GOVERNMENT_LOCATIONS: {
  id: LocationId;
  name: string;
  fare: number;
}[] = [
  { id: "linchuan", name: "临川县", fare: 6 },
  { id: "yongan", name: "永安县", fare: 6 },
  { id: "linjiang", name: "临江县", fare: 6 },
  { id: "capital", name: "京城", fare: 12 },
  { id: "frontier", name: "边镇", fare: 10 },
];
export const GOVERNMENT_GROUPS: Record<WorkbenchGroup, string> = {
  clerical: "案牍与仓曹",
  county: "县署治理",
  prefecture: "郡署核查",
  region: "州域统筹",
  ministry: "中枢部务",
  council: "朝堂议政",
};
const KIND_MIN: Record<DocketKind, number> = {
  priority: 0,
  evidence: 0,
  patrol: 2,
  engineering: 2,
  grain: 7,
  evaluation: 6,
  policy: 8,
  coordination: 8,
  council: 15,
};
const KINDS = Object.keys(KIND_MIN) as DocketKind[];
const groups: WorkbenchGroup[] = [
  "clerical",
  "county",
  "prefecture",
  "region",
  "ministry",
  "council",
];
const countyIds: CountyId[] = ["linchuan", "yongan", "linjiang"];
const finiteInt = (v: unknown, min = 0, max = 100000000) =>
  Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= max;
const clamp = (v: number) => Math.max(0, Math.min(100, v));
const pending = (d: GovernmentDocket) =>
  d.status === "pending" || d.status === "overdue";
const office = (s: CareerState) =>
  POSITIONS.find((p) => p.id === s.player.positionId);
export const governmentLevel = (s: CareerState) =>
  RANKS.find((r) => r.id === office(s)?.rankId)?.level ?? -1;
export const governmentGroup = (s: CareerState) =>
  groups[Math.floor(Math.max(0, governmentLevel(s)) / 3)];
import { caseFor, ruling, validateHearings } from "./hearings";
export function governmentState(s: CareerState): GovernmentState {
  const g = (
    s as CareerState & { expansion?: { government?: GovernmentState } }
  ).expansion?.government;
  if (!g || g.version !== 1) throw new Error("政务卷宗尚未初始化");
  return g;
}
function log(
  s: CareerState,
  text: string,
  kind: "task" | "appointment" | "month" = "task",
) {
  s.history.push({
    id: `government-${s.month}-${s.history.length}`,
    month: s.month,
    kind,
    text,
  });
}
function activeLocation(s: CareerState, id = s.player.positionId): LocationId {
  return POSITIONS.find((p) => p.id === id)?.location === "京城"
    ? "capital"
    : "linchuan";
}
function checkAction(s: CareerState) {
  const expansion = (
    s as unknown as {
      expansion?: {
        military?: { pending?: unknown };
        life?: { ending?: unknown };
      };
    }
  ).expansion;
  if (expansion?.military?.pending)
    throw new Error("战役尚未返回，不能处理外层政务");
  if (expansion?.life?.ending)
    throw new Error("生涯已写成终章，不能继续消耗行动");
  if (s.ap <= 0) throw new Error("本月时段已用尽");
}
function syncCounty(s: CareerState) {
  const g = governmentState(s);
  const c = g.counties[g.activeCountyId];
  c.treasury = s.treasury.county;
  c.indicators = { ...s.county };
}
function applyCounty(
  s: CareerState,
  county: CountyId,
  delta: Partial<CountyIndicators>,
) {
  const g = governmentState(s);
  const c = g.counties[county];
  for (const k of Object.keys(delta) as (keyof CountyIndicators)[])
    c.indicators[k] = clamp(c.indicators[k] + delta[k]!);
  if (county === g.activeCountyId) s.county = { ...c.indicators };
}
function refreshVacancies(s: CareerState) {
  const g = governmentState(s),
    quarter = Math.floor((s.month - 1) / 3);
  if (g.lastVacancyQuarter === quarter) return;
  g.lastVacancyQuarter = quarter;
  g.vacancies = POSITIONS.filter((_, i) => civilPath.includes(i))
    .flatMap((p) =>
      (p.location === "京城"
        ? ["capital" as LocationId]
        : p.id === "commissioner"
          ? countyIds.slice(0, 2)
          : p.id === "censor-general"
            ? countyIds.slice(0, 1)
            : countyIds
      ).map((locationId) => ({
        id: `vacancy-${quarter}-${p.id}-${locationId}`,
        positionId: p.id,
        locationId,
        month: quarter * 3 + 1,
        expiresMonth: quarter * 3 + 3,
        filled: false,
      })),
    )
    .filter(
      (v) =>
        v.positionId !== s.player.positionId ||
        v.locationId !== g.officeLocationId,
    );
}
export function initializeGovernment(state: CareerState): CareerState {
  const existing = (
    state as CareerState & { expansion?: { government?: GovernmentState } }
  ).expansion?.government;
  if (existing?.version === 1) return state;
  const s = structuredClone(state);
  const g: GovernmentState = {
    version: 1,
    locationId: activeLocation(s),
    officeLocationId: activeLocation(s),
    activeCountyId: "linchuan",
    counties: {
      linchuan: {
        name: "临川县",
        grain: 500,
        treasury: s.treasury.county,
        indicators: { ...s.county },
      },
      yongan: {
        name: "永安县",
        grain: 200,
        treasury: 920,
        indicators: {
          livelihood: 50,
          security: 55,
          waterworks: 45,
          education: 40,
        },
      },
      linjiang: {
        name: "临江县",
        grain: 80,
        treasury: 680,
        indicators: {
          livelihood: 38,
          security: 52,
          waterworks: 35,
          education: 43,
        },
      },
    },
    dockets: [],
    settledDocketIds: [],
    records: [],
    reports: [],
    followups: [],
    evaluations: [],
    nationalBudget: {
      monthlyLimit: office(s)?.budgetLimit ?? 0,
      spentMonth: s.month,
      spent: 0,
    },
    termStartMonth: Math.max(1, s.month - s.player.tenure),
    termOfficeId: s.player.positionId,
    lastSettledMonth: s.month - 1,
    lastVacancyQuarter: -1,
    vacancies: [],
  };
  // 初始国库为独立的国家财政底数，不从家财、县库或军费搬入。
  if (s.treasury.national === 0) s.treasury.national = 6000;
  const target = s as unknown as { expansion: Record<string, unknown> };
  target.expansion = { ...(target.expansion ?? {}), government: g };
  refreshVacancies(s);
  return generateDocket(s);
}
export function availableDocketKinds(s: CareerState): DocketKind[] {
  const level = governmentLevel(s);
  // 地方只收辖地内来文。中央尚书专办本部，跨省议政由总督、宰相受理。
  if (level === 16) {
    const i = getMandate(s).portfolio;
    return [
      "priority",
      "evidence",
      ...([
        ["evaluation"],
        ["grain"],
        ["policy"],
        ["patrol"],
        ["evidence"],
        ["engineering"],
      ][i] ?? []),
    ] as DocketKind[];
  }
  return KINDS.filter(
    (k) =>
      KIND_MIN[k] <= level &&
      (![11, 13].includes(level) ||
        !["grain", "coordination", "policy"].includes(k)),
  );
}
const MATERIALS: Record<
  DocketKind,
  Pick<GovernmentDocket, "title" | "speaker" | "dialogue" | "materials">
> = {
  priority: {
    title: "来文急缓与签批分流",
    speaker: "许怀瑾",
    dialogue:
      "河汛只剩一周，户册两周，拨款申请四周。急件先办，超出任书的拨款须交上级；请把三封来文排定。",
    materials: [
      {
        id: "flood",
        label: "东堤急报",
        text: "期限1周；核实险段并报县令",
        value: 1,
        permission: 0,
      },
      {
        id: "register",
        label: "新户归档",
        text: "期限2周；县署书办可办",
        value: 2,
        permission: 0,
      },
      {
        id: "grant",
        label: "赈济拨款",
        text: "期限4周；县令以上签批，低阶应交上级",
        value: 4,
        permission: 5,
      },
    ],
  },
  evidence: {
    title: "田界文契听证",
    speaker: "程守言",
    dialogue:
      "陶望山主张旧田归己，江如晦持一纸新契反驳。两份文契印记不同，单凭抄件不能定罪。请选听证材料，再决定补勘、复审或裁断。",
    materials: [
      {
        id: "copy",
        label: "江如晦的新契抄件",
        text: "无骑缝印，所用县印晚于契上纪年",
      },
      {
        id: "seal",
        label: "许怀瑾保管的印鉴底簿",
        text: "旧契骑缝印与当年底簿一致，新契印章年代不合",
      },
      {
        id: "witness",
        label: "里正方守正证言",
        text: "两户曾约定以旧河道为界，去年水改道",
      },
      {
        id: "rumour",
        label: "集市传言",
        text: "有人说新契系伪造，但没有见到制作过程",
      },
    ],
  },
  patrol: {
    title: "市集与河岸巡查排班",
    speaker: "陆景行",
    dialogue:
      "本月只有三班衙役。市集人多需两班，河岸至少一班；集中一处会漏巡。每班县库支三两，下一月看覆盖效果。",
    materials: [
      {
        id: "market",
        label: "市集",
        text: "需要2班；缺班将增加盗窃",
        value: 2,
      },
      { id: "river", label: "河岸", text: "需要1班；缺班将漏查险情", value: 1 },
      {
        id: "staff",
        label: "可用人手",
        text: "总共3班，禁止重复排班",
        value: 3,
      },
    ],
  },
  engineering: {
    title: "东堤工料与工期审议",
    speaker: "顾清和",
    dialogue:
      "东堤有三种做法：补缝省钱但只能撑过眼前，分段修补兼顾工期，重修最稳却慢。请按实存库银选择，签批即付，效果按工期兑现。",
    materials: [
      {
        id: "patch",
        label: "抢补裂缝",
        text: "20两，1月；河工+2，残留风险较高",
        value: 20,
      },
      {
        id: "staged",
        label: "分段夯实",
        text: "80两，2月；河工+8，民生+2",
        value: 80,
      },
      {
        id: "rebuild",
        label: "改线重修",
        text: "160两，3月；河工+15，施工期民生-2",
        value: 160,
      },
      {
        id: "request",
        label: "上呈增援",
        text: "不支县库；县令接收申请，1月后复查，仅记2点河工进展",
        value: 0,
      },
    ],
  },
  grain: {
    title: "三县互济调粮签单",
    speaker: "沈怀远",
    dialogue:
      "临江县粮紧。每一石都要从来源仓扣、向接收仓入；多张签单同时核验，不能把同一批余粮拨两次。每次最多调200石。",
    materials: [
      {
        id: "linchuan",
        label: "临川仓",
        text: "查右侧现存粮册；保留至少80石口粮",
      },
      {
        id: "yongan",
        label: "永安仓",
        text: "查右侧现存粮册；保留至少80石口粮",
      },
      {
        id: "linjiang",
        label: "临江仓",
        text: "请求粮食120石；需可追溯来源仓",
      },
    ],
  },
  evaluation: {
    title: "官员实绩考评",
    speaker: "程守言",
    dialogue:
      "考语须引本局实际办件，不能把上级的功劳写给属员。勾选办件证据再拟褒奖、留任或复查；没有办件的官员不能凭空授优。",
    materials: [
      {
        id: "records",
        label: "履职原始记录",
        text: "下表取自已结公务的责任人、期限、评分及支出；仅选择该官的记录",
      },
      {
        id: "standard",
        label: "考评尺度",
        text: "均分75以上且无逾期可举优；低于60或逾期须复查；无记录只能留任待考",
      },
    ],
  },
  policy: {
    title: "赋税与赈济政策听证",
    speaker: "周砚秋",
    dialogue:
      "宋明仪请减轻百姓负担，户部却忧国库不足。救济即时花钱，修渠见效较慢，加征可补国库但伤民生。决定将留下后续核验，不能只看当月。",
    materials: [
      {
        id: "relief",
        label: "仓赈减负",
        text: "任所库银120两；1月后临川、临江民生各+6",
        value: 120,
      },
      {
        id: "canal",
        label: "修渠代赈",
        text: "任所库银180两；2月后临川、永安河工各+8、民生各+3",
        value: 180,
      },
      {
        id: "levy",
        label: "临时加征",
        text: "不预支；下月国库+150两、三县民生各-5",
        value: 0,
      },
      {
        id: "defer",
        label: "暂缓征议",
        text: "不支公款；下月民生-1，保留财政余量",
        value: 0,
      },
    ],
  },
  coordination: {
    title: "跨县河运联合督办",
    speaker: "沈怀远",
    dialogue:
      "永安的运粮船等临江清淤，两县都说责任不在自己。请指定一名实际在任官员，定一至三月内的复查期限；核对材料才能提出可执行的联合方案。",
    materials: [
      {
        id: "yongan-report",
        label: "永安船期",
        text: "运粮船下月到，延期一月尚能衔接；再迟会错过汛前窗口",
      },
      {
        id: "linjiang-report",
        label: "临江清淤回执",
        text: "已完成六成，20两可补齐人手；需郡署指定统一负责人",
      },
      {
        id: "joint",
        label: "联合督办",
        text: "支国库20两，按责任人与复查月追踪；及时清淤改善两县河工",
      },
    ],
  },
  council: {
    title: "朝会议程与复议",
    speaker: "周砚秋",
    dialogue:
      "朝中同列请求赈济，边镇林知衡请整备。请明确先议哪项、交哪个部门负责，并设复查月。合议批准才拨款；复议退回修改，不立即扣款。",
    materials: [
      {
        id: "relief",
        label: "三县赈济",
        text: "任所库银200两，由户部负责，优先保障民生",
        value: 200,
      },
      {
        id: "frontier",
        label: "边镇转运",
        text: "任所库银160两，由兵部负责；临江运道治安改善",
        value: 160,
      },
      {
        id: "reconsider",
        label: "复议条款",
        text: "不立即拨款，责任部门按指定月补交方案；本轮民生-1",
      },
    ],
  },
};
const cases = [
  [
    "义仓失钥",
    "库门未破，粮袋却少了六只。先查何人领过钥匙，别听街头传言。",
    "交钥簿",
    "昨日辰时暂交给修仓木匠，归还时有两人签押",
    "守仓人证词",
    "辰时搬出六袋，交木匠垫高潮湿的门槛",
    "木匠交回垫门袋，粮食已过秤归仓",
  ],
  [
    "重收渡资",
    "渡船收了两回钱，船家说一回是替邻船收的。请核实渡口当天有几艘船。",
    "码头船簿",
    "当日封航半天，仅一艘船获准往返",
    "艄公口供",
    "隔壁的船整日在岸上补洞",
    "多收的渡资一一退回，渡口挂出了价目牌",
  ],
  [
    "失名的试卷",
    "封签掉在考棚外。两家人都说那张卷子是自家孩子的，先查交卷次序。",
    "收卷底册",
    "末卷编号乙九，墨迹上盖有收卷印",
    "巡场人证言",
    "乙九号交卷最迟，风掀起了案角的封签",
    "考官对上卷号，考生得以复核成绩",
  ],
  [
    "茶行假秤",
    "茶农说茶行把秤砣换轻了，掌柜却说新秤昨晚才开封。",
    "比秤记录",
    "新秤和官秤同称，差有二钱",
    "铜匠证言",
    "旧砣有刻痕，送验的却是无痕新砣",
    "两副秤都经复验，茶行补齐了短少的货钱",
  ],
];
const evidenceOutcomes: Record<string, string> = Object.fromEntries(
  cases.map((row) => [row[0], row[6]]),
);
export function generateDocket(state: CareerState): CareerState {
  if (!office(state)) return state;
  const s = structuredClone(state),
    g = governmentState(s),
    kinds = availableDocketKinds(s);
  if (
    g.dockets.some(
      (d) =>
        d.month === s.month &&
        d.officeId === s.player.positionId &&
        d.locationId === g.officeLocationId,
    )
  )
    return state;
  const remaining = Math.max(
    0,
    2 - g.records.filter((r) => r.month === s.month).length,
  );
  if (remaining === 0) return state;
  // 新任书办只有两类卷宗。首月熟悉两样，往后隔月轮值，免去重复作业。
  const rotating = kinds.length === 2 && s.month > 1;
  const offset = rotating ? s.month % 2 : ((s.month - 1) * 2) % kinds.length;
  const selected = [
    ...new Set([kinds[offset], kinds[(offset + 1) % kinds.length]]),
  ].slice(0, rotating ? 1 : remaining);
  for (const [index, kind] of selected.entries()) {
    const data = structuredClone(MATERIALS[kind]);
    if (kind === "priority" && s.month > 1) {
      const variants = [
        ["义渡修缮", "船户换籍", "桥头赈米"],
        ["南渠清淤", "学籍勘误", "学田拨款"],
        ["义仓漏雨", "商户入册", "修仓请款"],
        ["驿桥塌陷", "驿户迁入", "车马贴补"],
      ];
      const labels =
        variants[
          g.dockets.filter((d) => d.kind === "priority").length %
            variants.length
        ];
      data.title = labels[0] + " · 三封急报";
      const deadlines = [
        [2, 4, 1],
        [4, 1, 2],
        [2, 1, 4],
        [1, 4, 2],
        [4, 2, 1],
      ][(s.month - 2) % 5];
      data.dialogue =
        "三封文书同日抵署。请按所剩期限从短到长排列，再查清拨款该由谁签。";
      data.materials.forEach((m, i) => {
        m.label = labels[i];
        m.value = deadlines[i];
        m.text =
          "期限" + m.value + "周；" + (i === 2 ? "县令以上签批" : "本署可办");
      });
    }
    if (kind === "evidence") {
      const n =
        g.dockets.filter((d) => d.month < s.month && d.kind === "evidence")
          .length %
        (cases.length + 1);
      if (n) {
        const [title, line, label, a, witness, b] = cases[n - 1];
        data.title = title;
        data.dialogue = line;
        data.materials = [
          { id: "seal", label, text: a },
          { id: "witness", label: witness, text: b },
          {
            id: "copy",
            label: "匿名手书",
            text: "纸上只写了一个姓氏，未署日期",
          },
          {
            id: "rumour",
            label: "邻巷闲谈",
            text: "隔着墙听见有人争吵，未见当事人",
          },
        ];
        const lead = data.materials.splice(0, n % 4);
        data.materials.push(...lead);
      }
    }
    if (
      kind === "patrol" &&
      g.dockets.filter((d) => d.month < s.month && d.kind === "patrol").length %
        2
    ) {
      data.title = "夜渡涨水 · 调派巡更";
      data.dialogue =
        "夜市已经散了，河埠却涨了水。给街口留一班，余下两班得守住渡船。";
      data.materials[0] = {
        id: "market",
        label: "街口",
        text: "需 1 班，护送归家行人",
        value: 1,
      };
      data.materials[1] = {
        id: "river",
        label: "渡船",
        text: "需 2 班，防止翻船",
        value: 2,
      };
    }
    g.dockets.push({
      ...data,
      id: `docket-${s.seed}-${s.month}-${s.player.positionId}-${g.officeLocationId}-${kind}`,
      month: s.month,
      dueMonth: s.month,
      urgent: index === 0,
      status: "pending",
      kind,
      group: governmentGroup(s),
      minLevel: KIND_MIN[kind],
      officeId: s.player.positionId!,
      locationId: g.officeLocationId,
      draft: {},
      result: "",
      score: null,
      resolvedMonth: null,
    });
  }
  return s;
}
function validatePayload(p: DocketPayload) {
  if (!p || typeof p !== "object" || Array.isArray(p))
    throw new Error("公务草稿格式无效");
  for (const key of ["selected", "order"] as const)
    if (
      p[key] !== undefined &&
      (!Array.isArray(p[key]) ||
        p[key]!.length > 1000 ||
        p[key]!.some((v) => typeof v !== "string") ||
        new Set(p[key]).size !== p[key]!.length)
    )
      throw new Error("文书或证据选择无效");
  for (const key of [
    "plan",
    "decision",
    "personId",
    "recommendation",
    "department",
  ] as const)
    if (
      p[key] !== undefined &&
      (typeof p[key] !== "string" || p[key]!.length > 100)
    )
      throw new Error("公务选项无效");
  if (
    p.assignments !== undefined &&
    (!p.assignments ||
      typeof p.assignments !== "object" ||
      Array.isArray(p.assignments) ||
      Object.values(p.assignments).some(
        (v) => typeof v !== "string" || v.length > 100,
      ))
  )
    throw new Error("排班或分流格式无效");
  if (p.reviewMonth !== undefined && !finiteInt(p.reviewMonth, 1, 12000))
    throw new Error("复查月份无效");
  if (
    p.transfers !== undefined &&
    (!Array.isArray(p.transfers) ||
      p.transfers.length > 6 ||
      p.transfers.some(
        (t) =>
          !t ||
          !countyIds.includes(t.from) ||
          !countyIds.includes(t.to) ||
          !finiteInt(t.amount, 1, 100000),
      ))
  )
    throw new Error("调粮签单格式无效");
}
function checkedDocket(s: CareerState, id: string) {
  const d = governmentState(s).dockets.find((d) => d.id === id);
  if (!d) throw new Error("公务卷宗不存在");
  if (
    d.officeId !== s.player.positionId ||
    governmentLevel(s) < d.minLevel ||
    !office(s)
  )
    throw new Error("当前任书没有此公务权限");
  if (d.locationId !== governmentState(s).officeLocationId)
    throw new Error("原任公务已移交，不可越权办理");
  return d;
}
export function saveDocketDraft(
  state: CareerState,
  id: string,
  payload: DocketPayload,
): CareerState {
  validatePayload(payload);
  const d = checkedDocket(state, id);
  if (!pending(d)) return state;
  const s = structuredClone(state);
  governmentState(s).dockets.find((d) => d.id === id)!.draft =
    structuredClone(payload);
  return s;
}
function spend(s: CareerState, amount: number) {
  debit(s, amount);
}
function follow(
  s: CareerState,
  d: GovernmentDocket,
  effect: Partial<GovernmentFollowup>,
) {
  const g = governmentState(s);
  g.followups.push({
    id: `${d.id}-follow-${g.followups.filter((f) => f.sourceId === d.id).length}`,
    sourceId: d.id,
    dueMonth: s.month + 1,
    kind: "project",
    countyId: g.activeCountyId,
    livelihood: 0,
    security: 0,
    waterworks: 0,
    nationalIncome: 0,
    personId: "person-1",
    text: "",
    settled: false,
    ...effect,
  });
}
function projectExpertise(s: CareerState, duties: Duty[], effects: string[]) {
  if (s.expansion?.life?.version !== 1)
    return { multiplier: 1, note: "", percent: 0, name: "" };
  const effect = duties
    .flatMap((duty) => specialtyEffects(s, duty))
    .filter((e) => e.unit === "percent" && effects.includes(e.effect))
    .sort((a, b) => b.value - a.value)[0];
  if (!effect) return { multiplier: 1, note: "", percent: 0, name: "" };
  const percent = Math.min(20, effect.value);
  const person = s.people.find((p) => p.id === effect.personId);
  return {
    percent,
    name: person?.name ?? "受聘幕僚",
    multiplier: 1 + percent / 100,
    note: `；${person?.name ?? "受聘幕僚"}按实际职责提高项目完成度${percent}%（取最高，未增加拨款）`,
  };
}
export function officerTaskRecords(
  s: CareerState,
  personId: string,
): GovernmentRecord[] {
  const records = governmentState(s).records.filter(
    (r) => r.personId === personId,
  );
  const legacy = s.tasks
    .filter((t) => t.assignedPersonId === personId && t.resolvedMonth !== null)
    .map((t) => ({
      id: `legacy-${t.id}`,
      month: t.resolvedMonth!,
      officeId: "county-office",
      personId,
      docketId: t.id,
      kind: "priority" as const,
      score:
        t.status === "completed" ||
        (t.status === "delegated" && !t.result.includes("延期"))
          ? 80
          : 45,
      onTime: t.resolvedMonth! <= t.dueMonth && !t.result.includes("延期"),
      cost: 0,
      feedback: t.result,
    }));
  return [...records, ...legacy];
}
export function submitDocket(
  state: CareerState,
  id: string,
  payload: DocketPayload,
): CareerState {
  const original = governmentState(state).dockets.find((d) => d.id === id);
  if (
    original &&
    (!pending(original) || governmentState(state).settledDocketIds.includes(id))
  )
    return state;
  checkedDocket(state, id);
  validatePayload(payload);
  checkDuty(state);
  const s = structuredClone(state),
    g = governmentState(s),
    d = g.dockets.find((d) => d.id === id)!;
  syncCounty(s);
  let score = 80,
    cost = 0,
    result = "",
    personId = "person-2";
  switch (d.kind) {
    case "priority": {
      if (
        payload.order?.length !== 3 ||
        !["flood", "register", "grant"].every((k) => payload.order!.includes(k))
      )
        throw new Error("请把三封来文各排一次");
      const proper = [...d.materials]
        .sort((a, b) => (a.value ?? Infinity) - (b.value ?? Infinity))
        .every((m, i) => m.id === payload.order![i]);
      const routed =
        governmentLevel(s) >= 5 || payload.assignments?.grant === "superior";
      score = (proper ? 65 : 25) + (routed ? 30 : 0);
      result = `${proper ? "急件先行，时限安排妥当" : "急报被压后，已登记迟延风险"}；${routed ? "签批权限分流正确" : "拨款越过签批层级，退回县令复核"}`;
      if (!proper || !routed)
        follow(s, d, {
          kind: "coordination",
          security: -2,
          text: "公文迟延或越权，县令陆景行要求复查",
        });
      break;
    }
    case "evidence": {
      if (
        !payload.selected?.length ||
        !["rehear", "survey", "convict"].includes(payload.decision ?? "")
      )
        throw new Error("请选择听证证据与处置");
      if (payload.selected.some((id) => !d.materials.some((m) => m.id === id)))
        throw new Error("证物不存在");
      if (governmentLevel(s) < 3 && payload.decision === "convict")
        throw new Error("本任书仅可整理证据并上呈，无裁断权限");
      const sound =
        payload.selected.includes("seal") &&
        payload.selected.includes("witness");
      score =
        sound && payload.decision !== "convict"
          ? 95
          : payload.decision === "convict"
            ? 25
            : 55;
      result =
        score >= 75
          ? d.title !== MATERIALS.evidence.title
            ? d.title + " · 书证与口供相合，移交复审，暂缓定罪"
            : `${governmentLevel(s) < 3 ? "证据整理上呈县令；" : ""}印鉴与里正证言互证；建议补勘旧河道，未凭抄件定罪`
          : "证据不足或草率定罪，监察官程守言要求复核";
      if (sound && payload.decision !== "convict") {
        const expert = projectExpertise(s, ["justice"], ["evidenceAccuracy"]);
        if (expert.percent > 0) {
          const originalAccuracy = score;
          score = Math.min(
            99,
            Math.round(score + ((100 - score) * expert.percent) / 100),
          );
          result += `；${expert.name}依已采证物复核，降低剩余误判风险${expert.percent}%，证据准确评定${originalAccuracy}→${score}，未替代补证`;
        }
      }
      personId = "person-7";
      follow(s, d, {
        kind: "coordination",
        security: score >= 75 ? 3 : -3,
        text:
          score >= 75
            ? (evidenceOutcomes[d.title] ?? "方守正完成田界补勘，两户接受复核")
            : d.title + "转入复审，新增民怨",
      });
      break;
    }
    case "patrol": {
      const market = Number(payload.assignments?.market),
        river = Number(payload.assignments?.river);
      if (
        !finiteInt(market, 0, 3) ||
        !finiteInt(river, 0, 3) ||
        market + river > 3
      )
        throw new Error("排班不得超过三班可用人手");
      if (market + river === 0) throw new Error("至少安排一班巡查");
      cost = (market + river) * 3;
      spend(s, cost);
      personId = "person-0";
      const requiredMarket = d.materials[0].value === 1 ? 1 : 2,
        requiredRiver = 3 - requiredMarket;
      score = Math.round(
        (Math.min(requiredMarket, market) / requiredMarket +
          Math.min(requiredRiver, river) / requiredRiver) *
          45 +
          10,
      );
      result = `${d.materials[0].label}${market}/${requiredMarket}班、${d.materials[1].label}${river}/${requiredRiver}班，实支县库${cost}两；下月据覆盖复查`;
      follow(s, d, {
        kind: "patrol",
        security: market >= requiredMarket ? 4 : -3,
        waterworks: river >= requiredRiver ? 2 : -3,
        personId,
        text: "陆景行呈报巡查覆盖后的治安与河岸结果",
      });
      break;
    }
    case "engineering": {
      const plans: Record<string, [number, number, number, number]> = {
        patch: [20, 1, 2, 0],
        staged: [80, 2, 8, 2],
        rebuild: [160, 3, 15, -2],
        request: [0, 1, 2, 0],
      };
      const p = plans[payload.plan ?? ""];
      if (!p) throw new Error("请选择工料方案");
      [cost] = p;
      spend(s, cost);
      personId = "person-1";
      const expertise =
        cost > 0
          ? projectExpertise(
              s,
              ["administration"],
              ["delegationCompletion", "oversightEfficiency"],
            )
          : { multiplier: 1, note: "" };
      score =
        payload.plan === "request" ? 65 : payload.plan === "patch" ? 75 : 90;
      result = `顾清和承办${d.materials.find((m) => m.id === payload.plan)!.label}，县库支${cost}两，${p[1]}月后验收；剩余险情随方案保留${expertise.note}`;
      follow(s, d, {
        kind: "project",
        dueMonth: s.month + p[1],
        waterworks: Math.round(p[2] * expertise.multiplier),
        livelihood: p[3],
        personId,
        text: `东堤${payload.plan === "patch" ? "临时补缝，后续仍需全面检修" : "分期工程验收"}`,
      });
      break;
    }
    case "grain": {
      if (!payload.transfers?.length)
        throw new Error("请填写调粮来源、去向与数量");
      const quantities = Object.fromEntries(
        countyIds.map((k) => [k, g.counties[k].grain]),
      ) as Record<CountyId, number>;
      let total = 0;
      const outgoing = { linchuan: 0, yongan: 0, linjiang: 0 };
      for (const t of payload.transfers) {
        if (t.from === t.to) throw new Error("来源仓与接收仓不能相同");
        outgoing[t.from] += t.amount;
        total += t.amount;
        quantities[t.from] -= t.amount;
        quantities[t.to] += t.amount;
      }
      if (
        countyIds.some(
          (k) => outgoing[k] > g.counties[k].grain - 80 || quantities[k] < 80,
        )
      )
        throw new Error("来源仓库存或保底余粮不足，禁止重复拨付");
      for (const k of countyIds) g.counties[k].grain = quantities[k];
      score = quantities.linjiang >= 160 ? 95 : 75;
      personId = "person-3";
      result = `三县调拨${total}石，来源与入仓逐单登记，合计余粮守恒；临江现存${quantities.linjiang}石`;
      if (quantities.linjiang > 80)
        follow(s, d, {
          kind: "coordination",
          countyId: "linjiang",
          livelihood: 4,
          personId,
          text: "临江县接粮签收，粮价回稳",
        });
      break;
    }
    case "evaluation": {
      const p = s.people.find(
        (p) => p.id === payload.personId && !p.historical && p.positionId,
      );
      if (
        !p ||
        !["commend", "retain", "review"].includes(payload.recommendation ?? "")
      )
        throw new Error("请选择在任官员和考评建议");
      const records = officerTaskRecords(s, p.id),
        ids = payload.selected ?? [];
      if (ids.some((id) => !records.some((r) => r.id === id)))
        throw new Error("所选履职记录不属于此责任官员");
      const avg = records.length
        ? records.reduce((n, r) => n + r.score, 0) / records.length
        : 0;
      const expected = !records.length
        ? "retain"
        : avg >= 75 && records.every((r) => r.onTime)
          ? "commend"
          : avg < 60 || records.some((r) => !r.onTime)
            ? "review"
            : "retain";
      const accurate =
        payload.recommendation === expected &&
        (records.length === 0 || ids.length === records.length);
      score = accurate ? 95 : 30;
      personId = "person-7";
      g.evaluations.push({
        id: `evaluation-${d.id}`,
        personId: p.id,
        month: s.month,
        recordIds: [...ids],
        recommendation: payload.recommendation!,
        accurate,
      });
      p.trust = clamp(p.trust + (accurate ? 2 : -3));
      result = `${p.name}实际办件${records.length}件、均分${Math.round(avg)}：${accurate ? "考语有据，已存任期档案" : "考语与办件不符，退回补证"}`;
      if (
        accurate &&
        records.length > 0 &&
        payload.recommendation === "review"
      ) {
        const expert = projectExpertise(
          s,
          ["supervision"],
          ["reviewCostReduction"],
        );
        cost = Math.round(20 * (1 - expert.percent / 100));
        spend(s, cost);
        result += `；据原卷正式复查，实支${cost}两${expert.percent > 0 ? `，${expert.name}按监督职责折减复查费${expert.percent}%（20→${cost}）` : ""}`;
        follow(s, d, {
          kind: "coordination",
          personId,
          text: `${p.name}原始问题记录保留，程守言按采证卷宗完成复查，不抹除原有失误`,
          security: 2,
        });
      }
      break;
    }
    case "policy": {
      const plan = payload.plan;
      if (!["relief", "canal", "levy", "defer"].includes(plan ?? ""))
        throw new Error("请选择已听证政策");
      cost = plan === "relief" ? 120 : plan === "canal" ? 180 : 0;
      spend(s, cost);
      personId = "person-5";
      const expertise =
        cost > 0
          ? projectExpertise(
              s,
              plan === "relief"
                ? ["livelihood", "finance"]
                : ["reform", "finance"],
              ["livelihoodEfficiency", "financeEfficiency", "reformEfficiency"],
            )
          : { multiplier: 1, note: "" };
      const targets: CountyId[] =
        plan === "relief"
          ? ["linchuan", "linjiang"]
          : plan === "canal"
            ? ["linchuan", "yongan"]
            : countyIds;
      targets.forEach((countyId, i) =>
        follow(s, d, {
          kind: "policy",
          countyId,
          dueMonth: s.month + (plan === "canal" ? 2 : 1),
          livelihood:
            plan === "relief"
              ? Math.round(6 * expertise.multiplier)
              : plan === "canal"
                ? Math.round(3 * expertise.multiplier)
                : plan === "levy"
                  ? -5
                  : -1,
          waterworks:
            plan === "canal" ? Math.round(8 * expertise.multiplier) : 0,
          nationalIncome: plan === "levy" && i === 0 ? 150 : 0,
          personId,
          text: `周砚秋复核${d.materials.find((m) => m.id === plan)!.label}执行结果`,
        }),
      );
      score = plan === "defer" ? 60 : 85;
      result = `通过${d.materials.find((m) => m.id === plan)!.label}，任所库支${cost}两；民生与国库后效已列复查，公私分账${expertise.note}`;
      break;
    }
    case "coordination": {
      const p = s.people.find(
        (p) => p.id === payload.personId && !p.historical && p.positionId,
      );
      if (!p) throw new Error("须指定一名实际在任官员承担责任");
      if (!finiteInt(payload.reviewMonth, s.month + 1, s.month + 3))
        throw new Error("复查期限须为未来一至三月");
      cost = 20;
      spend(s, cost);
      personId = p.id;
      score = payload.reviewMonth! <= s.month + 2 ? 90 : 65;
      for (const countyId of ["yongan", "linjiang"] as CountyId[])
        follow(s, d, {
          kind: "coordination",
          countyId,
          dueMonth: payload.reviewMonth,
          waterworks: score >= 75 ? 4 : 1,
          livelihood: score >= 75 ? 2 : -2,
          personId,
          text: `${p.name}负责河运衔接，${score >= 75 ? "赶上汛前窗口" : "复查过晚，运输延误"}`,
        });
      result = `${p.name}领联合督办，任所库支20两，第${payload.reviewMonth}月复查两县回执`;
      break;
    }
    case "council": {
      if (
        !["approve", "reconsider"].includes(payload.decision ?? "") ||
        !["户部", "兵部", "工部"].includes(payload.department ?? "")
      )
        throw new Error("请明确合议决定与责任部门");
      if (!finiteInt(payload.reviewMonth, s.month + 1, s.month + 3))
        throw new Error("朝议须安排未来一至三月的复查");
      const first = payload.order?.[0] ?? "relief";
      if (
        payload.order &&
        (payload.order.length !== 2 ||
          !payload.order.includes("relief") ||
          !payload.order.includes("frontier"))
      )
        throw new Error("两项议程必须各列一次");
      const rightDepartment = first === "relief" ? "户部" : "兵部";
      if (
        payload.decision === "approve" &&
        payload.department !== rightDepartment
      )
        throw new Error("责任部门与议题不符，须退回复议");
      cost =
        payload.decision === "approve" ? (first === "relief" ? 200 : 160) : 0;
      spend(s, cost);
      personId = "person-5";
      follow(s, d, {
        kind: "council",
        countyId: first === "frontier" ? "linjiang" : g.activeCountyId,
        dueMonth: payload.reviewMonth,
        livelihood:
          payload.decision === "reconsider" ? -1 : first === "relief" ? 8 : 0,
        security:
          payload.decision === "approve" && first === "frontier" ? 7 : 0,
        personId,
        text: `${payload.department}${payload.decision === "approve" ? "呈交议程执行报告" : "补交复议材料，未预先拨款"}`,
      });
      score = payload.decision === "approve" ? 95 : 75;
      result = `${payload.decision === "approve" ? "合议通过" : "退回复议"}，${payload.department}负责，第${payload.reviewMonth}月回报；任所实支${cost}两`;
      break;
    }
  }
  clockIn(s);
  spendStrength(s, 4);
  d.status = "completed";
  d.draft = structuredClone(payload);
  d.result = result;
  d.score = score;
  d.resolvedMonth = s.month;
  g.settledDocketIds.push(d.id);
  g.records.push({
    id: `record-${d.id}`,
    month: s.month,
    officeId: d.officeId,
    personId,
    docketId: d.id,
    kind: d.kind,
    score,
    onTime: s.month <= d.dueMonth,
    cost,
    feedback: result,
  });
  if (score >= 60) {
    s.player.completedTasks++;
    s.player.merit += Math.round(score / 15);
  }
  s.player.trust = clamp(
    s.player.trust + (score >= 75 ? 3 : score >= 60 ? 1 : -3),
  );
  s.player.abilities.administration = clamp(
    s.player.abilities.administration + (score >= 60 ? 2 : 1),
  );
  s.player.abilities.insight = clamp(s.player.abilities.insight + 1);
  log(s, `${d.speaker}呈报：${d.title}——${result}（评定${score}）`);
  return s;
}
function makeReport(
  s: CareerState,
  kind: "annual" | "term",
  fromMonth: number,
  toMonth: number,
  officeId: string,
): GovernmentReport {
  const g = governmentState(s),
    records = g.records.filter(
      (r) =>
        r.month >= fromMonth &&
        r.month <= toMonth &&
        (kind === "annual" || r.officeId === officeId),
    );
  const old = s.tasks.filter(
    (t) =>
      t.resolvedMonth !== null &&
      t.resolvedMonth >= fromMonth &&
      t.resolvedMonth <= toMonth &&
      ["completed", "delegated"].includes(t.status),
  );
  const overdue =
    g.dockets.filter(
      (d) =>
        d.dueMonth >= fromMonth &&
        d.dueMonth <= toMonth &&
        (kind === "annual" || d.officeId === officeId) &&
        (g.records.some((r) => r.docketId === d.id && !r.onTime) ||
          d.status === "overdue"),
    ).length +
    old.filter(
      (t) => t.resolvedMonth! > t.dueMonth || t.result.includes("延期"),
    ).length;
  const received = s.history.filter(
    (h) =>
      h.month >= fromMonth &&
      h.month <= toMonth &&
      h.id.startsWith("audience-"),
  ).length;
  const completed = records.length + old.length + received;
  const average = completed
    ? Math.round(
        (received * 80 +
          records.reduce((n, r) => n + r.score, 0) +
          old.reduce(
            (n, t) =>
              n +
              (t.status === "delegated" && t.result.includes("延期") ? 45 : 80),
            0,
          )) /
          completed,
      )
    : 0;
  const grade =
    average >= 85 && overdue === 0
      ? "优"
      : average >= 60 && overdue <= 3
        ? "良"
        : "待改进";
  const expenditure = records.reduce((n, r) => n + r.cost, 0);
  return {
    id: `${kind}-${officeId}-${fromMonth}-${toMonth}`,
    kind,
    fromMonth,
    toMonth,
    officeId,
    completed,
    overdue,
    average,
    expenditure,
    grade,
    text: `${kind === "annual" ? "年度考绩" : "完整任期报告"}：第${fromMonth}—${toMonth}月，办结${completed}件，逾期${overdue}件，均分${average}，实支${expenditure}两，考等${grade}；三县粮仓${countyIds.map((k) => `${g.counties[k].name}${g.counties[k].grain}石`).join("、")}`,
  };
}
export function settleGovernmentMonth(state: CareerState): CareerState {
  if (governmentState(state).lastSettledMonth >= state.month) return state;
  const s = structuredClone(state),
    g = governmentState(s);
  applyStaff(s);
  settleMandate(s);
  syncCounty(s);
  const prior = g.hearings?.find((h) => h.month === s.month - 1 && h.filed);
  if (prior) {
    const c = caseFor(prior.month);
    log(
      s,
      "听讼回访 · " +
        c.title +
        "。" +
        (ruling(prior) === "退回复审" ? "复审查明，" + c.reason : "") +
        c.after,
      "month",
    );
  }
  for (const d of g.dockets.filter((d) => pending(d) && d.dueMonth < s.month)) {
    if (d.status === "pending") {
      d.status = "overdue";
      d.result = "逾期登记，保留补办与复查，不直接终结生涯";
      s.player.trust = clamp(s.player.trust - (d.urgent ? 2 : 1));
    }
  }
  for (const f of g.followups.filter(
    (f) => !f.settled && f.dueMonth <= s.month,
  )) {
    applyCounty(s, f.countyId, {
      livelihood: f.livelihood,
      security: f.security,
      waterworks: f.waterworks,
    });
    s.treasury.national += f.nationalIncome;
    f.settled = true;
    log(
      s,
      `后续复查：${f.text}；${g.counties[f.countyId].name}民生${f.livelihood >= 0 ? "+" : ""}${f.livelihood}、河工${f.waterworks >= 0 ? "+" : ""}${f.waterworks}、治安${f.security >= 0 ? "+" : ""}${f.security}，国库${f.nationalIncome >= 0 ? "+" : ""}${f.nationalIncome}两`,
      "month",
    );
  }
  // 仅辖外各县沿用常规月收。辖内税入已逐县记账。
  const governed = new Set(districts(s).map((r) => r.id));
  for (const k of countyIds) if (!governed.has(k)) g.counties[k].treasury += 60;
  if ((s.month - 1) % 12 === 0 && s.month > 1) {
    const report = makeReport(
      s,
      "annual",
      s.month - 12,
      s.month - 1,
      s.player.positionId ?? "unassigned",
    );
    if (!g.reports.some((r) => r.id === report.id)) {
      g.reports.push(report);
      log(s, report.text, "month");
    }
  }
  if (g.termOfficeId && s.month - g.termStartMonth >= 12) {
    const report = makeReport(
      s,
      "term",
      g.termStartMonth,
      s.month - 1,
      g.termOfficeId,
    );
    if (
      !g.reports.some(
        (r) =>
          r.kind === "term" &&
          r.officeId === g.termOfficeId &&
          r.fromMonth === g.termStartMonth &&
          (r.grade !== "待改进" || r.toMonth === s.month - 1),
      )
    ) {
      g.reports.push(report);
      log(s, report.text, "month");
    }
  }
  g.lastSettledMonth = s.month;
  g.nationalBudget = {
    monthlyLimit: office(s)?.budgetLimit ?? 0,
    spentMonth: s.month,
    spent: 0,
  };
  refreshVacancies(s);
  return generateDocket(s);
}
export function eligibleForOffice(
  s: CareerState,
  offer: AppointmentOffer,
  p: Position,
): boolean {
  const current = governmentLevel(s),
    target = RANKS.find((r) => r.id === p.rankId)?.level ?? -1;
  if (
    !civilPath.includes(target) ||
    !POSITIONS.some((x) => x.id === p.id) ||
    offer.positionId !== p.id ||
    offer.rankId !== p.rankId ||
    offer.month > s.month ||
    offer.expiresMonth < s.month ||
    s.declinedOfferIds.includes(offer.id)
  )
    return false;
  const g = governmentState(s);
  if (
    !g.vacancies.some(
      (v) =>
        v.positionId === p.id &&
        !v.filled &&
        v.month <= s.month &&
        v.expiresMonth >= s.month,
    )
  )
    return false;
  if (offer.kind === "demotion")
    return current > target && s.player.discipline >= 3;
  if (s.player.discipline >= 3) return false;
  if (offer.kind === "transfer") return false;
  if (offer.kind === "reappointment")
    return (
      current < 0 &&
      target <= (RANKS.find((r) => r.id === s.player.rankId)?.level ?? -1) &&
      s.player.trust >= 30 &&
      s.player.abilities.administration >= Math.min(50, p.minAbility)
    );
  if (
    target !== nextCivil(current) ||
    target > grade(s) + 1 ||
    !!g.affairs?.transfer ||
    s.player.tenure < p.minTenure ||
    s.player.abilities.administration < p.minAbility ||
    s.player.trust < p.minTrust ||
    s.player.completedTasks < p.minCompleted
  )
    return false;
  return !promotionReportGap(s, target);
}
export function promotionReports(s: CareerState, target: number) {
  const reports = governmentState(s).reports.filter(
    (r) => r.grade !== "待改进",
  );
  const terms = reports.filter(
    (r) => r.kind === "term" && r.toMonth - r.fromMonth >= 11,
  );
  return [
    {
      min: 6,
      label: "年度考绩合格",
      count: reports.filter((r) => r.kind === "annual").length,
      hint: "须有一次合格年度考绩",
    },
    {
      min: 9,
      label: "任满十二月合格",
      count: terms.length,
      hint: "须有一段满十二个月的合格任期",
    },
    {
      min: 15,
      label: "从三品以上任满合格",
      count: terms.filter(
        (r) => POSITIONS.findIndex((x) => x.id === r.officeId) >= 12,
      ).length,
      hint: "须在从三品以上完成十二个月合格任期",
    },
  ].filter((x) => target >= x.min);
}
export function promotionReportGap(s: CareerState, target: number) {
  return promotionReports(s, target).find((x) => !x.count)?.hint ?? "";
}
export const travelStop = (id: string) =>
  GOVERNMENT_LOCATIONS.find((x) => x.id === id) ??
  travelCities.map((c) => ({ ...c, fare: 10 })).find((c) => c.id === id);
export function travelGovernment(
  state: CareerState,
  destination: string,
): CareerState {
  const place = travelStop(destination);
  if (!place) throw new Error("目的地点无效");
  if (governmentState(state).locationId === destination) return state;
  if (
    state.prologue ||
    state.voyage?.to ||
    governmentState(state).affairs?.transfer
  )
    throw Error("请先确认或撤销已有行程");
  checkAction(state);
  if (state.treasury.household < place.fare)
    throw new Error(`差旅需家财${place.fare}两`);
  const s = structuredClone(state);
  s.ap--;
  s.treasury.household -= place.fare;
  s.voyage ??= { elapsed: 0, city: governmentState(s).locationId };
  s.voyage.to = destination;
  log(
    s,
    `下月抵达${place.name}，差旅支出${place.fare}两，占一个时段。任书与县库不变。`,
  );
  return s;
}
export function appointmentVacancy(
  s: CareerState,
  next: CareerState["player"]["positionId"],
  vacancyId?: string,
) {
  const g = governmentState(s);
  const choices = g.vacancies.filter(
    (v) =>
      v.positionId === next &&
      !v.filled &&
      v.month <= s.month &&
      v.expiresMonth >= s.month,
  );
  return vacancyId
    ? choices.find((v) => v.id === vacancyId)
    : (choices.find((v) => v.locationId === g.officeLocationId) ??
        choices.find((v) => v.locationId === activeLocation(s, next)) ??
        choices[0]);
}
export function onGovernmentAppointment(
  state: CareerState,
  vacancyId?: string,
): CareerState {
  const s = structuredClone(state),
    g = governmentState(s),
    next = s.player.positionId;
  if (g.termOfficeId === next) return state;
  syncCounty(s);
  if (g.termOfficeId) {
    const r = makeReport(s, "term", g.termStartMonth, s.month, g.termOfficeId);
    if (!g.reports.some((x) => x.id === r.id)) g.reports.push(r);
  }
  for (const d of g.dockets.filter(pending)) {
    d.status = "handed-over";
    d.result = "任职变更，卷宗及责任已交原主管";
  }
  const vacancy = appointmentVacancy(s, next, vacancyId);
  if (vacancyId && !vacancy) throw new Error("指定赴任空缺已失效或与文职不符");
  if (vacancy) vacancy.filled = true;
  g.termStartMonth = s.month;
  g.termOfficeId = next;
  g.officeLocationId = vacancy?.locationId ?? activeLocation(s);
  g.locationId = g.officeLocationId;
  if (s.voyage) s.voyage.city = g.officeLocationId;
  if (countyIds.includes(g.officeLocationId as CountyId)) {
    g.activeCountyId = g.officeLocationId as CountyId;
    s.treasury.county = g.counties[g.activeCountyId].treasury;
    s.county = { ...g.counties[g.activeCountyId].indicators };
  }
  installMandate(s, true);
  reconcileStaff(s);
  return generateDocket(s);
}
export function transferGovernmentOffice(
  state: CareerState,
  vacancyId: string,
): CareerState {
  const g0 = governmentState(state),
    v0 = g0.vacancies.find(
      (v) =>
        v.id === vacancyId &&
        !v.filled &&
        v.month <= state.month &&
        v.expiresMonth >= state.month,
    );
  if (
    !!g0.affairs?.transfer ||
    !v0 ||
    v0.locationId === g0.officeLocationId ||
    fullOfficeName(state, v0.locationId) === fullOfficeName(state) ||
    state.voyage?.to ||
    v0.positionId !== state.player.positionId ||
    !countyIds.includes(v0.locationId as CountyId) ||
    governmentLevel(state) >= 16
  )
    throw new Error("平调空缺不存在或已失效");
  if (state.player.tenure < 6 || state.player.discipline >= 3)
    throw new Error("平调须任期满六月且无重大处分");
  checkAction(state);
  const place = GOVERNMENT_LOCATIONS.find((l) => l.id === v0.locationId)!;
  if (state.treasury.household < place.fare)
    throw new Error("家财不足以支付赴任差旅");
  const s = structuredClone(state);
  if (v0.locationId === "capital" || v0.locationId === "frontier")
    throw Error("非地方任所");
  affairs(s).transfer = {
    month: s.month,
    locationId: v0.locationId as CountyId,
    fare: place.fare,
  };
  s.treasury.household -= place.fare;
  log(
    s,
    "已递平调申请，预付差旅 " + place.fare + " 两。下月奉命赴任。",
    "appointment",
  );
  return s;
}
export function completeTransfer(state: CareerState) {
  const s = structuredClone(state),
    g = governmentState(s),
    v = g.affairs?.transfer;
  if (!v || v.month >= s.month) return state;
  delete g.affairs!.transfer;
  const place = GOVERNMENT_LOCATIONS.find((l) => l.id === v.locationId)!;
  syncCounty(s);
  const report = makeReport(
    s,
    "term",
    g.termStartMonth,
    s.month,
    s.player.positionId!,
  );
  if (!g.reports.some((r) => r.id === report.id)) g.reports.push(report);
  for (const d of g.dockets.filter(pending)) {
    d.status = "handed-over";
    d.result = "跨县平调，旧县卷宗移交";
  }
  for (const task of s.tasks.filter((task) =>
    ["pending", "review", "overdue"].includes(task.status),
  )) {
    task.status = "reported";
    task.resolvedMonth = s.month;
    task.result = "跨县平调，原县账册与复核责任已交接";
  }
  const vacancy = g.vacancies.find(
    (row) =>
      row.locationId === v.locationId && row.positionId === s.player.positionId,
  );
  if (vacancy) vacancy.filled = true;
  g.activeCountyId = v.locationId as CountyId;
  g.officeLocationId = v.locationId;
  g.locationId = v.locationId;
  if (s.voyage) s.voyage.city = v.locationId;
  s.ui.scene = "town";
  s.ui.panel = "";
  s.treasury.county = g.counties[g.activeCountyId].treasury;
  s.county = { ...g.counties[g.activeCountyId].indicators };
  s.ap = 4;
  if (s.voyage) delete s.voyage.to;
  s.player.tenure = 0;
  s.budget = { relief: 0, works: 0, security: 0, school: 0, reserve: 0 };
  s.ui.draft.budget = { ...s.budget };
  g.termStartMonth = s.month;
  log(
    s,
    `正式平调${fullOfficeName(s)}，保留品秩。旧任钱粮封存，新任独立接账。`,
    "appointment",
  );
  reconcileStaff(s);
  return generateDocket(s);
}
export function validateGovernment(value: unknown, state: CareerState): void {
  const b = state.expansion?.government.bureau;
  if (state.expansion?.government.mandate)
    mandateSchema.parse(state.expansion.government.mandate);
  validateParties(state);
  if (state.expansion?.government.affairs)
    affairsSchema.parse(state.expansion.government.affairs);
  if (b) {
    bureauSchema.parse(b);
    validateBureau(state);
    if (
      b.staff.some((x) => !state.people.some((p) => p.id === x.id)) ||
      new Set(b.staff.map((x) => x.id)).size !== b.staff.length
    )
      throw Error("属员名册错误");
  }
  const fail = () => {
    throw new Error("政务存档校验失败：卷宗、账本或权限无效");
  };
  if (!value || typeof value !== "object") fail();
  const g = value as GovernmentState;
  validateHearings(g.hearings, state.month);
  if (
    g.version !== 1 ||
    !travelCities.some((l) => l.id === g.locationId) ||
    !GOVERNMENT_LOCATIONS.some((l) => l.id === g.officeLocationId) ||
    !countyIds.includes(g.activeCountyId)
  )
    fail();
  if (
    !g.counties ||
    countyIds.some(
      (k) =>
        !g.counties[k] ||
        typeof g.counties[k].name !== "string" ||
        !finiteInt(g.counties[k].grain) ||
        !finiteInt(g.counties[k].treasury) ||
        !g.counties[k].indicators ||
        Object.values(g.counties[k].indicators).length !== 4 ||
        ["livelihood", "security", "waterworks", "education"].some(
          (key) => !Object.hasOwn(g.counties[k].indicators, key),
        ) ||
        Object.values(g.counties[k].indicators).some(
          (v) => !finiteInt(v, 0, 100),
        ),
    )
  )
    fail();
  for (const key of [
    "dockets",
    "settledDocketIds",
    "records",
    "reports",
    "followups",
    "evaluations",
    "vacancies",
  ] as const)
    if (!Array.isArray(g[key]) || g[key].length > 30000) fail();
  if (
    new Set(g.settledDocketIds).size !== g.settledDocketIds.length ||
    g.settledDocketIds.some((id) => typeof id !== "string")
  )
    fail();
  const uniqueIds = (rows: { id: string }[]) =>
    rows.every((r) => r && typeof r.id === "string" && r.id.length > 0) &&
    new Set(rows.map((r) => r.id)).size === rows.length;
  if (
    ![
      g.dockets,
      g.records,
      g.reports,
      g.followups,
      g.evaluations,
      g.vacancies,
    ].every((rows) => uniqueIds(rows))
  )
    fail();
  const docketById = new Map(g.dockets.map((d) => [d.id, d]));
  if (
    !finiteInt(g.lastSettledMonth, 0, state.month) ||
    !finiteInt(g.termStartMonth, 1, state.month) ||
    !finiteInt(g.lastVacancyQuarter, -1) ||
    (g.termOfficeId !== null && !POSITIONS.some((p) => p.id === g.termOfficeId))
  )
    fail();
  if (
    !g.nationalBudget ||
    !finiteInt(g.nationalBudget.monthlyLimit) ||
    !finiteInt(g.nationalBudget.spent) ||
    !finiteInt(g.nationalBudget.spentMonth, 1, state.month)
  )
    fail();
  for (const d of g.dockets) {
    if (
      !KINDS.includes(d.kind) ||
      d.minLevel !== KIND_MIN[d.kind] ||
      !groups.includes(d.group) ||
      !finiteInt(d.month, 1, state.month) ||
      !finiteInt(d.dueMonth, d.month) ||
      !["pending", "completed", "overdue", "handed-over"].includes(d.status) ||
      typeof d.urgent !== "boolean" ||
      !POSITIONS.some(
        (p) =>
          p.id === d.officeId &&
          (RANKS.find((r) => r.id === p.rankId)?.level ?? -1) >= d.minLevel,
      ) ||
      !GOVERNMENT_LOCATIONS.some((l) => l.id === d.locationId)
    )
      fail();
    if (
      ![d.title, d.speaker, d.dialogue, d.result].every(
        (v) => typeof v === "string",
      ) ||
      !Array.isArray(d.materials) ||
      d.materials.some(
        (m) =>
          !m ||
          typeof m.id !== "string" ||
          typeof m.label !== "string" ||
          typeof m.text !== "string" ||
          (m.value !== undefined && !finiteInt(m.value)) ||
          (m.permission !== undefined && !finiteInt(m.permission, 0, 17)),
      )
    )
      fail();
    validatePayload(d.draft);
    if (
      d.status === "completed"
        ? !finiteInt(d.score, 0, 100) ||
          !finiteInt(d.resolvedMonth, d.month, state.month) ||
          !g.settledDocketIds.includes(d.id)
        : d.score !== null || d.resolvedMonth !== null
    )
      fail();
  }
  if (
    g.settledDocketIds.some((id) => docketById.get(id)?.status !== "completed")
  )
    fail();
  if (
    new Set(g.records.map((r) => r.docketId)).size !== g.records.length ||
    g.records.length !== g.settledDocketIds.length
  )
    fail();
  for (const r of g.records)
    if (
      !finiteInt(r.month, 1, state.month) ||
      !finiteInt(r.score, 0, 100) ||
      !finiteInt(r.cost) ||
      typeof r.onTime !== "boolean" ||
      typeof r.feedback !== "string" ||
      !g.settledDocketIds.includes(r.docketId) ||
      docketById.get(r.docketId)?.score !== r.score ||
      docketById.get(r.docketId)?.officeId !== r.officeId ||
      docketById.get(r.docketId)?.kind !== r.kind ||
      docketById.get(r.docketId)?.resolvedMonth !== r.month ||
      !state.people.some((p) => p.id === r.personId)
    )
      fail();
  for (const r of g.reports)
    if (
      !["annual", "term"].includes(r.kind) ||
      !["优", "良", "待改进"].includes(r.grade) ||
      !finiteInt(r.fromMonth, 1, state.month) ||
      !finiteInt(r.toMonth, r.fromMonth, state.month) ||
      !finiteInt(r.average, 0, 100) ||
      !finiteInt(r.completed) ||
      !finiteInt(r.overdue) ||
      !finiteInt(r.expenditure) ||
      typeof r.text !== "string"
    )
      fail();
  for (const f of g.followups)
    if (
      !["policy", "project", "coordination", "patrol", "council"].includes(
        f.kind,
      ) ||
      !countyIds.includes(f.countyId) ||
      !finiteInt(f.dueMonth, 1, 12000) ||
      !g.settledDocketIds.includes(f.sourceId) ||
      typeof f.settled !== "boolean" ||
      !finiteInt(f.livelihood, -100, 100) ||
      !finiteInt(f.security, -100, 100) ||
      !finiteInt(f.waterworks, -100, 100) ||
      !finiteInt(f.nationalIncome)
    )
      fail();
  for (const e of g.evaluations)
    if (
      !state.people.some((p) => p.id === e.personId) ||
      !finiteInt(e.month, 1, state.month) ||
      !["commend", "retain", "review"].includes(e.recommendation) ||
      typeof e.accurate !== "boolean" ||
      !Array.isArray(e.recordIds) ||
      e.recordIds.some((id) => typeof id !== "string")
    )
      fail();
  for (const v of g.vacancies)
    if (
      !POSITIONS.some((p) => p.id === v.positionId) ||
      !GOVERNMENT_LOCATIONS.some((l) => l.id === v.locationId) ||
      !finiteInt(v.month, 1, state.month) ||
      !finiteInt(v.expiresMonth, v.month) ||
      typeof v.filled !== "boolean"
    )
      fail();
}
