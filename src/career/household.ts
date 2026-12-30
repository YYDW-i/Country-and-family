import type { CareerState } from "./types";
import { storyWoman, heroines } from "./encounters";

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
export function restoreAges(s: CareerState) {
  const life = s.expansion!.life;
  if (life.agesRevised) return;
  for (const [i, h] of heroines.entries()) {
    const p = s.people.find((p) => p.id === h.id && storyWoman(p));
    if (!p || p.age < 18 || life.family.some((r) => r.adultPersonId === p.id))
      continue;
    p.age = 19 + ((s.seed + i) % 4);
  }
  life.agesRevised = true;
}
export function dueFor(s: CareerState, id: string) {
  const l = s.expansion!.life;
  return expectant(s)?.id === id
    ? l.pregnancyDue
    : l.expecting?.find((x) => x.id === id)?.due;
}
export function familyChance(s: CareerState, age: number) {
  if (age < 18 || s.player.age < 18) return 0;
  return (
    (age < 31
      ? 85
      : age < 36
        ? 70
        : age < 41
          ? 45
          : age < 46
            ? 20
            : age < 50
              ? 5
              : 0) - (s.player.age >= 55 && age < 41 ? 15 : 0)
  );
}
// Before appointment, official month numbers are frozen at one. Count down
// there, then keep the remaining months on the same ledger after appointment.
export function pregnancyMonth(
  s: CareerState,
  month: number,
  travelling = false,
) {
  const l = s.expansion!.life;
  const first = expectant(s);
  const list = [
    ...(l.pregnancyDue && first ? [{ id: first.id, due: l.pregnancyDue }] : []),
    ...(l.expecting ?? []),
  ];
  delete l.expecting;
  delete l.motherId;
  l.pregnancyDue = null;
  for (const { id, due } of list) {
    const date = travelling ? Math.max(1, due - 1) : due;
    const r = l.family.find(
        (x) => x.id === id && x.alive && x.relation === "spouse",
      ),
      p = s.people.find((x) => x.id === r?.adultPersonId);
    const note = (text: string) =>
      s.history.push({
        id: "cradle-" + s.history.length,
        month,
        kind: "interaction",
        text,
      });
    if (!r) continue;
    const left = date - month;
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
      if (!l.pregnancyDue) {
        l.pregnancyDue = date;
        l.motherId = id;
      } else (l.expecting ??= []).push({ id, due: date });
      continue;
    }
    if (!p || !storyWoman(p) || p.name !== r.name) {
      note("旧卷中伴侣身份缺失，保留既有家人。");
      continue;
    }
    {
      const n = ++l.childSequence;
      const name =
        s.player.name.slice(0, 1) +
        (["知礼", "知微", "知远", "知行", "知和", "知新"][n - 1] ??
          "知安" + (n - 6));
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
  }
}
