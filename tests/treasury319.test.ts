import { expect, it } from "vitest";
import { office319, addForce } from "./provinceFixture";
import { districts, officeFunds, debit } from "../src/career/mandate";
import { fiscalStatement, changeTax, taxOptions } from "../src/career/finance";
import { advanceFullMonth, upgradeCareer } from "../src/career/fullCareer";
import { startDuty, endDuty } from "../src/career/workday";
import {
  commanderBusy,
  issueCampaign,
  provincialArmy,
  banditTier,
  banditSizes,
} from "../src/career/campaign";
import { headCount } from "../src/career/militaryCampaign";
import { serializeCareer, deserializeCareer } from "../src/career/persistence";
import type { CareerState } from "../src/career/types";
const saved = (s: CareerState) => deserializeCareer(serializeCareer(s));
it("一州两县、抚署全省、督署两省汇总真实税基、在册户口、库银和月俸", () => {
  for (const [rank, num] of [
    [5, 1],
    [11, 2],
    [13, 4],
    [15, 8],
  ]) {
    const s = office319(rank);
    const a = fiscalStatement(s);
    expect(a.rows).toHaveLength(num);
    expect(a.rate).toBe(15);
    expect(a.population).toBe(a.rows.reduce((sum, r) => sum + r.population, 0));
    expect(a.farm).toBe(40 * num);
    expect(a.market).toBe(30 * num);
    expect(a.mine).toBe(20 * num);
    expect(a.income).toBe(a.rows.reduce((sum, r) => sum + r.receipts, 0));
    expect(a.fixed).toBeGreaterThan(0);
    const money = officeFunds(s);
    const next = saved(advanceFullMonth(endDuty(s), s.month));
    expect(officeFunds(next)).toBe(money + a.net);
    expect(next.monthlyLedger.at(-1)).toMatchObject({
      countyIncome: a.income,
      publicPaid: a.fixed,
    });
    expect(fiscalStatement(next).population).toBe(
      a.population + a.populationGain,
    );
  }
});
it("巡抚可跨县用款和征兵，解甲归田按实额退兵，军费与府库结算一致", () => {
  const s = office319();
  const f = officeFunds(s);
  expect(f).toBeGreaterThan(5000);
  const n = issueCampaign(s, { kind: "征召士兵", count: 20000 });
  expect(fiscalStatement(n).population).toBe(
    fiscalStatement(s).population - 20000,
  );
  expect(officeFunds(n)).toEqual(f - 4000);
  expect(fiscalStatement(n).army).toBeGreaterThan(fiscalStatement(s).army);
  debit(n, 1100);
  expect(officeFunds(saved(n))).toBe(f - 5100);
  expect(() => debit(n, f)).toThrow();
  const next = saved(advanceFullMonth(endDuty(n), 1));
  expect(officeFunds(next)).toBe(officeFunds(n) + fiscalStatement(n).net);
});
it("军费旧余额只并入府库一次，不改变家财", () => {
  const s = office319(5);
  s.treasury.military = 99;
  const n = upgradeCareer(s);
  expect(officeFunds(n)).toBe(officeFunds(s) + 99);
  expect(n.treasury.military).toBe(0);
  expect(officeFunds(upgradeCareer(saved(n)))).toBe(officeFunds(n));
  expect(n.treasury.household).toBe(s.treasury.household);
});
it("税档在本辖全域生效、次月延续。重税拉低民生，匪患降税收、治安并扩军", () => {
  const s = office319();
  s.expansion!.military.campaign = provincialArmy(s);
  const table = taxOptions.map(
    ({ rate }) => fiscalStatement(changeTax(s, rate)).income,
  );
  expect(table).toHaveLength(5);
  expect(new Set(table).size).toBe(5);
  expect(table).toEqual([...table].sort((a, b) => a - b));
  const heavy = saved(changeTax(s, 40));
  const low = changeTax(s, 2);
  const next = saved(advanceFullMonth(endDuty(heavy), 1));
  const good = advanceFullMonth(endDuty(low), 1);
  expect(fiscalStatement(next).rate).toBe(40);
  expect(() => changeTax(next, 2)).toThrow();
  expect(
    districts(next).every(
      (r, i) => r.data.livelihood < districts(good)[i].data.livelihood,
    ),
  ).toBe(true);
  const noRaid = structuredClone(s);
  provincialArmy(noRaid).enemies = [];
  expect(fiscalStatement(noRaid).income).toBeGreaterThan(
    fiscalStatement(s).income,
  );
  const e = provincialArmy(s).enemies[0];
  expect(
    districts(next).find((r) => r.id === e.county)!.data.security,
  ).toBeLessThan(districts(s).find((r) => r.id === e.county)!.data.security);
  expect(headCount(provincialArmy(next).enemies[0].troops)).toBeGreaterThan(
    headCount(e.troops),
  );
  expect(banditSizes).toEqual([1000, 2000, 4000, 8000, 10000]);
  const levels = (m: number) =>
    Array.from({ length: 100 }, (_, i) => banditTier(m, i));
  expect(new Set(levels(30)).size).toBe(5);
  expect(levels(80).reduce((a, b) => a + b)).toBeLessThan(
    levels(30).reduce((a, b) => a + b),
  );
});
it("一个县只有一军，开拔后释放治所；合并选帅、兵力守恒、锁定当月行动", () => {
  const s = addForce(
    issueCampaign(office319(), { kind: "征召士兵", count: 5000 }),
  );
  expect(() => addForce(s, 1)).toThrow(/治所/);
  const to = districts(s)[1].id,
    group = provincialArmy(s).groups[0].id;
  const a = issueCampaign(s, { kind: "行动", group, to });
  const b = saved(addForce(a, 1));
  const second = provincialArmy(b).groups[1];
  expect(() => issueCampaign(b, { kind: "撤令", group })).toThrow();
  expect(() =>
    issueCampaign(b, { kind: "行动", group: second.id, to }),
  ).toThrow(/主帅/);
  for (const chosen of [s.people[0].id, second.commander]) {
    const merged = saved(
      issueCampaign(b, {
        kind: "行动",
        group: second.id,
        to,
        commander: chosen,
      }),
    );
    const c = provincialArmy(merged);
    expect(c.groups).toHaveLength(1);
    expect(c.groups[0].commander).toBe(chosen);
    expect(c.reserve + headCount(c.groups[0].divisions)).toBe(5000);
    expect(
      [s.people[0].id, second.commander].filter((id) =>
        commanderBusy(merged, id),
      ),
    ).toEqual([chosen]);
    expect(() =>
      issueCampaign(merged, { kind: "回城", group: c.groups[0].id }),
    ).toThrow();
    const next = startDuty(saved(advanceFullMonth(endDuty(merged), 1)));
    expect(provincialArmy(next).groups[0].station).toBe(to);
    expect(
      provincialArmy(
        issueCampaign(next, { kind: "回城", group: c.groups[0].id }),
      ).reserve,
    ).toBe(5000);
  }
});
import { field319 } from "./provinceFixture";
import { finishDay } from "../src/career/fullCareer";
import {
  checkpointCareerBattle,
  issueCareerBattleOrder,
  settleCareerBattle,
  startCareerBattle,
  stepCareerBattle,
} from "../src/career/military";
import { officeJobs } from "../src/career/officePosts";
it("常税支撑四县正常满编，取空库银仍可结转欠饷", () => {
  const s = office319();
  s.expansion!.government.bureau!.staff = officeJobs(s).map((j, i) => ({
    id: s.people[i].id,
    job: j.name,
    martial: j.military,
  }));
  expect(fiscalStatement(s).net).toBeGreaterThan(0);
  debit(s, officeFunds(s));
  const poor = changeTax(s, 2),
    f = fiscalStatement(poor);
  expect(f.unpaid).toBeGreaterThan(0);
  const next = advanceFullMonth(endDuty(poor), poor.month);
  expect(officeFunds(next)).toBe(0);
  expect(fiscalStatement(next).arrears).toBe(f.unpaid);
});
it("两营真兵对阵千人山匪，保存真实战报后结算只过一个月", () => {
  const s = field319("orders"),
    c = provincialArmy(s),
    g = c.groups[0];
  c.enemies[0].troops = [
    { troopType: "lightInfantry", count: 700 },
    { troopType: "archers", count: 300 },
  ];
  g.divisions.push({
    ...g.divisions[0],
    name: "后卫",
    id: g.id + "-1",
    count: 2800,
  });
  c.reserve -= 2800;
  let live = startCareerBattle(saved(finishDay(s)));
  const p = live.expansion!.military.pending!;
  live = issueCareerBattleOrder(
    live,
    p.request.armyIds,
    "attack",
    p.world.armies.at(-1)!.position,
  );
  const end = saved(
    checkpointCareerBattle(stepCareerBattle(live, p.request.maxTicks)),
  );
  expect(end.expansion!.military.pending!.world.phase).toBe("report");
  const after = saved(settleCareerBattle(end, p.request.id));
  expect(after.expansion!.military.pending).toBeNull();
  const next = saved(finishDay(after));
  expect(next.month).toBe(s.month + 1);
  expect(next.ap).toBe(4);
  expect(settleCareerBattle(next, p.request.id)).toBe(next);
});
it("知州任上属县民心失守停征，地方安定后可收复", () => {
  const s = office319(11);
  s.county.livelihood = 18;
  const next = advanceFullMonth(endDuty(changeTax(s, 40)), 1);
  expect(fiscalStatement(next).rows[0]).toMatchObject({
    enemy: "叛军",
    receipts: 0,
  });
  next.county.livelihood = 55;
  const restored = advanceFullMonth(next, next.month);
  expect(fiscalStatement(restored).rows[0].receipts).toBeGreaterThan(0);
});

import { issueDecree } from "../src/career/mandate";
it("巡抚跨县调仓粮入军营，留足民粮，读写与库银相互独立", () => {
  const s = office319(),
    g = s.expansion!.government;
  g.counties[g.activeCountyId].grain = 80;
  const before = fiscalStatement(s);
  const n = saved(issueDecree(s, { kind: "调仓" }));
  const f = fiscalStatement(n);
  expect(f.bank).toBe(before.bank);
  expect(f.grain).toBe(before.grain - 100);
  expect(n.expansion!.military.stores.food).toBe(
    s.expansion!.military.stores.food + 100,
  );
  expect(f.rows.every((r) => r.grain >= 80)).toBe(true);
});
