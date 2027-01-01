import { useState } from "react";
import { ScrollText } from "lucide-react";
import type { CareerState } from "../types";
import { POSITIONS } from "../catalog";
import {
  doneThisMonth,
  staffLimit,
  artisanWages,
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
  fullOfficeName,
  scope,
  districts,
  policies,
  issueDecree,
  type Decree,
} from "../mandate";
import { raisedCount, raisedLimit } from "../roster";
import { reliefReports, relieve } from "../aid";
import { campaignReports } from "../campaign";
import { silver } from "../vitality";
import { Personnel } from "./Personnel";
import {
  allocated,
  builtLevel,
  buildingEffect,
  construction,
  developmentCap,
  plans,
  sitePay,
  retainer,
} from "../publicWorks";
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
              {typeof value === "number"
                ? /家财|库|收入|收支|拨入|支出|实存|实付|可用|月入|工钱/.test(
                    key,
                  )
                  ? silver(value)
                  : value.toLocaleString()
                : value}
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
    { income, population, workIncome, populationGain } = economy(s);
  const { posted, available } = officeBudget(s);
  const grant =
    (g.affairs?.month === s.month ? g.affairs.received : 0) +
    bureau(s)
      .ledger.filter((r) => r.month === s.month && r.office === p.id)
      .reduce((a, r) => a + r.grant, 0);
  if (civilLevel(s) >= 16)
    return (
      <>
        <Facts
          title={scope(s)}
          rows={[
            ["在册属县", districts(s).length],
            ["月入", silver(centralIncome)],
            ["月末工钱", silver(artisanWages(s))],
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
          ["本月新增", populationGain],
          ["文教", d.school ?? s.county.education],
          ["上工", allocated(d) + " 人"],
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
          ["其中营造增收", silver(workIncome)],
          ["月末工钱", silver(artisanWages(s))],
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
          [seatName(s) + "库", silver(officeFunds(s)) + " 两"],
          [
            "已建",
            d.works.map((n) => n + builtLevel(d, n) + "级").join("、") ||
              "尚无",
          ],
        ]}
      />
    </>
  );
}
function Memorials({ s, commit }: Props) {
  const [response, reply] = useState("");
  const g = s.expansion!.government,
    c = g.counties[g.activeCountyId],
    a = getMandate(s);
  const [idx, select] = useState(0);
  const { income, population } = economy(s);
  const office = seatName(s) + "库";
  const records: {
    title: string;
    author: string;
    body: string;
    disasterId?: string;
  }[] = [
    ...reliefReports(s),
    ...campaignReports(s),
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
        silver(officeFunds(s)) +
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
        {r.disasterId && (
          <button
            onClick={() => {
              try {
                const next = relieve(s, r.disasterId!);
                commit(next);
                reply(next.history.at(-1)?.text ?? "赈济办妥");
              } catch (e) {
                reply((e as Error).message);
              }
            }}
          >
            赈济
          </button>
        )}
        {response && <p role="status">{response}</p>}
      </div>
      <nav aria-label="各房呈报">
        {records.map((x, i) => (
          <button
            key={i}
            title={x.title}
            aria-pressed={i === idx}
            onClick={() => {
              select(i);
              reply("");
            }}
          >
            <span>{x.title}</span>
          </button>
        ))}
      </nav>
    </div>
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
  const done = (kind: Order) => doneThisMonth(s, kind);
  const { growth, population, populationGain } = economy(s);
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
            title={fullOfficeName(s) + " · 任内考课"}
            rows={[
              ["累计办结", s.player.completedTasks],
              ["上级信任", s.player.trust],
              ["功绩", s.player.merit],
            ]}
          />
          {entries([
            ["汇报政绩", "呈报" + scope(s) + "政绩，信任 +1"],
            ...(g.officeLocationId === "capital"
              ? []
              : [
                  [
                    "请拨赈银",
                    "请上级拨银 " +
                      (40 + Math.floor(s.player.trust / 2)) +
                      " 两入" +
                      seatName(s) +
                      "库，信任 −10",
                  ] as [Order, string],
                ]),
          ])}
        </>
      );
    case "官职表":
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
              现有属员 {b.staff.length} 人，尚有{" "}
              {Math.max(0, staffLimit(s) - b.staff.length)}{" "}
              个名额。可支银十两，举荐一位{military ? "武官" : "文官"}
              来署候调。文武每月共可举荐一次，若名臣与普通人选俱在，四次中约有一次能访得名臣。
            </p>
            <div className="desk-actions">
              {sign(
                military ? "请调武官" : "请调官吏",
                "确认举荐",
                b.staff.length >= staffLimit(s),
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
            title={scope(s) + " · 各业发展"}
            rows={[
              ["农业", d.farm + "（每月 +" + growth.farm / 10 + "）"],
              ["商业", d.market + "（每月 +" + growth.market / 10 + "）"],
              ["矿业", d.mine + "（每月 +" + growth.mine / 10 + "）"],
              ["在籍人口", population],
              ["预计新增", populationGain + " 人"],
              ["发展上限", developmentCap],
            ]}
          />
          {entries([
            ["垦荒", "开辟农田，农业 +2"],
            ["开市", "定期开集，商业 +2"],
            ["采矿", "勘察矿脉，矿业 +2"],
          ])}
          <p>
            每项方针每月可施行一次。每业每升一点，月入增加一两。民生、治安和农田影响迁入人口，人口增加也能增收。工司可营造农具坊、商埠、冶炼坊，加快各业发展。
          </p>
        </>
      );
    case "延师兴学":
      return (
        <>
          <View index={3} />
          <h3>延师入乡</h3>
          <p>
            文教 {d.school ?? s.county.education} / {developmentCap}，每月 +
            {growth.school / 10}。支银二十两，延师授课，文教
            +2，每月一次。文教每满十点，地方教育 +1，当前教育{" "}
            {s.county.education} / 100。建书院可加快发展。
          </p>
          <div className="desk-actions">{sign("兴学教化")}</div>
        </>
      );
    case "招募工匠":
    case "裁减工匠": {
      const hire = page === "招募工匠",
        max = hire ? maxCrafts(s) : d.crafts - allocated(d),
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
            待命每月 {retainer} 两，施工每月 {sitePay} 两，均由{seatName(s)}
            库支给。现有 {allocated(d)}{" "}
            人施工，须先停工或调减人手方可裁减。招募、裁减每月各一次。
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
            {d.crafts + (hire ? n : -n)} 人，月末支工钱{" "}
            {artisanWages(s) + (hire ? n : -n) * retainer} 两
          </p>
          <div className="desk-actions">
            {sign(page, "确认" + (hire ? "招募" : "裁减"), !max, n)}
          </div>
        </>
      );
    }
    case "安排建造": {
      const name = buildingNames[chosen],
        plan = plans[name];
      const { available } = construction(d, name, count);
      const n = Math.min(count, available);
      const {
        current,
        level: target,
        project,
        labor,
        cost,
        progress,
        months,
      } = construction(d, name, n);
      const active = project?.workers ?? 0;
      const pay = artisanWages(s) + (n - active) * (sitePay - retainer);
      const adjust = (v: number) =>
        set(Math.max(1, Math.min(Math.round(v), available)));
      const locked =
        level < orders[name][1] ||
        !n ||
        n === active ||
        cost > officeBudget(s).available;
      return (
        <div className="desk-split works-plan">
          <div>
            <View index={plan.art} />
            <h3>
              {name} · {current ? current + " 级" : "待建"}
            </h3>
            <p>
              {plan.description}
              {current > 0 &&
                "现有成效为" + buildingEffect(name, current).detail + "。"}
            </p>
            {current === 4 ? (
              <p>已建至四级。</p>
            ) : (
              <>
                <div className="work-rates">
                  <strong>
                    {target} 级 · {buildingEffect(name, target).detail}
                  </strong>
                  <span>
                    {progress} / {labor} 人月
                  </span>
                </div>
                <progress max={labor} value={progress} aria-label="工程进度" />
                <p>
                  工坊 {d.crafts} 人，空闲 {d.crafts - allocated(d)}{" "}
                  人，本项在建 {active} 人。每人每月完成一人月。
                </p>
                <div className="craft-select">
                  <label htmlFor="craft-allocation">调派人数</label>
                  <input
                    type="range"
                    min={available ? 1 : 0}
                    max={available}
                    value={n}
                    disabled={!available}
                    aria-label="调节工程人数"
                    onChange={(e) => adjust(+e.target.value)}
                  />
                  <input
                    id="craft-allocation"
                    type="number"
                    min={available ? 1 : 0}
                    max={available}
                    disabled={!available}
                    value={n}
                    onChange={(e) => adjust(+e.target.value)}
                  />
                </div>
                <p>
                  预计工期 <b>{months ? months + " 个月" : "待调派"}</b>　备料{" "}
                  {cost} 两　全坊月工钱 {pay} 两
                </p>
                <div className="desk-actions">
                  <button
                    disabled={locked}
                    onClick={() => act({ kind: name, count: n })}
                  >
                    {level < orders[name][1]
                      ? "县丞起"
                      : !n
                        ? "匠人不足"
                        : cost > officeBudget(s).available
                          ? "库银不足"
                          : project
                            ? active
                              ? "调整人手"
                              : "复工"
                            : current
                              ? "确认升级"
                              : "确认建造"}
                  </button>
                  {!!active && (
                    <button
                      onClick={() => act({ kind: "停工", building: name })}
                    >
                      停工
                    </button>
                  )}
                </div>
                {project && <small>停工保留进度，复工无需再付材料费。</small>}
              </>
            )}
          </div>
          <nav aria-label="工程图册">
            {buildingNames.map((title, i) => {
              const level = builtLevel(d, title),
                p = d.projects?.[title];
              return (
                <button
                  key={title}
                  onClick={() => {
                    select(i);
                    set(p?.workers || 2);
                  }}
                  aria-pressed={chosen === i}
                >
                  {title}
                  <small>
                    {p
                      ? p.workers
                        ? p.workers + " 人施工"
                        : "已停工"
                      : level
                        ? level + " 级"
                        : "待建"}
                  </small>
                </button>
              );
            })}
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
          {fullOfficeName(s)}　·　{scope(s)}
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
              : "各县分册记录。兴修支银 30 两，河工 +5。请在奏疏中查阅灾情并赈济。"}
          </p>
          <table>
            <thead>
              <tr>
                {[
                  "省",
                  "州",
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
              {districts(s).map(
                ({ id, name, province, stateName, data: d }) => (
                  <tr key={id}>
                    <td>{province}</td>
                    <td>{stateName}</td>
                    <td>{name}</td>
                    <td>{d.livelihood}</td>
                    <td>{d.security}</td>
                    <td>{d.waterworks}</td>
                    <td>{d.education}</td>
                    {l !== 16 && (
                      <td>
                        <button
                          disabled={d.waterworks === 100}
                          onClick={() => run({ kind: "兴修", district: id })}
                        >
                          兴修
                        </button>
                      </td>
                    )}
                  </tr>
                ),
              )}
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
