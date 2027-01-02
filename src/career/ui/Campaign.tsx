import { HistoricalName, HistoricalText } from "./HistoricalName";
import { SortableTable, useListSort } from "../../ui/SortableTable";
import { useState } from "react";
import {
  Castle,
  Flag,
  Footprints,
  Landmark,
  MapPin,
  Plus,
  Shield,
  Swords,
  Tent,
  Trash2,
  Users,
} from "lucide-react";
import type { CareerState } from "../types";
import {
  availableCommanders,
  campaignPages,
  chief,
  stationOf,
  enemyTier,
  issueCampaign,
  levyPrice,
  provincialArmy,
  spyQuote,
  type CampaignOrder,
} from "../campaign";
import {
  headCount,
  commandSeat,
  intelligenceActions,
  troopKinds,
  troopList,
  type CampaignGroup,
  type Region,
  type Regiment,
} from "../militaryCampaign";
import { economy, officeBudget } from "../departments";
import { districts, fullOfficeName, officeFunds } from "../mandate";
import { seasonDate } from "../journey";
import { silver } from "../vitality";
import units from "../../../data/units.json";
import { backgrounds } from "./assets";
import "./campaign.css";

const sites = [
  [24, 25],
  [72, 22],
  [28, 69],
  [75, 68],
];
const peaks = [
  [59, 48, 1.1],
  [173, 24, 0.63],
  [401, 67, 0.8],
  [685, 50, 1.1],
  [715, 279, 0.72],
  [354, 352, 0.88],
  [92, 298, 0.56],
  [36, 396, 0.7],
  [643, 472, 0.91],
  [288, 46, 0.62],
  [398, 493, 0.52],
];
const trees = [
  [82, 183],
  [242, 118],
  [361, 182],
  [260, 325],
  [548, 216],
  [453, 316],
  [720, 160],
  [556, 448],
  [114, 466],
  [695, 384],
  [92, 104],
  [449, 459],
  [283, 452],
];
const roads = [
  "M192 140 Q341 96 576 123",
  "M192 140 Q135 285 224 386",
  "M576 123 Q644 256 600 381",
  "M224 386 Q419 425 600 381",
  "M192 140 Q420 234 600 381",
  "M224 386 Q412 239 576 123",
];
function Landscape({
  province,
  route,
}: {
  province: string;
  route?: number[];
}) {
  const points = route?.map((i) => sites[i]).filter(Boolean) ?? [];
  const coastal = province === "福建";
  const river = coastal
    ? "M-10 116 Q165 160 206 260 T445 298 Q553 200 639 252 T816 291"
    : "M-20 248 Q145 295 254 230 T481 269 Q536 299 612 268 T856 279";
  return (
    <svg
      className="expanse"
      viewBox="0 0 800 560"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ridge-color" x2=".4" y2=".9">
          <stop stopColor="#546558" />
          <stop offset=".48" stopColor="#a1a987" />
          <stop offset="1" stopColor="#c2b890" stopOpacity=".12" />
        </linearGradient>
        <path
          id="ridge"
          d="M0 67l22-24 13-5L59 4l9 21 10-6 17 30 13 8 9 11"
          fill="url(#ridge-color)"
          stroke="#69775e"
        />
        <g id="grove" fill="#687a58" stroke="#526343" strokeWidth=".7">
          {[0, 1, 2, 3, 4].map((n) => (
            <path
              key={n}
              transform={
                "translate(" + n * 10 + " " + (n % 2 === 0 ? 7 : 0) + ")"
              }
              d="M0 3V-9l-8 6 6-10-4 2 6-13 6 13-4-2 6 10-8-6"
            />
          ))}
        </g>
        <pattern
          id="grid-lines"
          width="80"
          height="80"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M80 0H0V80"
            fill="none"
            stroke="#694b25"
            strokeOpacity=".12"
            strokeWidth="1"
          />
        </pattern>
      </defs>
      <rect width="800" height="560" fill="url(#grid-lines)" />
      <path
        d="M35 243L56 132 110 49 248 39 338 74 455 42 594 41 683 75 745 152 723 236 755 325 707 444 619 480 527 459 416 490 311 455 214 491 125 456 63 379Z"
        stroke="#8f794b"
        strokeWidth="2.5"
        strokeDasharray="9 4"
        fill="#a6b280"
        fillOpacity=".22"
      />
      <g transform={coastal ? "translate(800,0) scale(-1,1)" : undefined}>
        {peaks.map(([x, y, scale], i) => (
          <g
            key={i}
            transform={
              "translate(" +
              (x - 40) +
              " " +
              (y - 31) +
              ") scale(" +
              scale +
              ")"
            }
            opacity=".7"
          >
            <use href="#ridge" x="30" y="-6" />
            <use href="#ridge" />
            <path
              d="M59 5L42 51 60 27 52 51 65 37"
              fill="#41594f"
              opacity=".6"
            />
          </g>
        ))}
        {trees.map(([x, y], i) => (
          <use href="#grove" key={i} x={x} y={y} opacity=".55" />
        ))}
      </g>
      {coastal && (
        <path
          fill="#5e918b"
          opacity=".42"
          d="M800 130 Q775 256 755 281 L778 301 L734 325 Q695 365 733 390 L692 401 Q645 486 513 505 L425 560 H800Z"
        />
      )}
      <path
        d={river}
        fill="none"
        stroke="#658e8b"
        strokeWidth="13"
        opacity=".85"
      />
      <path d={river} fill="none" stroke="#b0c5ae" strokeWidth="8" />
      <path
        d={
          coastal
            ? "M309 -5 Q421 179 381 253 T490 560"
            : "M444 -4 Q458 124 391 215 T345 336 Q426 401 314 568"
        }
        fill="none"
        stroke="#84a79e"
        strokeWidth="5"
      />
      <g fill="none" stroke="#8d6036" strokeWidth="2" strokeDasharray="6 4">
        {roads.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
      <text
        x="401"
        y="278"
        textAnchor="middle"
        fill="#563817"
        opacity=".31"
        fontSize="36"
        letterSpacing="10"
      >
        {province}
      </text>
      <g transform="translate(751 54)" fill="#6c5333">
        <circle r="19" stroke="currentColor" fill="none" />
        <path d="M0 -25L6 0 -6 0Z" />
        <path d="M0 25L6 0 -6 0Z" fill="#f8ebbd" stroke="currentColor" />
        <text x="-7" y="-29" fontSize="15">
          北
        </text>
      </g>
      {points.length === 2 && (
        <line
          x1={points[0][0] * 8}
          y1={points[0][1] * 5.6}
          x2={points[1][0] * 8}
          y2={points[1][1] * 5.6}
          stroke="#296656"
          strokeWidth="5"
          strokeDasharray="15 6"
        />
      )}
    </svg>
  );
}
function Helmet() {
  return (
    <svg viewBox="0 0 40 40" width="33" height="33" aria-hidden="true">
      <g
        stroke="#402a18"
        strokeWidth="1.4"
        strokeLinejoin="round"
        fill="#d6a755"
      >
        <path d="M19 11Q9 8 13 1L19 6Q28 -1 33 6Q24 3 22 12Z" fill="#b33f23" />
        <path d="M8 23Q8 11 20 9Q32 11 32 23L37 26H3Z" />
        <path d="M20 10V22M6 23H34M7 26L4 33 13 37 15 26ZM33 26L36 33 27 37 25 26Z" />
        <circle cx="20" cy="22" r="3" fill="#fff1a2" />
      </g>
    </svg>
  );
}

type Issue = (order: CampaignOrder) => boolean;
function Conscription({
  s,
  issue,
  recruit,
}: {
  s: CareerState;
  issue: Issue;
  recruit: boolean;
}) {
  const c = provincialArmy(s),
    pop = economy(s).population;
  const max = recruit
    ? Math.min(pop, officeBudget(s).available * 5)
    : c.reserve;
  const [count, set] = useState(Math.min(300, max));
  const action = recruit ? "征召士兵" : "解甲归田";
  const used = (recruit ? c.recruited : c.dismissed) === s.month;
  const valid = count >= 1 && count <= max && Number.isSafeInteger(count);
  return (
    <>
      <h3>
        <Users />
        {action}
      </h3>
      <p>
        {recruit
          ? "征召在籍百姓入省军后备。每五人支银一两，不足五人按一两计。"
          : "后备士兵还乡复籍。已出征的军队须先回城，方可解甲。"}
      </p>
      <label>
        办理人数
        <input
          type="number"
          value={count || ""}
          min="1"
          max={max}
          onChange={(e) => set(Number(e.target.value))}
        />
      </label>
      <div className="exp-row">
        {[50, 100, 300].map((n) => (
          <button key={n} disabled={n > max} onClick={() => set(n)}>
            {n} 人
          </button>
        ))}
        <button disabled={!max} onClick={() => set(max)}>
          最多 {max}
        </button>
      </div>
      <dl>
        <dt>辖区人口</dt>
        <dd>
          {pop}
          {valid && !used && " → " + (pop + (recruit ? -count : count))}
        </dd>
        <dt>省军后备</dt>
        <dd>
          {c.reserve}
          {valid && !used && " → " + (c.reserve + (recruit ? count : -count))}
        </dd>
        <dt>任所支银</dt>
        <dd>{recruit && valid && !used ? silver(levyPrice(count)) : 0} 两</dd>
      </dl>
      <button
        className="exp-sign"
        disabled={!valid || used}
        onClick={() => issue({ kind: action, count })}
      >
        {used ? "本月已办" + action : "确认" + action}
      </button>
      <p>
        征召、解甲每月各限一次。
        {!max &&
          !used &&
          (recruit ? "当前库银或人口不足。" : "暂无可解甲的后备士兵。")}
      </p>
    </>
  );
}
function Mobilize({
  s,
  issue,
  province,
}: {
  s: CareerState;
  issue: Issue;
  province: string;
}) {
  const c = provincialArmy(s),
    people = availableCommanders(s);
  const [name, setName] = useState("镇远第" + (c.groups.length + 1) + "军");
  const [commander, pick] = useState(people[0]?.id ?? "");
  const [rows, setRows] = useState<Regiment[]>([
    {
      name: "前锋营",
      troopType: "heavyInfantry",
      count: Math.min(200, c.reserve),
    },
  ]);
  const change = (i: number, patch: Partial<Regiment>) =>
    setRows(rows.map((r, index) => (index === i ? { ...r, ...patch } : r)));
  const remain = c.reserve - headCount(rows);
  const busy = c.groups.find(
    (g) => stationOf(g) === commandSeat(s, province)?.id,
  );
  if (busy)
    return (
      <>
        <h3>
          <Flag />
          组建军团
        </h3>
        <p className="exp-warning">
          {province}治所已有{busy.name}
          驻扎。请先在调兵遣将中令其移师或回城，腾出驻地后再组军。
        </p>
      </>
    );
  return (
    <>
      <h3>
        <Flag />
        组建军团
      </h3>
      <p>新军驻{province}治所。主将出征期间不能另派职务。</p>
      <label>
        集团军名
        <input
          maxLength={10}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <h4>候调官员表 · 遴选主将</h4>
      <div className="exp-candidates">
        <SortableTable>
          <thead>
            <tr>
              <th>姓名</th>
              <th>统率</th>
              <th>政务</th>
              <th>识见</th>
              <th>主将</th>
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id}>
                <td data-sort-value={p.name}>
                  <HistoricalName person={p} />
                </td>
                <td>{p.abilities.leadership}</td>
                <td>{p.abilities.administration}</td>
                <td>{p.abilities.insight}</td>
                <td>
                  <button
                    aria-pressed={commander === p.id}
                    onClick={() => pick(p.id)}
                  >
                    {commander === p.id ? "已选" : "选择"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </SortableTable>
      </div>
      {!people.length && (
        <p className="exp-warning">请先到吏部推荐人才或将属员免职候调。</p>
      )}
      <div className="exp-regiments">
        <div className="exp-columns">
          <span>分军团名</span>
          <span>兵种</span>
          <span>兵力</span>
        </div>
        {rows.map((r, i) => (
          <div key={i} className="exp-columns">
            <input
              aria-label={"分军团名" + (i + 1)}
              maxLength={10}
              value={r.name}
              onChange={(e) => change(i, { name: e.target.value })}
            />
            <select
              aria-label={"兵种" + (i + 1)}
              value={r.troopType}
              onChange={(e) =>
                change(i, {
                  troopType: e.target.value as Regiment["troopType"],
                })
              }
            >
              {troopKinds.map((t) => (
                <option key={t} value={t}>
                  {units[t].name}
                </option>
              ))}
            </select>
            <input
              aria-label={"兵力" + (i + 1)}
              type="number"
              value={r.count || ""}
              min={1}
              max={Math.min(c.reserve, 100000)}
              onChange={(e) => change(i, { count: Number(e.target.value) })}
            />
            <button
              aria-label={"撤销分军团" + (i + 1)}
              disabled={rows.length === 1}
              onClick={() => setRows(rows.filter((_, j) => i !== j))}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
      <button
        disabled={rows.length >= 8}
        onClick={() =>
          setRows([
            ...rows,
            {
              name: "第" + (rows.length + 1) + "营",
              troopType: "archers",
              count: Math.min(100, Math.max(0, remain)),
            },
          ])
        }
      >
        <Plus size={16} />
        添加分军团
      </button>
      <p className={remain < 0 ? "exp-warning" : ""}>
        出兵 {headCount(rows)} 人 ·{" "}
        {remain < 0 ? "后备尚缺 " + -remain : "余备 " + remain} 人
      </p>
      <button
        className="exp-sign"
        disabled={!commander || remain < 0 || !c.reserve}
        onClick={() =>
          issue({
            kind: "组建军团",
            commander,
            name,
            province,
            divisions: rows,
          })
        }
      >
        出兵
      </button>
      {!c.reserve && <p className="exp-warning">请先征召士兵。</p>}
    </>
  );
}
function Registry({ group, issue }: { group: CampaignGroup; issue: Issue }) {
  const [id, pick] = useState(""),
    [name, setName] = useState(group.name);
  const divisions = useListSort(
    group.divisions,
    {
      分军团: (d) => d.name,
      兵种: (d) => units[d.troopType].name,
      人数: (d) => d.count,
      经验: (d) => Math.floor(d.experience),
    },
    "分军团",
  );
  return (
    <>
      {divisions.controls}
      <dl>
        {divisions.rows.map((d) => (
          <div key={d.id}>
            <dt>{d.name}</dt>
            <dd>
              {units[d.troopType].name} · {d.count} 人 · 经验{" "}
              {Math.floor(d.experience)}
            </dd>
          </div>
        ))}
      </dl>
      <label>
        更名对象
        <select
          value={id}
          onChange={(e) => {
            pick(e.target.value);
            setName(
              group.divisions.find((d) => d.id === e.target.value)?.name ??
                group.name,
            );
          }}
        >
          <option value="">集团军 · {group.name}</option>
          {divisions.rows.map((d) => (
            <option key={d.id} value={d.id}>
              分军团 · {d.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        新名号
        <input
          maxLength={10}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <button
        className="exp-sign"
        onClick={() =>
          issue({ kind: "更名", group: group.id, division: id, name })
        }
      >
        确认更名
      </button>
    </>
  );
}
function Intelligence({
  s,
  county,
  issue,
}: {
  s: CareerState;
  county: Region;
  issue: Issue;
}) {
  const c = provincialArmy(s);
  const e = c.enemies.find((e) => e.county === county.id);
  const lead = chief(s);
  return (
    <>
      <h3>
        <Tent />
        侦察前线
      </h3>
      <p>
        {lead ? (
          <>
            主事 <HistoricalName person={lead} /> · 统率{" "}
            {lead.abilities.leadership}，成功率已加成。
          </>
        ) : (
          "兵部主官空缺。委任统率高的主官可提高成功率。"
        )}
      </p>
      {!e ? (
        <p>点选图中的红色敌营查探敌情。</p>
      ) : (
        <>
          <b>
            {county.name} · {e.kind}
          </b>
          <p>{e.known ? troopList(e.troops) : "兵种、人数尚未探明。"}</p>
          {intelligenceActions.map((action, i) => {
            const { chance, cost } = spyQuote(s, action);
            const sent = c.scouts.some(
              (q) => q.enemy === e.id && q.action === action,
            );
            return (
              <button
                key={action}
                className="exp-scout"
                disabled={sent || officeBudget(s).available < cost}
                onClick={() => issue({ kind: "侦察前线", enemy: e.id, action })}
              >
                <b>{action}</b>
                <span>
                  {sent ? "已派遣" : silver(cost) + " 两 · " + chance + "%"}
                </span>
                <small>
                  {
                    [
                      "查明敌军兵种与人数",
                      "策反敌将，带兵投诚",
                      "破坏营栅，削减敌军兵力",
                    ][i]
                  }
                </small>
              </button>
            );
          })}
          <p>先拨银，次月上值时查阅奏疏。每种行动对同一敌营每月可派遣一次。</p>
        </>
      )}
    </>
  );
}

export function Campaign({
  s,
  page,
  commit,
}: {
  s: CareerState;
  page: string;
  commit: (s: CareerState) => void;
}) {
  const c = provincialArmy(s),
    rows = districts(s);
  const provinces = [...new Set(rows.map((r) => r.province))];
  const [province, chooseProvince] = useState<string>(provinces[0]),
    [tab, setTab] = useState(page);
  const [selected, chooseGroup] = useState(""),
    [countyId, chooseCounty] = useState("");
  const [info, notify] = useState(""),
    [intent, setIntent] = useState("");
  const dual = provinces.length === 2;
  const local = rows.filter((r) => r.province === province);
  const localGroups = c.groups.filter((a) =>
    local.some((r) => r.id === a.station),
  );
  const group = localGroups.find((g) => g.id === selected) ?? localGroups[0];
  const commander = s.people.find((p) => p.id === group?.commander);
  const station = local.find((r) => r.id === group?.station);
  const destination = local.find((r) => r.id === group?.move);
  const county = local.find((r) => r.id === countyId) ?? station ?? local[0];
  const mergeWith = localGroups.find(
    (a) => a !== group && stationOf(a) === county.id,
  );
  const foe = c.enemies.find((e) => e.county === county.id);
  const notice = (n: string) => {
    notify(n);
    setIntent("");
  };
  const visit = (name: string) => {
    setTab(name);
    notice("");
  };
  const pick = (g: CampaignGroup) => {
    chooseGroup(g.id);
    chooseCounty(stationOf(g));
    notice("");
  };
  const send: Issue = (order) => {
    try {
      const n = issueCampaign(s, order);
      if (order.kind === "行动")
        pick(provincialArmy(n).groups.find((a) => stationOf(a) === order.to)!);
      if (order.kind === "组建军团") {
        visit("调兵遣将");
        pick(provincialArmy(n).groups.at(-1)!);
      }
      commit(n);
      notice(n.history.at(-1)!.text);
      return true;
    } catch (e) {
      notify((e as Error).message);
      return false;
    }
  };
  const mapClick = (r: Region, enemy = false) => {
    if (r.province !== province) {
      chooseProvince(r.province);
      chooseGroup("");
      setIntent("");
    }
    chooseCounty(r.id);
    notify("");
    if (tab !== "侦察前线" && tab !== "调兵遣将")
      visit(enemy ? "侦察前线" : "调兵遣将");
  };
  const isOrders = tab === "调兵遣将";
  const viewGroup = tab === "军团情报" || isOrders;
  return (
    <section className="expedition" role="dialog" aria-label={tab}>
      <header
        className="exp-crest"
        style={{
          backgroundImage:
            "linear-gradient(90deg,#152d29f7,#182e2ad6 45%,#0d201fde),url(" +
            backgrounds.camp +
            ")",
        }}
      >
        <div>
          <small>
            {seasonDate(s)}　·　{fullOfficeName(s)}
          </small>
          <h2>兵部军略</h2>
        </div>
        <span>
          任所库银 <b>{silver(officeFunds(s))}</b> 两
        </span>
        <span>
          省军后备 <b>{c.reserve}</b> 人
        </span>
        <span>
          在外 <b>{c.groups.length}</b> 军
        </span>
        <span>
          军功 <b>{s.player.militaryMerit}</b>
        </span>
      </header>
      <nav aria-label="兵部军令">
        {campaignPages.map((p) => (
          <button key={p} aria-pressed={tab === p} onClick={() => visit(p)}>
            {p}
          </button>
        ))}
      </nav>
      <div className="exp-work">
        <section className="exp-map" aria-label={province + "省图"}>
          <div className="exp-map-head">
            <h3>
              <Landmark />
              {dual ? "两省联防" : province + "舆图"}
            </h3>
            {provinces.length > 1 && (
              <label>
                辖省
                <select
                  value={province}
                  onChange={(e) => {
                    chooseProvince(e.target.value);
                    chooseCounty("");
                    chooseGroup("");
                    notice("");
                  }}
                >
                  {provinces.map((p) => (
                    <option key={p} value={p}>
                      {p} · 驻军{" "}
                      {
                        c.groups.filter((g) =>
                          rows.some(
                            (r) => r.province === p && r.id === g.station,
                          ),
                        ).length
                      }
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className={"atlas-region" + (dual ? " dual" : "")}>
            {(dual ? provinces : [province]).map((region) => {
              const part = rows.filter((r) => r.province === region);
              return (
                <div
                  className="exp-atlas"
                  key={region}
                  data-current={region === province}
                >
                  {dual && <b className="region-title">{region}</b>}
                  <Landscape
                    province={region}
                    route={
                      region === province && station && destination
                        ? [local.indexOf(station), local.indexOf(destination)]
                        : undefined
                    }
                  />
                  {part.map((r, i) => {
                    const enemy = c.enemies.find((e) => e.county === r.id);
                    const here = c.groups.filter((a) => stationOf(a) === r.id);
                    const occupied = enemy?.kind === "叛军";
                    const [x, y] = sites[i];
                    return (
                      <div
                        key={r.id}
                        className="exp-place"
                        style={{ left: x + "%", top: y + "%" }}
                      >
                        <button
                          className="exp-town"
                          data-occupied={occupied}
                          aria-pressed={r === county}
                          onClick={() => mapClick(r)}
                        >
                          <Castle size={24} />
                          <b>{r.name}</b>
                          <small>
                            {occupied ? "失守" : i === 0 ? "治所" : r.stateName}
                          </small>
                        </button>
                        {!!here.length && (
                          <button
                            className="exp-army"
                            data-moved={!!here[0].move}
                            aria-label={
                              r.name +
                              "驻军 " +
                              here.map((g) => g.name).join("、")
                            }
                            onClick={() => {
                              if (
                                intent === "行动" &&
                                province === region &&
                                here[0] !== group
                              ) {
                                mapClick(r);
                                return;
                              }
                              visit("调兵遣将");
                              chooseProvince(region);
                              pick(here.find((a) => a !== group) ?? here[0]);
                            }}
                          >
                            <Helmet />
                            <span>{here[0].move ? "已行" : "驻军"}</span>
                          </button>
                        )}
                        {enemy && (
                          <button
                            className="exp-enemy"
                            aria-label={r.name + enemy.kind}
                            aria-pressed={
                              r === county && (isOrders || tab === "侦察前线")
                            }
                            onClick={() => mapClick(r, true)}
                          >
                            <Tent size={20} />
                            {enemy.kind}·{enemyTier(enemy)}级
                            {enemy.known && " " + headCount(enemy.troops)}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
          <div className="exp-map-key">
            <span>
              <MapPin size={16} />
              {county.name} · 民心 {county.data.livelihood} · 治安{" "}
              {county.data.security}
            </span>
            <span>
              {foe
                ? foe.kind === "叛军"
                  ? "叛军占城"
                  : "郊外有匪"
                : "县境安定"}
            </span>
          </div>
        </section>
        <aside
          key={tab}
          className="exp-command"
          data-merging={
            isOrders &&
            !!mergeWith &&
            !!group &&
            !group.attack &&
            !group.move &&
            station !== county
          }
        >
          {info && (
            <div className="exp-notice" role="status">
              <HistoricalText text={info} />
            </div>
          )}
          {(tab === "征召士兵" || tab === "解甲归田") && (
            <Conscription s={s} issue={send} recruit={tab === "征召士兵"} />
          )}
          {tab === "组建军团" && (
            <Mobilize s={s} issue={send} province={province} />
          )}
          {tab === "侦察前线" && (
            <Intelligence s={s} county={county} issue={send} />
          )}
          {viewGroup && (
            <>
              <h3>
                <Shield />
                {tab}
              </h3>
              {!group ? (
                <>
                  <p>
                    本省尚无驻军。请在吏部备好候调官员，征召士兵后即可组军。
                  </p>
                  <button
                    className="exp-sign"
                    onClick={() => visit(c.reserve ? "组建军团" : "征召士兵")}
                  >
                    {c.reserve ? "组建军团" : "征召士兵"}
                  </button>
                </>
              ) : (
                <>
                  <label>
                    集团军
                    <select
                      value={group.id}
                      onChange={(e) =>
                        pick(localGroups.find((g) => g.id === e.target.value)!)
                      }
                    >
                      {localGroups.map((g) => (
                        <option value={g.id} key={g.id}>
                          {g.name} · {headCount(g.divisions)} 人
                        </option>
                      ))}
                    </select>
                  </label>
                  <p>
                    主帅 <HistoricalName person={commander} /> · 统率{" "}
                    {commander?.abilities.leadership}
                    <br />
                    驻地 {(destination ?? station)?.name} · 辖{" "}
                    {group.divisions.length} 军 · {headCount(group.divisions)}{" "}
                    人
                  </p>
                  {!isOrders ? (
                    <Registry key={group.id} group={group} issue={send} />
                  ) : (
                    <>
                      <div className="exp-directives">
                        <button
                          disabled={!!(group.move || group.attack)}
                          onClick={() => setIntent("进攻")}
                          aria-pressed={intent === "进攻"}
                        >
                          <Swords size={18} />
                          进攻
                        </button>
                        <button
                          disabled={!!(group.move || group.attack)}
                          onClick={() => setIntent("行动")}
                          aria-pressed={intent === "行动"}
                        >
                          <Footprints size={18} />
                          行动
                        </button>
                        <button
                          disabled={!!(group.move || group.attack)}
                          onClick={() => setIntent("回城")}
                          aria-pressed={intent === "回城"}
                        >
                          <Castle size={18} />
                          回城
                        </button>
                      </div>
                      {group.move || group.attack ? (
                        <>
                          <p>
                            {group.move
                              ? "已开拔，下月抵达" +
                                destination?.name +
                                "，到任后可再调遣。"
                              : "已锁定" +
                                station?.name +
                                "敌军，本月末开战。军费仅供收拢溃兵。"}{" "}
                          </p>
                          {group.attack && (
                            <button
                              onClick={() =>
                                send({ kind: "撤令", group: group.id })
                              }
                            >
                              撤令
                            </button>
                          )}
                        </>
                      ) : intent === "回城" ? (
                        <>
                          <p>
                            回城将撤销番号，现员 {headCount(group.divisions)}{" "}
                            人归入后备，主将回署候调。
                          </p>
                          <button
                            className="exp-sign"
                            onClick={() =>
                              send({ kind: "回城", group: group.id })
                            }
                          >
                            确认回城
                          </button>
                        </>
                      ) : (
                        <>
                          <p>
                            {intent === "进攻"
                              ? "点选红色敌营。须驻扎在敌营所在县，锁敌后于本月末开战。"
                              : "点选同省另一县，行军一个月。下月到达后可锁定当地敌军。"}
                          </p>
                          <b>
                            所选目标　{county.name} {foe?.kind}
                          </b>
                          {foe && (
                            <p>
                              {foe.known
                                ? troopList(foe.troops)
                                : "敌情不明，可派斥候查探。"}{" "}
                            </p>
                          )}
                          {station !== county && mergeWith ? (
                            <section className="exp-merge">
                              <h4>两军合编 · 选择主帅</h4>
                              <p>
                                {county.name}已有{mergeWith.name}
                                。落选主将回署，合编后本月不可再行动。
                                {group.divisions.length +
                                  mergeWith.divisions.length >
                                  8 &&
                                  "超出八营的兵力优先并入同兵种，余者归后备。"}
                              </p>
                              {[group, mergeWith].map((g) => {
                                const p = s.people.find(
                                  (p) => p.id === g.commander,
                                )!;
                                return (
                                  <button
                                    key={g.id}
                                    onClick={() =>
                                      send({
                                        kind: "行动",
                                        group: group.id,
                                        to: county.id,
                                        commander: g.commander,
                                      })
                                    }
                                  >
                                    <HistoricalName person={p} /> · 统率{" "}
                                    {p.abilities.leadership} · {g.name}
                                  </button>
                                );
                              })}
                              <button onClick={() => pick(group)}>
                                取消合编
                              </button>
                            </section>
                          ) : station !== county ? (
                            <button
                              className="exp-sign"
                              onClick={() =>
                                send({
                                  kind: "行动",
                                  group: group.id,
                                  to: county.id,
                                })
                              }
                            >
                              移师{county.name} · 下月到达
                            </button>
                          ) : foe ? (
                            <button
                              className="exp-sign"
                              onClick={() =>
                                send({
                                  kind: "进攻",
                                  group: group.id,
                                  enemy: foe.id,
                                })
                              }
                            >
                              锁定{foe.kind} · 月末进攻
                            </button>
                          ) : (
                            <p>此处暂无敌军。</p>
                          )}
                        </>
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </aside>
      </div>
    </section>
  );
}
