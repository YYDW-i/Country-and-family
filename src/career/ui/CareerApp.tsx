import { worldMonth, officeCities } from "../journey";
import { RouteMap } from "./RouteMap";
import { Estate, Scenery } from "./Scenes";
import { courtAccess } from "./PersonalScroll";
import { SceneHeader, PersonalScroll, CourtSituation } from "./PersonalScroll";
import { PersonPortrait } from "./PersonPortrait";
import { MonthlyGuide } from "./MonthlyGuide";
import { eventInOffice, militaryAccess, panelInOffice } from "../authority";
import { petitionFor } from "../petitions";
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
  Shield,
} from "lucide-react";
import type { CareerState } from "../types";
import { RoutinePanel } from "./RoutinePanel";
import { onDuty } from "../workday";
import { upgradeCareer } from "../fullCareer";
import { startPath } from "../origins";
import { OriginView } from "./OriginView";
import { onGovernmentAppointment, GOVERNMENT_LOCATIONS } from "../government";
import { GovernmentWorkbench } from "./GovernmentWorkbench";
import { LifeWorkbench } from "./LifeWorkbench";
import { MilitaryWorkbench } from "./MilitaryWorkbench";
import { CareerBattleView } from "./CareerBattleView";
import { POSITIONS, RANKS } from "../catalog";
import { saveCareerSlot } from "../persistence";
import { CharacterCreation } from "./CharacterCreation";
import { backgrounds, portraits } from "./assets";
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
import "./origins.css";
import "./scenes.css";
import "./dynasty.css";
import "./journeys.css";
import "./enlistment.css";
import "./cityScape.css";
import "./seasons.css";

