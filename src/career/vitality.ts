import type { CareerState } from "./types";
import { idle } from "./journey";
const amount = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 4 });
export const silver = (n: number) =>
  Math.abs(n) >= 100000 ? amount.format(n / 10000) + "万" : amount.format(n);
// 旧存档的 stress 是耗去的体力，保持原有编码，界面与判定统一用剩余体力。
export const stamina = (s: CareerState) => 100 - s.player.stress;
export function spendStrength(s: CareerState, n: number) {
  if (n <= 0) return;
  s.player.stress = Math.min(100, s.player.stress + n);
  s.player.health = Math.max(0, s.player.health - Math.ceil(n / 10));
}
export type RestKind = "休息一会" | "睡一整天" | "用餐" | "住店";
export function recover(state: CareerState, kind: RestKind) {
  const night = kind === "睡一整天" || kind === "住店",
    cost = kind === "用餐" ? 2 : kind === "住店" ? 6 : 0;
  if (
    !state.ap ||
    (state.dutyMonth === state.month && state.ap === 4) ||
    state.expansion?.military.pending ||
    state.expansion?.life.ending
  )
    throw Error("请先结束当前事务。");
  if (state.treasury.household < cost) throw Error("囊中银两不足。");
  const s = state.prologue ? idle(state, night) : structuredClone(state);
  if (!state.prologue) s.ap = night ? 0 : s.ap - 1;
  s.treasury.household -= cost;
  s.player.stress = Math.max(0, state.player.stress - (night ? 90 : 25));
  s.player.health = Math.min(100, state.player.health + (night ? 25 : 7));
  s.history.push({
    id: "rest-" + s.month + "-" + s.history.length,
    kind: "month",
    month: s.month,
    text:
      kind +
      " · 体力 +" +
      (stamina(s) - stamina(state)) +
      "，健康 +" +
      (s.player.health - state.player.health) +
      (cost ? "，花费 " + cost + " 两" : "") +
      "。",
  });
  return s;
}
