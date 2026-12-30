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
import { previewRoutine } from "../routine";
import { endDuty } from "../workday";
import { raisedCount, raisedLimit } from "../roster";
import { PersonPortrait } from "./PersonPortrait";
import { portraits } from "./assets";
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
  const { posted, budget, limit } = officeBudget(s);
  const grant = bureau(s)
    .ledger.filter((r) => r.month === s.month && r.office === p.id)
    .reduce((a, r) => a + r.grant, 0);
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
          ["月末预算", budget],
          ["任书剩余额度", limit],
        ]}
      />
      <Facts
        title="风土民生"
        rows={[
          ["民生", s.county.livelihood],
          ["治安", s.county.security],
          ["河工", s.county.waterworks],
          ["教育", s.county.education],
          ["县库", s.treasury.county + " 两"],
          ["已建", d.works.join("、") || "尚无"],
        ]}
      />
    </>
  );
}
function Memorials({ s, patch, visit }: Props) {
  const g = s.expansion!.government;
  const [idx, select] = useState(0);
  const records = [
    ...g.dockets
      .filter(
        (d) =>
          d.officeId === s.player.positionId &&
          d.status !== "handed-over" &&
          (d.month === s.month || d.status !== "completed"),
      )
      .map((d) => ({
        id: d.id,
        title: d.title,
        author: d.speaker,
        body: d.result || d.dialogue,
        panel: "government",
        done: d.status === "completed",
      })),
    ...s.tasks
      .filter(
        (t) =>
          t.month === s.month ||
          ["pending", "review", "overdue"].includes(t.status),
      )
      .map((t) => ({
        id: t.id,
        title: t.title,
        author: petitionFor(t)?.[2] ?? "承发房书吏",
        body:
          petitionFor(t)?.[3] ??
          "本月收讫凭单 " +
            t.ledger.vouchers.length +
            " 张，原册登记 " +
            t.ledger.recorded +
            "。请核对底册，或交书吏依例呈报。",
        panel: "tasks",
        done: !["pending", "review", "overdue"].includes(t.status),
      })),
    ...g.followups
      .filter((f) => !f.settled)
      .map((f) => ({
        id: f.id,
        title: g.counties[f.countyId].name + " · 复查",
        author: "承办属员",
        body: f.text + "。第 " + f.dueMonth + " 月回报。",
        panel: "",
        done: true,
      })),
    ...bureau(s)
      .ledger.filter((x) => x.month === s.month)
      .map((x) => ({
        id: x.action,
        title: x.action,
        author: "户房回执",
        body: "已奉令办妥。实支 " + x.cost + " 两，拨入 " + x.grant + " 两。",
        panel: "",
        done: true,
      })),
  ].sort((a, b) => Number(a.done) - Number(b.done));
  const r = records[idx];
  if (!r) return <p>各房暂无新报。</p>;
  return (
    <div className="desk-split">
      <div className="memorial-text">
        <ScrollText size={40} />
        <h3>{r.title}</h3>
        <small>{r.author}　呈</small>
        <p>{r.body}</p>
        <div className="desk-actions">
          {r.panel && (
            <button
              onClick={() => {
                visit("");
                patch({
                  panel: r.panel,
                  draft: {
                    ...s.ui.draft,
                    taskId: r.id,
                    answer: r.id === s.ui.draft.taskId ? s.ui.draft.answer : "",
                  },
                });
              }}
            >
              {r.done ? "查阅回执" : "亲阅原卷"}
            </button>
          )}
          <button onClick={() => visit("幕僚代办")}>查看拟办</button>
        </div>
      </div>
      <nav aria-label="各房呈报">
        {records.map((x, i) => (
          <button
            key={x.id}
            data-panel={x.panel}
            aria-pressed={idx === i}
            onClick={() => select(i)}
          >
            <small>{x.done ? "呈阅" : "待批"}</small>
            {x.title}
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
    case "封印交接": {
      const draft = previewRoutine(s, 0);
      return (
        <>
          <h3>退堂前核对</h3>
          <p>
            拟代办 {draft.receipts.length} 件，公款需支 {draft.cost} 两。
          </p>
          {draft.stop && (
            <p>{draft.stop}。未签批的卷宗可能逾期，可合卷后查阅奏疏。</p>
          )}
          <div className="desk-actions">
            <button onClick={() => visit("奏疏")}>核阅奏疏</button>
            <button onClick={() => commit(endDuty(s))}>不代办，退堂</button>
            {!!draft.receipts.length && (
              <button onClick={() => commit(endDuty(draft.next))}>
                照办退堂
              </button>
            )}
          </div>
        </>
      );
    }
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
                    "请国库拨银 " +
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
    case "三县仓册":
      return (
        <>
          <h3>三县钱粮实录</h3>
          <table>
            <thead>
              <tr>
                {[
                  "辖地",
                  "库存银 · 两",
                  "仓粮 · 石",
                  "民生",
                  "治安",
                  "河工",
                  "教育",
                ].map((v) => (
                  <th key={v}>{v}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.entries(g.counties).map(([id, c]) => {
                const local = id === g.activeCountyId,
                  v = local ? s.county : c.indicators;
                return (
                  <tr key={id}>
                    <td>
                      {c.name}
                      {local && " · 本县"}
                    </td>
                    <td>{local ? s.treasury.county : c.treasury}</td>
                    <td>{c.grain}</td>
                    <td>{v.livelihood}</td>
                    <td>{v.security}</td>
                    <td>{v.waterworks}</td>
                    <td>{v.education}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p>各县的银粮独立入账。跨县调粮须持相应任书，从奏疏查阅调拨文书。</p>
        </>
      );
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
              ["县库", s.treasury.county + " 两"],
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
