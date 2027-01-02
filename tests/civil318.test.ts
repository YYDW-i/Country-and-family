import { it, expect } from "vitest";
import {
  createFullCareer,
  advanceFullMonth,
  finishDay,
} from "../src/career/fullCareer";
import { startDuty, endDuty } from "../src/career/workday";
import {
  onGovernmentAppointment,
  transferGovernmentOffice,
  travelGovernment,
} from "../src/career/government";
import {
  officeFunds,
  allDistricts,
  fullOfficeName,
} from "../src/career/mandate";
import { silver, stamina, recover } from "../src/career/vitality";
import {
  relieve,
  reliefReports,
  moveSilver,
  sentence,
  risk,
} from "../src/career/aid";
import { settleFair, festivalMonth } from "../src/career/festivals";
import { grade, salaryFor } from "../src/career/grades";
import { serializeCareer, deserializeCareer } from "../src/career/persistence";
import {
  districtOf,
  issueDirective,
  economy,
  artisanWages,
  recruitGuest,
} from "../src/career/departments";
import { officeJobs, staffLimit } from "../src/career/officePosts";
import { POSITIONS } from "../src/career/catalog";
import { courtDirectory } from "../src/career/courtDirectory";
import { allegiance, foundParty, courtAction } from "../src/career/parties";
import { atHome, residence, moveHome } from "../src/career/life";
import { guestSite, localGuests } from "../src/career/streets";
import { inventory, buyItem, goodsFor, useItem } from "../src/career/inventory";
import { construction } from "../src/career/publicWorks";
import type { CareerState } from "../src/career/types";
const round = (s: CareerState) => deserializeCareer(serializeCareer(s));
function official(level = 5, seed = 73) {
  const s = createFullCareer({
    name: "晏归",
    gender: "male",
    background: "scholar",
    focus: "administration",
    seed,
  });
  s.player.positionId = POSITIONS[level].id;
  s.player.rankId = POSITIONS[level].rankId;
  const n = onGovernmentAppointment(s);
  n.treasury.household = 1500;
  n.expansion!.government.counties.linchuan.treasury = n.treasury.county = 2500;
  return n;
}
it("公库银两守恒，嘉奖可越过门槛或原职连升两阶", () => {
  const s = startDuty(official());
  s.rng = 2000;
  const a = round(moveSilver(s, "支援公库", 100));
  expect(officeFunds(a)).toBe(officeFunds(s) + 100);
  expect(a.treasury.household).toBe(1400);
  expect(grade(a)).toBe(7);
  expect(a.player.positionId).toBe("magistrate");
  expect(salaryFor(a)).toBe(80);
  expect(grade(moveSilver(a, "支援公库", 100))).toBe(7);
  expect(advanceFullMonth(a, 1).monthlyLedger[0].publicReceived).toBe(100);
  s.player.rankId = "rank-10";
  const higher = round(moveSilver(s, "支援公库", 100));
  expect(grade(higher)).toBe(12);
  expect(fullOfficeName(higher)).toBe("抚州知州");
  expect(silver(99999)).toBe("99,999");
  expect(silver(101234)).toBe("10.1234万");
});
it("亏空按累计金额计，信任 95 不得求情，信任 96 可退赔，重案问斩", () => {
  const n = startDuty(official());
  n.rng = 2000;
  n.player.trust = 95;
  const charged = round(moveSilver(n, "中饱私囊", 180));
  expect(risk(180)).toBeGreaterThan(risk(90));
  expect(() => sentence(charged, true)).toThrow(/95/);
  expect(() => moveSilver(charged, "支援公库", 10)).toThrow();
  const dismissed = round(sentence(charged, false));
  expect(dismissed.player.positionId).toBeNull();
  expect(dismissed.expansion!.life.ending).toBeNull();
  charged.player.trust = 96;
  const paid = round(sentence(charged, true));
  expect(paid.player.positionId).toBe("magistrate");
  expect(paid.treasury.household).toBe(1464);
  const fatal = round(sentence(moveSilver(n, "中饱私囊", 1000), false));
  expect(fatal.expansion!.life.ending?.title).toBe("秋后问斩");
  expect(() => advanceFullMonth(fatal, 1)).toThrow();
});
it("赈济凭当月灾报，只收一次任所库银，拖延会扣民生", () => {
  const types = new Set<string>();
  let count = 0;
  for (let seed = 1; seed <= 70; seed++) {
    const s = startDuty(official(5, seed));
    const r = s.expansion!.government.affairs!.relief;
    if (!r) continue;
    count++;
    types.add(r.type);
    if (count > 3) continue;
    expect(reliefReports(s)[0].disasterId).toBe(r.id);
    const a = round(relieve(s, r.id));
    expect(officeFunds(a)).toBe(2500 - r.cost);
    expect(() => relieve(a, r.id)).toThrow();
    expect(advanceFullMonth(a, 1).monthlyLedger[0].publicPaid).toBe(
      r.cost + 50,
    );
    expect(advanceFullMonth(s, 1).county.livelihood).toBeLessThan(
      a.county.livelihood,
    );
  }
  expect(types.size).toBe(3);
  expect(count).toBeLessThan(60);
});
it("工期、停工、复工、增长及工钱按月结转，四级封顶", () => {
  let s = startDuty(official());
  const before = economy(s);
  s = issueDirective(s, { kind: "招募工匠", count: 8 });
  expect(() => issueDirective(s, { kind: "招募工匠", count: 1 })).toThrow();
  expect(construction(districtOf(s), "农具坊", 4).months).toBe(2);
  s = issueDirective(s, { kind: "农具坊", count: 4 });
  expect(artisanWages(s)).toBe(24);
  s = startDuty(round(advanceFullMonth(endDuty(s), 1)));
  expect(districtOf(s).projects?.农具坊?.progress).toBe(4);
  expect(economy(s).population).toBeGreaterThan(before.population);
  s = issueDirective(s, { kind: "停工", building: "农具坊" });
  expect(artisanWages(s)).toBe(16);
  s = startDuty(round(advanceFullMonth(endDuty(s), 2)));
  expect(districtOf(s).projects?.农具坊?.progress).toBe(4);
  const cash = officeFunds(s);
  s = issueDirective(s, { kind: "农具坊", count: 4 });
  expect(officeFunds(s)).toBe(cash);
  s = startDuty(round(advanceFullMonth(endDuty(s), 3)));
  expect(economy(s).growth.farm).toBeGreaterThan(before.growth.farm);
  for (let level = 2; level <= 4; level++) {
    const months = construction(districtOf(s), "农具坊", 8).months;
    s = issueDirective(s, { kind: "农具坊", count: 8 });
    for (let t = 0; t < months; t++)
      s = startDuty(advanceFullMonth(recover(endDuty(s), "睡一整天"), s.month));
    expect(districtOf(s).levels?.农具坊).toBe(level);
  }
  expect(() => issueDirective(s, { kind: "农具坊", count: 8 })).toThrow();
});
it("平调延至次月，任所和住宅各自存读，申请不改变本月驻地", () => {
  let s = official();
  for (let i = 0; i < 7; i++) s = advanceFullMonth(s, s.month);
  const v = s.expansion!.government.vacancies.find(
    (x) => x.positionId === s.player.positionId && x.locationId === "yongan",
  )!;
  const pending = round(transferGovernmentOffice(s, v.id));
  expect(atHome(pending)).toBe(true);
  expect(() => transferGovernmentOffice(pending, v.id)).toThrow();
  const next = round(finishDay(recover(pending, "睡一整天")));
  expect(fullOfficeName(next)).toBe("永安县令");
  expect(next.ap).toBe(4);
  expect(atHome(next)).toBe(false);
  expect(residence(next).id).toBe("linchuan");
});
it("早年安家的外省驿站可在任期回访，罢官回实际住处", () => {
  const s = round(moveHome(official(), "county-2"));
  expect(atHome(s)).toBe(false);
  const trip = round(travelGovernment(s, "county-2"));
  const out = round(finishDay(recover(trip, "住店")));
  expect(atHome(out)).toBe(true);
  expect(residence(out).name).toBe("曲阜县");
  const home = round(
    finishDay(recover(travelGovernment(out, "linchuan"), "住店")),
  );
  expect(atHome(home)).toBe(false);
  const work = startDuty(home);
  work.rng = 2000;
  const removed = round(sentence(moveSilver(work, "中饱私囊", 180), false));
  expect(atHome(removed)).toBe(true);
  expect(removed.ui.scene).toBe("home");
});
it("低体力禁止升堂，住店跨月，二月与五月节庆结算后不重复", () => {
  let s = official();
  s.player.stress = 81;
  expect(() => startDuty(s)).toThrow(/体力/);
  s = round(finishDay(recover(s, "住店")));
  expect(stamina(s)).toBe(100);
  for (const id of ["lantern-fair", "boat-fair"] as const) {
    const a = startDuty(s);
    expect(festivalMonth(a)).toBe(id);
    expect(a.expansion!.government.bureau!.audience!.ids[0]).toBe(id);
    const done = round(settleFair(a, id, 100));
    expect(done.player.completedTasks).toBe(a.player.completedTasks + 1);
    expect(() => settleFair(done, id, 100)).toThrow();
    expect(done.player.health).toBeLessThan(s.player.health);
    s = advanceFullMonth(done, done.month);
    for (let i = 0; i < 2; i++) s = advanceFullMonth(s, s.month);
  }
});
it("地方人物互斥，货物可购可装备，路人入署后不再刷新", () => {
  const s = official(),
    guests = localGuests(s),
    n = guests.find((x) => x.id.startsWith("resident-"))!;
  expect(new Set(guests.map((p) => guestSite(s, p.id)))).toEqual(
    new Set(["街市", "郊外", "客栈"]),
  );
  const item = goodsFor(s, n.id)[0],
    bought = round(buyItem(s, n.id, item.name));
  expect(inventory(bought).counts[item.name]).toBe(
    (inventory(s).counts[item.name] ?? 0) + 1,
  );
  expect(() => buyItem(bought, n.id, item.name)).toThrow();
  const w = round(useItem(s, "竹节鞭"));
  expect(w.player.abilities.leadership).toBe(s.player.abilities.leadership + 2);
  expect(useItem(w, "竹节鞭").player.abilities).toEqual(s.player.abilities);
  const hired = round(recruitGuest(s, n.id));
  expect(localGuests(hired).some((x) => x.id === n.id)).toBe(false);
  expect(() => recruitGuest(hired, n.id)).toThrow();
});
it("六十县与各级属官表，扶植本派官员后仅保留一个实职", () => {
  const a = official(13),
    rows = allDistricts(a);
  expect(new Set(rows.map((x) => x.id)).size).toBe(60);
  for (const province of new Set(rows.map((x) => x.province)))
    expect(rows.filter((x) => x.province === province)).toHaveLength(4);
  for (const i of [5, 11, 13, 15, 16, 17]) {
    const n = official(i);
    expect(staffLimit(n)).toBeGreaterThanOrEqual(2 * officeJobs(n).length);
  }
  expect(
    officeJobs(official(11)).filter((j) => j.name.endsWith("县令")),
  ).toHaveLength(2);
  const s = foundParty(
    issueDirective(startDuty(a), { kind: "请调官吏" }),
    "慎行社",
    "兴学",
  );
  const seats = courtDirectory(s);
  expect(seats.some((x) => x.title === "江西巡抚" && x.player)).toBe(true);
  const member = seats.find(
    (x) => x.person && allegiance(s, x.person) === 3,
  )!.person!;
  const empty = seats.find((x) => !x.person && !x.player)!;
  const after = round(courtAction(s, "扶植", member.id, empty.title));
  expect(
    courtDirectory(after)
      .filter((x) => x.person?.id === member.id)
      .map((x) => x.title),
  ).toEqual([empty.title]);
});
