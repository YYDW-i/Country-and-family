import type { CareerState } from "./types";
import { adjustPopulation, economy } from "./departments";
import { allDistricts, districts, debit, getMandate } from "./mandate";
import { beginCampaignBattle } from "./military";
import { inSession, checkDuty } from "./workday";
import {
  adjustDistrict,
  canCampaign,
  commandSeat,
  headCount,
  intelligenceActions,
  news,
  troopKinds,
  troopList,
  type ProvincialArmy,
  type CampaignEnemy,
  type IntelAction,
  type Region,
  type Regiment,
} from "./militaryCampaign";

export const campaignPages = [
  "征召士兵",
  "解甲归田",
  "组建军团",
  "军团情报",
  "调兵遣将",
  "侦察前线",
] as const;
export type CampaignOrder =
  | { kind: "征召士兵" | "解甲归田"; count: number }
  | {
      kind: "组建军团";
      commander: string;
      name: string;
      divisions: Regiment[];
      province?: string;
    }
  | { kind: "更名"; group: string; name: string; division?: string }
  | { kind: "行动"; group: string; to: string }
  | { kind: "回城" | "撤令"; group: string }
  | { kind: "进攻"; group: string; enemy: string }
  | { kind: "侦察前线"; enemy: string; action: IntelAction };

