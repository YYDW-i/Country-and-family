import { timeOf, worldMonth } from "../journey";
import { useEffect, useRef, useState } from "react";
import {
  Coins,
  ChevronDown,
  ChevronRight,
  ScrollText,
  Flag,
  BookOpen,
  Heart,
  Feather,
} from "lucide-react";
import { FOCUSES, POSITIONS, RANKS } from "../catalog";
import { appointmentCandidates } from "../engine";
import { promotionReportGap } from "../government";
import { eventTemplate } from "../eventCatalog";
import { localEncounter } from "../life";
import { promotionMerit } from "../military";
import { eventInOffice, seniorCivil } from "../authority";
import { caseFor, hearingFor } from "../hearings";
import { petitionEchoes } from "../petitions";
import type { CareerState } from "../types";
import { backgrounds } from "./assets";
import { dateLabel } from "./Primitives";

type Props = {
  state: CareerState;
  patchUI: (patch: Partial<CareerState["ui"]>) => void;
};
export function MonthlyGuide({ state: s, patchUI }: Props) {
  const [opened, setOpened] = useState(false),
    toggle = useRef<HTMLButtonElement>(null),
    root = useRef<HTMLDivElement>(null);
  const p = s.player,
    rank = RANKS.find((r) => r.id === p.rankId),
    pos = POSITIONS.find((v) => v.id === p.positionId),
    army = s.expansion!.military.office;
  useEffect(() => {
    if (!opened) return;
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpened(false);
        toggle.current?.focus();
      }
    }
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) setOpened(false);
    }
    window.addEventListener("keydown", escape, true);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      window.removeEventListener("keydown", escape, true);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [opened]);
  useEffect(() => setOpened(false), [s.ui.panel, s.month]);
  return (
    <div ref={root} className="monthly-strip" inert={!!s.ui.panel}>
      <button
        className="monthly-toggle"
        ref={toggle}
        aria-expanded={opened}
        aria-controls="monthly-guide"
        onClick={() => setOpened(!opened)}
      >
        <ScrollText size={17} />
        本月指引
        <ChevronDown size={16} />
      </button>
      {opened && <GuideContents state={s} patchUI={patchUI} />}
      <strong>
        {rank?.name}　
        {[pos?.name, army?.title].filter(Boolean).join(" · ") || "待起用"}
      </strong>
      {FOCUSES.map((f) => (
        <span key={f.id}>
          {f.name} <b>{p.abilities[f.id]}</b>
        </span>
      ))}
      <span>
        信任 <b>{p.trust}</b>
      </span>
      <span>
        健康 <b>{Math.round(p.health)}</b>
      </span>
      <span>
        压力 <b>{Math.round(p.stress)}</b>
      </span>
      <span>
        <Coins size={16} />
        家财 <b>{s.treasury.household} 两</b>
      </span>
    </div>
  );
}
function GuideContents({ state: s, patchUI }: Props) {
  const p = s.player,
    { military: m, government: g, life } = s.expansion!,
    army = m.office;
  const pos = POSITIONS.findIndex((v) => v.id === p.positionId),
    next = pos < 0 ? undefined : POSITIONS[pos + 1];
  const promotion = appointmentCandidates(s).find(
    (o) => o.kind === "promotion",
  );
  const go = (panel: string, id?: string) =>
    patchUI(
      id
        ? {
            panel,
            draft: {
              ...s.ui.draft,
              taskId: id,
              answer: id === s.ui.draft.taskId ? s.ui.draft.answer : "",
            },
          }
        : { panel },
    );
  const events = life.events
    .filter((e) => e.status === "open" && eventInOffice(s, e.templateId))
    .sort((a, b) => a.deadline - b.deadline);
  const tasks = s.tasks.filter((t) =>
    ["pending", "review", "overdue"].includes(t.status),
  );
  const dockets = g.dockets.filter(
    (d) =>
      d.officeId === p.positionId && ["pending", "overdue"].includes(d.status),
  );
  const meet = localEncounter(s),
    echo = petitionEchoes(s);
  const target = next ? promotionReportGap(s, pos + 1) : "";
  const stats: [string, number, number][] = next
    ? [
        ["任期", p.tenure, next.minTenure],
        ["政务", p.abilities.administration, next.minAbility],
        ["信任", p.trust, next.minTrust],
        ["办结", p.completedTasks, next.minCompleted],
      ]
    : [];
  const gap = stats.find(([, v, total]) => v < total);
  const action = (title: string, label: string, panel: string, id?: string) => (
    <button key={id ?? panel} onClick={() => go(panel, id)}>
      <span>{title}</span>
      <small>{label}</small>
      <ChevronRight size={14} />
    </button>
  );
  return (
    <section
      id="monthly-guide"
      aria-label="本月指引"
      style={
        {
          "--scenery":
            "url(" +
            (pos >= 0
              ? backgrounds.court
              : army
                ? backgrounds.camp
                : backgrounds.home) +
            ")",
        } as React.CSSProperties
      }
    >
      <header>
        <small>
          大 晟　 /　{dateLabel(worldMonth(s))}　·　{timeOf(s)}
        </small>
        <h2>
          {life.ending
            ? "生涯已入终章"
            : pos >= 0
              ? next
                ? "仕途 · " + RANKS[pos + 1].name + " " + next.name
                : "官至宰辅"
              : army
                ? "军旅 · " + army.title
                : "闲居 · 待诏"}
        </h2>
        {next && (
          <>
            <div className="guide-progress">
              {stats.map(([name, v, goal]) => (
                <span key={name} data-met={v >= goal}>
                  {name} <b>{v}</b>/{goal}
                  <meter min={0} max={goal} value={Math.min(v, goal)} />
                </span>
              ))}
            </div>
            <p>
              {promotion
                ? "任书已到，任用窗口可接受升迁。"
                : p.discipline >= 3
                  ? "处分未清，先去任用提交申诉。"
                  : gap
                    ? (
                        {
                          任期:
                            "任期还差 " +
                            (gap[2] - gap[1]) +
                            " 月，可继续履职。",
                          政务: "请教或与同僚共事，提高政务。",
                          信任: "办妥急件、与同僚共事，增进信任。",
                          办结:
                            "合格公务还差 " +
                            (gap[2] - gap[1]) +
                            " 件，可亲办或代办。",
                        } as Record<string, string>
                      )[gap[0]]
                    : target || "条件已足，等候下季空缺。"}
              {gap && target ? "　" + target + "。" : ""}
            </p>
          </>
        )}
        {army && (
          <p>
            {army.role === "supply"
              ? army.level < 2
                ? "先转回文职升至从八品，再申请领军。"
                : "领军须从八品、满六个月任期，统率达到 " +
                  (40 + Math.floor(army.level / 2)) +
                  "。"
              : army.level < 17
                ? "军功 " +
                  p.militaryMerit +
                  " / " +
                  promotionMerit(army.level) +
                  "　·　胜战达标后晋为" +
                  RANKS[army.level + 1].name
                : "军职已至正一品"}
          </p>
        )}
      </header>
      {life.ending ? (
        action("回顾本代人生", "终章", "ending")
      ) : (
        <>
          {(!army || pos >= 0) &&
            action(
              promotion ? "接阅升迁任书" : "查阅任书与考绩",
              "季度任用",
              "appointments",
            )}
          {pos >= 0 && (
            <>
              <h4>
                <Feather size={16} />
                本月政务　{tasks.length + dockets.length || "已清"}
              </h4>
              {tasks.map((t) =>
                action(
                  t.title,
                  t.status === "overdue" ? "逾期" : "亲批",
                  "tasks",
                  t.id,
                ),
              )}
              {dockets.map((d) =>
                action(
                  d.title,
                  d.status === "overdue" ? "逾期" : d.urgent ? "急件" : "常务",
                  "government",
                  d.id,
                ),
              )}
              {action(
                caseFor(s.month).title,
                hearingFor(s).filed ? "回看案卷" : "选办 · 听讼",
                "hearing",
              )}
              {echo.map((line) => (
                <p className="ink-echo" key={line}>
                  回音　{line}
                </p>
              ))}
            </>
          )}
          {(army || seniorCivil(s)) && (
            <>
              <h4>
                <Flag size={16} />
                {army ? "本月军务" : "兼任资格"}
              </h4>
              {army ? (
                <>
                  {action(
                    "请饷与采买",
                    "军粮 " + m.stores.food + " 份",
                    "military",
                  )}
                  {army.role === "command" &&
                    action(
                      m.monthlyActions.includes("battle-" + s.month)
                        ? "本月已出征 · 回顾战报"
                        : "整备军团与出征",
                      "可调 " + army.authorizedArmyIds.length + " 营",
                      "military-orders",
                    )}
                </>
              ) : (
                action("请领兼任军职", "正三品起", "military")
              )}
            </>
          )}
          <h4>
            <BookOpen size={16} />
            事件与相逢　·　自选
          </h4>
          {meet &&
            action(meet.title + " · " + meet.name, "结缘 · 1 时段", "family")}
          {events.map((e) =>
            action(
              eventTemplate(e.templateId)?.title ?? "见闻",
              e.deadline === s.month
                ? "本月截止"
                : "余 " + (e.deadline - s.month) + " 月",
              "events",
              e.id,
            ),
          )}
          {!meet && !events.length && <p>今日无新信，闲时可回家走走。</p>}
          <footer>
            <Heart size={15} /> {action("家书与亲情", "家庭", "family")}
            {action("月末结算", "预览", "month")}
          </footer>
        </>
      )}
    </section>
  );
}
