import type { CSSProperties } from "react";
import { POSITIONS, RANKS } from "../catalog";
import {
  GOVERNMENT_GROUPS,
  GOVERNMENT_LOCATIONS,
  governmentGroup,
  governmentLevel,
  governmentState,
  officerTaskRecords,
  saveDocketDraft,
  submitDocket,
  transferGovernmentOffice,
  travelGovernment,
} from "../government";
import type {
  CountyId,
  DocketPayload,
  GovernmentDocket,
  GovernmentWorkbenchProps,
} from "../governmentTypes";
import { dateLabel } from "./Primitives";
import { onDuty } from "../workday";
import { caseFor, hearingFor } from "../hearings";

const paper: CSSProperties = {
  background: "#f2ead7",
  color: "#293b34",
  padding: "18px 22px",
  border: "1px solid #b7aa8b",
  boxShadow: "inset 0 0 40px #d6c8a340",
};
const line: CSSProperties = {
  borderBottom: "1px solid #b9ad91",
  padding: "9px 7px",
  textAlign: "left",
  verticalAlign: "top",
};
const row: CSSProperties = {
  display: "flex",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 10,
  margin: "10px 0",
};
const statusText = {
  pending: "待办",
  completed: "结案",
  overdue: "逾期待复查",
  "handed-over": "已移交",
};
const countyIds: CountyId[] = ["linchuan", "yongan", "linjiang"];
const decisionLabels = {
  rehear: "听证复审／上呈复审",
  survey: "补勘田界／上呈补勘",
  convict: "据此定罪",
  approve: "合议批准",
  reconsider: "退回责任部门复议",
};