const panelNames: Record<string, string> = {
  relatives: "家中名册",
  palace: "皇城 · 丹墀",
  gongyuan: "贡院 · 榜亭",
  profile: "个人属性",
  court: "朝廷局势",
  routine: "常务代办",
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
  "military-orders": "军令与战报",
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
        `${dateLabel(worldMonth(next))}初`,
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
          onCreate={(options, path) => {
            try {
              const next = startPath(options, path);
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
  if (state.prologue)
    return (
      <div className="career">
        <OriginView
          state={state}
          key={battleEpoch.current}
          open={open}
          change={(next, checkpoint) => {
            stateRef.current = next;
            setState(next);
            if (checkpoint)
              try {
                saveCareerSlot(
                  next,
                  "auto-1",
                  next.player.name + " · " + checkpoint,
                );
              } catch {
                message("已推进，但自动保存失败，请手动导出卷宗");
              }
          }}
        />
        {state.ui.panel && (
          <WorkWindow
            title={panelNames[state.ui.panel] ?? "生涯菜单"}
            subtitle={state.player.name + " · 自由生涯"}
            onClose={close}
            wide
          >
            {state.ui.panel === "profile" || state.ui.panel === "relatives" ? (
              <PersonalScroll
                state={state}
                family={state.ui.panel === "relatives"}
              />
            ) : state.ui.panel === "save" ? (
              <SavePanel
                state={{ ...state, ui: { ...state.ui, panel: "" } }}
                onLoad={load}
                onMessage={message}
                onNameChange={(saveName) =>
                  patchUI({ draft: { ...state.ui.draft, saveName } })
                }
              />
            ) : (
              <div className="career-menu">
                <button onClick={close}>继续启程</button>
                <button onClick={() => open("save")}>
                  保存 / 读取生涯卷宗
                </button>
                <button
                  onClick={() => {
                    if (window.confirm("重新选择出身？未保存的进度将丢失。")) {
                      setState(null);
                      stateRef.current = null;
                    }
                  }}
                >
                  重选来路
                </button>
                <button
                  onClick={() => {
                    if (window.confirm("返回主菜单？请先保存需要保留的进度。"))
                      onExit();
                  }}
                >
                  返回主菜单
                </button>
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
  const armyOffice = s.expansion?.military.office;
  const armyOnly = !!armyOffice && !position;
  const inCamp = !!armyOffice && !position && !town && !people && !record;
  const season = Math.floor(((worldMonth(s) - 1) % 12) / 3);
  const background = inCamp
    ? backgrounds.camp
    : record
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
      (d) =>
        d.officeId === s.player.positionId &&
        d.status !== "handed-over" &&
        (d.month === s.month || ["pending", "overdue"].includes(d.status)),
    ) ?? [];
  const pendingCount =
    pending.length +
    dockets.filter((d) => ["pending", "overdue"].includes(d.status)).length;
  const frontTask = pending[0] ?? currentTasks[0],
    petition = petitionFor(frontTask);
  const props = { state: s, update, patchUI, onMonth: month };
  const heard = s.expansion && hearingFor(s).filed,
    currentCase = caseFor(s.month);
  const games = () =>
    patchUI({ panel: "minigames", draft: { ...s.ui.draft, taskId: "" } });
  const visits =
    s.expansion?.life.events.filter(
      (e) => e.status === "open" && eventInOffice(s, e.templateId),
    ).length ?? 0;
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
                <>
                  <SavePanel
                    state={{ ...s, ui: { ...s.ui, panel: "" } }}
                    onLoad={load}
                    onMessage={message}
                  />
                  <div className="career-button-row">
                    <button
                      onClick={() => {
                        if (
                          window.confirm(
                            "已手动保存战役断点？返回主菜单不会另存进度。",
                          )
                        )
                          onExit();
                      }}
                    >
                      返回主菜单
                    </button>
                  </div>
                </>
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
    <main
      data-hour={s.ap}
      className={`career career-game life-frame official-life scene-${s.ui.scene} season-${season}${inCamp ? " camp-scene in-red" : ""}`}
    >
      <SceneHeader
        state={s}
        open={open}
        date={dateLabel(worldMonth(s))}
        place={placeName}
      >
        <button onClick={() => open("atlas")}>
          <Map />
          地图
          {s.voyage?.to
            ? " · " + officeCities.find((a) => a.id === s.voyage?.to)?.name
            : ""}
        </button>
        {position && !s.expansion?.life.ending && (
          <button
            className="career-duty"
            data-working={onDuty(s)}
            title="预览代办结果，可一次推进至多三个月"
            onClick={() => open("routine")}
          >
            <Stamp size={17} /> 常务代办
          </button>
        )}
      </SceneHeader>
      {s.expansion && <MonthlyGuide state={s} patchUI={patchUI} />}
      <div
        className="career-stage"
        inert={!!s.ui.panel}
        style={{ backgroundImage: `url(${background})` }}
      >
        {location === "capital" && s.ui.scene === "town" && (
          <Scenery area={3} />
        )}
        <div className="career-scene-shade" />
        <div className="watch-sky" />
        {!record && (
          <nav className="career-nav districts" aria-label="生涯导航">
            {(
              [
                {
                  id: "office",
                  text: location === "capital" ? "公堂" : "县署",
                  icon: Building2,
                },
                {
                  id: "town",
                  text: location === "capital" ? "京师" : "县城",
                  icon: Map,
                },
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
                <span>
                  {item.id === "office" && armyOnly ? "军营" : item.text}
                </span>
              </button>
            ))}
            {position && (
              <button onClick={() => open("government")}>
                <Landmark size={19} />
                <span>公署</span>
              </button>
            )}
            <button onClick={() => open("events")}>
              <BookOpen size={19} />
              <span>事件</span>
              {visits > 0 && <sup aria-hidden="true">{visits}</sup>}
            </button>
            {militaryAccess(s) && (
              <button onClick={() => open("military")}>
                <Flag size={19} />
                <span>{armyOffice ? "军务" : "请命"}</span>
              </button>
            )}
            <button onClick={() => open("ledger")}>
              <Coins size={21} strokeWidth={1.4} />
              <span>钱粮</span>
            </button>
            {town && (
              <>
                <button onClick={() => go("river")}>
                  <Map />
                  郊外
                </button>
                <button onClick={() => open("gongyuan")}>
                  <BookOpen />
                  贡院
                </button>
                {location === "capital" && (
                  <button onClick={() => open("palace")}>
                    <Landmark />
                    皇城
                  </button>
                )}
              </>
            )}
          </nav>
        )}
        {!record && (
          <div className="career-location">
            <small>
              {town
                ? "一方水土 / 烟火人间"
                : people
                  ? "以诚相待 / 共理政事"
                  : record
                    ? "纪年手卷 / 来路可寻"
                    : [
                        "春 · 杏雨初晴",
                        "夏 · 荷风入户",
                        "秋 · 金桂飘香",
                        "冬 · 围炉听雪",
                      ][season]}
            </small>
            <h1>
              {town
                ? s.ui.scene === "river"
                  ? "河堤巡看"
                  : location === "capital"
                    ? "京师"
                    : `${placeName}${location === "frontier" ? "军营" : "城"}`
                : people
                  ? "故人名录"
                  : record
                    ? "家书与灯火"
                    : inCamp
                      ? "边军大营"
                      : location === "capital"
                        ? "中枢公署"
                        : location === "frontier"
                          ? "边镇军署"
                          : `${placeName}署`}
            </h1>
            <p>
              {s.player.name}{" "}
              <span>
                {rank?.name} · {position?.name ?? armyOffice?.title ?? "在野"}
              </span>
            </p>
          </div>
        )}
        {!people && !record && (
          <>
            <nav
              className={"duty-desk" + (town ? " town-desk" : "")}
              aria-label={town ? "街巷地点" : "上值案头"}
            >
              {town ? (
                <>
                  <button
                    className="career-hotspot town-office"
                    onClick={() => go("office")}
                  >
                    <Building2 size={18} /> {armyOnly ? "军营" : "县衙"}
                    <small>{armyOnly ? "返回营帐" : "返回案牍"}</small>
                  </button>
                  {position ? (
                    <>
                      <button
                        className="career-hotspot town-market"
                        onClick={() => open("budget")}
                      >
                        <Coins size={18} /> 街市民情
                        <small>地方治理与预算</small>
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
                        className="career-hotspot town-market"
                        onClick={games}
                      >
                        街市游艺<small>逛集散心</small>
                      </button>
                      <button
                        className="career-hotspot town-river"
                        onClick={() => open("travel")}
                      >
                        驿站<small>五地行旅</small>
                      </button>
                    </>
                  )}
                </>
              ) : inCamp ? (
                <>
                  <button
                    className="career-hotspot office-ledger"
                    onClick={() => open("military")}
                  >
                    <Flag size={18} />
                    军令帐<small>军需、整备与出征</small>
                  </button>
                  <button
                    className="career-hotspot office-docs"
                    onClick={() => open("events")}
                  >
                    <BookOpen size={18} />
                    辕门见闻<small>与军中故友相会</small>
                  </button>
                  <button
                    className="career-hotspot office-register"
                    onClick={() => open("family")}
                  >
                    <House size={18} />
                    家书<small>问候亲人</small>
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="career-hotspot office-ledger"
                    aria-label={petition ? frontTask?.title : "核对粮册"}
                    onClick={() => {
                      const first = frontTask;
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
                    <BookOpen size={18} />{" "}
                    {petition ? frontTask?.title : "核对粮册"}
                    <small>
                      {petition ? "听民声 · 定取舍" : "比较账簿与凭证"}
                    </small>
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
              {!town && (
                <>
                  {position && (
                    <button onClick={() => open("budget")}>
                      <Coins size={19} />
                      户房<small>地方预算</small>
                    </button>
                  )}
                  {inCamp && armyOffice.role === "command" && (
                    <button onClick={() => open("military-orders")}>
                      <Shield size={19} />
                      点兵<small>军团整备</small>
                    </button>
                  )}
                  <button onClick={() => open("ledger")}>
                    <Scroll size={19} />
                    账房<small>钱粮收支</small>
                  </button>
                  <button onClick={() => go("town")}>
                    <Map size={19} />
                    {inCamp ? "离营" : "离署"}
                    <small>返回城中</small>
                  </button>
                </>
              )}
            </nav>
            <aside className="career-agenda">
              <small>
                <Scroll size={17} />
                {town ? "地方月报" : inCamp ? "军情简报" : "案头待办"}
                <i />
                {town
                  ? "治绩"
                  : !position
                    ? armyOnly
                      ? "在军"
                      : "待起用"
                    : "每件一时段"}
              </small>
              {town ? (
                <>
                  <h3>{placeName} · 民情</h3>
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
                  {position ? (
                    <button onClick={() => open("budget")}>
                      查看治理预算 <ChevronRight size={13} />
                    </button>
                  ) : (
                    <button onClick={() => open("events")}>
                      听街市见闻 <ChevronRight size={13} />
                    </button>
                  )}
                </>
              ) : inCamp ? (
                <>
                  <h3>
                    {armyOffice.title} · 军功 {s.player.militaryMerit}
                  </h3>
                  <p>
                    授权 {armyOffice.authorizedArmyIds.length} 营　·　军费{" "}
                    {s.treasury.military} 两<br />
                    军粮 {s.expansion!.military.stores.food} 份　·　后备{" "}
                    {s.expansion!.military.stores.recruits} 人
                  </p>
                  <button onClick={() => open("military")}>
                    查看军令与军档 <ChevronRight size={14} />
                  </button>
                  <button onClick={() => open("events")}>
                    营中见闻 · {visits} <ChevronRight size={14} />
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
                              ? `截止 ${dateLabel(worldMonth(s, t.dueMonth))}`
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
                                    : "截止 " +
                                      dateLabel(worldMonth(s, d.dueMonth))}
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
                <span>
                  {armyOnly
                    ? "军费 " + s.treasury.military
                    : "县库 " + s.treasury.county}{" "}
                  两
                </span>
              </div>
            </aside>
            <Dialogue
              name={
                town
                  ? "诸葛亮"
                  : inCamp
                    ? "营中教头"
                    : ["萧何", "掌案吏", "西席", "乡老"][season]
              }
              role={
                town
                  ? armyOnly
                    ? "行旅见闻"
                    : "地方政务顾问"
                  : inCamp
                    ? "边镇 · 军情"
                    : ["度支顾问", "公署 · 文书", "书院 · 民生", "乡里 · 见闻"][
                        season
                      ]
              }
              lines={
                town
                  ? armyOnly
                    ? ["营外也有一番热闹。去街上看看，或给家里带一封信。"]
                    : [
                        "治一县如理丝。先听民情，再量财力，方可议定赈济与河工。",
                        "拨款要看任书的额度。若想知道钱用在了何处，就去翻一翻钱粮账本。",
                      ]
                  : [
                      !position
                        ? armyOffice?.role === "supply"
                          ? "先核准军费，再按需买粮。军需职只管筹饷补给，领军须另获任书。"
                          : "战时先看补给线。请领军令后，守城或攻坚都由你亲自调度。军功够了，朝廷自会加授兵权。"
                        : onDuty(s)
                          ? "今日还想再审几份卷宗，尽管吩咐。若想松快些，也可去游艺阁听听街谈巷议。"
                          : s.month > 1
                            ? "堂前有人递状，案名《" +
                              currentCase.title +
                              "》。先听几句口供，再看哪两样证物能对得上。"
                            : "新官到任，想亲断一案，还是先访访故人？琐事交给上方的「常务代办」，核过清单即可放手。",
                      inCamp
                        ? "若缺粮饷，可先申请军费，再采买军粮。"
                        : [
                            "春耕一到，先看县里还缺不缺种粮。",
                            "汛期怕的是临时抱佛脚，巡查和堤工的回报下月就能见到。",
                            "秋收后若想兴学，不妨到治理预算里看看文教支出。",
                            "岁末风紧，记得给家中捎一封信。",
                          ][season],
                    ]
              }
              actions={
                <button
                  onClick={() => {
                    if (inCamp) return open("military");
                    if (!town && season !== 0) return open("events");
                    patchUI({
                      selectedPersonId: town ? "zhuge-liang" : "xiao-he",
                      panel: "person-life",
                    });
                  }}
                >
                  {inCamp
                    ? "入帐议事"
                    : !town && season !== 0
                      ? "听听见闻"
                      : "当面请教"}{" "}
                  <ChevronRight size={13} />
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
              ]
                .filter(
                  ([id]) =>
                    (id !== "generals" || armyOffice?.role === "command") &&
                    (id !== "advisers" || !!position),
                )
                .map(([id, label]) => (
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
                    <PersonPortrait person={p} />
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
          <Estate
            s={s}
            open={open}
            commit={(n) => update(() => n, "家事已记")}
            exit={() => go("town")}
          />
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
          <button onClick={() => open(armyOnly ? "military" : "appointments")}>
            <Stamp />
            {armyOnly ? "军职" : "任用"}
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
      {s.ui.panel === "atlas" ? (
        <RouteMap
          state={s}
          close={close}
          apply={(n) =>
            update(
              () => ({ ...n, ui: { ...n.ui, panel: "" } }),
              n.voyage?.to ? "已安排行程，下月清晨抵达" : "已撤销行程",
            )
          }
        />
      ) : (
        s.ui.panel && (
          <WorkWindow
            key={s.ui.panel}
            title={
              s.ui.panel === "tasks" && petition
                ? "民间请托"
                : s.ui.panel === "travel" && !position
                  ? "五地行旅"
                  : (panelNames[s.ui.panel] ?? "政务工作窗")
            }
            subtitle={`${dateLabel(worldMonth(s))} / ${s.player.name} · ${position?.name ?? armyOffice?.title ?? "在野"}`}
            onClose={close}
            wide={[
              "profile",
              "court",
              "hearing",
              "tasks",
              "save",
              "person",
              "person-life",
              "government",
              "travel",
              "military",
              "military-orders",
              "minigames",
              "family",
              "events",
              "ending",
            ].includes(s.ui.panel)}
          >
            {s.ui.panel === "palace" || s.ui.panel === "gongyuan" ? (
              <section className="office-gate">
                {s.ui.panel === "palace" ? (
                  location === "capital" && courtAccess(s) ? (
                    <>
                      <Scenery area={3} />
                      <article>
                        <small>京师　／　午门</small>
                        <h2>百官候朝</h2>
                        <p>金水桥上人声渐止，值殿官引你入朝。</p>
                        <button onClick={() => open("court")}>入朝议事</button>
                      </article>
                    </>
                  ) : (
                    <article>
                      <h2>宫门禁行</h2>
                      <p>须亲至京师，且有正三品及以上文武实职。</p>
                      <button onClick={close}>返回</button>
                    </article>
                  )
                ) : (
                  <>
                    <Scenery area={2} />
                    <article>
                      <small>{placeName}　／　贡院</small>
                      <h2>同年旧事</h2>
                      <p>榜亭旁挤满了新来的士子，回想初入仕途的光景。</p>
                      <button onClick={() => open("record")}>
                        翻阅纪年手卷
                      </button>
                    </article>
                  </>
                )}
              </section>
            ) : s.ui.panel === "profile" ? (
              <PersonalScroll state={s} />
            ) : s.ui.panel === "court" ? (
              <CourtSituation state={s} open={open} />
            ) : !panelInOffice(s, s.ui.panel) ? (
              <div className="career-page-intro">
                <h3>分职理事</h3>
                <p>
                  {armyOnly
                    ? "现任军职，政务归文署。可从军职查看转任条件。"
                    : "当前任书没有此项权限。正三品以上文官可请领兼任军职。"}
                </p>
                <div className="career-button-row">
                  <button onClick={close}>
                    回到{armyOnly ? "军营" : "驻地"}
                  </button>
                  <button
                    onClick={() => open(armyOnly ? "military" : "appointments")}
                  >
                    {armyOnly ? "查看军职" : "查看任用与转职"}
                  </button>
                </div>
              </div>
            ) : s.ui.panel === "routine" &&
              position &&
              s.expansion &&
              !s.expansion.life.ending ? (
              <RoutinePanel
                state={s}
                open={open}
                apply={(next) => {
                  if (next.month !== s.month) month(next);
                  else
                    update(
                      () => ({ ...next, ui: { ...next.ui, panel: "" } }),
                      "常务已办，余下行动可自由安排",
                    );
                }}
              />
            ) : s.ui.panel === "hearing" ? (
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
            ) : ["military", "military-orders"].includes(s.ui.panel) ? (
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
                <button onClick={() => open("save")}>
                  保存 / 读取生涯卷宗
                </button>
                <button onClick={() => open("help")}>入仕指引</button>
                <button onClick={() => open("record")}>生涯履历</button>
                <button onClick={() => open("travel")}>五地行旅与调任</button>
                <button onClick={games}>游艺阁 · 六类小游戏</button>
                <button onClick={() => open("ending")}>
                  王朝局势与生涯终章
                </button>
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
                <h3>展开「本月指引」，查看升迁与眼前事</h3>
                <ol className="career-guide">
                  <li>
                    {armyOnly
                      ? "入军令帐请饷、采购军粮、整备军团。战役获胜且军功达标即可晋升。"
                      : "开署先听请托或核验收条，再由来文匣处理各地急报。"}
                  </li>
                  <li>
                    每年十二月，每月清晨、晌午、黄昏、黑夜各可行动一次。
                    {position
                      ? "每件公务占一个时段。顶部「常务代办」可批量处理琐事或安度一季。"
                      : "每月最多出征一次。"}
                    出行请在地图安排，下月清晨抵达。
                  </li>
                  <li>
                    月末先核对账本预览，确认后推进月份；俸禄与事件收益均不会重复发放。
                  </li>
                  <li>
                    季度刷新任用空缺。正三品前文武分职，转任须交接，正三品起凭任书兼领。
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
        )
      )}
      {toast && (
        <div className="career-toast" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}
