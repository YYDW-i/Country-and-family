import { applyMilitaryOffice } from "../military";
import { seniorCivil } from "../authority";
import { petitionFor, benefits } from "../petitions";
import { useState } from "react";
import { Stamp, ScrollText, Check, Calculator } from "lucide-react";
import type { Budget, CareerState } from "../types";
import { POSITIONS, RANKS, FOCUSES } from "../catalog";
import {
  acceptAppointment,
  appeal,
  appointmentCandidates,
  declineAppointment,
  interactPerson,
  resign,
  resolveTask,
  setBudget,
} from "../engine";
import {
  advanceFullMonth as advanceMonth,
  previewFullMonth as previewMonth,
} from "../fullCareer";
import { dateLabel, signed } from "./Primitives";
import { backgrounds, portraits } from "./assets";
import { onDuty } from "../workday";

type Props = {
  state: CareerState;
  update: (fn: (state: CareerState) => CareerState, message: string) => void;
  patchUI: (patch: Partial<CareerState["ui"]>) => void;
  onMonth: (state: CareerState) => void;
};
const budgetNames: Record<keyof Budget, string> = {
  relief: "赈济",
  works: "河工修缮",
  security: "治安",
  school: "学堂",
  reserve: "预留",
};
const statusNames = {
  pending: "待办理",
  completed: "核验完成",
  reported: "已呈报",
  delegated: "已委派",
  review: "待复核",
  overdue: "逾期",
};

