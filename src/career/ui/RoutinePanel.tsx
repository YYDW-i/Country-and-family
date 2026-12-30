import { worldMonth } from "../journey";
import { useMemo, useState } from "react";
import { previewRoutine } from "../routine";
import type { CareerState } from "../types";
import { dateLabel } from "./Primitives";
export function RoutinePanel({
  state,
  apply,
  open,
}: {
  state: CareerState;
  apply: (s: CareerState) => void;
  open: (p: string) => void;
}) {
  const [months, setMonths] = useState<0 | 3>(0),
    [repair, setRepair] = useState(false);
  const { next, receipts, stop, cost, skipped } = useMemo(
    () => previewRoutine(state, months, repair),
    [state, months, repair],
  );
  const elapsed = next.month - state.month;
  return (
    <>
      <h3>请幕僚打理常务</h3>
      <p>
        幕僚可办对账、来文、听证、巡查和堤工。乡民所请会优先改善较低的一项，平分时选第一项。人事、调粮和朝议留给你。同一次升堂可连办多件，退堂后转入晌午。
      </p>
      <div className="career-segment">
        <button aria-pressed={!months} onClick={() => setMonths(0)}>
          只办本月 · 清晨同办
        </button>
        <button aria-pressed={!!months} onClick={() => setMonths(3)}>
          安度一季 · 最多三个月
        </button>
      </div>
      <p>
        <label>
          <input
            type="checkbox"
            checked={repair}
            onChange={(e) => setRepair(e.target.checked)}
          />{" "}
          堤工分期修缮，每次 80 两。留空则上呈请援，巡查每次用县库 9 两。
        </label>
      </p>
      <div className="career-result">
        预计办妥 {receipts.length} 件　·　公款支出 {cost} 两　·　
        {dateLabel(worldMonth(next))} 余 {next.ap} 个时段
      </div>
      {elapsed > 0 && (
        <p>
          将结算 {elapsed} 个月，期间剩余时段不保留。家财{" "}
          {state.treasury.household} → {next.treasury.household} 两，信任{" "}
          {state.player.trust} → {next.player.trust}。错过 {skipped}{" "}
          条到期见闻。
        </p>
      )}
      {stop && <p className="career-notice">暂停缘由　{stop}</p>}
      <div className="career-button-row">
        <button
          className="career-primary"
          disabled={!receipts.length && !elapsed}
          onClick={() => apply(next)}
        >
          照此办理{elapsed ? "并推进 " + elapsed + " 个月" : ""}
        </button>
        <button onClick={() => open("government")}>亲自阅卷</button>
        <button onClick={() => open("appointments")}>查看任书</button>
      </div>
      {receipts.length > 0 && (
        <details open={!elapsed}>
          <summary>逐件查看拟办结果</summary>
          {receipts.map((r, i) => (
            <p key={i}>{r}</p>
          ))}
        </details>
      )}
    </>
  );
}