function OrderedDocuments({
  docket,
  order,
  onChange,
}: {
  docket: GovernmentDocket;
  order: string[];
  onChange: (v: string[]) => void;
}) {
  const docs =
    docket.kind === "council"
      ? docket.materials.filter((m) => m.id !== "reconsider")
      : docket.materials;
  const current = order.length === docs.length ? order : docs.map((m) => m.id);
  const move = (index: number, direction: number) => {
    const v = [...current];
    const target = index + direction;
    [v[index], v[target]] = [v[target], v[index]];
    onChange(v);
  };
  return (
    <table className="career-table" style={{ width: "100%" }}>
      <caption className="doc-caption">办理顺序</caption>
      <thead>
        <tr>
          <th style={line}>顺序</th>
          <th style={line}>来文</th>
          <th style={line}>调整</th>
        </tr>
      </thead>
      <tbody>
        {current.map((id, index) => (
          <tr key={id}>
            <td style={line}>{index + 1}</td>
            <td style={line}>
              <b>{docs.find((m) => m.id === id)?.label}</b>
              {docket.kind === "priority" && (
                <small className="doc-time">
                  {docs.find((m) => m.id === id)?.text}
                </small>
              )}
            </td>
            <td style={line}>
              <button
                type="button"
                disabled={index === 0}
                aria-label={`${docs.find((m) => m.id === id)?.label}提前`}
                onClick={() => move(index, -1)}
              >
                上移
              </button>{" "}
              <button
                type="button"
                disabled={index === current.length - 1}
                aria-label={`${docs.find((m) => m.id === id)?.label}延后`}
                onClick={() => move(index, 1)}
              >
                下移
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function DocketForm({
  docket: d,
  state: s,
  change,
}: {
  docket: GovernmentDocket;
  state: GovernmentWorkbenchProps["state"];
  change: (p: DocketPayload) => void;
}) {
  const draft = d.draft,
    g = governmentState(s),
    level = governmentLevel(s);
  const choose = (id: string) => {
    const selected = draft.selected ?? [];
    change({
      selected: selected.includes(id)
        ? selected.filter((v) => v !== id)
        : [...selected, id],
    });
  };
  const responsibility = (
    <label>
      责任官员{" "}
      <select
        value={draft.personId ?? ""}
        onChange={(e) => change({ personId: e.target.value, selected: [] })}
      >
        <option value="">请选择</option>
        {s.people
          .filter((p) => !p.historical && p.positionId)
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.specialty}
            </option>
          ))}
      </select>
    </label>
  );
  const review = (
    <label>
      复查月份{" "}
      <input
        aria-label="复查月份"
        type="number"
        min={s.month + 1}
        max={s.month + 3}
        value={draft.reviewMonth ?? s.month + 1}
        onChange={(e) => change({ reviewMonth: Number(e.target.value) })}
      />
      （第{s.month + 1}—{s.month + 3}月）
    </label>
  );
  switch (d.kind) {
    case "priority":
      return (
        <>
          <OrderedDocuments
            docket={d}
            order={draft.order ?? []}
            onChange={(order) => change({ order })}
          />
          <label style={row}>
            {d.materials.find((m) => m.id === "grant")?.label}交给谁{" "}
            <select
              aria-label="拨款责任分流"
              value={draft.assignments?.grant ?? ""}
              onChange={(e) =>
                change({
                  assignments: { ...draft.assignments, grant: e.target.value },
                })
              }
            >
              <option value="">请选择责任</option>
              <option value="superior">交县令签批</option>
              <option value="self">
                本官亲自签批{level < 5 ? "（本任书未授权）" : ""}
              </option>
            </select>
          </label>
        </>
      );
    case "evidence":
      return (
        <>
          <fieldset>
            <legend>收入听证卷宗的证物</legend>
            {d.materials.map((m) => (
              <label key={m.id} style={row}>
                <input
                  type="checkbox"
                  checked={draft.selected?.includes(m.id) ?? false}
                  onChange={() => choose(m.id)}
                />
                <b>{m.label}</b> <span>{m.text}</span>
              </label>
            ))}
          </fieldset>
          <label style={row}>
            处置意见{" "}
            <select
              value={draft.decision ?? ""}
              onChange={(e) => change({ decision: e.target.value })}
            >
              <option value="">请选择</option>
              {(["rehear", "survey", "convict"] as const).map((v) => (
                <option
                  key={v}
                  value={v}
                  disabled={level < 3 && v === "convict"}
                >
                  {decisionLabels[v]}
                </option>
              ))}
            </select>
          </label>
          {level < 3 && (
            <p className="career-hint">
              本任书只允许整理证物、上呈复审；最终裁断由有权官员承担。
            </p>
          )}
        </>
      );
    case "patrol":
      return (
        <>
          <fieldset>
            <legend>三班人手，同一班不得复用</legend>
            {(["market", "river"] as const).map((id, index) => (
              <label key={id} style={row}>
                {index === 0 ? "市集（需2班）" : "河岸（需1班）"}
                <input
                  type="number"
                  min="0"
                  max="3"
                  aria-label={index === 0 ? "市集班数" : "河岸班数"}
                  value={draft.assignments?.[id] ?? "0"}
                  onChange={(e) =>
                    change({
                      assignments: {
                        ...draft.assignments,
                        [id]: e.target.value,
                      },
                    })
                  }
                />
              </label>
            ))}
          </fieldset>
          <p>
            已排
            {Number(draft.assignments?.market ?? 0) +
              Number(draft.assignments?.river ?? 0)}
            /3班；县库预支
            {(Number(draft.assignments?.market ?? 0) +
              Number(draft.assignments?.river ?? 0)) *
              3}
            两。下月查两点覆盖。
          </p>
        </>
      );
    case "engineering":
    case "policy":
      return (
        <fieldset>
          <legend>
            {d.kind === "engineering" ? "工料、风险与工期" : "听证后拟行政策"}
          </legend>
          {d.materials.map((m) => (
            <label key={m.id} style={{ ...row, alignItems: "flex-start" }}>
              <input
                type="radio"
                name={`plan-${d.id}`}
                checked={draft.plan === m.id}
                onChange={() => change({ plan: m.id })}
              />
              <span>
                <b>{m.label}</b> · {m.text}
              </span>
            </label>
          ))}
        </fieldset>
      );
    case "grain": {
      const transfers = draft.transfers ?? [
        { from: "linchuan" as CountyId, to: "linjiang" as CountyId, amount: 0 },
      ];
      return (
        <>
          <table className="career-table">
            <caption>来源与接收同时结账，来源仓须保留80石</caption>
            <thead>
              <tr>
                <th style={line}>来源仓</th>
                <th style={line}>接收仓</th>
                <th style={line}>石数</th>
                <th style={line}>操作</th>
              </tr>
            </thead>
            <tbody>
              {transfers.map((t, index) => (
                <tr key={index}>
                  <td style={line}>
                    <select
                      aria-label={`第${index + 1}单来源仓`}
                      value={t.from}
                      onChange={(e) =>
                        change({
                          transfers: transfers.map((v, i) =>
                            i === index
                              ? { ...v, from: e.target.value as CountyId }
                              : v,
                          ),
                        })
                      }
                    >
                      {countyIds.map((id) => (
                        <option key={id} value={id}>
                          {g.counties[id].name}（{g.counties[id].grain}石）
                        </option>
                      ))}
                    </select>
                  </td>
                  <td style={line}>
                    <select
                      aria-label={`第${index + 1}单接收仓`}
                      value={t.to}
                      onChange={(e) =>
                        change({
                          transfers: transfers.map((v, i) =>
                            i === index
                              ? { ...v, to: e.target.value as CountyId }
                              : v,
                          ),
                        })
                      }
                    >
                      {countyIds.map((id) => (
                        <option key={id} value={id}>
                          {g.counties[id].name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td style={line}>
                    <input
                      type="number"
                      min="1"
                      max="400"
                      aria-label={`第${index + 1}单调粮石数`}
                      value={t.amount || ""}
                      onChange={(e) =>
                        change({
                          transfers: transfers.map((v, i) =>
                            i === index
                              ? { ...v, amount: Number(e.target.value) }
                              : v,
                          ),
                        })
                      }
                      style={{ width: 80 }}
                    />
                  </td>
                  <td style={line}>
                    <button
                      type="button"
                      onClick={() =>
                        change({
                          transfers: transfers.filter((_, i) => i !== index),
                        })
                      }
                    >
                      撤单
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button
            type="button"
            disabled={transfers.length >= 6}
            onClick={() =>
              change({
                transfers: [
                  ...transfers,
                  { from: "yongan", to: "linjiang", amount: 1 },
                ],
              })
            }
          >
            添一张调粮签单
          </button>
        </>
      );
    }
    case "evaluation": {
      const records = draft.personId
        ? officerTaskRecords(s, draft.personId)
        : [];
      return (
        <>
          {responsibility}
          <table className="career-table">
            <caption>该官实际履职记录 · 不凭空生成考绩</caption>
            <thead>
              <tr>
                <th style={line}>采证</th>
                <th style={line}>月份</th>
                <th style={line}>评分/时限</th>
                <th style={line}>实支</th>
                <th style={line}>回执</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id}>
                  <td style={line}>
                    <input
                      type="checkbox"
                      aria-label={`引用第${r.month}月${r.kind}记录`}
                      checked={draft.selected?.includes(r.id) ?? false}
                      onChange={() => choose(r.id)}
                    />
                  </td>
                  <td style={line}>{dateLabel(r.month)}</td>
                  <td style={line}>
                    {r.score} / {r.onTime ? "按期" : "逾期"}
                  </td>
                  <td style={line}>{r.cost}两</td>
                  <td style={line}>{r.feedback}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!records.length && (
            <p>尚无该官履职证据，可留任待考；不得直接举优。</p>
          )}
          <label style={row}>
            考评建议{" "}
            <select
              value={draft.recommendation ?? ""}
              onChange={(e) =>
                change({
                  recommendation: e.target
                    .value as DocketPayload["recommendation"],
                })
              }
            >
              <option value="">请选择</option>
              <option value="commend">褒奖举优</option>
              <option value="retain">留任待考</option>
              <option value="review">责令复查</option>
            </select>
          </label>
        </>
      );
    }
    case "coordination":
      return (
        <>
          <div style={row}>{responsibility}</div>
          <div style={row}>{review}</div>
          <p>
            本案国库支20两。第{s.month + 2}
            月以前完成才能赶上汛前窗口；责任官员将留下真实办理记录。
          </p>
        </>
      );
    case "council":
      return (
        <>
          <OrderedDocuments
            docket={d}
            order={draft.order ?? []}
            onChange={(order) => change({ order })}
          />
          <div style={row}>
            <label>
              责任部门{" "}
              <select
                value={draft.department ?? ""}
                onChange={(e) => change({ department: e.target.value })}
              >
                <option value="">请选择</option>
                {["户部", "兵部", "工部"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            {review}
          </div>
          <label style={row}>
            合议意见{" "}
            <select
              value={draft.decision ?? ""}
              onChange={(e) => change({ decision: e.target.value })}
            >
              <option value="">请选择</option>
              <option value="approve">合议通过首项，国库按议程拨款</option>
              <option value="reconsider">退回责任部门复议，本轮不拨款</option>
            </select>
          </label>
        </>
      );
  }
}

export function GovernmentWorkbench({
  state: s,
  update,
  patchUI,
}: GovernmentWorkbenchProps) {
  const g = governmentState(s),
    position = POSITIONS.find((p) => p.id === s.player.positionId),
    group = governmentGroup(s);
  const open = g.dockets.filter(
    (d) =>
      d.month === s.month || d.status === "pending" || d.status === "overdue",
  );
  const d =
    open.find((d) => d.id === s.ui.draft.taskId) ??
    open.find((d) => d.status === "pending" || d.status === "overdue") ??
    open.at(-1);
  const choose = (id: string) =>
    patchUI({ draft: { ...s.ui.draft, taskId: id } });
  const change = (p: DocketPayload) => {
    if (d) update((w) => saveDocketDraft(w, d.id, { ...d.draft, ...p }), "");
  };
  const submit = () => {
    if (!d) return;
    const payload: DocketPayload = { ...d.draft };
    if (!payload.order && (d.kind === "priority" || d.kind === "council"))
      payload.order = d.materials
        .filter((m) => m.id !== "reconsider")
        .map((m) => m.id);
    if (
      (d.kind === "coordination" || d.kind === "council") &&
      !payload.reviewMonth
    )
      payload.reviewMonth = s.month + 1;
    update((w) => submitDocket(w, d.id, payload), "处置回执已收入卷宗");
  };
  const spent = g.records
    .filter((r) => r.month === s.month && r.officeId === s.player.positionId)
    .reduce((n, r) => n + r.cost, 0);
  return (
    <section aria-label="政务工作台">
      <header className="career-page-intro">
        {position && (
          <button
            className="hearing-entry"
            onClick={() => patchUI({ panel: "hearing" })}
          >
            {hearingFor(s).filed ? "回看案卷" : "升堂断案"} ·{" "}
            {caseFor(s.month).title}
          </button>
        )}
        <h3>
          {GOVERNMENT_GROUPS[group]} · {position?.name ?? "在野阅卷"}
        </h3>
        <p>
          {RANKS.find((r) => r.id === s.player.rankId)?.name} · 任书月度额度
          {position?.budgetLimit ?? 0}两，已办支出{spent}两 · 任职地
          {GOVERNMENT_LOCATIONS.find((l) => l.id === g.officeLocationId)?.name}
        </p>
      </header>
      {s.ui.panel !== "travel" && (
        <button
          className="route-button"
          onClick={() => patchUI({ panel: "travel" })}
        >
          五地行程与三县实账
        </button>
      )}
      {s.ui.panel === "travel" && (
        <details open>
          <summary>五地行程与三县实账</summary>
          <nav aria-label="五地行程" style={row}>
            {GOVERNMENT_LOCATIONS.map((place) => (
              <button
                key={place.id}
                type="button"
                disabled={place.id === g.locationId}
                aria-pressed={place.id === g.locationId}
                onClick={() =>
                  update(
                    (w) => travelGovernment(w, place.id),
                    `已到${place.name}`,
                  )
                }
              >
                {place.name}
                {place.id === g.locationId
                  ? " · 身在此处"
                  : ` · 1行动/${place.fare}两家财`}
              </button>
            ))}
          </nav>
          <table className="career-table">
            <thead>
              <tr>
                <th style={line}>地点</th>
                <th style={line}>粮仓/石</th>
                <th style={line}>县库/两</th>
                <th style={line}>民生</th>
                <th style={line}>治安</th>
                <th style={line}>河工</th>
              </tr>
            </thead>
            <tbody>
              {countyIds.map((id) => (
                <tr key={id}>
                  <th scope="row" style={line}>
                    {g.counties[id].name}
                    {id === g.activeCountyId ? " · 当前账本" : ""}
                  </th>
                  <td style={line}>{g.counties[id].grain}</td>
                  <td style={line}>
                    {id === g.activeCountyId
                      ? s.treasury.county
                      : g.counties[id].treasury}
                  </td>
                  <td style={line}>{g.counties[id].indicators.livelihood}</td>
                  <td style={line}>{g.counties[id].indicators.security}</td>
                  <td style={line}>{g.counties[id].indicators.waterworks}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            国库{s.treasury.national}两 · 家财{s.treasury.household}两 · 军费
            {s.treasury.military}两；各账分别核算。
          </p>
        </details>
      )}
      <div
        className="docket-grid"
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(155px, 24%) minmax(0, 1fr)",
          gap: 16,
          marginTop: 18,
        }}
      >
        <nav
          aria-label="卷宗目录"
          style={{ borderRight: "1px solid #a99d80", paddingRight: 12 }}
        >
          <h4>来文簿</h4>
          {open.map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={d?.id === item.id}
              onClick={() => choose(item.id)}
              style={{
                display: "block",
                width: "100%",
                textAlign: "left",
                marginBottom: 10,
                borderBottom: "1px solid #a99d80",
                padding: "9px 8px",
              }}
            >
              <small>
                {item.urgent ? "急" : "常"} · {statusText[item.status]} ·{" "}
                {dateLabel(item.dueMonth)}
              </small>
              <br />
              <b>{item.title}</b>
            </button>
          ))}
        </nav>
        {d ? (
          <article style={paper} aria-label={d.title}>
            <h3>{d.title}</h3>
            <blockquote
              className="career-meeting-line"
              style={{
                margin: "12px 0",
                padding: "12px 16px",
                borderLeft: "3px solid #6e8070",
              }}
            >
              <b>{d.speaker}：</b>
              {d.dialogue}
            </blockquote>
            {d.kind !== "priority" && d.kind !== "evidence" && (
              <table
                className="career-table"
                style={{ width: "100%", marginBottom: 16 }}
              >
                <caption>随卷材料</caption>
                <thead>
                  <tr>
                    <th style={line}>文书/证物</th>
                    <th style={line}>内容与代价</th>
                  </tr>
                </thead>
                <tbody>
                  {d.materials.map((m) => (
                    <tr key={m.id}>
                      <th scope="row" style={{ ...line, width: "28%" }}>
                        {m.label}
                      </th>
                      <td style={line}>{m.text}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <fieldset
              disabled={d.status === "completed" || d.status === "handed-over"}
              style={{ border: 0, padding: 0, minWidth: 0 }}
            >
              {d.kind !== "priority" && <legend>本官处置</legend>}
              <DocketForm docket={d} state={s} change={change} />
              <p className="career-hint">
                {onDuty(s)
                  ? "本月已上班，继续办件不耗点。"
                  : "首次办公自动上班，扣 1 点。本月后续办件免费。"}{" "}
                阅卷和拟稿随时可办。
              </p>
              <button
                className="career-primary"
                type="button"
                disabled={!onDuty(s) && s.ap === 0}
                onClick={submit}
              >
                {onDuty(s) ? "签署处置" : "上班并签署 · 1 点"}
              </button>
            </fieldset>
            {d.result && (
              <p className="career-result" role="status">
                {d.result}
                {d.score !== null ? ` · 评定${d.score}` : ""}
              </p>
            )}
          </article>
        ) : (
          <article style={paper}>
            <p>暂无待办来文。任用新职或推进月份后生成卷宗。</p>
          </article>
        )}
      </div>
      <details style={{ marginTop: 18 }}>
        <summary>季度异地空缺与任期交接</summary>
        <p>
          平调须任期六月、无重大处分，使用1行动与6两家财。赴任会切换新县独立账本，保留品秩与旧县报告。
        </p>
        <table className="career-table">
          <thead>
            <tr>
              <th style={line}>空缺</th>
              <th style={line}>有效期</th>
              <th style={line}>赴任</th>
            </tr>
          </thead>
          <tbody>
            {g.vacancies
              .filter(
                (v) =>
                  v.positionId === s.player.positionId &&
                  !v.filled &&
                  v.locationId !== g.officeLocationId &&
                  v.expiresMonth >= s.month,
              )
              .map((v) => (
                <tr key={v.id}>
                  <td style={line}>
                    {
                      GOVERNMENT_LOCATIONS.find((l) => l.id === v.locationId)
                        ?.name
                    }{" "}
                    · {position?.name}
                  </td>
                  <td style={line}>{dateLabel(v.expiresMonth)}</td>
                  <td style={line}>
                    <button
                      type="button"
                      disabled={
                        s.player.tenure < 6 ||
                        s.player.discipline >= 3 ||
                        s.ap < 1
                      }
                      onClick={() =>
                        update(
                          (w) => transferGovernmentOffice(w, v.id),
                          "赴任交接完毕，新县账本已启用",
                        )
                      }
                    >
                      申请本季平调
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
      <details style={{ marginTop: 14 }}>
        <summary>年度考绩、完整任期与后续复查</summary>
        {g.reports.length ? (
          [...g.reports].reverse().map((r) => <p key={r.id}>{r.text}</p>)
        ) : (
          <p>
            年度考绩于每年第十二月结算后生成；任职满十二月或离任时形成任期报告。中高阶任用核验合格年度与完整任期。
          </p>
        )}
        <table className="career-table">
          <thead>
            <tr>
              <th style={line}>复查月</th>
              <th style={line}>责任/材料</th>
              <th style={line}>状态</th>
            </tr>
          </thead>
          <tbody>
            {g.followups.slice(-20).map((f) => (
              <tr key={f.id}>
                <td style={line}>{dateLabel(f.dueMonth)}</td>
                <td style={line}>{f.text}</td>
                <td style={line}>{f.settled ? "已回报" : "待回报"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