export function TaskWorkbench({ state: s, update, patchUI }: Props) {
  const [crossed, setCrossed] = useState<{ id: string; marks: number[] }>({
    id: "",
    marks: [],
  });
  const selected =
    s.tasks.find((t) => t.id === s.ui.draft.taskId) ??
    s.tasks.find((t) => t.status === "pending" || t.status === "review") ??
    s.tasks.at(-1);
  if (!selected) return <p>本月案牍已清，等待下月来文。</p>;
  const done = !["pending", "review", "overdue"].includes(selected.status);
  const story = petitionFor(selected);
  const { ledger } = selected;
  const all = ledger.vouchers.map((_, i) => i),
    gap = String(ledger.recorded - ledger.vouchers.reduce((n, a) => n + a, 0));
  const marks =
    crossed.id === selected.id
      ? crossed.marks
      : s.ui.draft.taskId === selected.id && s.ui.draft.answer === gap
        ? all
        : [];

  const fill = (answer: string) =>
    patchUI({ draft: { ...s.ui.draft, taskId: selected.id, answer } });
  const pin = (index: number) => {
    const checked = marks.includes(index)
      ? marks.filter((i) => i !== index)
      : [...marks, index];
    setCrossed({ id: selected.id, marks: checked });
    fill(checked.length === ledger.vouchers.length ? gap : "");
  };
  const unit =
    selected.kind === "documents"
      ? "份"
      : selected.kind === "governance"
        ? "两"
        : selected.kind === "works"
          ? "担"
          : selected.kind === "patrol"
            ? "次"
            : "石";
  const stories = {
    documents: "门房说文书全送到了，可我按名册一数，还是少了几份。",
    ledger: "运粮的船已经走了。您看这三张收条，和账上对不上啊。",
    warehouse: "库门的封条没破。会不会是领用簿里多记了一笔？",
    patrol: "账上记得勤，街坊却说有几夜没见着巡更的灯。",
    works: "石料卸了一上午，工头说够了，堤上却差了一截。",
    governance: "三笔银钱都在这儿了。可照这本账交差，月底怕是要出事。",
  };
  return (
    <div className="tally-room">
      <nav aria-label="公务列表">
        {s.tasks
          .filter(
            (t) =>
              t.month === s.month ||
              ["pending", "review", "overdue"].includes(t.status),
          )
          .map((t) => (
            <button
              key={t.id}
              aria-pressed={selected.id === t.id}
              onClick={() =>
                patchUI({
                  draft: {
                    ...s.ui.draft,
                    taskId: t.id,
                    answer: t.answer?.toString() ?? "",
                  },
                })
              }
            >
              <small>
                {t.urgent ? "急件" : "常务"} / {statusNames[t.status]}
              </small>
              <b>{t.title}</b>
              <span>截止 {dateLabel(t.dueMonth)}</span>
            </button>
          ))}
      </nav>
      {story ? (
        <article className="audience petition" key={selected.id}>
          <aside
            className="case-speaker"
            style={{ backgroundImage: "url(" + backgrounds[story[1]] + ")" }}
          >
            <img
              src={
                portraits[
                  story[2] === "渡口船娘"
                    ? "ordinary-scholar"
                    : story[1] === "office"
                      ? "ordinary-clerk"
                      : story[1] === "home"
                        ? "ordinary-elder"
                        : "ordinary-artisan"
                ]
              }
              alt=""
            />
            <div>
              <b>{story[2]}</b>
              <p>{story[3]}</p>
            </div>
          </aside>
          <div className="petition-body">
            <small>{dateLabel(selected.month)}　/　民间请托</small>
            <h2>{story[0]}</h2>
            {done ? (
              <p className="career-result">{selected.result}</p>
            ) : (
              <>
                <p>两处都在等回信。今日只能先顾一头。</p>
                {[story[4], story[5]].map(([label, key], i) => (
                  <button
                    key={label}
                    onClick={() =>
                      update(
                        (w) => resolveTask(w, selected.id, "petition", i),
                        "批文已发，下月听回音",
                      )
                    }
                  >
                    <b>{label}</b>
                    <span>
                      {benefits[key]}　{s.county[key]} →{" "}
                      {Math.min(100, s.county[key] + 3)}
                    </span>
                  </button>
                ))}
                <small>
                  {onDuty(s)
                    ? "今日已开署，不另扣行动"
                    : "本月首件耗 1 行动，余下公务共享"}{" "}
                  · 下月回访
                </small>
              </>
            )}
          </div>
        </article>
      ) : (
        <article className="audience" key={selected.id}>
          <aside
            className="case-speaker"
            style={{
              backgroundImage:
                "url(" +
                (selected.kind === "works"
                  ? backgrounds.river
                  : selected.kind === "patrol"
                    ? backgrounds.town
                    : backgrounds.office) +
                ")",
            }}
          >
            <img
              src={
                portraits[
                  selected.kind === "works"
                    ? "ordinary-artisan"
                    : "ordinary-clerk"
                ]
              }
              alt=""
            />
            <div>
              <b>{selected.kind === "works" ? "工匠" : "当值书吏"}</b>
              <p>
                {done
                  ? "这张回执我替您收好。账已经封了，留待月末查考。"
                  : stories[selected.kind]}
              </p>
            </div>
          </aside>
          <div className="case-desk">
            <header>
              <h3>{selected.title}</h3>
              <span>{statusNames[selected.status]}</span>
            </header>
            <div className="tally-total">
              <div>
                账面申报{" "}
                <strong data-testid="ledger-recorded">{ledger.recorded}</strong>{" "}
                {unit}
              </div>
              <div>
                实核{" "}
                <strong data-testid="ledger-received">{ledger.received}</strong>{" "}
                {unit}
              </div>
            </div>
            <div className="slip-head">
              原始凭证　·　点齐三张自动落数
              {!done && (
                <button
                  className="abacus"
                  onClick={() => {
                    setCrossed({
                      id: selected.id,
                      marks: all,
                    });
                    fill(gap);
                  }}
                >
                  <Calculator size={17} />
                  一键勾稽
                </button>
              )}
            </div>
            <div className="receipts">
              {ledger.vouchers.map((v, i) => (
                <button
                  className="receipt"
                  key={i}
                  disabled={done}
                  aria-pressed={marks.includes(i) || done}
                  onClick={() => pin(i)}
                >
                  <ScrollText size={20} />
                  {"甲乙丙"[i]}联 <b>{v}</b> {unit}
                  {(marks.includes(i) || done) && <Check size={20} />}
                </button>
              ))}
            </div>
            <label className="career-answer">
              核实差额
              <input
                type="text"
                inputMode="numeric"
                maxLength={9}
                aria-label="核实差额"
                value={s.ui.draft.answer}
                disabled={done}
                onChange={(e) =>
                  patchUI({
                    draft: {
                      ...s.ui.draft,
                      taskId: selected.id,
                      answer: e.target.value,
                    },
                  })
                }
              />
              <span>
                {unit}　·　{onDuty(s) ? "余件免耗行动" : "首件耗 1 点"}
              </span>
            </label>
            <div className="career-button-row">
              <button
                className="career-primary"
                disabled={done || s.ui.draft.answer === ""}
                onClick={() =>
                  update(
                    (w) =>
                      resolveTask(
                        w,
                        selected.id,
                        "verify",
                        Number(s.ui.draft.answer),
                      ),
                    "核验记录已提交",
                  )
                }
              >
                <Stamp size={18} />
                提交核验
              </button>
              <button
                disabled={done}
                onClick={() =>
                  update(
                    (w) => resolveTask(w, selected.id, "report"),
                    "已如实呈报上级",
                  )
                }
              >
                呈报上级
              </button>
              <button
                disabled={done}
                onClick={() =>
                  update(
                    (w) => resolveTask(w, selected.id, "delegate"),
                    "公务已委派，请于月末查看结果",
                  )
                }
              >
                委派属员
              </button>
            </div>
            {selected.result && (
              <p className="career-result">{selected.result}</p>
            )}
            {!done && (
              <details>
                <summary>呈报与委派有何区别</summary>
                呈报由上级处置。委派占用官署人力，仍需承担责任。核错会退回复查。
              </details>
            )}
          </div>
        </article>
      )}
    </div>
  );
}

