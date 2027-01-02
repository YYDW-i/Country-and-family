import { officeFunds } from "../mandate";
import { silver } from "../vitality";
import { SortableTable, useListSort } from "../../ui/SortableTable";
import { jointAppointment, seniorCivil } from "../authority";
import { useState } from "react";
import { POSITIONS, RANKS } from "../catalog";
import { average, strength } from "../../core/world";
import scenarios from "../../../data/scenarios.json";
import { defaultDays } from "../../systems/training";
import type { FieldPlan } from "../militaryTypes";
import {
  applyMilitaryOffice,
  civilExperience,
  jointVacancy,
  releaseCommand,
  beginCareerBattle,
  DEFAULT_PLAN,
  promotionMerit,
  getMilitary,
  militaryFoodCost,
  militaryPreparationQuote,
  procureMilitaryFood,
  recoverMilitaryArmy,
  replenishMilitaryArmy,
  requestMilitaryFunding,
  returnToCivilOffice,
  trainMilitaryArmy,
} from "../military";
import type { MilitaryWorkbenchProps } from "../militaryTypes";

export function MilitaryWorkbench({
  state: s,
  update,
}: MilitaryWorkbenchProps) {
  const m = getMilitary(s),
    [tab, setTab] = useState(
      s.ui.panel === "military-orders" && m.office?.role === "command"
        ? m.monthlyActions.includes("battle-" + s.month)
          ? "reports"
          : "armies"
        : "office",
    ),
    [amount, setAmount] = useState(200),
    [food, setFood] = useState(1000),
    [plan, setPlan] = useState<FieldPlan>(DEFAULT_PLAN),
    [chosen, setChosen] = useState<string[]>([]);
  const ids = chosen.filter((id) => m.office?.authorizedArmyIds.includes(id));
  const commanded = m.armies.filter((a) =>
    m.office?.authorizedArmyIds.includes(a.id),
  );
  const armies = useListSort(
    commanded,
    {
      军团: (a) => a.name,
      人数: (a) => strength(a),
      训练: (a) => average(a, "training"),
      经验: (a) => average(a, "experience"),
      出战: (a) => a.battlesParticipated,
      胜场: (a) => a.battlesWon,
    },
    "军团整备",
    tab,
  );
  const reports = useListSort(
    [...m.reports].reverse(),
    {
      月份: (r) => r.month,
      军功: (r) => r.militaryMerit,
      消耗: (r) => r.foodUsed,
      归还: (r) => r.foodReturned,
    },
    "战后军档",
    tab,
  );
  const ration = commanded
    .filter((a) => ids.includes(a.id))
    .reduce((n, a) => n + strength(a) + 200, 0);
  const vacancies = POSITIONS.flatMap((pos, i) => {
    if (
      !m.office ||
      i > m.office.level ||
      !civilExperience(s, i) ||
      s.player.trust < Math.max(30, pos.minTrust) ||
      s.player.abilities.administration < pos.minAbility ||
      s.player.discipline >= 3
    )
      return [];
    const open = s.expansion!.government.vacancies.filter(
      (v) =>
        v.positionId === pos.id &&
        !v.filled &&
        v.month <= s.month &&
        v.expiresMonth >= s.month,
    );
    const vacancy =
      open.find((v) => v.locationId === s.expansion!.government.locationId) ??
      open[0] ??
      s.appointments.find(
        (v) =>
          v.positionId === pos.id &&
          v.month <= s.month &&
          v.expiresMonth >= s.month &&
          !s.declinedOfferIds.includes(v.id),
      );
    return vacancy ? [vacancy] : [];
  });
  return (
    <>
      <div className="career-page-intro army-brief">
        <h3>边军军务 · {m.office?.title ?? "军职申请"}</h3>
        <p>
          官品 {RANKS.find((r) => r.id === s.player.rankId)?.name} · 统率{" "}
          {s.player.abilities.leadership} · 军功 {s.player.militaryMerit}
          。军队隶属朝廷，任书决定本次可调军团。
        </p>
      </div>
      {m.office && (
        <>
          <div
            className="career-button-row"
            role="tablist"
            aria-label="军务卷宗"
          >
            {[
              ["office", "任书与军需"],
              ["armies", "军团整备"],
              ["reports", "战后军档"],
            ].map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="career-balance-banner">
            <span>
              府库 <b>{silver(officeFunds(s))} 两</b>
            </span>
            <span>
              军粮 <b>{m.stores.food.toFixed(0)} 份</b>
            </span>
            <span>
              后备新兵 <b>{m.stores.recruits} 人</b>
            </span>
          </div>
        </>
      )}
      {tab === "office" && (
        <>
          <p className="career-meeting-line">
            {m.office?.role === "command" ? (
              <>
                已获领军权，去「军团整备」选择出征部队。每月补充后备新兵 100
                人，上限 300 人。
                {m.office.level < 17 &&
                  "下次获胜且累计军功达到 " +
                    promotionMerit(m.office.level) +
                    " 时晋升。"}
              </>
            ) : seniorCivil(s) ? (
              "正三品以上可奉诏兼任，文职与政务保留。领军须现职满六个月，统率达到 " +
              (40 +
                Math.floor(
                  RANKS.findIndex((r) => r.id === s.player.rankId) / 2,
                )) +
              "。"
            ) : (
              "军需职掌筹饷备粮。升任领军须从八品起、现职满六个月、统率达标。低于从八品可先转回文职积累品级。"
            )}
          </p>
          <div className="career-button-row">
            <button
              onClick={() =>
                update(
                  (w) => applyMilitaryOffice(w, "supply"),
                  "军需任用已入册",
                )
              }
            >
              申请军需职
            </button>
            {m.office?.role === "command" ? (
              <button
                className="career-primary"
                onClick={() => setTab("armies")}
              >
                整备出征
              </button>
            ) : (
              <button
                className="career-primary"
                onClick={() =>
                  update(
                    (w) => applyMilitaryOffice(w, "command"),
                    "领军任书已签发",
                  )
                }
              >
                申请领军任用
              </button>
            )}
          </div>
          {m.office && (
            <>
              <p className="career-hint">
                任书：{m.office.id} · 自第{m.office.appointedMonth}月任职 · 授权
                {m.office.authorizedArmyIds.length}
                支军团。军需由府库支付。请拨每月一次，消耗 10 信任。
              </p>
              <div className="career-button-row">
                <label>
                  申请拨款{" "}
                  <input
                    aria-label="申请军费"
                    type="number"
                    min="1"
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    style={{ width: 100 }}
                  />
                </label>
                <button
                  onClick={() =>
                    update(
                      (w) => requestMilitaryFunding(w, amount),
                      "军费已拨入府库",
                    )
                  }
                >
                  呈请批准拨款 · 署内同办
                </button>
              </div>
              <div className="career-button-row">
                <label>
                  采购军粮{" "}
                  <input
                    aria-label="采购军粮"
                    type="number"
                    min="100"
                    max="3000"
                    step="100"
                    value={food}
                    onChange={(e) => setFood(Number(e.target.value))}
                    style={{ width: 100 }}
                  />
                </label>
                <button
                  onClick={() =>
                    update(
                      (w) => procureMilitaryFood(w, food),
                      "军粮采购已实扣军费",
                    )
                  }
                >
                  采购 · {militaryFoodCost(s, food)}两 · 署内同办
                </button>
              </div>
              {jointAppointment(s) ? (
                <button
                  onClick={() => update((w) => releaseCommand(w), "已交还军令")}
                >
                  交还军令 · 保留文职 · 署内同办
                </button>
              ) : (
                <>
                  <h4>转任与兼任</h4>
                  <p>
                    转文职将移交军权。正三品起，领军官可兼任同阶或较低的正三品以上文职，军功可抵履历，仍须政务、信任和在期空缺。
                  </p>
                  {vacancies.length ? (
                    <div className="career-button-row">
                      {vacancies.map((v) => (
                        <button
                          key={v.id}
                          onClick={() =>
                            update(
                              (w) => ({
                                ...returnToCivilOffice(w, v.id),
                                ui: { ...w.ui, panel: "", scene: "office" },
                              }),
                              "任命已入册",
                            )
                          }
                        >
                          {jointVacancy(
                            s,
                            POSITIONS.findIndex((p) => p.id === v.positionId),
                          )
                            ? "申请兼任"
                            : "申请返任"}
                          {POSITIONS.find((p) => p.id === v.positionId)?.name}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="career-hint">
                      当前没有在期文职空缺。可等待季度任用窗口。
                    </p>
                  )}
                </>
              )}
            </>
          )}
          {m.formerCivil && (
            <p className="career-hint">
              原文职履历：
              {POSITIONS.find((p) => p.id === m.formerCivil?.positionId)?.name}
              ，任期{m.formerCivil.tenure}月；原政绩与合格公务完整保留。
            </p>
          )}
        </>
      )}
      {tab === "armies" && (
        <>
          {!commanded.length && (
            <p className="career-notice">
              当前任书未授领军权。军需职不得指挥军团。
            </p>
          )}
          {armies.controls}
          {armies.rows.map((a) => (
            <article className="career-offer" key={a.id}>
              <h3>
                {a.name} <span>{strength(a)} / 600 人</span>
              </h3>
              <p>
                训练 {average(a, "training").toFixed(1)} · 幸存经验{" "}
                {average(a, "experience").toFixed(1)} · 出战{" "}
                {a.battlesParticipated} 次 · 胜 {a.battlesWon} 次
              </p>
              <div className="career-button-row">
                <button
                  onClick={() =>
                    update((w) => trainMilitaryArmy(w, a.id), "本月训练已登记")
                  }
                >
                  操练 · {militaryPreparationQuote(s, a.id).trainingCost}两 /{" "}
                  {militaryPreparationQuote(s, a.id).trainingFood}粮 / 署内同办
                </button>
                <button
                  onClick={() =>
                    update(
                      (w) => recoverMilitaryArmy(w, a.id),
                      "付费休整已登记，未恢复阵亡兵员",
                    )
                  }
                >
                  休整 · {militaryPreparationQuote(s, a.id).recoveryCost}两 /{" "}
                  {militaryPreparationQuote(s, a.id).recoveryFood}粮 / 署内同办
                </button>
                <button
                  disabled={
                    strength(a) >= 600 ||
                    m.stores.recruits <= 0 ||
                    officeFunds(s) < 2 ||
                    m.stores.food < 1 ||
                    m.monthlyActions.includes("recruit-" + s.month + "-" + a.id)
                  }
                  onClick={() =>
                    update(
                      (w) =>
                        replenishMilitaryArmy(
                          w,
                          a.id,
                          Math.min(
                            300,
                            600 - strength(a),
                            m.stores.recruits,
                            Math.floor(officeFunds(w) / 2),
                            Math.floor(m.stores.food),
                          ),
                        ),
                      "新兵实扣入营，保留老兵组",
                    )
                  }
                >
                  按余粮军费补员至多300人 · 每人2两/1粮 · 署内同办
                </button>
                <label>
                  <input
                    type="checkbox"
                    disabled={!strength(a)}
                    checked={ids.includes(a.id)}
                    onChange={(e) =>
                      setChosen(
                        e.target.checked
                          ? [...ids, a.id]
                          : ids.filter((id) => id !== a.id),
                      )
                    }
                  />
                  选入授权任务
                </label>
              </div>
              <details>
                <summary>兵员与历次战役档案</summary>
                <SortableTable className="career-table">
                  <thead>
                    <tr>
                      <th>兵员组</th>
                      <th>人数</th>
                      <th>训练</th>
                      <th>经验</th>
                    </tr>
                  </thead>
                  <tbody>
                    {a.cohorts.map((c) => (
                      <tr key={c.id}>
                        <td>{c.id}</td>
                        <td>{c.count}</td>
                        <td>{c.training.toFixed(1)}</td>
                        <td>{c.experience.toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </SortableTable>
                {!!a.history.length && (
                  <SortableTable className="career-table">
                    <thead>
                      <tr>
                        <th>战果</th>
                        <th>损失人数</th>
                      </tr>
                    </thead>
                    <tbody>
                      {a.history.map((h, i) => (
                        <tr key={i}>
                          <td>{h.won ? "告捷" : "失利"}</td>
                          <td>{h.losses}</td>
                        </tr>
                      ))}
                    </tbody>
                  </SortableTable>
                )}
              </details>
            </article>
          ))}
          {commanded.length > 0 && (
            <>
              <section className="field-plan">
                <h3>请领军令</h3>
                <div>
                  <label>
                    战区
                    <select
                      value={plan.scenario}
                      onChange={(e) =>
                        setPlan({ ...plan, scenario: e.target.value })
                      }
                    >
                      {scenarios.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    胜利目标
                    <select
                      value={plan.victory}
                      onChange={(e) => {
                        const victory = e.target.value as FieldPlan["victory"];
                        setPlan({
                          ...plan,
                          victory,
                          days: defaultDays[victory],
                        });
                      }}
                    >
                      <option value="defend">死守</option>
                      <option value="capture">攻占</option>
                      <option value="annihilate">全歼</option>
                    </select>
                  </label>
                  <label>
                    地图边长
                    <select
                      value={plan.size}
                      onChange={(e) =>
                        setPlan({ ...plan, size: Number(e.target.value) })
                      }
                    >
                      {[128, 256, 384].map((size) => (
                        <option value={size} key={size}>
                          {size} 格
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    难度
                    <select
                      value={plan.difficulty}
                      onChange={(e) =>
                        setPlan({
                          ...plan,
                          difficulty: e.target.value as FieldPlan["difficulty"],
                        })
                      }
                    >
                      <option value="easy">轻松</option>
                      <option value="normal">普通</option>
                      <option value="hard">困难</option>
                    </select>
                  </label>
                  <label>
                    时限（天）
                    <input
                      type="number"
                      value={plan.days || ""}
                      min={1}
                      max={365}
                      onChange={(e) =>
                        setPlan({ ...plan, days: Number(e.target.value) })
                      }
                    />
                  </label>
                </div>
                <p>
                  每营调粮为现员人数加 200 份，合计 {ration}{" "}
                  份。本役最多可用府库 {silver(Math.min(1000, officeFunds(s)))}{" "}
                  两，战后按实际用款结账。可征兵、筑垒、运粮和拆合军团。战后原兵归建，临时兵不带回。
                </p>
                <small>
                  {plan.days >= 1 && plan.days <= 365
                    ? "按 4 倍速约 " + (plan.days * 0.6).toFixed(1) + " 分钟。"
                    : "请输入 1 至 365 整日。"}
                  {ration > m.stores.food
                    ? " 军粮不足，请先到任书与军需采购。"
                    : m.monthlyActions.includes("battle-" + s.month)
                      ? " 本月已出征，下月可再领军令。"
                      : " 战中可暂停、保存，生涯月份暂缓推进。"}
                </small>
              </section>
              <button
                className="career-primary"
                disabled={
                  !ids.length ||
                  ration > m.stores.food ||
                  !s.ap ||
                  m.monthlyActions.includes("battle-" + s.month) ||
                  !Number.isInteger(plan.days) ||
                  plan.days < 1 ||
                  plan.days > 365
                }
                onClick={() =>
                  update(
                    (w) => beginCareerBattle(w, ids, plan),
                    "奉军令出征，外层月份锁定",
                  )
                }
              >
                签领军令并进入部署 · {ids.length}支军团 · 署内同办
              </button>
            </>
          )}
        </>
      )}
      {tab === "reports" && reports.controls}
      {tab === "reports" &&
        (m.reports.length ? (
          reports.rows.map((r) => (
            <article className="career-offer" key={r.requestId}>
              <small>
                第{r.month}月 · {r.requestId}
              </small>
              <h3>{r.won ? "出征告捷" : "出征失利"}</h3>
              <p>{r.objective}</p>
              <p>{r.reason}</p>
              <p>
                军功{r.militaryMerit} · 军粮消耗{r.foodUsed} / 归还
                {r.foodReturned}份
              </p>
              <SortableTable className="career-table">
                <thead>
                  <tr>
                    <th>军团</th>
                    <th>战前</th>
                    <th>幸存</th>
                    <th>战损</th>
                  </tr>
                </thead>
                <tbody>
                  {r.armies.map((a) => (
                    <tr key={a.id}>
                      <td>{m.armies.find((b) => b.id === a.id)?.name}</td>
                      <td>{a.before}</td>
                      <td>{a.survivors}</td>
                      <td>{a.losses}</td>
                    </tr>
                  ))}
                </tbody>
              </SortableTable>
              <p>{r.meritFacts.join("；")}</p>
              <details>
                <summary>真实战场纪要</summary>
                {r.report.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </details>
            </article>
          ))
        ) : (
          <p>尚未完成自由模式授权任务。训练营战绩与此军档独立。</p>
        ))}
    </>
  );
}
