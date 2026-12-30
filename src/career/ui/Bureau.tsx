import { useState } from "react";
import {
  Landmark,
  ScrollText,
  Coins,
  Shield,
  Feather,
  Users,
  LogOut,
} from "lucide-react";
import type { CareerState } from "../types";
import units from "../../../data/units.json";
import { FOCUSES, POSITIONS } from "../catalog";
import {
  allowedJobs,
  bureau,
  command,
  districtOf,
  economy,
  issueDirective,
  orders,
  buildingNames,
  civilLevel,
  type Order,
  type Directive,
} from "../departments";
import { PersonPortrait } from "./PersonPortrait";
import { militaryAccess } from "../authority";
import { lifePublicSpending } from "../life";
import { caseFor } from "../hearings";
import { raisedCount, raisedLimit } from "../roster";
import { endDuty } from "../workday";
import { petitionFor } from "../petitions";

const seals = [
  ["奏", "上呈", ScrollText],
  ["吏", "铨选", Users],
  ["户", "钱粮", Coins],
  ["礼", "教化", Feather],
  ["兵", "军令", Shield],
  ["工", "营造", Landmark],
  ["退", "下班", LogOut],
] as const;
export function BureauScene({
  s,
  open,
  commit,
}: {
  s: CareerState;
  open: (p: string) => void;
  commit: (n: CareerState) => void;
}) {
  const { military: m, government: g } = s.expansion!,
    civil = !!s.player.positionId;
  const [tab, set] = useState(""),
    [hint, info] = useState(""),
    [explain, more] = useState(false),
    [army, focus] = useState(m.office?.authorizedArmyIds[0] ?? "");
  const d = districtOf(s),
    b = bureau(s),
    level = civilLevel(s),
    cash = g.officeLocationId === "capital" ? "national" : "county",
    { population, income } = economy(s);
  const task = s.tasks.find((t) =>
    ["pending", "review", "overdue"].includes(t.status),
  );
  const docs = g.dockets.filter(
    (t) =>
      ["pending", "overdue"].includes(t.status) &&
      t.officeId === s.player.positionId,
  );
  const act = (a: Directive) => {
    try {
      const n = issueDirective(s, a);
      info(n.history.at(-1)!.text);
      commit(n);
    } catch (e) {
      info((e as Error).message);
    }
  };
  const order = (kind: Order) => {
    const done = b.ledger.some((r) => r.month === s.month && r.action === kind),
      locked = orders[kind][1] > Math.max(0, level);
    return (
      <button
        key={kind}
        disabled={locked || done}
        onClick={() => act({ kind, army })}
      >
        {kind}
        <small>
          {done
            ? "已办"
            : locked
              ? POSITIONS[orders[kind][1]].name + "起"
              : orders[kind][0]
                ? orders[kind][0] + " 两"
                : "签发"}
        </small>
      </button>
    );
  };
  const jobs = [...allowedJobs(s, false), ...allowedJobs(s, true)];
  const expense =
    g.records
      .filter((r) => r.month === s.month && r.officeId === s.player.positionId)
      .reduce((a, x) => a + x.cost, 0) + lifePublicSpending(s);
  return (
    <>
      <div className="estate-ribbon">
        <small>清晨 · {POSITIONS[level]?.name ?? m.office?.title}</small>
        <h2>{civil ? "升堂理事" : "中军帐"}</h2>
      </div>
      <nav className="districts office-shortcuts" aria-label="案头">
        {civil && (
          <>
            <button onClick={() => open("tasks")}>
              {task
                ? petitionFor(task)
                  ? "民间请托"
                  : "核验账册"
                : "案牍核验"}
            </button>
            <button onClick={() => open("government")}>
              来文匣 · {docs.length}
            </button>
            <button
              title={caseFor(s.month).title}
              onClick={() => open("hearing")}
            >
              听讼堂
            </button>
            <button onClick={() => open("routine")}>常务代办</button>
          </>
        )}
        <button onClick={() => open("events")}>事件</button>
        {militaryAccess(s) && (
          <button onClick={() => open("military")}>
            {m.office ? "任书与军需" : "请领军职"}
          </button>
        )}
      </nav>
      {tab && (
        <article key={tab} className="bureau-paper">
          <header>
            <h2>
              {
                (
                  {
                    奏: "奏报上司",
                    吏: "属员名册",
                    户: "户籍与收支",
                    礼: "乡学与礼俗",
                    工: "工坊与营造",
                    兵: "调兵遣将",
                  } as Record<string, string>
                )[tab]
              }
            </h2>
            <small>
              {tab === "兵" || !civil
                ? "军费 " + s.treasury.military
                : (cash === "county" ? "县库 " : "国库 ") +
                  s.treasury[cash]}{" "}
              两
            </small>
            <button onClick={() => set("")}>收起</button>
          </header>
          <div className="bureau-body">
            {tab === "奏" && (
              <>
                {civil && (
                  <>
                    <p>
                      本任办结 {s.player.completedTasks} 件　上级信任{" "}
                      {s.player.trust}　功绩 {s.player.merit}
                    </p>
                    <div className="bureau-tools">
                      {order("汇报政绩")}
                      {cash === "county" && order("请拨赈银")}
                      <button onClick={() => open("government-reports")}>
                        考绩与回报
                      </button>
                    </div>
                  </>
                )}
                {m.office && (
                  <button onClick={() => open("military")}>
                    请拨军费与采购军粮
                  </button>
                )}
              </>
            )}
            {tab === "吏" && (
              <>
                <div className="bureau-tools">
                  {civil && order("请调官吏")}
                  {m.office && order("请调武官")}
                  <button onClick={() => more(!explain)}>任职说明</button>
                  {civil && (
                    <button onClick={() => open("appointments")}>
                      我的任书
                    </button>
                  )}
                </div>
                {explain && (
                  <div className="post-guide">
                    <p>
                      依实职授权，每 20
                      点对应能力增加一级，任内生效。空缺可补，一人一职。
                    </p>
                    {jobs.map((j) => (
                      <p key={j.name}>
                        {j.name}　
                        {FOCUSES.find((f) => f.id === j.ability)?.name} →{" "}
                        {j.effect} +{j.name === "粮官" ? 10 : 1}{" "}
                        {j.name === "监军" ? "（随营操练）" : "／级"}
                      </p>
                    ))}
                    {!jobs.length && (
                      <p>尚无任免权。主簿佐起可任书吏，县令可任县丞。</p>
                    )}
                  </div>
                )}
                {!b.staff.length && (
                  <p>此时无人候调。每月可请调一次，名臣也有机会应召。</p>
                )}
                {b.staff.map((r) => {
                  const p = s.people.find((x) => x.id === r.id)!;
                  return (
                    <div className="staff-row" key={r.id}>
                      <PersonPortrait person={p} />
                      <div>
                        <b>
                          {p.name} · {p.age}岁　
                          {r.job || (r.martial ? "武官候调" : "文官候调")}
                        </b>
                        <p>
                          {FOCUSES.map((f) => f.name + p.abilities[f.id]).join(
                            "　",
                          )}
                        </p>
                        <div className="bureau-tools">
                          {r.job ? (
                            <button
                              onClick={() => act({ kind: "免职", id: r.id })}
                            >
                              免职
                            </button>
                          ) : (
                            allowedJobs(s, r.martial).map((job) => (
                              <button
                                key={job.name}
                                disabled={b.staff.some(
                                  (y) => y.job === job.name,
                                )}
                                onClick={() =>
                                  act({
                                    kind: "任命",
                                    id: r.id,
                                    post: job.name,
                                  })
                                }
                              >
                                任{job.name}
                              </button>
                            ))
                          )}
                          <button
                            onClick={() => act({ kind: "清退", id: r.id })}
                          >
                            清退
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </>
            )}
            {tab === "户" && (
              <>
                <p>
                  {g.counties[g.activeCountyId].name}　人口{" "}
                  {population.toLocaleString()} 人　农业 {d.farm}　商业{" "}
                  {d.market}　矿业 {d.mine}
                </p>
                <table>
                  <caption>收支表 · 两</caption>
                  <thead>
                    <tr>
                      <th>地方月入</th>
                      <th>本月拨入</th>
                      <th>已支公款</th>
                      <th>月末预算</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{income}</td>
                      <td>{b.ledger.reduce((n, r) => n + r.grant, 0)}</td>
                      <td>{expense}</td>
                      <td>
                        {s.budget.relief +
                          s.budget.works +
                          s.budget.school +
                          s.budget.security}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <p>
                  民生 {s.county.livelihood}　治安 {s.county.security}　河工{" "}
                  {s.county.waterworks}　教育 {s.county.education}
                </p>
                <div className="bureau-tools">
                  {(["拨款赈灾", "垦荒", "开市", "采矿"] as const).map(order)}
                  <button onClick={() => open("budget")}>治理预算</button>
                  <button onClick={() => open("ledger")}>钱粮账本</button>
                </div>
              </>
            )}
            {tab === "礼" && (
              <>
                <p>
                  乡学讲席空悬，延请塾师入乡，每次可使教育增长六点。当前教育{" "}
                  {s.county.education}。
                </p>
                <div className="bureau-tools">
                  {order("兴学教化")}
                  <button onClick={() => open("budget")}>学田经费</button>
                </div>
              </>
            )}
            {tab === "工" && (
              <>
                <p>
                  匠籍 {d.crafts} 人　已建 {d.works.join("、") || "暂无"}
                </p>
                <p>
                  每项工程需两名在籍匠人，竣工后月入多八两。水渠增河工，商栈利民生，矿场兼顾治安。
                </p>
                <div className="bureau-tools">
                  {order("招募工匠")}
                  {order("裁减工匠")}
                  {buildingNames.map(order)}
                </div>
              </>
            )}
            {tab === "兵" && (
              <>
                <p>
                  后备 {m.stores.recruits} / 300 人　军粮 {m.stores.food}{" "}
                  份　军令授权 {m.office?.authorizedArmyIds.length} 营
                </p>
                <div className="bureau-tools">
                  {order("征兵")}
                  {order("裁军")}
                  <button onClick={() => open("military")}>请饷备粮</button>
                </div>
                <p>
                  依所选营兵种另立百人军团，耗粮一百。已组建 {raisedCount(m)} /{" "}
                  {raisedLimit(m.office!.level)} 营。
                </p>
                <div className="bureau-tools">
                  <select
                    aria-label="选取新军兵种范本"
                    value={army}
                    onChange={(e) => focus(e.target.value)}
                  >
                    {m.armies
                      .filter((x) => m.office?.authorizedArmyIds.includes(x.id))
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name} · {units[x.cohorts[0].troopType].name}
                        </option>
                      ))}
                  </select>
                  {order("组建军团")}
                  <button onClick={() => open("military-orders")}>
                    训练 · 补员 · 调兵出征
                  </button>
                </div>
              </>
            )}
          </div>
          <footer role="status">
            {hint || "各项政务在今晨一并办理。点「退」封印下班。"}
          </footer>
        </article>
      )}
      <nav className="bureau-seals" aria-label="衙署各司">
        {seals
          .filter(([name]) =>
            name === "兵"
              ? command(s)
              : civil || ["奏", "吏", "退"].includes(name),
          )
          .map(([name, sub, Icon]) => (
            <button
              key={name}
              aria-label={name}
              aria-pressed={name === tab}
              title={sub}
              onClick={() => {
                if (name === "退") {
                  commit(endDuty(s));
                  return;
                }
                set(name === tab ? "" : name);
                info("");
                more(false);
              }}
            >
              <Icon size={16} />
              <b>{name}</b>
              <small>{sub}</small>
            </button>
          ))}
      </nav>
    </>
  );
}