export function BudgetWorkbench({ state: s, update, patchUI }: Props) {
  const position = POSITIONS.find((p) => p.id === s.player.positionId),
    draft = s.ui.draft.budget;
  const total = Object.values(draft).reduce((a, b) => a + b, 0),
    limit = position?.budgetLimit ?? 0;
  const central = s.expansion?.government.officeLocationId === "capital";
  const accountName = central ? "国库" : "县库",
    balance = central ? s.treasury.national : s.treasury.county;
  return (
    <>
      <div className="career-page-intro">
        <h3>公款收支，皆须留痕</h3>
        <p>
          家财与{accountName}
          分别记账。预留款保留在公库，其余项目于月结实际拨付。
        </p>
      </div>
      {position && (
        <p className="career-hint">
          本任书职责：{position.responsibilities.join("；")}
          。本任书限定可办项目及月度额度，已办公务和事件支出共同占用额度。
        </p>
      )}
      <div className="career-balance-banner">
        <span>
          {accountName}结余 <b>{balance} 两</b>
        </span>
        <span>
          任书授权 <b>{limit} 两 / 月</b>
        </span>
        <span>
          本次方案{" "}
          <b className={total > limit ? "career-danger" : ""}>{total} 两</b>
        </span>
      </div>
      {!limit && (
        <p className="career-notice">
          当前职位无预算签批权限，可核对账册或呈报上级；任命后按职务开放。
        </p>
      )}
      <div className="career-budget-sliders">
        {(Object.keys(budgetNames) as (keyof Budget)[]).map((key) => (
          <label key={key}>
            <span>{budgetNames[key]}</span>
            <input
              type="range"
              min="0"
              max={Math.max(320, limit)}
              step="10"
              value={draft[key]}
              disabled={!limit || !position?.budgetAreas.includes(key)}
              onChange={(e) =>
                patchUI({
                  draft: {
                    ...s.ui.draft,
                    budget: { ...draft, [key]: Number(e.target.value) },
                  },
                })
              }
            />
            <output>
              {draft[key]} 两
              {limit && !position?.budgetAreas.includes(key) ? " · 未授权" : ""}
            </output>
          </label>
        ))}
      </div>
      <div className="career-button-row">
        <button
          className="career-primary"
          aria-label="登记本月预算"
          disabled={!limit || total > limit || total > balance}
          onClick={() =>
            update((w) => setBudget(w, draft), "预算已登记，将在月末拨付")
          }
        >
          登记本月预算{onDuty(s) ? "" : " · 1 点"}
        </button>
        <button
          onClick={() =>
            patchUI({ draft: { ...s.ui.draft, budget: { ...s.budget } } })
          }
        >
          恢复已登记方案
        </button>
      </div>
      <p className="career-hint">
        现行方案：
        {Object.entries(s.budget)
          .map(([k, v]) => `${budgetNames[k as keyof Budget]} ${v}两`)
          .join(" · ")}
      </p>
    </>
  );
}

