import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Building2,
  Map,
  Users,
  ScrollText,
  Save,
  Menu,
  ChevronRight,
  CircleHelp,
  ArrowLeft,
  Coins,
  Scale,
  Stamp,
  Scroll,
  Flag,
  Dices,
  Route,
  Notebook,
  Landmark,
  House,
  CalendarDays,
} from "lucide-react";
import type { CareerState } from "../types";
import { onDuty, startDuty } from "../workday";
import { createFullCareer as createCareer, upgradeCareer } from "../fullCareer";
import { onGovernmentAppointment, GOVERNMENT_LOCATIONS } from "../government";
import { GovernmentWorkbench } from "./GovernmentWorkbench";
import { LifeWorkbench } from "./LifeWorkbench";
import { MilitaryWorkbench } from "./MilitaryWorkbench";
import { CareerBattleView } from "./CareerBattleView";
import { POSITIONS, RANKS } from "../catalog";
import { saveCareerSlot } from "../persistence";
import { CharacterCreation } from "./CharacterCreation";
import { backgrounds, portraits, portraitForPerson } from "./assets";
import { Dialogue, WorkWindow, dateLabel } from "./Primitives";
import {
  TaskWorkbench,
  BudgetWorkbench,
  MonthWorkbench,
  AppointmentWorkbench,
  RecordWorkbench,
  LedgerWorkbench,
} from "./Workbench";
import { SavePanel } from "./SavePanel";
import { HearingRoom } from "./HearingRoom";
import { caseFor, hearingFor } from "../hearings";
import "./career.css";
import "./court.css";