function random(s: CareerState, n: number) {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
  return Math.floor((s.rng * n) / 4294967296);
}
export function commanderBusy(s: CareerState, id: string): boolean {
  return !!s.expansion?.military?.campaign?.groups.some(
    (a) => a.commander === id,
  );
}
export function availableCommanders(s: CareerState) {
  return (s.expansion!.government.bureau?.staff ?? []).flatMap((a) => {
    const p = s.people.find((p) => p.id === a.id);
    return p && !a.job && !commanderBusy(s, a.id) ? [p] : [];
  });
}
export function chief(s: CareerState) {
  const staff = s.expansion!.government.bureau?.staff ?? [];
  const head =
    staff.find((a) => /兵房主事|兵部尚书/.test(a.job)) ??
    staff.find((a) => /兵房|兵部/.test(a.job));
  return s.people.find((p) => p.id === head?.id);
}
export const spyQuote = (s: CareerState, action: IntelAction) => {
  const [cost, base] = {
    收集情报: [20, 65],
    内部收买: [100, 32],
    破坏设施: [50, 48],
  }[action];
  return {
    cost,
    chance: Math.min(
      95,
      base + Math.floor((chief(s)?.abilities.leadership ?? 0) / 3),
    ),
  };
};
function enemy(
  c: ProvincialArmy,
  r: Region,
  value: number,
  kind: CampaignEnemy["kind"],
): CampaignEnemy {
  const troops: CampaignEnemy["troops"] = [
    { troopType: troopKinds[value % 3], count: 120 + (value % 9) * 20 },
  ];
  if (kind === "叛军" || value % 2)
    troops.push({
      troopType: value % 4 ? "archers" : "lightCavalry",
      count: 60 + (value % 7) * 10,
    });
  return { id: "enemy-" + c.next++, county: r.id, troops, known: false, kind };
}
export function provincialArmy(s: CareerState): ProvincialArmy {
  const current = s.expansion!.military.campaign;
  if (current) return current;
  const c: ProvincialArmy = {
    next: 1,
    settled: 0,
    recruited: 0,
    dismissed: 0,
    reserve: 0,
    scouts: [],
    groups: [],
    enemies: [],
    reports: [],
  };
  // A read-only preview and a first order in the same month must refer to the same enemy.
  const rows = districts(s);
  for (const province of new Set(rows.map((r) => r.province))) {
    const options = rows.filter((r) => r.province === province).slice(1);
    if (!options.length) continue;
    const seed =
      Math.imul(s.seed ^ s.month ^ province.charCodeAt(0), 2654435761) >>> 0;
    c.enemies.push(
      enemy(c, options[seed % options.length], seed >>> 4, "山匪"),
    );
  }
  return c;
}
export const levyPrice = (count: number) => Math.ceil(count / 5);
function expense(s: CareerState, title: string, cost: number) {
  debit(s, cost);
  const g = s.expansion!.government;
  const receipts = (g.mandate ??= getMandate(s)).receipts;
  const same = receipts.find((r) => r.month === s.month && r.title === title);
  if (same) same.amount += cost;
  else receipts.push({ title, month: s.month, amount: cost });
}
function nameOf(input: string, taken: string[]) {
  const name = input.trim();
  if (!name || name.length > 10 || /[\r\n]/.test(name))
    throw Error("军名须为一至十字。");
  if (taken.includes(name)) throw Error("军名已在册，请另拟名号。");
  return name;
}
export function issueCampaign(
  state: CareerState,
  order: CampaignOrder,
): CareerState {
  checkDuty(state);
  if (!inSession(state) || !canCampaign(state))
    throw Error("须由督抚或宰相在任所上值时签发。");
  const s = structuredClone(state),
    m = s.expansion!.military;
  const c = (m.campaign ??= provincialArmy(s));
  const rows = districts(s);
  const report = (text: string) => {
    s.history.push({
      id: "campaign-" + s.history.length,
      kind: "task",
      month: s.month,
      text,
    });
    return s;
  };
  if ("count" in order) {
    const { kind, count } = order;
    if (!Number.isSafeInteger(count) || count < 1)
      throw Error("请填写正整数人数。");
    if (kind === "征召士兵") {
      if (c.recruited === s.month) throw Error("本月已经征召过士兵。");
      if (count > economy(s).population) throw Error("本地人口不足。");
      const cost = levyPrice(count);
      expense(s, kind, cost);
      adjustPopulation(s, -count);
      c.reserve += count;
      c.recruited = s.month;
      return report("征召士兵 " + count + " 人，实支 " + cost + " 两。");
    }
    if (kind !== "解甲归田") throw Error("未知兵令");
    if (c.dismissed === s.month) throw Error("本月已经办过解甲归田。");
    if (count > c.reserve) throw Error("后备不足，须先令在外军队回城。");
    adjustPopulation(s, count);
    c.reserve -= count;
    c.dismissed = s.month;
    return report("省军 " + count + " 人解甲归田，复入民籍。");
  }
  if (order.kind === "组建军团") {
    const seat = commandSeat(s, order.province);
    if (!seat) throw Error("该省不在本任辖区内。");
    const commander = availableCommanders(s).find(
      (p) => p.id === order.commander,
    );
    if (!commander) throw Error("主将须从候调官员中遴选。");
    const name = nameOf(
      order.name,
      c.groups.map((a) => a.name),
    );
    if (order.divisions.length < 1 || order.divisions.length > 8)
      throw Error("每支集团军可辖一至八个分军团。");
    const id = "province-" + c.next++;
    const divisions = order.divisions.map(({ name, troopType, count }, i) => {
      if (
        !troopKinds.includes(troopType) ||
        !Number.isSafeInteger(count) ||
        count < 1 ||
        count > 100000
      )
        throw Error("每个分军团须选定兵种，兵力为一至十万人的整数。");
      return {
        id: id + "-" + i,
        name: nameOf(
          name,
          order.divisions.slice(0, i).map((d) => d.name.trim()),
        ),
        troopType,
        count,
        experience: 0,
      };
    });
    const total = headCount(divisions);
    if (total > c.reserve) throw Error("省军后备不足，请先征召士兵。");
    c.reserve -= total;
    c.groups.push({
      id,
      name,
      commander: commander.id,
      divisions,
      station: seat.id,
      move: null,
      attack: null,
    });
    return report(
      commander.name +
        "率" +
        name +
        "共 " +
        total +
        " 人出兵，驻" +
        seat.province +
        seat.name +
        "。",
    );
  }
  if (order.kind === "侦察前线") {
    const { enemy: id, action } = order;
    const e = c.enemies.find((e) => e.id === id);
    const r = rows.find((r) => r.id === e?.county);
    if (!e || !r || !intelligenceActions.includes(action))
      throw Error("敌情或侦察令无效。");
    if (c.scouts.some((q) => q.enemy === id && q.action === action))
      throw Error("同一目标本月已派人办理此事。");
    const { cost, chance } = spyQuote(s, action);
    const author = chief(s)?.name ?? "兵部斥候";
    expense(s, action, cost);
    c.scouts.push({
      enemy: id,
      action,
      chance,
      target: r.name + e.kind,
      author,
    });
    return report(
      r.name +
        e.kind +
        " · " +
        action +
        "，拨银 " +
        cost +
        " 两，次月具疏回报。",
    );
  }
  const a = c.groups.find((a) => a.id === order.group);
  const from = rows.find((r) => r.id === a?.station);
  if (!a) throw Error("军团不在册。");
  if (order.kind === "更名") {
    const siblings = order.division ? a.divisions : c.groups;
    const unit = order.division
      ? a.divisions.find((d) => d.id === order.division)
      : a;
    if (!unit) throw Error("找不到该分军团。");
    const old = unit.name;
    unit.name = nameOf(
      order.name,
      siblings.filter((u) => u !== unit).map((u) => u.name),
    );
    return report(old + "更名为" + unit.name + "。");
  }
  if (order.kind === "撤令") {
    if (!a.move && !a.attack) throw Error("并无待行军令。");
    a.move = a.attack = null;
    return report(a.name + "已撤令，留驻原地。");
  }
  if (a.move || a.attack) throw Error("军令已下，请先撤令。");
  if (order.kind === "回城") {
    const count = headCount(a.divisions);
    c.reserve += count;
    c.groups = c.groups.filter((g) => g !== a);
    return report(a.name + "回城，" + count + " 人归入后备，主将回署候调。");
  }
  if (!from) throw Error("驻地已不归本署，请令此军回城。");
  if (order.kind === "行动") {
    const dest = rows.find(
      (r) => r.id === order.to && r.province === from.province,
    );
    if (!dest || dest.id === from.id) throw Error("请选择同省的另一县。");
    a.move = dest.id;
    return report(
      a.name + "由" + from.name + "开拔，下月抵达" + dest.name + "。",
    );
  }
  if (order.kind === "进攻") {
    const e = c.enemies.find((e) => e.id === order.enemy);
    if (!e || e.county !== from.id)
      throw Error("须先移师至敌军所在县，次月方可锁敌。");
    if (c.groups.some((g) => g.attack === e.id))
      throw Error("已有军团锁定此敌。");
    a.attack = e.id;
    return report(a.name + "已锁定" + from.name + e.kind + "，本月末开战。");
  }
  throw Error("未知兵令");
}
export function triggerCampaign(s: CareerState): CareerState {
  const m = s.expansion?.military;
  if (
    !m?.campaign ||
    m.pending ||
    s.ap !== 0 ||
    !canCampaign(s) ||
    s.expansion?.life.ending
  )
    return s;
  const rows = districts(s);
  for (const g of m.campaign.groups) {
    if (g.attack && rows.some((r) => r.id === g.station))
      return beginCampaignBattle(s, { group: g.id, enemy: g.attack });
  }
  return s;
}
export function campaignReports(
  s: CareerState,
): { title: string; author: string; body: string }[] {
  return (s.expansion?.military?.campaign?.reports ?? [])
    .filter((r) => r.month === s.month)
    .map(({ title, author, body }) => ({ title, author, body }));
}
function scoutResults(s: CareerState, c: ProvincialArmy) {
  for (const q of c.scouts) {
    const e = c.enemies.find((e) => e.id === q.enemy);
    let body = "";
    if (!e) body = "敌军已散，探子撤回。";
    else if (random(s, 100) >= q.chance)
      body = "行动失败。敌军戒备森严，我方未能得手。";
    else if (q.action === "收集情报") {
      e.known = true;
      body =
        "探明敌情，共 " +
        headCount(e.troops) +
        " 人，" +
        troopList(e.troops) +
        "。";
    } else {
      const bribed = q.action === "内部收买";
      let n = 0;
      for (const t of e.troops) {
        const lost = Math.min(
          t.count - 1,
          Math.ceil(t.count * (bribed ? 0.3 : 0.2)),
        );
        n += lost;
        t.count -= lost;
      }
      if (bribed) c.reserve += n;
      body = bribed
        ? "敌将带兵 " + n + " 人投诚，已编入省军后备。"
        : "焚毁敌军营栅，敌军减员 " + n + " 人。";
    }
    news(s, q.target + " · " + q.action, q.author, body);
  }
  c.scouts = [];
}
/** Called once after the calendar advances. Battles consume orders before that change. */
export function settleCampaign(s: CareerState): void {
  const m = s.expansion?.military;
  if (!m || m.pending || (!m.campaign && !canCampaign(s))) return;
  const first = !m.campaign;
  const c = (m.campaign ??= provincialArmy(s));
  if (c.settled >= s.month) return;
  c.settled = s.month;
  c.reports = c.reports.filter((r) => r.month >= s.month);
  scoutResults(s, c);
  const rows = canCampaign(s) ? districts(s) : [];
  for (const a of [...c.groups]) {
    const place = rows.find((r) => r.id === (a.move ?? a.station));
    if (!place) {
      c.reserve += headCount(a.divisions);
      c.groups = c.groups.filter((g) => g !== a);
      news(s, a.name + "交接", "兵房", "驻地已在辖外，官兵回城，主将候调。");
    } else if (a.move) {
      a.station = a.move;
      a.move = null;
      news(
        s,
        a.name + "抵达" + place.name,
        "军中驿使",
        "已抵" + place.province + place.name + "，可再行调遣。",
      );
    }
  }
  if (!rows.length) return;
  for (const row of rows) {
    const e = c.enemies.find((e) => e.county === row.id);
    if (e?.kind === "叛军") {
      adjustDistrict(s, row, -3, -1);
      continue;
    }
    if (
      row.data.livelihood <= 20 ||
      (row.data.livelihood < 35 && random(s, 100) < 30)
    ) {
      c.enemies = c.enemies.filter((t) => t !== e);
      c.enemies.push(enemy(c, row, random(s, 1000), "叛军"));
      adjustDistrict(s, row, -10, 0);
      news(
        s,
        row.name + "失守",
        "地方急递",
        row.province + row.name + "民心低落，叛军占城，请速发兵收复。",
      );
    }
  }
  if (first) return;
  for (const province of new Set(rows.map((r) => r.province))) {
    const region = rows.filter((r) => r.province === province);
    const sites = region
      .slice(1)
      .filter(
        (r) =>
          !c.enemies.some((e) => e.county === r.id) &&
          !c.reports.some((t) => t.title === r.name + "捷报"),
      );
    const count = region.length - 1 - sites.length;
    if (count >= 2 || !sites.length || random(s, 100) >= (count ? 12 : 45))
      continue;
    const place = sites[random(s, sites.length)];
    c.enemies.push(enemy(c, place, random(s, 1000), "山匪"));
    news(
      s,
      place.name + "匪情",
      "巡检",
      province + place.name + "郊外出现山匪，可先遣斥候查探虚实。",
    );
  }
}
