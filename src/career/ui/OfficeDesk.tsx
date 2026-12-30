import { useState } from "react";
import { ScrollText } from "lucide-react";
import type { CareerState } from "../types";
import { POSITIONS, FOCUSES } from "../catalog";
import {
  allowedJobs,
  bureau,
  civilLevel,
  districtOf,
  economy,
  buildingNames,
  orders,
  craftsCost,
  maxCrafts,
  officeBudget,
  type Order,
  type Directive,
} from "../departments";
import { petitionFor } from "../petitions";
import {
  centralIncome,
  getMandate,
  officeFunds,
  seatName,
  scope,
  districts,
  policies,
  issueDecree,
  type Decree,
} from "../mandate";
import { raisedCount, raisedLimit } from "../roster";
import { PersonPortrait } from "./PersonPortrait";
import { portraits, backgrounds } from "./assets";
import units from "../../../data/units.json";

type Props = {
  s: CareerState;
  page: string;
  act: (order: Directive) => boolean;
  visit: (page: string) => void;
  patch: (p: Partial<CareerState["ui"]>) => void;
  commit: (n: CareerState) => void;
};
type Metric = [string, string | number];
function Facts({ title, rows }: { title: string; rows: Metric[] }) {
  return (
    <section className="desk-facts">
      <h3>{title}</h3>
      <dl>
        {rows.map(([key, value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>
              {typeof value === "number" ? value.toLocaleString() : value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
function Finance({ s }: { s: CareerState }) {
  const g = s.expansion!.government,
    county = g.counties[g.activeCountyId],
    d = districtOf(s),
    p = POSITIONS[civilLevel(s)],
    { income, population } = economy(s);
  const { posted, available } = officeBudget(s);
  const grant = bureau(s)
    .ledger.filter((r) => r.month === s.month && r.office === p.id)
    .reduce((a, r) => a + r.grant, 0);
  if (civilLevel(s) >= 16)
    return (
      <>
        <Facts
          title={scope(s)}
          rows={[
            ["在册属县", districts(s).length],
            ["月入", centralIncome],
            ["本月拨入", grant],
            ["已支公款", posted],
            ["家财", s.treasury.household],
            [seatName(s) + "库实存", available],
          ]}
        />
        <Facts
          title="本月政令"
          rows={getMandate(s)
            .receipts.filter((r) => r.month === s.month)
            .map((r) => [r.title, r.amount + " 两"])}
        />
      </>
    );
  return (
    <>
      <Facts
        title={county.name + " · 户籍"}
        rows={[
          ["在籍人口", population],
          ["工匠", d.crafts + " 人"],
          ["县仓", county.grain + " 石"],
          ["农业", d.farm],
          ["商业", d.market],
          ["矿业", d.mine],
        ]}
      />
      <Facts
        title="钱粮往来 · 两"
        rows={[
          ["地方月入", income],
          ["其中营造增收", d.works.length * 8],
          ["本月拨入", grant],
          ["已支公款", posted],
          ["家财", s.treasury.household],
          [seatName(s) + "库实存", available],
        ]}
      />
      <Facts
        title="风土民生"
        rows={[
          ["民生", s.county.livelihood],
          ["治安", s.county.security],
          ["河工", s.county.waterworks],
          ["教育", s.county.education],
          [seatName(s) + "库", officeFunds(s) + " 两"],
          ["已建", d.works.join("、") || "尚无"],
        ]}
      />
    </>
  );
}
function Memorials({ s }: Props) {
  const g = s.expansion!.government,
    c = g.counties[g.activeCountyId],
    a = getMandate(s);
  const [idx, select] = useState(0);
  const { income, population } = economy(s);
  const office = seatName(s) + "库";
  const records = [
    ...g.dockets
      .filter(
        (d) =>
          d.officeId === s.player.positionId &&
          d.status === "completed" &&
          d.resolvedMonth === s.month,
      )
      .map((d) => ({ title: d.title, author: d.speaker, body: d.result })),
    ...s.tasks
      .filter((t) => t.resolvedMonth === s.month && t.attempts > 0)
      .map((t) => ({
        title: t.title,
        author: petitionFor(t)?.[2] ?? "承发房书吏",
        body: t.result,
      })),
    ...s.history
      .filter(
        (h) =>
          h.month === s.month &&
          (h.id.startsWith("hearing-") ||
            (h.id.startsWith("audience-") &&
              !h.id.startsWith("audience-case"))),
      )
      .map((h) => ({
        title: h.text.split(" · ").at(-1)!.slice(0, 12),
        author: "堂下录事",
        body: h.text,
      })),
    ...g.followups
      .filter((f) => !f.settled)
      .map((f) => ({
        title: g.counties[f.countyId].name + "复查",
        author: "承办属员",
        body: f.text + "。第 " + f.dueMonth + " 月复命。",
      })),
    ...bureau(s)
      .ledger.filter((x) => x.month === s.month)
      .map((x) => ({
        title: x.action,
        author: "户房回执",
        body:
          "已奉令办妥。本月累计实支 " +
          x.cost +
          " 两，拨入 " +
          x.grant +
          " 两。",
      })),
    ...a.receipts
      .filter((r) => r.month === s.month)
      .map((r) => ({
        title: r.title,
        author: "承发房回执",
        body: "已奉令施行。本月共支 " + r.amount + " 两。",
      })),
    {
      title: "库银出入",
      author: "户房典吏",
      body:
        office +
        "实存 " +
        officeFunds(s).toLocaleString() +
        " 两。本月已支 " +
        officeBudget(s).posted +
        " 两，预计月底收入 " +
        (civilLevel(s) >= 16 ? centralIncome : income) +
        " 两。分项账目见户司收支表。",
    },
    {
      title: c.name + "户粮册",
      author: "仓房书吏",
      body:
        "在册 " +
        population.toLocaleString() +
        " 人，仓廪实存 " +
        c.grain +
        " 石。民生 " +
        s.county.livelihood +
        "，治安 " +
        s.county.security +
        "。",
    },
    {
      title: "河堤巡查",
      author: "河工书办",
      body:
        "河工现为 " +
        s.county.waterworks +
        "。" +
        (districtOf(s).works.includes("水渠")
          ? "新渠已通，田间水路畅顺。"
          : "灌溉仍赖旧沟。若要动工，可由工司招匠修渠。"),
    },
    {
      title: "乡学近况",
      author: "教谕",
      body:
        "文教 " +
        s.county.education +
        "。" +
        (s.county.education < 60
          ? "乡塾还缺先生，宜延师讲学，多印农书分送各里。"
          : "乡塾书声不断，今岁可多办几场乡讲。"),
    },
    ...(civilLevel(s) >= 13
      ? [
          {
            title: "前线军报",
            author: "转运使",
            body:
              "前线累计收到军粮 " +
              a.sentFood +
              " 份、精兵 " +
              a.sentMen +
              " 人。营中尚有 " +
              s.expansion!.military.stores.food +
              " 份军粮。",
          },
        ]
      : []),
    ...g.reports
      .filter((r) => r.toMonth > r.fromMonth)
      .slice(-3)
      .map((r) => ({
        title:
          (r.kind === "term" ? "任满" : "岁末") + "考课 · " + r.toMonth + "月",
        author: "吏部",
        body: r.text,
      })),
  ];
  const r = records[idx] ?? records[0];
  const art = /军|兵|营/.test(r.title)
    ? backgrounds.camp
    : /河|堤|渠|渡|修/.test(r.title)
      ? backgrounds.river
      : /农|田|粮|县|灾/.test(r.title)
        ? backgrounds.town
        : /教|学|举|吏|课/.test(r.title)
          ? backgrounds.court
          : backgrounds.office;
  return (
    <div className="desk-split reports">
      <div className="memorial-text" key={idx}>
        <div
          className="report-landscape"
          role="img"
          aria-label={r.title + "配景"}
          style={{
            backgroundImage:
              "linear-gradient(0deg,#351e0dbf,transparent 65%),url(" +
              art +
              ")",
          }}
        >
          <strong>{r.title}</strong>
        </div>
        <div className="report-sign">
          <ScrollText size={20} />
          {r.author}　谨呈
        </div>
        <p>{r.body}</p>
      </div>
      <nav aria-label="各房呈报">
        {records.map((x, i) => (
          <button
            key={i}
            title={x.title}
            aria-pressed={i === idx}
            onClick={() => select(i)}
          >
            <span>{x.title}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
function Personnel({ s, page, visit, act }: Props) {
  const staff = bureau(s).staff,
    discharge = page === "调离下属";
  const [id, pick] = useState(staff.at(-1)?.id ?? ""),
    [query, find] = useState(""),
    [sort, order] = useState("");
  const posts = [...allowedJobs(s, false), ...allowedJobs(s, true)];
  const rows = staff
    .map((r) => ({ ...r, p: s.people.find((x) => x.id === r.id)! }))
    .filter(
      (r) =>
        r.p &&
        [r.p.name, r.job, r.martial ? "武官" : "文官"].some((v) =>
          v.includes(query.trim()),
        ),
    );
  const focus = FOCUSES.find((f) => f.id === sort);
  if (focus)
    rows.sort((a, b) => b.p.abilities[focus.id] - a.p.abilities[focus.id]);
  const selected = rows.find((r) => r.id === id) ?? rows[0];
  if (page === "任职说明")
    return (
      <>
        <p>
          一人一职，任内每满 20 点对应能力取得一级加成。任书变动后按新权限核定。
        </p>
        <table>
          <thead>
            <tr>
              <th>职位</th>
              <th>考察</th>
              <th>每级加成</th>
              <th>现任</th>
            </tr>
          </thead>
          <tbody>
            {posts.map((j) => (
              <tr key={j.name}>
                <td>{j.name}</td>
                <td>{FOCUSES.find((f) => f.id === j.ability)?.name}</td>
                <td>
                  {j.effect} +{j.name === "粮官" ? 10 : 1}
                </td>
                <td>{rows.find((r) => r.job === j.name)?.p.name ?? "空缺"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!posts.length && <p>尚无属员任免权，主簿佐起可任书吏。</p>}
        <div className="desk-actions">
          <button onClick={() => visit("属员任免")}>返回名册</button>
        </div>
      </>
    );
  return (
    <>
      <div className="desk-actions staff-search">
        <input
          type="search"
          aria-label="搜索属员"
          placeholder="姓名或职务"
          value={query}
          onChange={(e) => find(e.target.value)}
        />
        <select
          value={sort}
          aria-label="按能力排序"
          onChange={(e) => order(e.target.value)}
        >
          <option value="">到任先后</option>
          {FOCUSES.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}从高到低
            </option>
          ))}
        </select>
        <button onClick={() => visit("任职说明")}>任职说明</button>
      </div>
      <table className="staff-list">
        <thead>
          <tr>
            <th>姓名</th>
            <th>年岁</th>
            <th>官职</th>
            {FOCUSES.map((f) => (
              <th key={f.id}>{f.name}</th>
            ))}
            <th>选择</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.id}
              aria-selected={r === selected}
              onClick={() => pick(r.id)}
            >
              <td>{r.p.name}</td>
              <td>{r.p.age}</td>
              <td>{r.job || (r.martial ? "武官候调" : "文官候调")}</td>
              {FOCUSES.map((f) => (
                <td key={f.id}>{r.p.abilities[f.id]}</td>
              ))}
              <td>
                <input
                  type="radio"
                  aria-label={"选中" + r.p.name}
                  name="staff"
                  checked={selected === r}
                  onChange={() => pick(r.id)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!selected ? (
        <p>{query ? "未查到属员。" : "名册尚空，可先请人举荐。"}</p>
      ) : (
        <div className="desk-actions post-actions">
          <PersonPortrait person={selected.p} />
          <strong>{selected.p.name}</strong>
          {discharge ? (
            <button onClick={() => act({ kind: "清退", id: selected.id })}>
              确认调离
            </button>
          ) : selected.job ? (
            <button onClick={() => act({ kind: "免职", id: selected.id })}>
              免职
            </button>
          ) : (
            allowedJobs(s, selected.martial).map((j) => (
              <button
                key={j.name}
                disabled={staff.some((r) => r.job === j.name)}
                onClick={() =>
                  act({ kind: "任命", id: selected.id, post: j.name })
                }
              >
                任{j.name}
              </button>
            ))
          )}
        </div>
      )}
      {!selected && !query && (
        <div className="desk-actions">
          <button
            onClick={() => visit(s.player.positionId ? "推荐人才" : "请调武官")}
          >
            请人举荐
          </button>
        </div>
      )}
    </>
  );
}
function View({ index }: { index: number }) {
  return (
    <div
      className="public-works"
      aria-hidden
      style={{
        backgroundImage: "url(" + portraits["public-works"] + ")",
        backgroundPosition:
          (index % 2 ? "99.7%" : "0.3%") +
          " " +
          (index >= 2 ? "99.7%" : "0.3%"),
      }}
    />
  );
}
export function OfficeDesk(props: Props) {
  const { s, page, act, visit, commit } = props;
  const { government: g, military: m } = s.expansion!,
    b = bureau(s),
    d = districtOf(s),
    level = civilLevel(s);
  const [count, set] = useState(2),
    [chosen, select] = useState(0),
    [army, choose] = useState(m.office?.authorizedArmyIds[0] ?? "");
  const done = (kind: Order) =>
    !orders[kind][0] &&
    b.ledger.some((r) => r.month === s.month && r.action === kind);
  const sign = (
    kind: Order,
    label: string = kind,
    blocked = false,
    num?: number,
  ) => {
    const locked = orders[kind][1] > Math.max(0, level);
    return (
      <button
        disabled={locked || done(kind) || blocked}
        onClick={() => act({ kind, army, count: num })}
      >
        {done(kind)
          ? "本月已办"
          : locked
            ? POSITIONS[orders[kind][1]].name + "起"
            : label}
      </button>
    );
  };
  const entries = (rows: [Order, string][]) => (
    <table>
      <thead>
        <tr>
          <th>名目</th>
          <th>事由</th>
          <th>支出</th>
          <th>签批</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([kind, line]) => (
          <tr key={kind}>
            <td>{kind}</td>
            <td>{line}</td>
            <td>{orders[kind][0] + " 两"}</td>
            <td>{sign(kind, page === "上奏" ? "上呈" : "施行")}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  switch (page) {
    case "辖地治理":
    case "前线军需":
    case "中枢施政":
    case "御前奏对":
      return <MandatePage {...props} />;
    case "奏疏":
      return <Memorials {...props} />;
    case "上奏":
      return (
        <>
          <Facts
            title="任内考课"
            rows={[
              ["累计办结", s.player.completedTasks],
              ["上级信任", s.player.trust],
              ["功绩", s.player.merit],
            ]}
          />
          {entries([
            ["汇报政绩", "呈报地方实绩，信任 +1"],
            ...(g.officeLocationId === "capital"
              ? []
              : [
                  [
                    "请拨赈银",
                    "请上级拨银 " +
                      (40 + Math.floor(s.player.trust / 2)) +
                      " 两入县库",
                  ] as [Order, string],
                ]),
          ])}
        </>
      );
    case "属员任免":
    case "调离下属":
    case "任职说明":
      return <Personnel {...props} />;
    case "推荐人才":
    case "请调武官": {
      const military = page === "请调武官";
      return (
        <div className="nomination">
          <PersonPortrait
            person={{
              id: military ? "guard" : "examiner",
              age: 42,
              name: "举荐人",
            }}
          />
          <div>
            <h3>{military ? "帐下校尉" : "吏房书吏"}　禀</h3>
            <p>
              现有属员 {b.staff.length} 人，尚有 {12 - b.staff.length}{" "}
              个名额。可支银十两，举荐一位{military ? "武官" : "文官"}
              来署候调。若两类人选俱在，四次中约有一次能访得名臣。
            </p>
            <div className="desk-actions">
              {sign(
                military ? "请调武官" : "请调官吏",
                "确认举荐",
                b.staff.length >= 12,
              )}
              <button onClick={() => visit("属员任免")}>查看名册</button>
            </div>
          </div>
        </div>
      );
    }
    case "收支表":
      return <Finance s={s} />;
    case "乡里教化":
      return (
        <>
          <Facts
            title="乡风民情"
            rows={[
              ["民生", s.county.livelihood],
              ["教育", s.county.education],
              ["农业", d.farm],
            ]}
          />
          {entries([
            ["乡饮敬老", "宴请乡中耆老，民生 +3、教育 +1"],
            ["刊印农书", "分送耕作图册，农业 +3、教育 +2"],
          ])}
        </>
      );
    case "各地方针":
      return (
        <>
          <Facts
            title="因地制宜"
            rows={[
              ["农业", d.farm],
              ["商业", d.market],
              ["矿业", d.mine],
            ]}
          />
          {entries([
            ["垦荒", "开辟农田，农业 +5"],
            ["开市", "定期开集，商业 +5"],
            ["采矿", "勘察矿脉，矿业 +5"],
          ])}
          <p>每业上限一百，每提高一点，地方月入增加一两。</p>
        </>
      );
    case "开仓赈济":
      return (
        <>
          <Facts
            title={g.counties[g.activeCountyId].name}
            rows={[
              ["民生", s.county.livelihood],
              [seatName(s) + "库", officeFunds(s) + " 两"],
              ["人口", economy(s).population],
            ]}
          />
          {entries([["拨款赈灾", "设粥棚安置灾民，民生 +6"]])}
        </>
      );
    case "延师兴学":
      return (
        <>
          <View index={3} />
          <h3>延师入乡</h3>
          <p>
            现有教育 {s.county.education}。支银二十两，请塾师入学授课，教育 +6。
          </p>
          <div className="desk-actions">{sign("兴学教化")}</div>
        </>
      );
    case "招募工匠":
    case "裁减工匠": {
      const hire = page === "招募工匠",
        max = hire ? maxCrafts(s) : d.crafts,
        n = Math.min(count, max);
      if (done(page))
        return (
          <>
            <h3>本月已办</h3>
            <p>
              现有在籍工匠 {d.crafts} 人。可查阅工程图册，核对各项建造条件。
            </p>
            <div className="desk-actions">
              <button onClick={() => visit("安排建造")}>安排建造</button>
            </div>
          </>
        );
      const adjust = (v: number) =>
        set(Math.max(1, Math.min(Math.round(v), max)));
      return (
        <>
          <p>
            工坊现有 <b>{d.crafts}</b> 人，额定十二人。
            {hire ? "每两人十五两，零数向上取整。" : "工匠返乡，已成工程保留。"}
            每项工程须有两人在籍。
            {hire &&
              "本月可支 " +
                officeBudget(s).available +
                " 两，最多再招 " +
                max +
                " 人。"}
          </p>
          <div className="craft-select">
            <input
              type="range"
              aria-label="调节人数"
              min={max ? 1 : 0}
              max={max}
              value={n}
              disabled={!max}
              onChange={(e) => adjust(+e.target.value)}
            />
            <input
              type="number"
              aria-label="工匠人数"
              min={max ? 1 : 0}
              max={max}
              value={n}
              disabled={!max}
              onChange={(e) => adjust(+e.target.value)}
            />
            <button disabled={!max} onClick={() => adjust(max)}>
              最大
            </button>
          </div>
          <p>
            本次{hire ? "招募" : "裁减"} {n} 人　共需{" "}
            <b>{hire ? craftsCost(n) : 0} 两</b>　办后{" "}
            {d.crafts + (hire ? n : -n)} 人
          </p>
          <div className="desk-actions">
            {sign(page, "确认" + (hire ? "招募" : "裁减"), !max, n)}
          </div>
        </>
      );
    }
    case "安排建造": {
      const building = buildingNames[chosen],
        built = d.works.includes(building);
      return (
        <div className="desk-split">
          <div>
            <View index={chosen} />
            <h3>
              {building}　·　{["河工 +10", "民生 +5", "治安 +5"][chosen]}
            </h3>
            <p>
              {
                [
                  "引水入田，疏通河道。",
                  "聚货通商，便利舟行。",
                  "勘矿设坊，派役巡守。",
                ][chosen]
              }
              竣工当月起月入 +8 两。
            </p>
            <div className="desk-actions">
              <b>需银 60 两　工匠 {d.crafts} / 2</b>
              {sign(
                building,
                built ? "已竣工" : d.crafts < 2 ? "匠人不足" : "确认建造",
                built || d.crafts < 2,
              )}
            </div>
          </div>
          <nav aria-label="工程图册">
            {buildingNames.map((name, i) => (
              <button
                key={name}
                onClick={() => select(i)}
                aria-pressed={chosen === i}
              >
                <small>{d.works.includes(name) ? "已建" : "待建"}</small>
                {name}
              </button>
            ))}
            <button onClick={() => visit("招募工匠")}>招募工匠</button>
          </nav>
        </div>
      );
    }
    case "征募与裁军":
      return (
        <>
          <Facts
            title="中军点验"
            rows={[
              ["后备兵", m.stores.recruits + " / 300"],
              ["粮草", m.stores.food],
              ["可调", m.office!.authorizedArmyIds.length + " 营"],
            ]}
          />
          {entries([
            ["征兵", "招募五十人入后备营"],
            ["裁军", "五十人归田，民生 +1"],
          ])}
        </>
      );
    case "另立新营":
      return (
        <>
          <h3>选取兵种</h3>
          <p>
            每营后备百人、军费百两、粮食百份。现有后备 {m.stores.recruits}，军粮{" "}
            {m.stores.food}。已组建 {raisedCount(m)} /{" "}
            {raisedLimit(m.office!.level)} 营。
          </p>
          <div className="desk-actions">
            <select
              aria-label="选取新军兵种范本"
              value={army}
              onChange={(e) => choose(e.target.value)}
            >
              {m.armies
                .filter((x) => m.office?.authorizedArmyIds.includes(x.id))
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {units[x.cohorts[0].troopType].name}
                  </option>
                ))}
            </select>
            {sign("组建军团")}
          </div>
        </>
      );
  }
}

function MandatePage({ s, page, commit }: Props) {
  const [message, say] = useState("");
  const g = getMandate(s),
    m = s.expansion!.military.stores,
    l = civilLevel(s);
  function run(d: Decree) {
    try {
      const next = issueDecree(s, d);
      commit(next);
      say(next.history.at(-1)!.text);
    } catch (e) {
      say((e as Error).message);
    }
  }
  return (
    <>
      <div
        className="edict-view"
        style={{
          backgroundImage:
            "linear-gradient(90deg,#311509db,#31150924),url(" +
            (page === "前线军需"
              ? backgrounds.camp
              : l >= 16
                ? backgrounds.court
                : backgrounds.river) +
            ")",
        }}
      >
        <small>
          {POSITIONS[l].name}　·　{scope(s)}
        </small>
        <strong>
          {page === "御前奏对"
            ? "奉旨奏事"
            : page === "前线军需"
              ? "粮秣先行"
              : page === "中枢施政"
                ? l === 16 && g.portfolio < 0
                  ? "择部领印"
                  : "传令天下"
                : "辖地民情"}
        </strong>
      </div>
      {page === "辖地治理" ? (
        <>
          <p>
            {l === 16
              ? "各县分册记录，领印后可在「奏 → 中枢施政」颁行本部政令。"
              : "各县分册记录。赈济支银 20 两，民生 +5。兴修支银 30 两，河工 +5。"}
          </p>
          <table>
            <thead>
              <tr>
                {[
                  "省",
                  "属县",
                  "民生",
                  "治安",
                  "河工",
                  "教育",
                  ...(l === 16 ? [] : ["施政"]),
                ].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {districts(s).map(({ id, name, province, data: d }) => (
                <tr key={id}>
                  <td>{province}</td>
                  <td>{name}</td>
                  <td>{d.livelihood}</td>
                  <td>{d.security}</td>
                  <td>{d.waterworks}</td>
                  <td>{d.education}</td>
                  {l !== 16 && (
                    <td>
                      <button
                        disabled={d.livelihood === 100}
                        onClick={() => run({ kind: "赈济", district: id })}
                      >
                        赈济
                      </button>{" "}
                      <button
                        disabled={d.waterworks === 100}
                        onClick={() => run({ kind: "兴修", district: id })}
                      >
                        兴修
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : page === "前线军需" ? (
        <>
          <Facts
            title="后备营点验"
            rows={[
              ["在营", m.recruits + " / 300"],
              ["已练精兵", Math.min(m.recruits, g.trained)],
              ["军粮", m.food],
              ["累计运兵", g.sentMen],
              ["已交军粮", g.sentFood],
            ]}
          />
          <p>
            每批押运精兵 50 人与军粮 100 份。交割后从营中扣除，功绩 +4，信任
            +2。
          </p>
          <div className="desk-actions">
            <button
              disabled={m.recruits > 250}
              onClick={() => run({ kind: "募兵" })}
            >
              征兵五十 · 60 两
            </button>
            <button onClick={() => run({ kind: "练兵" })}>
              训练五十 · 15 两
            </button>
            <button onClick={() => run({ kind: "筹粮" })}>
              筹粮百份 · 25 两
            </button>
            <button onClick={() => run({ kind: "输送" })}>押运前线</button>
          </div>
        </>
      ) : page === "御前奏对" ? (
        <>
          <Facts
            title="本季政要"
            rows={[
              ["信任", s.player.trust],
              ["王朝稳定", Math.round(s.expansion!.life.dynastyStability)],
              ["累计办结", s.player.completedTasks],
              ["本月公支", officeBudget(s).posted],
              ["援军", g.sentMen],
            ]}
          />
          <p>
            任内每三个月亲呈一次。按期面圣信任 +4，误期 −5。
            {s.month >= g.nextReport
              ? "本月须面圣。"
              : "距下次奏对还有 " + (g.nextReport - s.month) + " 个月。"}
          </p>
          <div className="desk-actions">
            <button
              disabled={s.month < g.nextReport}
              onClick={() => run({ kind: "面圣" })}
            >
              入殿面圣
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            {l === 16 && g.portfolio < 0
              ? "本任只领一部，选定后任内不变。"
              : "每道部令支银 90 两，施及两京十三省的在册各县，每部每月可颁一次。"}
          </p>
          <table>
            <tbody>
              {policies.map(([name, title, key, n], i) =>
                l === 16 && g.portfolio >= 0 && g.portfolio !== i ? null : (
                  <tr key={name}>
                    <td>{name}</td>
                    <td>{title}</td>
                    <td>
                      {
                        {
                          livelihood: "民生",
                          security: "治安",
                          waterworks: "河工",
                          education: "教育",
                        }[key]
                      }{" "}
                      +{n}
                    </td>
                    <td>
                      <button
                        onClick={() =>
                          run({
                            kind: l === 16 && g.portfolio < 0 ? "领部" : "颁行",
                            index: i,
                          })
                        }
                      >
                        {l === 16 && g.portfolio < 0
                          ? "领" + name + "印"
                          : "颁行" + name + "令"}
                      </button>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </>
      )}
      {message && (
        <p className="edict-answer" role="status">
          {message}
        </p>
      )}
    </>
  );
}
