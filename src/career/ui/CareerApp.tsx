import { HistoricalText } from "./HistoricalName";
import { PrologueScene } from "./PrologueScene";
import { NamingDialog } from "./House";
import { finishDay } from "../fullCareer";
import { Inquiry } from "./Purse";
import { fullOfficeName } from "../mandate";
import { FestivalView } from "./Festivals";
import { worldMonth, travelCities } from "../journey";
import { RouteMap } from "./RouteMap";
import { Scenery } from "./Scenes";
import { courtAccess } from "./PersonalScroll";
import { SceneHeader, PersonalScroll, CourtSituation } from "./PersonalScroll";
import { MonthlyGuide } from "./MonthlyGuide";
import { panelInOffice } from "../authority";
import { petitionFor } from "../petitions";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Map,
  ChevronRight,
  ArrowLeft,
  Stamp,
  Route,
  Notebook,
} from "lucide-react";
import type { CareerState } from "../types";
import { inSession, startDuty, restOfficial } from "../workday";
import { OfficialTown } from "./OfficialTown";
import { civilPanels } from "../authority";
import "./mandate.css";
import { Passage, passages, type Beat } from "./Passages";

import { advanceFullMonth, upgradeCareer } from "../fullCareer";
import { startPath } from "../origins";
import { OriginView } from "./OriginView";
import { onGovernmentAppointment, travelStop } from "../government";
import { GovernmentWorkbench } from "./GovernmentWorkbench";
import { LifeWorkbench } from "./LifeWorkbench";
import { MilitaryWorkbench } from "./MilitaryWorkbench";
import { CareerBattleView } from "./CareerBattleView";
import { POSITIONS } from "../catalog";
import { saveCareerSlot } from "../persistence";
import { CharacterCreation } from "./CharacterCreation";
import { WorkWindow, dateLabel } from "./Primitives";
import {
  TaskWorkbench,
  AppointmentWorkbench,
  RecordWorkbench,
  LedgerWorkbench,
} from "./Workbench";
import { SavePanel } from "./SavePanel";
import { HearingRoom } from "./HearingRoom";
import "./career.css";
import "./court.css";
import "./origins.css";
import "./scenes.css";
import "./dynasty.css";
import "./journeys.css";
import "./enlistment.css";
import "./cityScape.css";
import "./seasons.css";
import "./lantern.css";
import "./almanac.css";
import "./council.css";
import "./civil.css";