export function MonthWorkbench({ state: s, onMonth }: Props) {
  const p = previewMonth(s);
  return (
    <>
      <div className="career-page-intro">
        <h3>{dateLabel(s.month)} · 月末结算预览</h3>
        <p>
          确认后统一发放俸禄、支付开支并生成下月来文。预览本身不改变任何账目。
        </p>
      </div>
      <table className="career-table">
        <thead>
          <tr>
            <th>账本</th>
            <th>项目</th>
            <th>本月变动</th>
            <th>结算后余额</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td rowSpan={3}>个人家财</td>
            <td>俸禄</td>
            <td>+{p.salary} 两</td>
            <td rowSpan={3}>{p.householdAfter} 两</td>
          </tr>
          <tr>
            <td>亲属与教养开支</td>
            <td>−{p.familyCost} 两</td>
          </tr>
          <tr>
            <td>生活支出</td>
            <td>−{p.householdCost} 两</td>
          </tr>
          {s.player.positionId && (
            <>
              <tr>
                <td rowSpan={3}>
                  {s.expansion?.government.counties[
                    s.expansion.government.activeCountyId
                  ].name ?? "临川县"}
                  库
                </td>
                <td>税粮折银入账</td>
                <td>+{p.countyIncome} 两</td>
                <td rowSpan={3}>{p.countyAfter} 两</td>
              </tr>
              <tr>
                <td>项目拨款</td>
                <td>−{p.countyExpense} 两</td>
              </tr>
              <tr>
                <td>委派费用</td>
                <td>−{p.delegationCost} 两</td>
              </tr>
              <tr>
                <td>国库</td>
                <td>中枢项目拨款</td>
                <td>−{p.nationalExpense ?? 0} 两</td>
                <td>{p.next.treasury.national} 两</td>
              </tr>
            </>
          )}
        </tbody>
      </table>
      <p className="career-hint">
        未使用行动点不结转。
        {s.player.positionId ? "紧急公务逾期将记录提醒与复查。" : ""}
        重复确认不会再次发放俸禄。
      </p>
      {p.warnings.map((w, i) => (
        <p className="career-notice" key={i}>
          {w}
        </p>
      ))}
      <div className="career-button-row">
        <button
          className="career-primary"
          onClick={() => onMonth(advanceMonth(s, s.month))}
        >
          确认并进入下月
        </button>
      </div>
    </>
  );
}

