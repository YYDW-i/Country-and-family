import { portraits, backgrounds } from "./assets";
import { Scale, BookmarkCheck, MessageCircle } from "lucide-react";
import { caseFor, hearingFor, hearCase, ruling } from "../hearings";
import type { GovernmentWorkbenchProps } from "../governmentTypes";
import { governmentLevel, governmentState } from "../government";
import { onDuty } from "../workday";
export function HearingRoom({
  state: s,
  update,
  patchUI,
}: GovernmentWorkbenchProps) {
  const c = caseFor(s.month),
    h = hearingFor(s),
    g = governmentState(s);
  const atOffice = g.locationId === g.officeLocationId;
  const act = (move: Parameters<typeof hearCase>[1]) =>
    update((w) => hearCase(w, move), "");
  const past = g.hearings?.find((v) => v.month === s.month - 1 && v.filed);
  return (
    <section className="hearing-room">
      <header>
        <Scale size={32} />
        <div>
          <h3>{c.title}</h3>
          <p>{c.brief}</p>
        </div>
        <button onClick={() => patchUI({ panel: "government" })}>
          返回公署
        </button>
      </header>
      {past && (
        <details>
          <summary>上月回访 · {caseFor(past.month).title}</summary>
          {caseFor(past.month).after}
        </details>
      )}
      <h4>
        一　听取口供 <small>选两份能互相印证的证物　{h.pins.length} / 2</small>
      </h4>
      <div className="witness-row">
        {c.statements.map(([name, object, quote], i) => {
          const asked = h.questioned.includes(i),
            pin = h.pins.includes(i);
          return (
            <article key={i} className={pin ? "pinned" : ""}>
              <div
                className="witness-face"
                style={{ backgroundImage: "url(" + backgrounds.office + ")" }}
              >
                <img
                  src={
                    portraits[
                      [
                        "ordinary-elder",
                        "ordinary-scholar",
                        "ordinary-artisan",
                        "ordinary-clerk",
                      ][i % 4]
                    ]
                  }
                  alt=""
                />
                <b>{name}</b>
              </div>
              <p>{asked || h.filed ? "“" + quote + "”" : "尚未问话"}</p>
              {asked || h.filed ? (
                <button
                  aria-pressed={pin}
                  disabled={
                    h.filed || !atOffice || (!pin && h.pins.length >= 2)
                  }
                  onClick={() => act({ type: "pin", index: i })}
                >
                  <BookmarkCheck size={16} />
                  {pin ? "已采信" : "采信"} · {object}
                </button>
              ) : (
                <button
                  disabled={!atOffice}
                  onClick={() => act({ type: "ask", index: i })}
                >
                  <MessageCircle size={16} />
                  询问{name}
                </button>
              )}
            </article>
          );
        })}
      </div>
      <h4>
        二　拟定处置{" "}
        <small>
          {governmentLevel(s) < 3
            ? "依任书整理证据，上呈县令复核"
            : "据供词与物证签署意见"}
        </small>
      </h4>
      <div className="findings">
        {c.findings.map((v, i) => (
          <button
            key={i}
            disabled={h.filed || !atOffice}
            aria-pressed={h.finding === i}
            onClick={() => act({ type: "find", index: i })}
          >
            {["甲", "乙", "丙"][i]}　{v}
          </button>
        ))}
      </div>
      {h.filed ? (
        <div className="case-ruling">
          <strong>{ruling(h)}</strong>
          <div>
            {c.reason}
            <br />
            <small>
              {ruling(h) === "据实采纳"
                ? "信任 +2 · 洞察 +2"
                : ruling(h) === "退回复审"
                  ? "信任 −1 · 洞察 +1"
                  : "结论虽对，旁证未齐 · 洞察 +1"}
            </small>
          </div>
        </div>
      ) : (
        <footer>
          <span>
            {!atOffice
              ? "请先返回任职地问案"
              : !onDuty(s) && !s.ap
                ? "本月已无行动点办理首件公务"
                : "本月选办 · 问话与采证不耗点，未办下月换案"}
          </span>
          <button
            disabled={
              !atOffice ||
              h.pins.length !== 2 ||
              h.finding === null ||
              (!onDuty(s) && !s.ap)
            }
            className="career-primary"
            onClick={() => act({ type: "file" })}
          >
            {onDuty(s) ? "呈交案卷" : "呈交案卷 · 1 点"}
          </button>
        </footer>
      )}
    </section>
  );
}
