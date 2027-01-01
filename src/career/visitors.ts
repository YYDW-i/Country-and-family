import { festivalMonth } from "./festivals";
import type { CareerState } from "./types";
import type { LifeEvent } from "./lifeTypes";
import { eventTemplate } from "./eventCatalog";
import { eventInOffice, officialStory } from "./authority";

// Use a separate roll so opening a door cannot change appointments or battle rolls.
export function drawAudience(s: CareerState) {
  const e = s.expansion!;
  const roll =
    Math.imul(s.seed ^ Math.imul(s.month, 0x9e3779b1), 0x45d9f3b) >>> 0;
  const last = e.government.bureau?.audience?.ids ?? [];
  const reports = e.life.events
    .filter(
      (x) =>
        x.status === "open" &&
        x.deadline >= s.month &&
        officialStory(x.templateId) &&
        eventInOffice(s, x.templateId),
    )
    .sort(
      (a, b) =>
        Number(!!b.followupOf) - Number(!!a.followupOf) ||
        Number(b.deadline === s.month) - Number(a.deadline === s.month) ||
        Number(last.includes(a.id)) - Number(last.includes(b.id)) ||
        a.deadline - b.deadline ||
        Number(a.templateId !== "public-ledger") -
          Number(b.templateId !== "public-ledger") ||
        ((a.seed ^ roll) >>> 0) - ((b.seed ^ roll) >>> 0),
    );
  const ids = reports.map((x) => x.id);
  if (s.player.positionId) {
    const task = s.tasks.find((t) =>
      ["pending", "review", "overdue"].includes(t.status),
    );
    const dockets = e.government.dockets.filter(
      (d) =>
        d.officeId === s.player.positionId &&
        ["pending", "overdue"].includes(d.status),
    );
    const callers = [
      ...(task ? [task.id] : []),
      ...dockets.map((d) => d.id),
      "hearing",
    ];
    const offset = (roll >>> 3) % callers.length;
    const start =
      s.month === 1 || reports[0]?.followupOf ? 1 : roll % 3 === 0 ? 1 : 0;
    ids.splice(
      reports[1]?.followupOf ? 2 : start,
      0,
      ...callers.slice(offset),
      ...callers.slice(0, offset),
    );
  } else if (e.military.office) ids.push("quartermaster");
  const festival = festivalMonth(s);
  if (festival) ids.unshift(festival);
  return {
    month: s.month,
    ids: ids.slice(
      0,
      Math.min(
        4,
        (festival ? 1 : 0) +
          Math.max(reports[1]?.followupOf ? 2 : 1, 1 + ((roll >>> 7) % 4)),
      ),
    ),
  };
}
export function audience(s: CareerState) {
  const saved = s.expansion!.government.bureau?.audience;
  return saved?.month === s.month ? saved : drawAudience(s);
}
export function streetStories(s: CareerState) {
  return s
    .expansion!.life.events.filter(
      (x) =>
        x.status === "open" &&
        x.deadline >= s.month &&
        !officialStory(x.templateId) &&
        eventInOffice(s, x.templateId),
    )
    .sort((a, b) => a.deadline - b.deadline);
}
export function visitorFace(s: CareerState, e: LifeEvent) {
  const who = s.people.find((p) => p.id === e.personId);
  if (who) return who;
  const text = eventTemplate(e.templateId)?.description ?? "";
  if (e.templateId === "street-prints")
    return { id: "apprentice", age: 20, name: "印坊学徒" };
  if (e.templateId === "public-ledger")
    return { id: "clerk", age: 36, name: "仓吏" };
  if (e.templateId === "public-petition")
    return { id: "petitioner", age: 57, name: "陈情乡老" };
  if (officialStory(e.templateId))
    return /军|营|关隘/.test(text)
      ? { id: "guard", age: 32, name: "军使" }
      : { id: "scribe", age: 34, name: /水|堤/.test(text) ? "河吏" : "书吏" };
  if (/家|母|儿女/.test(text) && e.templateId.startsWith("public-"))
    return { id: "mother", age: 52, name: "家中长辈" };
  return {
    id: "visitor",
    age: /书|刻/.test(text) ? 33 : 42,
    name: /灯/.test(text) ? "灯匠" : /书|刻/.test(text) ? "书商" : "街坊",
  };
}
