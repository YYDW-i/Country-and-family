import { HistoricalName } from "./HistoricalName";
import { SortableTable } from "../../ui/SortableTable";
import { Chronicle, useYear } from "./Years";
import { stamina, silver } from "../vitality";
import { nextGrade, gradeGoal, salaryFor } from "../grades";
import { fullOfficeName, fullOfficeNameAt } from "../mandate";
import { officeFunds, seatName, scope } from "../mandate";
import { nextCivil, civilPath } from "../catalog";
import {
  appointmentVacancy,
  promotionReports,
  transferGovernmentOffice,
  GOVERNMENT_LOCATIONS,
} from "../government";
import { officeBudget } from "../departments";
import { worldMonth } from "../journey";
import { applyMilitaryOffice } from "../military";
import { seniorCivil } from "../authority";
import { petitionFor, benefits } from "../petitions";
import { useState } from "react";
import { Stamp, ScrollText, Check, Calculator } from "lucide-react";
import type { CareerState } from "../types";
import { POSITIONS, RANKS, FOCUSES } from "../catalog";
import {
  acceptAppointment,
  appeal,
  appointmentCandidates,
  declineAppointment,
  interactPerson,
  resign,
  resolveTask,
} from "../engine";

import { dateLabel, signed } from "./Primitives";
import { backgrounds, portraits } from "./assets";

type Props = {
  state: CareerState;
  update: (fn: (state: CareerState) => CareerState, message: string) => void;
  patchUI: (patch: Partial<CareerState["ui"]>) => void;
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
          .filter((t) => t.id === selected.id)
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
              <span>截止 {dateLabel(worldMonth(s, t.dueMonth))}</span>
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
            <small>
              {dateLabel(worldMonth(s, selected.month))}　/　民间请托
            </small>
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
                <small>清晨同堂办理 · 下月回访</small>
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
              <span>{unit}　·　清晨同办</span>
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
            </div>
            {selected.result && (
              <p className="career-result">{selected.result}</p>
            )}
          </div>
        </article>
      )}
    </div>
  );
}

