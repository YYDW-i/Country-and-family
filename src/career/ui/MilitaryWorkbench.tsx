import { useState } from "react";
import { POSITIONS, RANKS } from "../catalog";
import { average, strength } from "../../core/world";
import {
  applyMilitaryOffice,
  beginCareerBattle,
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
    [tab, setTab] = useState("office"),
    [amount, setAmount] = useState(200),
    [food, setFood] = useState(1000),
    [chosen, setChosen] = useState<string[]>([]);
  const ids = chosen.filter((id) => m.office?.authorizedArmyIds.includes(id));
  const commanded = m.armies.filter((a) =>
    m.office?.authorizedArmyIds.includes(a.id),
  );
  const vacancies = [
    ...(
      s.expansion?.government?.vacancies.filter(
        (v) => !v.filled && v.expiresMonth >= s.month,
      ) ?? []
    ).map((v) => ({ id: v.id, positionId: v.positionId })),
    ...s.appointments.filter((o) => o.expiresMonth >= s.month),
  ];
  return (
    <>
      <div className="career-page-intro">
        <h3>边军军务 · {m.office?.title ?? "军职申请"}</h3>
        <p>
          官品 {RANKS.find((r) => r.id === s.player.rankId)?.name} · 统率{" "}
          {s.player.abilities.leadership} · 军功 {s.player.militaryMerit}
          。军队隶属朝廷，任书决定本次可调军团。
        </p>
      </div>
      <div className="career-button-row" role="tablist" aria-label="军务卷宗">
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
          军费 <b>{s.treasury.military} 两</b>
        </span>
        <span>
          军粮 <b>{m.stores.food.toFixed(0)} 份</b>
        </span>
        <span>
          后备新兵 <b>{m.stores.recruits} 人</b>
        </span>
        <span>
          国库 <b>{s.treasury.national} 两</b>
        </span>
      </div>
      {tab === "office" && (
        <>
          <p className="career-meeting-line">
            军中长史：“从九可以申请军需；领军须从八资格、统率达标、现职六个月。任命后移交文职，军功与政绩各自入册。”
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
          </div>
          {m.office && (
            <>
              <p className="career-hint">
                任书：{m.office.id} · 自第{m.office.appointedMonth}月任职 · 授权
                {m.office.authorizedArmyIds.length}支军团 · 上级准拨上限
                {m.office.monthlyBudget}两 /
                月。初始军费为零，拨款实扣国库；每月只能核拨一次。
              </p>
              <div className="career-button-row">
                <label>
                  申请拨款{" "}
                  <input
                    aria-label="申请军费"
                    type="number"
                    min="1"
                    max={m.office.monthlyBudget}
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    style={{ width: 100 }}
                  />
                </label>
                <button
                  onClick={() =>
                    update(
                      (w) => requestMilitaryFunding(w, amount),
                      "军费已由国库等额拨入",
                    )
                  }
                >
                  呈请批准拨款 · 1行动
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
                  采购 · {militaryFoodCost(s, food)}两 · 1行动
                </button>
              </div>
              <h4>依法返任文职</h4>
              <p>
                需对应品秩、政务能力、文职履历、信任及季度真实空缺；返任后移交全部军权。
              </p>
              {vacancies.length ? (
                <div className="career-button-row">
                  {vacancies.map((v) => (
                    <button
                      key={v.id}
                      onClick={() =>
                        update(
                          (w) => returnToCivilOffice(w, v.id),
                          "返任文职，军权已移交",
                        )
                      }
                    >
                      申请返任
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
          {commanded.map((a) => (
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
                  {militaryPreparationQuote(s, a.id).trainingFood}粮 / 1行动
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
                  {militaryPreparationQuote(s, a.id).recoveryFood}粮 / 1行动
                </button>
                <button
                  disabled={strength(a) >= 600 || m.stores.recruits <= 0}
                  onClick={() =>
                    update(
                      (w) =>
                        replenishMilitaryArmy(
                          w,
                          a.id,
                          Math.min(50, 600 - strength(a), m.stores.recruits),
                        ),
                      "新兵实扣入营，保留老兵组",
                    )
                  }
                >
                  补员至多50人 · 每人2两/1粮 · 1行动
                </button>
                <label>
                  <input
                    type="checkbox"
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
                <table className="career-table">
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
                </table>
                {a.history.map((h, i) => (
                  <p key={i}>
                    {h.won ? "告捷" : "失利"} · 损失{h.losses}人
                  </p>
                ))}
              </details>
            </article>
          ))}
          {commanded.length > 0 && (
            <>
              <p>
                有限目标：守住苍梧隘，待接防部队到达。真实即时战场可暂停、部署、下令；战中锁定外层月份，胜败均保留战损。军粮需每军团当前人数加200份。
              </p>
              <button
                className="career-primary"
                disabled={!ids.length}
                onClick={() =>
                  update(
                    (w) => beginCareerBattle(w, ids),
                    "奉军令出征，外层月份锁定",
                  )
                }
              >
                签领军令并进入部署 · {ids.length}支军团 · 1行动
              </button>
            </>
          )}
        </>
      )}
      {tab === "reports" &&
        (m.reports.length ? (
          [...m.reports].reverse().map((r) => (
            <article className="career-offer" key={r.requestId}>
              <small>
                第{r.month}月 · {r.requestId}
              </small>
              <h3>{r.won ? "守隘告捷" : "守隘失利"}</h3>
              <p>{r.reason}</p>
              <p>
                军功{r.militaryMerit} · 军粮消耗{r.foodUsed} / 归还
                {r.foodReturned}份
              </p>
              <ul>
                {r.armies.map((a) => (
                  <li key={a.id}>
                    {m.armies.find((b) => b.id === a.id)?.name}：战前{a.before}
                    ，幸存{a.survivors}，战损{a.losses}
                  </li>
                ))}
              </ul>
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