const panelNames: Record<string, string> = {
  hearing: "听讼堂",
  tasks: "案牍核验",
  budget: "地方治理预算",
  month: "月末结算",
  appointments: "官员任用",
  person: "人物会面",
  record: "生涯档案",
  ledger: "钱粮账本",
  save: "生涯卷宗",
  menu: "生涯菜单",
  help: "入仕指引",
  government: "公署事务与行旅",
  travel: "行旅与任书",
  family: "家书与灯火",
  events: "人物与世事",
  minigames: "案头游艺",
  military: "出将入相",
  ending: "生涯终章",
  "person-life": "人物会面与任用",
};
export function CareerApp({ onExit }: { onExit: () => void }) {
  const [state, setState] = useState<CareerState | null>(null),
    [entryLoad, setEntryLoad] = useState(false),
    [toast, setToast] = useState(""),
    [peopleFilter, setPeopleFilter] = useState("all");
  const stateRef = useRef(state);
  const battleEpoch = useRef(0);
  stateRef.current = state;
  const savedPanelRef = useRef("");
  const message = useCallback((text: string) => setToast(text), []);
  const patchUI = useCallback(
    (patch: Partial<CareerState["ui"]>) =>
      setState((s) => {
        if (!s) return s;
        if (patch.panel === "save" && s.ui.panel !== "save")
          savedPanelRef.current = s.ui.panel;
        return { ...s, ui: { ...s.ui, ...patch } };
      }),
    [],
  );
  const open = (panel: string) => patchUI({ panel });
  const close = useCallback(() => {
    setEntryLoad(false);
    setState((s) =>
      s
        ? {
            ...s,
            ui: {
              ...s.ui,
              panel: s.ui.panel === "save" ? savedPanelRef.current : "",
            },
          }
        : s,
    );
  }, []);
  const update = (fn: (state: CareerState) => CareerState, text: string) => {
    const live = stateRef.current;
    if (!live) return;
    try {
      const raw = fn(live);
      const next =
        raw.expansion &&
        raw.expansion.government.termOfficeId !== raw.player.positionId
          ? onGovernmentAppointment(raw)
          : raw;
      stateRef.current = next;
      setState(next);
      message(text);
    } catch (e) {
      message(e instanceof Error ? e.message : "暂时无法办理");
    }
  };
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2800);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (stateRef.current?.expansion?.military.pending) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (stateRef.current) patchUI({ panel: "save" });
      }
      if (e.key === "Escape" && !e.defaultPrevented) {
        e.preventDefault();
        if (stateRef.current)
          patchUI({ panel: stateRef.current.ui.panel ? "" : "menu" });
        else setEntryLoad((v) => !v);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [patchUI]);
  const load = (s: CareerState) => {
    s = upgradeCareer(s);
    battleEpoch.current++;
    const safe = {
      ...s,
      ui: {
        ...s.ui,
        panel: ["save", "menu"].includes(s.ui.panel) ? "" : s.ui.panel,
      },
    };
    stateRef.current = safe;
    setState(safe);
    setEntryLoad(false);
    message("卷宗已恢复");
  };
  const month = (s: CareerState) => {
    // 结算先在内存产生完整新状态；存档失败不撤销已完成的月结，也不谎报保存成功。
    const next = { ...s, ui: { ...s.ui, panel: "" } };
    stateRef.current = next;
    setState(next);
    try {
      saveCareerSlot(
        next,
        `auto-${((next.month - 1) % 3) + 1}`,
        `${dateLabel(next.month)}月初`,
      );
      message("月结完成，已自动保存");
    } catch (e) {
      message(
        `月结完成，自动存档失败：${e instanceof Error ? e.message : "存储不可用"}，请导出卷宗`,
      );
    }
  };
  if (!state)
    return (
      <>
        <CharacterCreation
          onCreate={(options) => {
            try {
              const next = createCareer(options);
              setState(next);
              stateRef.current = next;
            } catch (e) {
              message(e instanceof Error ? e.message : "无法创建角色");
            }
          }}
          onLoad={() => setEntryLoad(true)}
          onExit={onExit}
        />
        {entryLoad && (
          <div className="career">
            <WorkWindow title="生涯卷宗" onClose={close} wide>
              <SavePanel state={null} onLoad={load} onMessage={message} />
            </WorkWindow>
          </div>
        )}
        {toast && (
          <div className="career-toast" role="status">
            {toast}
          </div>
        )}
      </>
    );
  const s = state,
    position = POSITIONS.find((p) => p.id === s.player.positionId),
    rank = RANKS.find((r) => r.id === s.player.rankId),
    town = s.ui.scene === "town" || s.ui.scene === "river",
    people = s.ui.scene === "people",
    record = s.ui.scene === "home";
  const location = s.expansion?.government.locationId ?? "linchuan";
  const placeName =
    GOVERNMENT_LOCATIONS.find((p) => p.id === location)?.name ?? "临川县";
  const background = record
    ? backgrounds.home
    : s.ui.scene === "river"
      ? backgrounds.river
      : location === "capital"
        ? backgrounds.court
        : location === "frontier"
          ? backgrounds.camp
          : town
            ? backgrounds.town
            : backgrounds.office;
  const currentTasks = s.tasks.filter(
      (t) =>
        t.month === s.month ||
        ["pending", "review", "overdue"].includes(t.status),
    ),
    pending = currentTasks.filter((t) =>
      ["pending", "review", "overdue"].includes(t.status),
    );
  const dockets =
    s.expansion?.government.dockets.filter(
      (d) => d.month === s.month || ["pending", "overdue"].includes(d.status),
    ) ?? [];
  const pendingCount =
    pending.length +
    dockets.filter((d) => ["pending", "overdue"].includes(d.status)).length;
  const props = { state: s, update, patchUI, onMonth: month };
  const heard = s.expansion && hearingFor(s).filed,
    currentCase = caseFor(s.month);
  const games = () =>
    patchUI({ panel: "minigames", draft: { ...s.ui.draft, taskId: "" } });
  const visits =
    s.expansion?.life.events.filter((e) => e.status === "open").length ?? 0;
  const go = (scene: CareerState["ui"]["scene"]) =>
    patchUI({ scene, panel: "" });
  if (s.expansion?.military.pending)
    return (
      <div className="career-battle-shell">
        <div inert={!!s.ui.panel}>
          <CareerBattleView
            key={battleEpoch.current}
            state={s}
            update={update}
            onSave={(next) => {
              savedPanelRef.current = "";
              stateRef.current = next;
              setState({ ...next, ui: { ...next.ui, panel: "save" } });
            }}
          />
        </div>
        <div className="career">
          {s.ui.panel && (
            <WorkWindow
              title={s.ui.panel === "save" ? "生涯卷宗" : "战役菜单"}
              onClose={close}
              wide
            >
              {s.ui.panel === "save" ? (
                <SavePanel
                  state={{ ...s, ui: { ...s.ui, panel: "" } }}
                  onLoad={load}
                  onMessage={message}
                />
              ) : (
                <div className="career-menu">
                  <button onClick={close}>返回战役</button>
                  <button onClick={() => open("save")}>保存战役断点</button>
                </div>
              )}
            </WorkWindow>
          )}
          {toast && (
            <div className="career-toast" role="status">
              {toast}
            </div>
          )}
        </div>
      </div>
    );
  return (
    <main className={`career career-game scene-${s.ui.scene}`}>
      <header className="career-topbar" inert={!!s.ui.panel}>
        <button
          className="career-brand"
          onClick={() => open("menu")}
          aria-label="打开生涯菜单"
        >
          <span>
            山<br />河
          </span>
          <div>
            <b>山河兵略</b>
            <small>自由模式　·　生涯</small>
          </div>
        </button>
        <div className="career-date" data-testid="career-date">
          <CalendarDays size={18} />
          {dateLabel(s.month)}
          <small>
            大晟 ·{" "}
            {GOVERNMENT_LOCATIONS.find((l) => l.id === location)?.name ??
              "临川县"}
          </small>
        </div>
        <div className="career-top-right">
          <span data-testid="career-ap">
            行动{" "}
            <span className="ap-marks" aria-hidden="true">
              {[1, 2, 3].map((n) => (
                <i key={n} className={s.ap >= n ? "full" : ""} />
              ))}
            </span>{" "}
            <b>{s.ap} / 3</b>
          </span>
          {position && !s.expansion?.life.ending && (
            <button
              className="career-duty"
              data-working={onDuty(s)}
              title="上班扣 1 点，本月再办公务不耗点"
              disabled={!onDuty(s) && !s.ap}
              onClick={() =>
                onDuty(s)
                  ? open("government")
                  : update(startDuty, "已到署。本月再办公务不耗行动点。")
              }
            >
              <Stamp size={17} />
              {onDuty(s) ? "已上班 · 阅卷" : "上班 · 1 点"}
            </button>
          )}
          <button onClick={() => open("save")}>
            <Save size={17} /> 存档 <kbd>Ctrl S</kbd>
          </button>
          <button onClick={() => open("menu")} aria-label="生涯菜单">
            <Menu size={21} />
          </button>
        </div>
      </header>
      <div
        className="career-stage"
        inert={!!s.ui.panel}
        style={{ backgroundImage: `url(${background})` }}
      >
        <div className="career-scene-shade" />
        <nav className="career-nav" aria-label="生涯导航">
          {(
            [
              { id: "office", text: "县署", icon: Building2 },
              { id: "town", text: "县城", icon: Map },
              { id: "people", text: "人物", icon: Users },
              { id: "home", text: "家庭", icon: House },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              aria-pressed={
                s.ui.scene === item.id || (town && item.id === "town")
              }
              onClick={() => go(item.id)}
            >
              <item.icon size={21} strokeWidth={1.4} />
              <span>{item.text}</span>
            </button>
          ))}
          <button onClick={() => open("government")}>
            <Landmark size={19} />
            <span>公署</span>
          </button>
          <button onClick={() => open("events")}>
            <BookOpen size={19} />
            <span>事件</span>
            {visits > 0 && <sup aria-hidden="true">{visits}</sup>}
          </button>
          <button onClick={() => open("military")}>
            <Flag size={19} />
            <span>军务</span>
          </button>
          <button onClick={() => open("ledger")}>
            <Coins size={21} strokeWidth={1.4} />
            <span>钱粮</span>
          </button>
          <button onClick={() => open("help")}>
            <CircleHelp size={21} strokeWidth={1.4} />
            <span>指引</span>
          </button>
        </nav>
        <div className="career-location">
          <small>
            {town
              ? "一方水土 / 烟火人间"
              : people
                ? "以诚相待 / 共理政事"
                : record
                  ? "纪年手卷 / 来路可寻"
                  : "案牍之间 / 初识民生"}
          </small>
          <h1>
            {town
              ? s.ui.scene === "river"
                ? "河堤巡看"
                : `${placeName}${location === "capital" ? "朝堂" : location === "frontier" ? "军营" : "城"}`
              : people
                ? "故人名录"
                : record
                  ? "家书与灯火"
                  : location === "capital"
                    ? "中枢公署"
                    : location === "frontier"
                      ? "边镇军署"
                      : `${placeName}署`}
          </h1>
          <p>
            {s.player.name}{" "}
            <span>
              {rank?.name} · {position?.name ?? "在野"}
            </span>
          </p>
        </div>
        {!people && !record && (
          <>
            <img
              key={town ? "zhuge-liang" : "xiao-he"}
              className="career-scene-person"
              src={portraits[town ? "zhuge-liang" : "xiao-he"]}
              alt={town ? "诸葛亮人物立绘" : "萧何人物立绘"}
            />
            {town ? (
              <>
                <button
                  className="career-hotspot town-office"
                  onClick={() => go("office")}
                >
                  <Building2 size={18} /> 县衙<small>返回案牍</small>
                </button>
                <button
                  className="career-hotspot town-market"
                  onClick={() => open("budget")}
                >
                  <Coins size={18} /> 街市民情<small>地方治理与预算</small>
                </button>
                <button
                  className="career-hotspot town-river"
                  onClick={() =>
                    s.ui.scene === "river" ? open("budget") : go("river")
                  }
                >
                  <Map size={18} />{" "}
                  {s.ui.scene === "river" ? "查看修缮" : "河堤巡看"}
                  <small>修缮与民生</small>
                </button>
              </>
            ) : (
              <>
                <button
                  className="career-hotspot office-ledger"
                  aria-label="核对粮册"
                  onClick={() => {
                    const first =
                      pending.find((t) => t.kind === "ledger") ?? pending[0];
                    patchUI({
                      panel: "tasks",
                      draft: {
                        ...s.ui.draft,
                        taskId: first?.id ?? "",
                        answer: "",
                      },
                    });
                  }}
                >
                  <BookOpen size={18} /> 核对粮册<small>比较账簿与凭证</small>
                </button>
                <button
                  className="career-hotspot office-docs"
                  onClick={() => open("government")}
                >
                  <ScrollText size={18} /> 来文匣<small>办理当月公务</small>
                </button>
                <button
                  className="career-hotspot office-register"
                  onClick={() => open("appointments")}
                >
                  <Users size={18} /> 任书与考绩<small>查看职权与空缺</small>
                </button>
              </>
            )}
            <aside className="career-agenda">
              <small>
                <Scroll size={17} />
                {town ? "地方月报" : "案头待办"}
                <i />
                {town
                  ? "治绩"
                  : !position
                    ? "在军"
                    : onDuty(s)
                      ? "已上班"
                      : "未上班"}
              </small>
              {town ? (
                <>
                  <h3>临川 · 一县之责</h3>
                  {Object.entries(s.county).map(([key, value]) => (
                    <div className="career-county-index" key={key}>
                      <span>
                        {
                          {
                            livelihood: "民生",
                            security: "治安",
                            waterworks: "河工",
                            education: "文教",
                          }[key]
                        }
                      </span>
                      <meter min="0" max="100" value={value} />
                      <b>{value}</b>
                    </div>
                  ))}
                  <button onClick={() => open("budget")}>
                    查看治理预算 <ChevronRight size={13} />
                  </button>
                </>
              ) : (
                <>
                  <h3>
                    {pendingCount
                      ? `${pendingCount} 件公务待办`
                      : "本月案牍已清"}
                  </h3>
                  {(pending.length ? pending : currentTasks)
                    .slice(0, 1)
                    .map((t) => (
                      <button
                        key={t.id}
                        data-done={!pending.includes(t)}
                        onClick={() =>
                          patchUI({
                            panel: "tasks",
                            draft: {
                              ...s.ui.draft,
                              taskId: t.id,
                              answer: t.answer?.toString() ?? "",
                            },
                          })
                        }
                      >
                        <span className={t.urgent ? "urgent" : ""}>
                          {!pending.includes(t) ? "毕" : t.urgent ? "急" : "常"}
                        </span>
                        <div>
                          {t.title}
                          <small>
                            {["pending", "review", "overdue"].includes(t.status)
                              ? `截止 ${dateLabel(t.dueMonth)}`
                              : "已办理 · 查看回执"}
                          </small>
                        </div>
                        <ChevronRight size={13} />
                      </button>
                    ))}
                  {[...dockets]
                    .sort(
                      (a, b) =>
                        Number(a.status === "completed") -
                        Number(b.status === "completed"),
                    )
                    .slice(0, 2)
                    .map((d) => (
                      <button
                        key={d.id}
                        data-done={d.status === "completed"}
                        onClick={() =>
                          patchUI({
                            panel: "government",
                            draft: { ...s.ui.draft, taskId: d.id },
                          })
                        }
                      >
                        <span className={d.urgent ? "urgent" : ""}>
                          {d.status === "completed"
                            ? "毕"
                            : d.urgent
                              ? "急"
                              : "常"}
                        </span>
                        <div>
                          {d.title}
                          <small>
                            {d.status === "completed"
                              ? "已结案"
                              : d.status === "overdue"
                                ? "逾期 · 待复查"
                                : d.kind === "priority"
                                  ? "排定先后 · 签批分流"
                                  : d.kind === "evidence"
                                    ? "核验证物 · 听取证言"
                                    : "截止 " + dateLabel(d.dueMonth)}
                          </small>
                        </div>
                        <ChevronRight size={13} />
                      </button>
                    ))}
                </>
              )}
              {!town && position && !s.expansion?.life.ending && (
                <button className="case-link" onClick={() => open("hearing")}>
                  <Scale size={21} />
                  <div>
                    {heard ? "回看案卷" : "升堂断案"}
                    <small>{currentCase.title}</small>
                  </div>
                  <ChevronRight size={16} />
                </button>
              )}
              <div className="career-agenda-foot">
                家财 {s.treasury.household} 两
                <span>县库 {s.treasury.county} 两</span>
              </div>
            </aside>
            <Dialogue
              name={town ? "诸葛亮" : "萧何"}
              role={town ? "地方政务顾问" : "县署度支顾问 · 历史名臣"}
              lines={
                town
                  ? [
                      "治一县如理丝。先听民情，再量财力，方可议定赈济与河工。",
                      "书办不可越权动用县库。待任书授权后，每一笔支出都要留下凭据。",
                    ]
                  : [
                      !position
                        ? "军中有军中的规矩。任书、军粮和出征的事，可以一并在军务里查明。"
                        : onDuty(s)
                          ? "今日已点过卯。余下的公务只管一并办了，闲时也可走走街巷。"
                          : s.month > 1
                            ? "堂前有人递状，案名《" +
                              currentCase.title +
                              "》。先听几句口供，再看哪两样证物能对得上。"
                            : "新任书办到了。案上的粮册与仓单尚有出入，请先核对，再将差额如实报来。",
                      visits
                        ? "街上又有新鲜事。去游艺阁坐坐，也许有人正等着你搭把手。"
                        : "本月到署一次，案上的公事便可一并办完。留些时间走一趟街市，也好听听百姓的说法。",
                    ]
              }
              actions={
                <button
                  onClick={() => {
                    patchUI({
                      selectedPersonId: town ? "zhuge-liang" : "xiao-he",
                      panel: "person-life",
                    });
                  }}
                >
                  当面请教 <ChevronRight size={13} />
                </button>
              }
            />
          </>
        )}
        {people && (
          <section className="career-people-page">
            <div className="career-people-heading">
              <p>跨时代架空同世 · 能力与关系源于当前生涯</p>
              <span>已相识 {s.people.filter((p) => p.met).length} 人</span>
            </div>
            <div className="career-people-filters">
              {[
                ["all", "全部相识"],
                ["colleagues", "同僚"],
                ["historical", "名臣名将"],
                ["advisers", "幕僚"],
                ["generals", "将领"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  aria-pressed={peopleFilter === id}
                  onClick={() => setPeopleFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="career-people-grid">
              {s.people
                .filter(
                  (p) =>
                    p.met &&
                    (peopleFilter === "all" ||
                      (peopleFilter === "historical" && p.historical) ||
                      (peopleFilter === "colleagues" && !p.historical) ||
                      (peopleFilter === "advisers" &&
                        s.expansion?.life.hires.some(
                          (h) => h.personId === p.id && h.role === "adviser",
                        )) ||
                      (peopleFilter === "generals" &&
                        s.expansion?.life.hires.some(
                          (h) => h.personId === p.id && h.role === "general",
                        ))),
                )
                .map((p) => (
                  <button
                    key={p.id}
                    aria-label={`会面${p.name}`}
                    onClick={() =>
                      patchUI({ selectedPersonId: p.id, panel: "person-life" })
                    }
                  >
                    <img src={portraitForPerson(p)} alt={`${p.name}肖像`} />
                    <div>
                      <small>
                        {p.historical ? "历史名臣 / 已相识" : "同僚"}
                      </small>
                      <h2>{p.name}</h2>
                      <p>{p.specialty.split("：")[0]}</p>
                      <span>
                        信任 {p.trust} · 好感 {p.affection}
                      </span>
                    </div>
                    <ChevronRight size={20} />
                  </button>
                ))}
            </div>
            <p className="career-people-note">
              请教与共事依照可用时间与行动点结算。未相识人物不会公开详细能力。
            </p>
            <details className="career-discover">
              <summary>寻访本地来客与尚未共事的同僚</summary>
              <div className="career-colleague-list">
                {s.people
                  .filter(
                    (p) =>
                      !p.met &&
                      p.availableMonth <= s.month &&
                      p.location ===
                        (GOVERNMENT_LOCATIONS.find((l) => l.id === location)
                          ?.name ?? "临川县"),
                  )
                  .map((p) => (
                    <button
                      key={p.id}
                      onClick={() =>
                        patchUI({
                          selectedPersonId: p.id,
                          panel: "person-life",
                        })
                      }
                    >
                      拜访{p.name} ·{" "}
                      {p.historical ? "闻名而未相识" : "本地同僚"}
                    </button>
                  ))}
              </div>
            </details>
            <details>
              <summary>查看已相识同僚名册</summary>
              <div className="career-colleague-list">
                {s.people
                  .filter((p) => p.met && !portraits[p.id])
                  .map((p) => (
                    <button
                      key={p.id}
                      onClick={() =>
                        patchUI({
                          selectedPersonId: p.id,
                          panel: "person-life",
                        })
                      }
                    >
                      {p.name} · {p.location} · {p.personality}
                    </button>
                  ))}
              </div>
            </details>
          </section>
        )}
        {record && (
          <>
            <img
              className="career-scene-person"
              src={portraits["ordinary-elder"]}
              alt="家中长辈立绘"
            />
            <button
              className="career-hotspot office-ledger"
              onClick={() => open("family")}
            >
              <BookOpen size={18} /> 家书与亲属<small>陪伴、婚育与教养</small>
            </button>
            <button
              className="career-hotspot office-register"
              onClick={() => open("record")}
            >
              纪年手卷<small>查看生涯履历</small>
            </button>
            <Dialogue
              name="家中长辈"
              role="一家灯火"
              lines={[
                "外头的公事要紧，家里的灯火也等你归来。想说的话，莫都留在家书里。",
                "陪伴、看病、教养与迁居，都从家财支出。愿这一程山河，家人与初心都在。",
              ]}
              actions={
                <button onClick={() => open("family")}>
                  入内叙话 <ChevronRight size={13} />
                </button>
              }
            />
          </>
        )}
      </div>
      <footer className="career-footer" inert={!!s.ui.panel}>
        <span>
          <i /> {s.player.name}{" "}
          <small>
            {position?.name ?? s.expansion?.military.office?.title ?? "在野"}
          </small>
        </span>
        <nav aria-label="生涯常用">
          <button onClick={games}>
            <Dices />
            游艺阁
          </button>
          <button onClick={() => open("travel")}>
            <Route />
            行旅
          </button>
          <button onClick={() => open("appointments")}>
            <Stamp />
            任用
          </button>
          <button onClick={() => open("record")}>
            <Notebook />
            履历
          </button>
        </nav>
        <button
          onClick={() => open(s.expansion?.life.ending ? "ending" : "month")}
        >
          {s.expansion?.life.ending ? "回顾终章" : "月末结算"}{" "}
          <ChevronRight size={18} />
        </button>
      </footer>
      {s.ui.panel && (
        <WorkWindow
          key={s.ui.panel}
          title={panelNames[s.ui.panel] ?? "政务工作窗"}
          subtitle={`${dateLabel(s.month)} / ${s.player.name} · ${position?.name ?? "在野"}`}
          onClose={close}
          wide={[
            "hearing",
            "tasks",
            "save",
            "person",
            "person-life",
            "government",
            "travel",
            "military",
            "minigames",
            "family",
            "events",
            "ending",
          ].includes(s.ui.panel)}
        >
          {s.ui.panel === "hearing" ? (
            <HearingRoom {...props} />
          ) : ["government", "travel", "government-reports"].includes(
              s.ui.panel,
            ) ? (
            <GovernmentWorkbench {...props} />
          ) : [
              "family",
              "events",
              "minigames",
              "ending",
              "person-life",
              "person",
            ].includes(s.ui.panel) ? (
            <LifeWorkbench {...props} />
          ) : s.ui.panel === "military" ? (
            <MilitaryWorkbench {...props} />
          ) : s.ui.panel === "tasks" ? (
            <TaskWorkbench {...props} />
          ) : s.ui.panel === "budget" ? (
            <BudgetWorkbench {...props} />
          ) : s.ui.panel === "month" ? (
            <MonthWorkbench {...props} />
          ) : s.ui.panel === "appointments" ? (
            <AppointmentWorkbench {...props} />
          ) : s.ui.panel === "record" ? (
            <RecordWorkbench {...props} />
          ) : s.ui.panel === "ledger" ? (
            <LedgerWorkbench {...props} />
          ) : s.ui.panel === "save" ? (
            <SavePanel
              state={{ ...s, ui: { ...s.ui, panel: savedPanelRef.current } }}
              onLoad={load}
              onMessage={message}
              onNameChange={(name) =>
                patchUI({ draft: { ...s.ui.draft, saveName: name } })
              }
            />
          ) : s.ui.panel === "menu" ? (
            <div className="career-menu">
              <button className="career-primary" onClick={close}>
                继续生涯 <ChevronRight size={17} />
              </button>
              <button onClick={() => open("save")}>保存 / 读取生涯卷宗</button>
              <button onClick={() => open("help")}>入仕指引</button>
              <button onClick={() => open("record")}>生涯履历</button>
              <button onClick={() => open("travel")}>五地行旅与调任</button>
              <button onClick={games}>游艺阁 · 六类小游戏</button>
              <button onClick={() => open("ending")}>王朝局势与生涯终章</button>
              <button
                onClick={() => {
                  if (window.confirm("返回主菜单？请先保存需要保留的进度。"))
                    onExit();
                }}
              >
                <ArrowLeft size={17} /> 返回主菜单
              </button>
            </div>
          ) : (
            <>
              <h3>从案牍开始，走进一方山河</h3>
              <ol className="career-guide">
                <li>
                  点击场景中的粮册或来文匣，对照账面、实核与原始凭证，输入差额并提交。
                </li>
                <li>
                  每月三点行动。上班或首次办公扣一点，本月核账、复查、办案、签批与公务事件共享这一次。交往、家庭、差旅和军务单独计费。
                </li>
                <li>
                  月末先核对账本预览，确认后推进月份；俸禄与事件收益均不会重复发放。
                </li>
                <li>
                  季度刷新任用空缺。任期、能力、信任与履历达标后，查看任书接受或婉拒。低阶不得签批县库。
                </li>
                <li>
                  顶部存档、Ctrl+S 或 Esc
                  菜单随时可用。可保留10份手动卷宗和3份自动卷宗。
                </li>
              </ol>
              <p className="career-notice">
                公务包含核验、排序、听证、巡查、工程与朝议；家财、公款、军费分账。到公署查看职责材料，在事件与人物会面中选择如何行事。名臣特长须合法聘任并分派职责后才生效；军职、战役与终章入口遵照任书和局势开放。
              </p>
            </>
          )}
        </WorkWindow>
      )}
      {toast && (
        <div className="career-toast" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}