const panelNames: Record<string, string> = {
  relatives: "家中名册",
  palace: "皇城 · 丹墀",
  gongyuan: "贡院 · 榜亭",
  profile: "个人属性",
  court: "朝廷局势",
  hearing: "听讼堂",
  tasks: "案牍核验",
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
  minigames: "亲历其境",
  military: "出将入相",
  "military-orders": "军令与战报",
  ending: "生涯终章",
  "person-life": "人物会面与任用",
};
export function CareerApp({ onExit }: { onExit: () => void }) {
  const [state, setState] = useState<CareerState | null>(null),
    [entryLoad, setEntryLoad] = useState(false),
    [toast, setToast] = useState(""),
    [beats, setBeats] = useState<Beat[]>([]);
  const baseline = useRef<CareerState | null>(null);
  const showPassage = (old: CareerState, n: CareerState) => {
    const base = baseline.current ?? old;
    const list = passages(old, n, base);
    if (list.length) setBeats(list);
    if (worldMonth(n) !== worldMonth(old) || !!old.prologue !== !!n.prologue)
      baseline.current = n;
  };
  const film = beats.length ? (
    <Passage beats={beats} close={() => setBeats([])} />
  ) : null;
  const stateRef = useRef(state);
  const battleEpoch = useRef(0);
  stateRef.current = state;
  const savedPanelRef = useRef("");
  const message = useCallback((text: string) => setToast(text), []);
  const patchUI = useCallback((patch: Partial<CareerState["ui"]>) => {
    let s = stateRef.current;
    if (!s) return;
    if (
      !s.prologue &&
      patch.panel &&
      [...civilPanels, "military-orders", "military"].includes(patch.panel) &&
      panelInOffice(s, patch.panel)
    ) {
      try {
        s = startDuty(s);
      } catch (e) {
        setToast((e as Error).message);
        return;
      }
    }
    if (
      !s.prologue &&
      inSession(s) &&
      patch.panel &&
      ["atlas", "family", "travel"].includes(patch.panel)
    ) {
      setToast("请先退堂，晌午再安排出行或家事。");
      return;
    }
    if (patch.panel === "save" && s.ui.panel !== "save")
      savedPanelRef.current = s.ui.panel;
    const next = { ...s, ui: { ...s.ui, ...patch } };
    stateRef.current = next;
    setState(next);
  }, []);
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
      if (
        inSession(live) &&
        next.ap === 4 &&
        !next.player.positionId &&
        !next.expansion?.military.office
      ) {
        next.ap = 3;
        next.ui.scene = "town";
      }
      if (
        !next.ap &&
        !next.prologue &&
        !next.expansion?.military.pending &&
        !next.expansion?.life.ending
      ) {
        const ended = finishDay(next);
        if (ended.expansion?.military.pending) {
          setBeats([]);
          stateRef.current = ended;
          setState(ended);
          return;
        }
        month(ended);
        return;
      }
      showPassage(live, next);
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
      if (
        stateRef.current?.expansion?.military.pending ||
        stateRef.current?.expansion?.government.affairs?.inquiry
      )
        return;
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
        panel:
          [
            "save",
            "menu",
            "month",
            "routine",
            "budget",
            "government-reports",
          ].includes(s.ui.panel) ||
          (s.ui.panel === "minigames" && !s.ui.draft.taskId)
            ? ""
            : s.ui.panel,
      },
    };
    if (!safe.prologue && !inSession(safe)) {
      if (["people", "office"].includes(safe.ui.scene)) safe.ui.scene = "town";
      if (
        [...civilPanels, "military", "military-orders"].includes(
          safe.ui.panel,
        ) &&
        safe.ap !== 4 &&
        !safe.expansion?.military.pending
      )
        safe.ui.panel = "";
    }
    baseline.current = safe;
    setBeats([]);
    let restored = safe;
    if (
      !safe.prologue &&
      !safe.ap &&
      !safe.expansion?.military.pending &&
      !safe.expansion?.life.ending
    ) {
      const n = finishDay(safe);
      restored = { ...n, ui: { ...n.ui, panel: "" } };
      showPassage(safe, restored);
    } else if (
      !safe.prologue &&
      inSession(safe) &&
      !safe.expansion?.military.pending &&
      !safe.expansion?.life.ending
    )
      restored = startDuty(safe);
    stateRef.current = restored;
    setState(restored);
    setEntryLoad(false);
    message("卷宗已恢复");
  };
  const month = (s: CareerState) => {
    // 结算先在内存产生完整新状态；存档失败不撤销已完成的月结，也不谎报保存成功。
    const next = { ...s, ui: { ...s.ui, panel: "" } };
    if (stateRef.current) showPassage(stateRef.current, next);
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
              baseline.current = next;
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
            <HistoricalText text={toast} />
          </div>
        )}
      </>
    );
  if (state.prologue)
    return (
      <div className="career">
        {film}
        {!beats.length && (
          <NamingDialog s={state} commit={(n) => update(() => n, "")} />
        )}
        <OriginView
          state={state}
          key={battleEpoch.current}
          open={open}
          change={(next, checkpoint) => {
            showPassage(state, next);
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
                commit={(n) => update(() => n, "")}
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
            <HistoricalText text={toast} />
          </div>
        )}
      </div>
    );
  const s = state,
    position = POSITIONS.find((p) => p.id === s.player.positionId);
  const location = s.expansion?.government.locationId ?? "linchuan";
  const placeName = travelStop(location)?.name ?? "临川县";
  const armyOffice = s.expansion?.military.office;
  const armyOnly = !!armyOffice && !position;
  const inCamp = armyOnly && inSession(s);
  const season = Math.floor(((worldMonth(s) - 1) % 12) / 3);
  const currentTasks = s.tasks.filter(
      (t) =>
        t.month === s.month ||
        ["pending", "review", "overdue"].includes(t.status),
    ),
    pending = currentTasks.filter((t) =>
      ["pending", "review", "overdue"].includes(t.status),
    );
  const frontTask = pending[0] ?? currentTasks[0],
    petition = petitionFor(frontTask);
  const props = { state: s, update, patchUI };
  if (s.expansion?.military.pending)
    return (
      <div className="career-battle-shell">
        <div inert={!!s.ui.panel}>
          <CareerBattleView
            key={
              battleEpoch.current +
              "-" +
              s.expansion.military.pending.request.id
            }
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
              <HistoricalText text={toast} />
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
      {film}
      {!beats.length && (
        <NamingDialog s={s} commit={(n) => update(() => n, "")} />
      )}
      {s.expansion?.government.affairs?.inquiry && (
        <Inquiry s={s} commit={(n) => update(() => n, "")} />
      )}
      <SceneHeader
        state={s}
        open={open}
        date={dateLabel(worldMonth(s))}
        place={placeName}
      >
        {!inSession(s) && (
          <>
            <button onClick={() => open("atlas")}>
              <Map />
              地图
              {s.voyage?.to
                ? " · " + travelCities.find((a) => a.id === s.voyage?.to)?.name
                : ""}
            </button>
            <button
              disabled={!s.ap}
              onClick={() => update(restOfficial, "休息调养")}
            >
              休息
            </button>
          </>
        )}
      </SceneHeader>
      {s.expansion && <MonthlyGuide state={s} patchUI={patchUI} />}
      <OfficialTown
        s={s}
        key={battleEpoch.current + "-" + s.month}
        open={open}
        patch={patchUI}
        tell={message}
        commit={(n) => update(() => n, "")}
      />
      <footer className="career-footer" inert={!!s.ui.panel}>
        <span>
          <i /> {s.player.name} <small>{fullOfficeName(s)}</small>
        </span>
        <nav aria-label="生涯常用">
          {!inSession(s) && (
            <button onClick={() => open("travel")}>
              <Route />
              行旅
            </button>
          )}
          <button onClick={() => open(armyOnly ? "military" : "appointments")}>
            <Stamp />
            {armyOnly ? "军职" : "任用"}
          </button>
          <button onClick={() => open("record")}>
            <Notebook />
            履历
          </button>
        </nav>
        {s.expansion?.life.ending ? (
          <button onClick={() => open("ending")}>
            回顾终章
            <ChevronRight size={18} />
          </button>
        ) : (
          <span className="watch-count" aria-label="本月时序">
            {["清晨", "晌午", "黄昏", "深夜"].map((name, i) => (
              <small
                key={name}
                aria-current={s.ap === 4 - i ? "step" : undefined}
              >
                {name}
              </small>
            ))}
          </span>
        )}
      </footer>
      {s.ui.panel === "atlas" ? (
        <RouteMap
          state={s}
          close={close}
          apply={(n) =>
            update(
              () => ({ ...n, ui: { ...n.ui, panel: "" } }),
              n.history.at(-1)?.text ?? "地图行程已更新",
            )
          }
        />
      ) : ["lantern-fair", "boat-fair", "treasure-trail"].includes(
          s.ui.panel,
        ) ? (
        <FestivalView s={s} update={update} close={close} />
      ) : (
        s.ui.panel && (
          <WorkWindow
            immersive={
              [
                "hearing",
                "tasks",
                "government",
                "events",
                "minigames",
              ].includes(s.ui.panel)
                ? s.ui.panel
                : undefined
            }
            key={s.ui.panel}
            title={
              s.ui.panel === "tasks" && petition
                ? "民间请托"
                : s.ui.panel === "travel" && !position
                  ? "五地行旅"
                  : (panelNames[s.ui.panel] ?? "政务工作窗")
            }
            subtitle={`${dateLabel(worldMonth(s))} / ${s.player.name} · ${fullOfficeName(s)}`}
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
              <PersonalScroll state={s} commit={(n) => update(() => n, "")} />
            ) : s.ui.panel === "court" ? (
              <CourtSituation state={s} open={open} update={update} />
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
            ) : s.ui.panel === "hearing" ? (
              <PrologueScene s={s}>
                <HearingRoom {...props} />
              </PrologueScene>
            ) : ["government", "travel"].includes(s.ui.panel) ? (
              <PrologueScene s={s}>
                <GovernmentWorkbench {...props} />
              </PrologueScene>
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
              <PrologueScene s={s}>
                <TaskWorkbench {...props} />
              </PrologueScene>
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
                      : "清晨到衙门，点接引人对话上值。右上角接见来人，左下角查阅奏疏。"}
                  </li>
                  <li>
                    每年十二月，每月清晨、晌午、黄昏、深夜各可行动一次。
                    {position
                      ? "清晨到衙门升堂，同堂可连办多件，点「退」下班便到晌午。体力不足二十时，先回家或去客栈休息。"
                      : "每月最多出征一次。"}
                    出行请在地图安排，下月清晨抵达。
                  </li>
                  <li>
                    深夜过后自动结账换月。查看时令画卷上的收支与主线，点「启程」回到清晨。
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
                  公务包含核验、排序、听证、巡查、工程与朝议；军费由任所府库支付，家财单独记账。右上角接见来人，左下角呈阅奏疏。点城中圆形人像听取见闻，细问原委后可亲自体验或直接答复。名臣特长须合法聘任并分派职责后才生效；军职、战役与终章入口遵照任书和局势开放。
                </p>
              </>
            )}
          </WorkWindow>
        )
      )}
      {toast && (
        <div className="career-toast" role="status">
          <HistoricalText text={toast} />
        </div>
      )}
    </main>
  );
}
