import { z } from "zod";
import type { CareerState } from "./types";
import {
  debit,
  getMandate,
  levelOfOffice,
  officeFunds,
  districts,
} from "./mandate";
import { residence } from "./life";
import { grantGrades } from "./grades";
import { onGovernmentAppointment } from "./government";
import { spendStrength, silver } from "./vitality";
const amount = z.int().min(0).max(100000000);
export const affairsSchema = z.strictObject({
  month: amount,
  paid: amount,
  received: amount,
  stolen: amount,
  draw: amount.optional(),
  praised: amount.optional(),
  donation: amount.optional(),
  inquiry: z.strictObject({ amount, fine: amount }).optional(),
  relief: z
    .strictObject({
      id: z.string().max(60),
      type: z.enum(["地震", "饥荒", "瘟疫"]),
      severity: z.int().min(1).max(3),
      cost: amount,
      settled: z.boolean(),
    })
    .optional(),
  transfer: z
    .strictObject({
      month: amount,
      locationId: z.enum(["linchuan", "linjiang", "yongan"]),
      fare: amount,
    })
    .optional(),
  festival: amount.optional(),
  explored: amount.optional(),
});
export type Affairs = z.infer<typeof affairsSchema>;
export function affairs(s: CareerState) {
  const g = s.expansion!.government;
  const a = (g.affairs ??= { month: s.month, paid: 0, received: 0, stolen: 0 });
  if (a.month !== s.month) {
    a.month = s.month;
    a.paid = 0;
    a.received = 0;
    delete a.relief;
  }
  return a;
}
function roll(s: CareerState) {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
  return s.rng / 4294967296;
}
function requireOffice(s: CareerState) {
  const g = s.expansion?.government;
  if (
    !g ||
    !s.player.positionId ||
    s.ap !== 4 ||
    s.dutyMonth !== s.month ||
    g.locationId !== g.officeLocationId ||
    s.expansion?.military.pending ||
    s.expansion?.life.ending ||
    g.affairs?.inquiry
  )
    throw Error("请在任所升堂后办理。");
}
function record(s: CareerState, text: string) {
  s.history.push({
    month: s.month,
    kind: "task",
    text,
    id: "affair-" + s.month + "-" + s.history.length,
  });
}
export function prepareRelief(s: CareerState) {
  if (!s.expansion?.government || !s.player.positionId) return;
  const a = affairs(s);
  if (a.draw === s.month) return;
  a.draw = s.month;
  // 接见和灾情用独立月签，升堂、重开和读取均不会改写后续战役种子。
  const seed =
    Math.imul(s.seed ^ Math.imul(s.month, 0x9e3779b1), 0x7feb352d) >>> 0;
  if ((seed >>> 8) % 100 >= 23) return;
  const i = seed % 3,
    severity = 1 + Math.floor(((seed >>> 24) / 256) ** 1.6 * 3);
  a.relief = {
    id: "disaster-" + s.month,
    type: (["地震", "饥荒", "瘟疫"] as const)[i],
    severity,
    cost: [65, 45, 55][i] * [1, 2, 4][severity - 1],
    settled: false,
  };
}
export function reliefReports(s: CareerState) {
  const a = s.expansion?.government.affairs,
    r = a?.relief;
  if (!r || a.month !== s.month) return [];
  const brief = {
    地震: "山鸣地动，数坊屋舍倾颓。请调木石，搭棚安置灾户。",
    饥荒: "秋粮告罄，米价飞涨。请购粮设粥棚，分送各村。",
    瘟疫: "坊巷多染时疫。请延请医者，设棚施药。",
  };
  return [
    {
      title:
        r.type +
        " · " +
        ["轻灾", "重灾", "大灾"][r.severity - 1] +
        (r.settled ? "（已赈）" : ""),
      author: districts(s)[0].name + "丞",
      body:
        brief[r.type] +
        (r.settled
          ? "已领银 " + r.cost + " 两，正按里甲发放。"
          : "共需任所库银 " +
            r.cost +
            " 两。若本月未赈，民生将减 " +
            r.severity * 4 +
            "。"),
      disasterId: r.settled ? undefined : r.id,
    },
  ];
}
export function relieve(state: CareerState, id: string) {
  requireOffice(state);
  const s = structuredClone(state),
    a = affairs(s),
    r = a.relief;
  if (!r || r.id !== id || r.settled) throw Error("本案已结或不在本月。");
  debit(s, r.cost);
  a.paid += r.cost;
  r.settled = true;
  s.county.livelihood = Math.min(100, s.county.livelihood + 2);
  s.player.completedTasks++;
  s.player.merit += r.severity * 2;
  spendStrength(s, 4);
  record(
    s,
    "赈济" + r.type + " · 公库实支 " + r.cost + " 两，民生回升，办结一件。",
  );
  return s;
}
export function closeRelief(s: CareerState) {
  const a = s.expansion?.government.affairs,
    r = a?.relief;
  if (!r || r.settled || a.month !== s.month) return;
  s.county.livelihood = Math.max(0, s.county.livelihood - r.severity * 4);
  record(s, r.type + "未赈，民生 −" + r.severity * 4 + "。");
}
function credit(s: CareerState, n: number) {
  const g = s.expansion!.government;
  if (levelOfOffice(s) >= 16 || g.officeLocationId === "capital")
    (g.mandate ??= getMandate(s)).central += n;
  else {
    s.treasury.county += n;
    g.counties[g.activeCountyId].treasury = s.treasury.county;
  }
}
export const risk = (total: number) => Math.min(100, Math.ceil(3 + total / 10));
export function moveSilver(
  state: CareerState,
  kind: "支援公库" | "中饱私囊",
  n: number,
) {
  requireOffice(state);
  const s = structuredClone(state),
    a = affairs(s);
  if (!Number.isSafeInteger(n) || n < 1 || n > 100000000)
    throw Error("请输入整两银子。");
  if (kind === "支援公库") {
    if (n > s.treasury.household || officeFunds(s) + n > 100000000)
      throw Error("请核对家财与库容。");
    s.treasury.household -= n;
    credit(s, n);
    a.received += n;
    record(s, "支援公库 · 家财转入 " + silver(n) + " 两。");
    if (a.donation !== s.month && !a.transfer) {
      a.donation = s.month;
      if (roll(s) < Math.min(0.09, n / 1000)) {
        a.praised = s.month;
        return grantGrades(s, 2);
      }
    }
  } else if (kind === "中饱私囊") {
    debit(s, n);
    s.treasury.household += n;
    a.stolen += n;
    a.paid += n;
    record(s, "中饱私囊 · 公库转入家财 " + silver(n) + " 两。");
    if (roll(s) * 100 < risk(a.stolen))
      a.inquiry = { amount: a.stolen, fine: Math.ceil(a.stolen * 1.2) };
  } else throw Error("未知款项");
  return s;
}
export function sentence(state: CareerState, pay: boolean) {
  let s = structuredClone(state);
  const a = affairs(s),
    q = a.inquiry;
  if (!q) throw Error("无待审弹章。");
  if (pay) {
    if (s.player.trust <= 95 || s.treasury.household < q.fine)
      throw Error("须信任超过 95，且有足额家财。");
    s.treasury.household -= q.fine;
    credit(s, q.fine);
    a.received += q.fine;
    s.player.trust -= 20;
    record(s, "上官保奏 · 退赔 " + silver(q.fine) + " 两入库，免于夺职。");
  } else {
    const fatal = q.amount >= 500;
    if (a.transfer) {
      s.treasury.household += a.transfer.fare;
      delete a.transfer;
    }
    s.player.positionId = null;
    s.player.trust = 0;
    s.player.tenure = 0;
    s.player.discipline += 3;
    s.expansion!.military.office = null;
    s.ap = 3;
    s.ui.scene = "town";
    s.ui.panel = "";
    s.appointments = [];
    record(
      s,
      fatal
        ? "御史弹劾 · 赃银累累，奉旨问斩。"
        : "御史弹劾 · 革职归田，追缴赃银。",
    );
    const seized = Math.min(s.treasury.household, q.amount);
    s.treasury.household -= seized;
    credit(s, seized);
    a.received += seized;
    if (fatal) {
      s.expansion!.life.ending = {
        kind: "fallen",
        month: s.month,
        dynasty: "大晟",
        era: "景和",
        title: "秋后问斩",
        paragraphs: [
          "御史呈上账本，朱笔圈住了最后一行。",
          "赃银共 " + silver(q.amount) + " 两。刑部复核，人证物证俱在。",
          "午门鼓歇，监斩官掷下令签。",
          "一纸判牍，断尽平生功名。",
        ],
      };
      s.ui.panel = "ending";
    }
  }
  delete a.inquiry;
  a.stolen = 0;
  if (pay) return s;
  s = onGovernmentAppointment(s);
  const home = residence(s);
  s.expansion!.government.locationId = home.id;
  if (s.voyage) {
    s.voyage.city = home.id;
    delete s.voyage.to;
  }
  if (!s.expansion!.life.ending) s.ui.scene = "home";
  return s;
}
