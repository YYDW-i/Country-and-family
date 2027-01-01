import type { CareerState } from "./types";
import { worldMonth } from "./journey";
import { affairs } from "./aid";
import { giveLoot } from "./inventory";
import { spendStrength } from "./vitality";
export const festivals = {
  "lantern-fair": "元宵灯会",
  "boat-fair": "五月竞渡",
  "treasure-trail": "古道寻珍",
};
export type Fair = keyof typeof festivals;
export function festivalMonth(s: CareerState) {
  if (!s.player.positionId) return;
  const m = ((worldMonth(s) - 1) % 12) + 1;
  return m === 2 ? "lantern-fair" : m === 5 ? "boat-fair" : undefined;
}
export function settleFair(state: CareerState, id: Fair, score: number) {
  const s = structuredClone(state),
    a = affairs(s),
    trail = id === "treasure-trail",
    office = s.dutyMonth === s.month && s.ap === 4;
  if (
    !s.ap ||
    s.prologue ||
    s.expansion!.military.pending ||
    s.expansion!.life.ending ||
    !Number.isInteger(score) ||
    score < 0 ||
    score > 100 ||
    (trail
      ? office || a.explored === s.month
      : !office || id !== festivalMonth(s) || a.festival === s.month)
  )
    throw Error("时令不合或本月已经结算。");
  if (trail) {
    a.explored = s.month;
    s.ap--;
  } else {
    a.festival = s.month;
    s.player.completedTasks++;
    s.county.livelihood = Math.min(
      100,
      s.county.livelihood + 1 + Math.floor(score / 50),
    );
  }
  spendStrength(s, trail ? 8 : 5);
  const ability = trail
    ? "insight"
    : id === "boat-fair"
      ? "leadership"
      : "social";
  const reward = score >= 80 ? 2 : score >= 30 ? 1 : 0;
  s.player.abilities[ability] = Math.min(
    100,
    s.player.abilities[ability] + reward,
  );
  s.player.merit += Math.floor(score / 20);
  const loot =
    score >= 50 ? giveLoot(s, s.seed + worldMonth(s) + (trail ? 12 : 0)) : "";
  s.history.push({
    month: s.month,
    id: id + "-" + s.month,
    kind: "task",
    text:
      festivals[id] +
      " · " +
      score +
      " 分，" +
      (trail ? "识见" : id === "boat-fair" ? "统率" : "交际") +
      " +" +
      reward +
      (loot ? "，获得「" + loot + "」" : "") +
      (trail ? "。" : "，民生公务办结。"),
  });
  s.ui.panel = "";
  return s;
}
export const riddles = [
  ["一口咬掉牛尾巴。打一字", "告", "牢", "午"],
  ["半个月亮。打一字", "胖", "明", "朋"],
  ["千条线，万条线，落到河里看不见。", "雨", "雪", "月光"],
  ["一座桥，七彩色，雨过天晴才露面。", "虹", "霞", "霜"],
  ["山上还有山。打一字", "出", "仙", "岳"],
  ["有时圆如盘，有时弯如船。", "月亮", "铜镜", "车轮"],
  ["远看山有色，近听水无声。", "画", "琴", "棋"],
  ["一人一张口，口下长只手。打一字", "拿", "合", "拾"],
  ["无脚走遍千里，腹中尽是消息。", "书信", "鞋履", "灯笼"],
  ["有心便是思。打一字", "田", "相", "音"],
  ["上下串通。打一字", "卡", "吕", "串"],
  ["一面小铜锣，走路背着壳。", "蜗牛", "燕子", "青蛙"],
];