export function AppointmentWorkbench({ state: s, update }: Props) {
  const current = POSITIONS.find((p) => p.id === s.player.positionId),
    rank = RANKS.find((r) => r.id === s.player.rankId),
    candidates = appointmentCandidates(s),
    next =
      !current && s.expansion?.military.office
        ? null
        : POSITIONS[(current ? POSITIONS.indexOf(current) : -1) + 1];
  return (
    <>
      <div className="career-page-intro">
        <h3>品秩是资格，职务有实权</h3>
        <p>
          当前品秩：{rank?.name} / 实际职务：
          {current?.name ??
            s.expansion?.military.office?.title ??
            "在野待起用"}{" "}
          / 任职{" "}
          {!current && s.expansion?.military.office
            ? s.month - s.expansion.military.office.appointedMonth
            : s.player.tenure}{" "}
          月
        </p>
      </div>
      <div className="career-qualification">
        <span>
          合格公务 <b>{s.player.completedTasks} 件</b>
        </span>
        <span>
          任命者信任 <b>{s.player.trust}</b>
        </span>
        <span>
          处分记录 <b>{s.player.discipline}</b>
        </span>
      </div>
      {candidates.length ? (
        candidates.map((offer) => {
          const p = POSITIONS.find((x) => x.id === offer.positionId)!;
          return (
            <article className="career-offer" key={offer.id}>
              <small>
                季度任用窗口 / 有效至 {dateLabel(offer.expiresMonth)}
              </small>
              <h3>
                {p.name}{" "}
                <span>{RANKS.find((r) => r.id === offer.rankId)?.name}</span>
              </h3>
              <p>
                {p.location} · 授权 {p.budgetLimit} 两 ·{" "}
                {p.responsibilities.join("、")}
              </p>
              <div className="career-button-row">
                <button
                  className="career-primary"
                  onClick={() =>
                    update(
                      (w) => acceptAppointment(w, offer.id),
                      "任书已生效，职责与预算按新职位开放",
                    )
                  }
                >
                  接受任命
                </button>
                <button
                  onClick={() =>
                    update(
                      (w) => declineAppointment(w, offer.id),
                      "已婉拒本次任命",
                    )
                  }
                >
                  婉拒任命
                </button>
              </div>
            </article>
          );
        })
      ) : (
        <p className="career-notice">
          本季暂无适合的空缺。任职与公务履历会持续积累，季度刷新任用机会。
        </p>
      )}
      {next && (
        <div className="career-requirements">
          <h4>下一阶候选条件 · {next.name}</h4>
          <p>
            任期 ≥{next.minTenure} 月 · 关键能力 ≥{next.minAbility} · 合格公务 ≥
            {next.minCompleted} 件 · 信任 ≥{next.minTrust}
          </p>
          <p>还须有真实空缺、无重大处分。达到门槛不等于自动升任。</p>
        </div>
      )}
      <details>
        <summary>十八级品秩总览</summary>
        <ol className="career-rank-list">
          {RANKS.map((r, i) => (
            <li
              key={r.id}
              className={r.id === s.player.rankId ? "current" : ""}
            >
              <b>{r.name}</b>
              <span>{r.description}</span>
              <small>已开放</small>
            </li>
          ))}
        </ol>
      </details>
      {current && !seniorCivil(s) && (
        <details>
          <summary>另择仕途 · 转任军职</summary>
          <p>
            转任将交回文职、预算及所有待办，消耗 1
            行动。正三品起可申请兼任。军需须信任
            30、处分少于三次。领军另需从八品、满六个月、统率达{" "}
            {40 + Math.floor((rank?.level ?? 0) / 2)}。
          </p>
          <div className="career-button-row">
            {(["supply", "command"] as const).map((role) => (
              <button
                key={role}
                onClick={() => {
                  if (
                    window.confirm(
                      "确认交还文职并转入军营？本月未办政务将交接。",
                    )
                  )
                    update(
                      (w) => ({
                        ...applyMilitaryOffice(w, role),
                        ui: { ...w.ui, panel: "" },
                      }),
                      "已转入军营",
                    );
                }}
              >
                交接后转任{role === "supply" ? "军需" : "领军"}
              </button>
            ))}
          </div>
        </details>
      )}
      <div className="career-button-row career-muted-actions">
        <button
          disabled={!s.player.positionId || !!s.expansion?.military.office}
          onClick={() => {
            if (
              window.confirm(
                "辞官将解除当前职位和预算权限，保留品秩与履历。确认辞官？",
              )
            )
              update(resign, "已卸任，等待合适起用机会");
          }}
        >
          辞官
        </button>
        <button
          disabled={!s.player.discipline}
          onClick={() => update(appeal, "申诉已提交，处置结果已入履历")}
        >
          依据记录申诉
        </button>
      </div>
    </>
  );
}

export function PersonWorkbench({ state: s, update }: Props) {
  const person =
    s.people.find((p) => p.id === s.ui.selectedPersonId) ??
    s.people.find((p) => p.id === "xiao-he")!;
  const position = POSITIONS.find((p) => p.id === person.positionId);
  const title =
    position?.name ??
    { "xiao-he": "县署度支顾问", "zhuge-liang": "地方政务顾问" }[person.id] ??
    "地方同僚";
  return (
    <div className="career-person-detail">
      {portraits[person.id] && (
        <img src={portraits[person.id]} alt={`${person.name}独立半身立绘`} />
      )}
      <article>
        <small>
          {person.historical ? "跨时代架空同世 · 历史原型" : "大晟人物"}
        </small>
        <h3>{person.name}</h3>
        <p>
          {title} / {person.age} 岁 / {person.personality}
        </p>
        <p className="career-prototype">{person.prototype}</p>
        <blockquote className="career-meeting-line">
          {person.id === "xiao-he"
            ? "“为官先要明白账。数字背后是百姓一年的辛劳，不可因小差而轻忽。”"
            : person.id === "zhuge-liang"
              ? "“政务有轻重缓急。先问百姓所需，再量官署所能，方可定下方略。”"
              : "“公务可一同商议，处置之事，终须依文书与任书行事。”"}
        </blockquote>
        <div className="career-abilities">
          {FOCUSES.map((f) => (
            <div key={f.id}>
              <span>{f.name}</span>
              <meter min="0" max="100" value={person.abilities[f.id]} />
              <b>{person.abilities[f.id]}</b>
            </div>
          ))}
        </div>
        <h4>特长 · 适用职责</h4>
        <p>{person.specialty}</p>
        <p>
          信任 {person.trust} · 好感 {person.affection} · 立场：{person.stance}
        </p>
        <div className="career-button-row">
          <button
            className="career-primary"
            onClick={() =>
              update(
                (w) => interactPerson(w, person.id, "learn"),
                "请教已记入履历，能力有所长进",
              )
            }
          >
            请教 · 1行动
          </button>
          <button
            onClick={() =>
              update(
                (w) => interactPerson(w, person.id, "work"),
                "共事完成，关系与履历已更新",
              )
            }
          >
            共事 · 1行动
          </button>
        </div>
        <p className="career-hint">
          公职同僚并非私属。正式聘任须满足任书、关系、任期和酬金条件，可在人物会面与任用中办理。
        </p>
      </article>
    </div>
  );
}