export function AppointmentWorkbench({ state: s, update }: Props) {
  const current = POSITIONS.find((p) => p.id === s.player.positionId),
    rank = RANKS.find((r) => r.id === s.player.rankId),
    candidates = appointmentCandidates(s),
    next = !current && s.expansion?.military.office ? null : nextGrade(s);
  return (
    <>
      <div className="career-page-intro">
        <h3>任书与升迁</h3>
        <p>
          当前品秩：{rank?.name} / 实际职务：
          {fullOfficeName(s)} / 任职{" "}
          {!current && s.expansion?.military.office
            ? s.month - s.expansion.military.office.appointedMonth
            : s.player.tenure}{" "}
          月
          {current && s.expansion
            ? "　·　月俸 " + salaryFor(s) + " 两　·　" + scope(s)
            : ""}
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
          const location = s.expansion
            ? appointmentVacancy(s, p.id)?.locationId
            : undefined;
          return (
            <article className="career-offer" key={offer.id}>
              <small>
                季度任用窗口 / 有效至{" "}
                {dateLabel(worldMonth(s, offer.expiresMonth))}
              </small>
              <h3>
                {p.name}{" "}
                <span>{RANKS.find((r) => r.id === offer.rankId)?.name}</span>
              </h3>
              <p>
                {GOVERNMENT_LOCATIONS.find((l) => l.id === location)?.name ??
                  p.location}{" "}
                · 月俸 {p.salary} 两 · {p.responsibilities.join("、")}
              </p>
              <div className="career-button-row">
                <button
                  className="career-primary"
                  onClick={() =>
                    update(
                      (w) => acceptAppointment(w, offer.id),
                      "任书已生效，按新职位履职领俸",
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
          {current && POSITIONS.indexOf(current) >= 5
            ? next
              ? "任内考课按月更新，达到下列条件后颁发委任书。"
              : "位列百官之首，请按期入朝奏事。"
            : "本季暂无适合的空缺。履职积累政绩，季度刷新任用机会。"}
        </p>
      )}
      {next && current && (
        <div className="career-requirements">
          <h4>
            下一阶候选条件 · {gradeGoal(s)}
            　月俸 {next.salary} 两
          </h4>
          <div className="rank-steps">
            {(
              [
                ["任期", s.player.tenure, next.minTenure, "月"],
                [
                  "政务能力",
                  s.player.abilities.administration,
                  next.minAbility,
                  "",
                ],
                ["合格公务", s.player.completedTasks, next.minCompleted, "件"],
                ["上级信任", s.player.trust, next.minTrust, ""],
              ] as const
            ).map(([k, v, n, u]) => (
              <div key={k}>
                <span>{k}</span>
                <strong>
                  {v} / {n} {u}
                </strong>
                <progress value={Math.min(v, n)} max={n} />
                <small>{v >= n ? "已达成" : "尚差 " + (n - v) + u}</small>
              </div>
            ))}
          </div>
          <p>
            关键能力为政务，可通过核验案卷、接见来人或请教同僚提高。处分{" "}
            {s.player.discipline} 次，须少于 3 次。
          </p>
          {s.expansion && POSITIONS.indexOf(next) >= 6 && (
            <p>
              {promotionReports(s, POSITIONS.indexOf(next))
                .map((x) => x.label + " " + Math.min(x.count, 1) + " / 1")
                .join("　·　")}
              　·　在任所满足条件，月结自动升迁。
            </p>
          )}
        </div>
      )}
      {current && s.expansion && POSITIONS.indexOf(current) < 15 && (
        <details>
          <summary>同职平调 · {current.name}</summary>
          <p>
            任满六个月，处分少于三次，未安排出行时可申请。预付路资，下月启程时宣读任书。自宅留在原地，搬家请在地图中办理。
            {s.expansion.government.affairs?.transfer && (
              <strong>申请已递，候下月宣调。</strong>
            )}
          </p>
          <div className="career-button-row">
            {s.expansion.government.vacancies
              .filter(
                (v) =>
                  !v.filled &&
                  v.positionId === current.id &&
                  v.month <= s.month &&
                  v.expiresMonth >= s.month &&
                  v.locationId !== s.expansion!.government.officeLocationId &&
                  v.locationId !== "capital" &&
                  fullOfficeNameAt(s, v.locationId) !== fullOfficeName(s) &&
                  (current.id !== "commissioner" ||
                    v.locationId !== "linjiang"),
              )
              .map((v) => (
                <button
                  key={v.id}
                  disabled={
                    s.player.tenure < 6 ||
                    s.player.discipline >= 3 ||
                    !s.ap ||
                    !!s.voyage?.to ||
                    !!s.expansion?.government.affairs?.transfer
                  }
                  onClick={() =>
                    update(
                      (w) => transferGovernmentOffice(w, v.id),
                      "平调申请已递，静候下月宣调",
                    )
                  }
                >
                  申请平调 · {fullOfficeNameAt(s, v.locationId)}
                </button>
              ))}
          </div>
        </details>
      )}
      <details>
        <summary>文职升迁一览</summary>
        <ol className="career-rank-list">
          {civilPath
            .filter((i) => i >= 5 || !current || POSITIONS.indexOf(current) < 5)
            .map((i) => (
              <li key={i} className={POSITIONS[i] === current ? "current" : ""}>
                <b>{RANKS[i].name}</b>
                <span>
                  {POSITIONS[i].name}　
                  {POSITIONS[i].responsibilities.join("、")}
                </span>
                <small>月俸 {POSITIONS[i].salary} 两</small>
              </li>
            ))}
        </ol>
      </details>
      {current && !seniorCivil(s) && (
        <details>
          <summary>另择仕途 · 转任军职</summary>
          <p>
            转任将交回文职及未结来文，消耗 1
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
                "辞官将解除当前职位和职权，保留品秩与履历。确认辞官？",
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
        <img
          src={portraits[person.id]}
          alt={`$<HistoricalName name={person.name}/>独立半身立绘`}
        />
      )}
      <article>
        <small>
          {person.historical ? "跨时代架空同世 · 历史原型" : "大晟人物"}
        </small>
        <h3>
          <HistoricalName name={person.name} />
        </h3>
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
            请教 · 一时段
          </button>
          <button
            onClick={() =>
              update(
                (w) => interactPerson(w, person.id, "work"),
                "共事完成，关系与履历已更新",
              )
            }
          >
            共事 · 一时段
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
          {fullOfficeName(s)} / 政绩 {s.player.merit} / 军功{" "}
          {s.player.militaryMerit}
        </p>
      </div>
      <div className="career-qualification">
        <span>
          家财 <b>{silver(s.treasury.household)} 两</b>
        </span>
        <span>
          健康 <b>{s.player.health}</b>
        </span>
        <span>
          体力 <b>{stamina(s)}</b>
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
      <Chronicle s={s} />
    </>
  );
}

export function LedgerWorkbench({ state: s }: Props) {
  const appointed = !!(s.player.positionId || s.expansion?.military.office);
  const { tabs, entries } = useYear(s, s.monthlyLedger);
  return (
    <>
      <div className="career-balance-banner">
        <span>
          家财 <b>{silver(s.treasury.household)} 两</b>
        </span>

        {appointed && (
          <span>
            {s.expansion ? seatName(s) : "县"}库{" "}
            <b>{silver(s.expansion ? officeFunds(s) : s.treasury.county)} 两</b>
          </span>
        )}
      </div>
      {appointed && s.expansion && (
        <p>
          本月实付公款 {officeBudget(s).posted}{" "}
          两。签批即扣，月底另结俸禄、军费和工钱。
        </p>
      )}
      {tabs}
      <SortableTable className="career-table">
        <thead>
          <tr>
            <th>月份</th>
            <th>俸禄</th>
            <th>生活</th>
            {appointed && (
              <>
                <th>任所收入</th>
                <th>额外入库</th>
                <th>公款实支</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {entries.map((l) => (
            <tr key={l.month}>
              <td data-sort-value={l.month}>
                {dateLabel(worldMonth(s, l.month))}
              </td>
              <td>{signed(l.salary)}</td>
              <td>−{l.householdCost}</td>
              {appointed && (
                <>
                  <td>{signed(l.countyIncome)}</td>
                  <td>+{silver(l.publicReceived ?? 0)}</td>
                  <td>
                    −
                    {silver(
                      l.countyExpense +
                        (l.nationalExpense ?? 0) +
                        (l.publicPaid ?? 0),
                    )}
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </SortableTable>
      {!s.monthlyLedger.length && (
        <p className="career-notice">
          尚无结算记录。深夜过后会生成第一份真实账本。
        </p>
      )}
    </>
  );
}
