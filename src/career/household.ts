import type { CareerState } from "./types";
import { storyWoman, hasEncounter } from "./encounters";

export function ageLabel(age: number) {
  return age < 3
    ? "幼儿"
    : age < 18
      ? "未成年"
      : age < 35
        ? "青年"
        : age < 50
          ? "中年"
          : age < 65
            ? "年长"
            : "耆老";
}
export const marriageAge = (s: CareerState, age: number) =>
  s.player.age >= 18 &&
  age >= 18 &&
  age < 50 &&
  Math.abs(s.player.age - age) <= 12;
export function expectant(s: CareerState) {
  const l = s.expansion!.life;
  return l.pregnancyDue
    ? l.family.find(
        (r) =>
          r.alive &&
          r.relation === "spouse" &&
          (!l.motherId || l.motherId === r.id),
      )
    : undefined;
}
// Before appointment, official month numbers are frozen at one. Count down
// there, then keep the remaining months on the same ledger after appointment.
export function pregnancyMonth(
  s: CareerState,
  month: number,
  travelling = false,
) {
  const l = s.expansion!.life;
  if (!l.pregnancyDue) return;
  if (travelling) l.pregnancyDue = Math.max(1, l.pregnancyDue - 1);
  const r = expectant(s),
    p = s.people.find((x) => x.id === r?.adultPersonId);
  const note = (text: string) =>
    s.history.push({
      id: "cradle-" + s.history.length,
      month,
      kind: "interaction",
      text,
    });
  const left = l.pregnancyDue - month;
  if (left > 0) {
    if (r && left === 6)
      note(
        "【喜脉】" +
          r.name +
          "把一双未绣完的小鞋放在案头。郎中笑着收好脉枕，叮嘱这几个月须安心静养。",
      );
    if (r && left === 1)
      note(
        "【待产】稳婆来认过门，家人把晒暖的襁褓铺进摇篮。" +
          r.name +
          "同你商量了几个乳名。",
      );
    return;
  }
  if (r && p && storyWoman(p) && p.name === r.name && !hasEncounter(s, p.id)) {
    if (!left) note("旧卷宗中的养育安排暂缓。先补看伴侣的相逢剧情，下月继续。");
    return;
  }
  if (!r || !p || !storyWoman(p) || p.name !== r.name)
    note("旧卷宗中的养育安排未满足剧情婚配条件，已停止，既有家人保留。");
  else if (l.family.length < 8) {
    const n = ++l.childSequence;
    const name =
      s.player.name.slice(0, 1) +
      (["知礼", "知微", "知远", "知行", "知和", "知新"][n - 1] ?? "知安");
    l.family.push({
      id: "child-" + n,
      name,
      relation: "child",
      motherId: r.id,
      age: 0,
      health: 95,
      affection: 70,
      location: l.familyHome,
      alive: true,
      education: null,
      educationMonths: 0,
      adultPersonId: null,
      companionMonth: month,
    });
    note(
      "【添丁】" +
        r.name +
        "平安生产。稳婆把襁褓轻轻放进摇篮，" +
        name +
        "握住了母亲的手。孩子已住进后院的童安居。",
    );
  }
  l.pregnancyDue = null;
  delete l.motherId;
}
