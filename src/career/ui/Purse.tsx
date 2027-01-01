import type { CareerState } from "../types";
import { useState } from "react";
import { officeFunds, seatName } from "../mandate";
import { risk, moveSilver, sentence } from "../aid";
import { backgrounds, portraits } from "./assets";
import { silver } from "../vitality";
type Props = { s: CareerState; commit: (n: CareerState) => void };
export function Purse({ s, commit }: Props) {
  const [cash, set] = useState("50"),
    [donating, switchSide] = useState(true),
    [confirm, ask] = useState(false),
    [error, note] = useState("");
  const amount = Number(cash),
    available = donating ? s.treasury.household : officeFunds(s),
    kind = donating ? "支援公库" : "中饱私囊",
    a = s.expansion!.government.affairs;
  return (
    <section
      className="purse-sheet"
      style={{
        backgroundImage:
          "linear-gradient(90deg,#fff5dc 42%,#f9eac790),url(" +
          portraits.archives +
          ")",
      }}
    >
      <h3>
        {seatName(s)}库 {silver(officeFunds(s))} 两　·　家财{" "}
        {silver(s.treasury.household)} 两
      </h3>
      <nav>
        {["支援公库", "中饱私囊"].map((x, i) => (
          <button
            key={x}
            aria-pressed={donating === (i === 0)}
            onClick={() => {
              switchSide(!i);
              ask(false);
              note("");
            }}
          >
            {x}
          </button>
        ))}
      </nav>
      <p>
        {donating
          ? "以家财充公。本月首次捐资有机会获上官赏识，特旨晋两阶。"
          : "御史核查历次亏空。累计赃款 " +
            silver((a?.stolen ?? 0) + (amount > 0 ? amount : 0)) +
            " 两，本次被查风险 " +
            risk((a?.stolen ?? 0) + (amount > 0 ? amount : 0)) +
            "%。"}
      </p>
      <p>
        {donating
          ? a?.donation === s.month || a?.transfer
            ? "本月不再评赏。"
            : "捐资越多越易获荐，最高9%。"
          : "被查将革职，累计五百两可判问斩。信任超过 95 可退赔求情。"}
      </p>
      <label>
        银两{" "}
        <input
          type="number"
          min={1}
          max={available}
          value={cash}
          onChange={(e) => {
            set(e.target.value);
            ask(false);
            note("");
          }}
        />
      </label>
      <p>可用 {silver(available)} 两</p>
      <button
        disabled={
          !Number.isSafeInteger(amount) || amount < 1 || amount > available
        }
        onClick={() => {
          if (!confirm) return ask(true);
          try {
            commit(moveSilver(s, kind, amount));
          } catch (e) {
            note((e as Error).message);
          }
        }}
      >
        {confirm ? "确认" + kind + " " + silver(amount) + " 两" : "核对款项"}
      </button>
      <p role="status">{error}</p>
    </section>
  );
}
export function Inquiry({ s, commit }: Props) {
  const [second, next] = useState(false),
    q = s.expansion!.government.affairs!.inquiry!;
  return (
    <section
      role="dialog"
      aria-label="御史弹劾"
      className="career-film inquiry-film"
      onKeyDown={(e) => e.stopPropagation()}
      style={{
        backgroundImage:
          "linear-gradient(0deg,#161210ed,transparent),url(" +
          backgrounds.court +
          ")",
      }}
    >
      <div>
        <small>都察院　／　封章入奏</small>
        <h2>{second ? "御前听判" : "御史弹劾"}</h2>
        <p>
          {second
            ? s.player.trust > 95
              ? "上官低声道，念你往日忠勤，若能即刻退赔，此事我可代为保奏。"
              : "殿上无人出列。掌刑官展开判牍，候你听旨。"
            : "御史出班，捧出两册账簿。查得库银短缺共 " +
              silver(q.amount) +
              " 两，账下注记，皆有亲押。"}
        </p>
        {!second ? (
          <button autoFocus onClick={() => next(true)}>
            听候发落
          </button>
        ) : (
          <>
            {s.player.trust > 95 && (
              <button
                disabled={s.treasury.household < q.fine}
                onClick={() => commit(sentence(s, true))}
              >
                交钱从宽 · {silver(q.fine)} 两
                {s.treasury.household < q.fine ? "（家财不足）" : ""}
              </button>
            )}
            <button autoFocus onClick={() => commit(sentence(s, false))}>
              {q.amount >= 500 ? "奉旨问斩" : "罢官归田"}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
