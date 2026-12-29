import { worldMonth } from "../journey";
import {
  ArrowLeft,
  ArrowRight,
  ScrollText,
  Stamp,
  UsersRound,
  Waves,
  Wheat,
  Landmark,
  MessagesSquare,
  FileText,
  Flame,
} from "lucide-react";
import { backgrounds, portraits } from "./assets";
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

import { caseFor, hearingFor } from "../hearings";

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
    <div className="dispatches">
      {current.map((id, index) => {
        const doc = docs.find((m) => m.id === id)!;
        const Icon =
          (
            { flood: Waves, register: UsersRound, grant: Wheat } as Record<
              string,
              typeof Wheat
            >
          )[id] ?? ScrollText;
        return (
          <div
            className="dispatch"
            key={id}
            draggable
            onDragStart={(e) => e.dataTransfer.setData("text/plain", id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const v = current.slice(),
                from = v.indexOf(e.dataTransfer.getData("text/plain"));
              if (from < 0) return;
              v.splice(index, 0, ...v.splice(from, 1));
              onChange(v);
            }}
          >
            <div>
              <i>{"壹贰叁肆"[index]}</i>
              <Icon size={32} />
            </div>
            <b>{doc.label}</b>
            <span>{doc.text.replaceAll("；", " · ")}</span>
            <div>
              {[-1, 1].map((dir) => (
                <button
                  key={dir}
                  className="dispatch-action"
                  disabled={!current[index + dir]}
                  aria-label={doc.label + (dir === 1 ? "延后" : "提前")}
                  onClick={() => move(index, dir)}
                >
                  {dir === 1 ? (
                    <>
                      延后
                      <ArrowRight size={14} />
                    </>
                  ) : (
                    <>
                      <ArrowLeft size={14} />
                      提前
                    </>
                  )}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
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
              <option value="superior">
                {level >= 5 ? "交上级复核" : "交县令签批"}
              </option>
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
          <fieldset className="proofs">
            <legend>
              点取证物入卷　·　已收 {draft.selected?.length ?? 0} 件
            </legend>
            {d.materials.map((m) => (
              <label key={m.id}>
                <span className="evidence-icon">
                  {m.id === "seal" ? (
                    <Stamp />
                  ) : m.id === "witness" ? (
                    <UsersRound />
                  ) : m.id === "rumour" ? (
                    <MessagesSquare />
                  ) : (
                    <FileText />
                  )}
                </span>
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
          <div className="posts">
            {(["market", "river"] as const).map((id, index) => {
              const n = Number(draft.assignments?.[id] ?? 0),
                total =
                  n +
                  Number(
                    draft.assignments?.[index === 0 ? "river" : "market"] ?? 0,
                  );
              const set = (value: number) =>
                change({
                  assignments: { ...draft.assignments, [id]: String(value) },
                });
              return (
                <div
                  key={id}
                  style={{
                    backgroundImage:
                      "linear-gradient(0deg,#102521ee,#1f332994 62%,#142f251f),url(" +
                      (index ? backgrounds.river : backgrounds.town) +
                      ")",
                  }}
                >
                  <b>{d.materials[index].label}</b>
                  <span>{d.materials[index].text.replace("；", " · ")}</span>
                  <div>
                    <button
                      className="patrol-unit"
                      disabled={n <= 0}
                      aria-label={d.materials[index].label + "撤班"}
                      onClick={() => set(n - 1)}
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min="0"
                      max="3"
                      aria-label={d.materials[index].label + "班数"}
                      value={draft.assignments?.[id] ?? "0"}
                      onChange={(e) => set(Number(e.target.value))}
                    />
                    <button
                      className="patrol-unit"
                      disabled={total >= 3}
                      aria-label={d.materials[index].label + "增班"}
                      onClick={() => set(n + 1)}
                    >
                      ＋
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <p>
            余下{" "}
            {3 -
              Number(draft.assignments?.market ?? 0) -
              Number(draft.assignments?.river ?? 0)}{" "}
            班　·　每班支三两，下月回报巡情。
          </p>
        </>
      );
    case "engineering":
    case "policy":
      return (
        <fieldset className="proofs plans">
          <legend>
            {d.kind === "engineering" ? "工料、风险与工期" : "听证后拟行政策"}
          </legend>
          {d.materials.map((m) => (
            <label key={m.id}>
              <span className="evidence-icon">
                {m.value ? <Landmark /> : <ScrollText />}
              </span>
              <input
                type="radio"
                name={`plan-${d.id}`}
                checked={draft.plan === m.id}
                onChange={() => change({ plan: m.id })}
              />
              <span>
                <b>{m.label}</b>
                {m.text.replaceAll("；", " · ")}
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
          <div className="warehouses">
            {countyIds.map((id) => {
              const grain = g.counties[id].grain,
                rest = transfers.reduce(
                  (v, t) =>
                    v +
                    (t.to === id ? t.amount : 0) -
                    (t.from === id ? t.amount : 0),
                  grain,
                );
              return (
                <span key={id} data-low={rest < 80}>
                  <Wheat size={23} />
                  {g.counties[id].name}
                  <b>
                    {grain} → {rest} 石
                  </b>
                </span>
              );
            })}
          </div>
          <table className="career-table">
            <caption>临江请粮 120 石　·　来源仓须保留 80 石</caption>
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
                  <td style={line}>{dateLabel(worldMonth(s, r.month))}</td>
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

const caseScenes: Record<
  GovernmentDocket["kind"],
  [keyof typeof backgrounds, string, string, string]
> = {
  priority: [
    "river",
    "ordinary-clerk",
    "排定发文次序",
    "东堤的驿马还在门外。三封文书，您看先送哪封？",
  ],
  evidence: [
    "town",
    "ordinary-elder",
    "辨契取证",
    "河改了道，两家人都说那块地是自家的。可这份新契上的印……您瞧。",
  ],
  patrol: [
    "town",
    "ordinary-artisan",
    "发放巡牌",
    "集上刚丢了两匹布，渡头又报水涨。咱们手里只有三班人。",
  ],
  engineering: [
    "river",
    "ordinary-artisan",
    "择定工法",
    "堤脚渗水了。就地补一补能省银子，汛期一到，我怕它撑不住。",
  ],
  grain: [
    "river",
    "ordinary-scholar",
    "调舟运粮",
    "临江还差一百二十石。渡口的空船都候着，就等您发签。",
  ],
  evaluation: [
    "office",
    "ordinary-elder",
    "朱笔定考",
    "人情我替您挡回去了。谁误了公事，谁真正出了力，翻翻旧案就知道。",
  ],
  policy: [
    "court",
    "ordinary-scholar",
    "议定新政",
    "百姓在等一口新粮，户部却说银根紧。是先救急，还是挖渠给工钱？",
  ],
  coordination: [
    "river",
    "ordinary-scholar",
    "两县共治",
    "永安的粮船下月就到。临江只清了六成河泥，两县还在推诿。",
  ],
  council: [
    "court",
    "ordinary-clerk",
    "排定朝议",
    "边关急着整备，灾民等着开仓。朝上能先定下的，只有一件。",
  ],
};
function Witness({ d }: { d: GovernmentDocket }) {
  const [scene, portrait, , words] = caseScenes[d.kind];
  const account =
    (d.kind === "evidence" && d.title !== "田界文契听证") ||
    (d.kind === "patrol" && d.materials[0]?.value === 1)
      ? d.dialogue
      : d.kind === "priority" && d.month > 1
        ? "三封来文一齐送到了。驿马在外头等着，先发哪一件？"
        : d.draft.selected?.includes("seal")
          ? "比过底簿了。新契上的县印，比写契那年还晚。"
          : d.draft.selected?.includes("witness")
            ? "里正说，旧河道才是田界。要不要派人去河边量量？"
            : words;
  return (
    <aside
      className="case-speaker"
      style={{ backgroundImage: "url(" + backgrounds[scene] + ")" }}
    >
      <img
        src={portraits[d.speaker === "顾清和" ? "ordinary-scholar" : portrait]}
        alt=""
      />
      <div>
        <b>{d.speaker}</b>
        <p>
          {d.status === "completed"
            ? "批文已经送出去了。下回有了消息，我再来回禀。"
            : account}
        </p>
        <details>
          <summary>追问详情</summary>
          {d.dialogue}
          {["coordination", "evaluation", "council"].includes(d.kind) &&
            d.materials.map((m) => (
              <p key={m.id}>
                {m.label} · {m.text}
              </p>
            ))}
        </details>
      </div>
    </aside>
  );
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
      d.officeId === s.player.positionId &&
      d.status !== "handed-over" &&
      (d.month === s.month || d.status === "pending" || d.status === "overdue"),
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
    update((w) => {
      const next = submitDocket(w, d.id, payload);
      next.ui.draft.taskId = d.id;
      return next;
    }, "处置回执已收入卷宗");
  };
  const spent = g.records
    .filter((r) => r.month === s.month && r.officeId === s.player.positionId)
    .reduce((n, r) => n + r.cost, 0);
  return (
    <section aria-label="政务工作台">
      {position && (
        <div className="yamen-roster">
          {position && (
            <button
              className="hearing-entry"
              onClick={() => patchUI({ panel: "hearing" })}
            >
              <Stamp size={18} />
              {hearingFor(s).filed ? "回看案卷" : "升堂断案"} ·{" "}
              {caseFor(s.month).title}
            </button>
          )}
          {s.ui.panel !== "travel" && (
            <button
              className="route-button"
              onClick={() => patchUI({ panel: "travel" })}
            >
              五地行程与三县实账
            </button>
          )}
          <span>
            {GOVERNMENT_GROUPS[group]}　·　已支 {spent} /{" "}
            {position?.budgetLimit ?? 0} 两
          </span>
        </div>
      )}
      {s.ui.panel === "travel" && (
        <details open>
          <summary>五地行程与三县实账</summary>
          <nav aria-label="五地行程" style={row}>
            {GOVERNMENT_LOCATIONS.map((place) => (
              <button
                key={place.id}
                type="button"
                disabled={place.id === g.locationId || !!s.voyage?.to || !s.ap}
                aria-pressed={place.id === g.locationId}
                onClick={() =>
                  update(
                    (w) => travelGovernment(w, place.id),
                    `下月清晨抵达${place.name}`,
                  )
                }
              >
                {place.name}
                {place.id === g.locationId
                  ? " · 身在此处"
                  : place.id === s.voyage?.to
                    ? " · 下月抵达"
                    : ` · 1时段/${place.fare}两家财`}
              </button>
            ))}
          </nav>
          {position && (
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
          )}
          <p>家财 {s.treasury.household} 两 · 差旅从家财支出。</p>
        </details>
      )}
      {position && (
        <>
          <nav className="case-tabs" aria-label="卷宗目录">
            {open.map((item) => (
              <button
                className="ink-tab"
                key={item.id}
                aria-pressed={d?.id === item.id}
                onClick={() => choose(item.id)}
              >
                {item.status === "completed" ? (
                  <Stamp size={18} />
                ) : item.urgent ? (
                  <Flame size={18} />
                ) : (
                  <ScrollText size={18} />
                )}{" "}
                {item.title}
                <small>{statusText[item.status]}</small>
              </button>
            ))}
          </nav>
          {d ? (
            <article key={d.id} className="audience" aria-label={d.title}>
              <Witness d={d} />
              <div className="case-desk">
                <header>
                  <h3>{caseScenes[d.kind][2]}</h3>
                  <span>{dateLabel(worldMonth(s, d.dueMonth))} 止</span>
                </header>
                {["completed", "handed-over"].includes(d.status) ? (
                  <div className="filed-report">
                    <strong>{statusText[d.status]}</strong>
                    <p>{d.result}</p>
                    {d.score !== null && (
                      <details>
                        <summary>展开考绩</summary>评定 {d.score} 分
                      </details>
                    )}
                    {open.some(
                      (a) => a.status === "pending" || a.status === "overdue",
                    ) && (
                      <button
                        className="career-primary"
                        onClick={() =>
                          choose(
                            open.find(
                              (a) =>
                                a.status === "pending" ||
                                a.status === "overdue",
                            )!.id,
                          )
                        }
                      >
                        传下一件 <ArrowRight size={17} />
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <DocketForm docket={d} state={s} change={change} />
                    <footer>
                      <span>每件占一个时段</span>
                      <button
                        className="career-primary"
                        disabled={s.ap === 0}
                        onClick={submit}
                      >
                        <Stamp size={18} />
                        签署处置 · 1 时段
                      </button>
                    </footer>
                    {d.result && <p className="career-result">{d.result}</p>}
                  </>
                )}
              </div>
            </article>
          ) : (
            <p>暂无待办来文。任用新职或推进月份后生成卷宗。</p>
          )}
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
                          GOVERNMENT_LOCATIONS.find(
                            (l) => l.id === v.locationId,
                          )?.name
                        }{" "}
                        · {position?.name}
                      </td>
                      <td style={line}>
                        {dateLabel(worldMonth(s, v.expiresMonth))}
                      </td>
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
                    <td style={line}>{dateLabel(worldMonth(s, f.dueMonth))}</td>
                    <td style={line}>{f.text}</td>
                    <td style={line}>{f.settled ? "已回报" : "待回报"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}