export function RecordWorkbench({ state: s }: Props) {
  const current = POSITIONS.find((p) => p.id === s.player.positionId);
  return (
    <>
      <div className="career-page-intro">
        <h3>{s.player.name} · 生涯第一卷</h3>
        <p>
          年 {s.player.age} ·{" "}
          {RANKS.find((r) => r.id === s.player.rankId)?.name} ·{" "}
          {current?.name ?? s.expansion?.military.office?.title ?? "在野"} /
          政绩 {s.player.merit} / 军功 {s.player.militaryMerit}
        </p>
      </div>
      <div className="career-qualification">
        <span>
          家财 <b>{s.treasury.household} 两</b>
        </span>
        <span>
          健康 <b>{s.player.health}</b>
        </span>
        <span>
          压力 <b>{s.player.stress}</b>
        </span>
      </div>
      <div className="career-abilities career-player-abilities">
        {FOCUSES.map((f) => (
          <div key={f.id}>
            <span>{f.name}</span>
            <meter min="0" max="100" value={s.player.abilities[f.id]} />
            <b>{s.player.abilities[f.id]}</b>
          </div>
        ))}
      </div>
      <h4>任书职责</h4>
      <p>
        {current?.responsibilities.join("；") ??
          (s.expansion?.military.office
            ? "军需与整备按军职授权办理。"
            : "暂无正式职位，可在任用窗口申请起用。")}
      </p>
      <h4>纪年履历</h4>
      <ol className="career-timeline">
        {[...s.history]
          .reverse()
          .slice(0, 80)
          .map((h) => (
            <li key={h.id}>
              <small>{dateLabel(h.month)}</small>
              <p>{h.text}</p>
            </li>
          ))}
      </ol>
    </>
  );
}

export function LedgerWorkbench({ state: s }: Props) {
  return (
    <>
      <div className="career-balance-banner">
        <span>
          家财 <b>{s.treasury.household} 两</b>
        </span>
        {s.player.positionId && (
          <>
            <span>
              县库 <b>{s.treasury.county} 两</b>
            </span>
            <span>
              国库 <b>{s.treasury.national} 两</b>
            </span>
          </>
        )}
        {s.expansion?.military.office && (
          <span>
            军费 <b>{s.treasury.military} 两</b>
          </span>
        )}
      </div>
      <p>四类账本分别核算；任职不会将县库、国库或军费转为私产。</p>
      <table className="career-table">
        <thead>
          <tr>
            <th>月份</th>
            <th>俸禄</th>
            <th>生活</th>
            {s.player.positionId && (
              <>
                <th>县收入</th>
                <th>项目拨款</th>
                <th>中枢拨款</th>
                <th>委派</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {s.monthlyLedger.map((l) => (
            <tr key={l.month}>
              <td>{dateLabel(l.month)}</td>
              <td>{signed(l.salary)}</td>
              <td>−{l.householdCost}</td>
              {s.player.positionId && (
                <>
                  <td>{signed(l.countyIncome)}</td>
                  <td>−{l.countyExpense}</td>
                  <td>−{l.nationalExpense ?? 0}</td>
                  <td>−{l.delegationCost}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!s.monthlyLedger.length && (
        <p className="career-notice">
          尚无结算记录。月末确认后会生成第一份真实账本。
        </p>
      )}
    </>
  );
}
