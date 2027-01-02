import { defaultIdentity, banner } from "../core/identity";
import { orderLabels } from "../systems/review";
import { siteDefense } from "../systems/structures";
import { days } from "../systems/rations";
import { useEffect, useRef, useState } from "react";
import {
  Swords,
  Flag,
  Shield,
  Crosshair,
  Mountain,
  Layers,
  Pause,
  Play,
  ChevronRight,
  ChevronDown,
  Plus,
  Minus,
  Maximize,
  Compass,
  Tent,
  Settings,
  Save,
  BookOpen,
  Wheat,
  Users,
  ArrowUpRight,
  Eye,
  Route,
  Heart,
  ScrollText,
  Zap,
  ChevronsRight,
} from "lucide-react";
import { average, strength, veterans } from "../core/world";
import { advance } from "../core/engine";
import { executeAction, type Submit } from "../online/actions";
import type { OnlineGame } from "../online/match";
import { duelMission, seatObservation } from "../online/duel";
import { SoundSettings } from "./SoundSettings";
import { Passage } from "./Passage";
import type { OrderKind, Point, World } from "../core/types";
import { Battlefield } from "../rendering/Battlefield";
import { useUI, type Layer, type OrderMode } from "../store/ui";
import units from "../../data/units.json";
import { observe } from "../systems/intelligence";
import { Dialogs } from "./Dialogs";
import { BattleReport } from "./BattleReport";
import { playDrum } from "./audio";
import { setMusicScene } from "./music";
import { settleBattle } from "../systems/growth";
import { specialty, inFormation, isCavalry } from "../systems/tactics";
import { allScenarios as scenarios } from "../history/catalog";
import { SaveManager } from "./SaveManager";
import { Reorganization } from "./Reorganization";
import { mergeEntryProblem } from "../systems/reorganization";
import { WarManual } from "./WarManual";
import {
  armyInitialStrength,
  returneeCount,
  routStrengthLine,
} from "../systems/rally";
import { ambushTerrain, isConcealed } from "../systems/ambush";
import { distance } from "../systems/map";
import { marching } from "../systems/engagement";
import { FormationPicker } from "./FormationPicker";
import {
  arrangeFormations,
  refreshMuster,
  formationCount,
  OPENING_LIMIT,
} from "../systems/formations";
import { campaignName, seasonName } from "../kingdoms/realm";
import { marchStage } from "../history/catalog";
import { MarchBriefing, MarchMission } from "../history/LongMarch";
import { MiniMap } from "./MiniMap";
import { BattleFeed, EnemyIntel } from "./BattleIntel";
import { useFieldOrders } from "./FieldOrders";
import { useAttackRoute } from "./AttackRouteEditor";
import { trainingMission } from "../systems/training";
import balance from "../../data/balance.json";
const statusNames = {
  idle: "待命",
  marching: "行军",
  defending: "防御",
  resting: "休整",
  fighting: "交战",
  retreating: "撤退",
  routed: "溃散",
};
import { timeLabel } from "./timeLabel";
export { timeLabel };
const layers: { id: Layer; label: string; icon: typeof Layers }[] = [
  { id: "standard", label: "舆图", icon: Layers },
  { id: "territory", label: "控制", icon: Flag },
  { id: "supply", label: "补给", icon: Wheat },
  { id: "intel", label: "情报", icon: Eye },
  { id: "terrain", label: "地形", icon: Mountain },
  { id: "status", label: "军情", icon: Heart },
];
interface CampaignSession {
  mission: { name: string; description: string; target: string; limit: number };
  date: string;
  food: number;
  blocked: boolean;
  settleOnClose?: boolean;
  begin: () => void;
  advance: (seconds: number, speed: number) => void;
  save: () => void;
  report: (
    close: () => void,
    manual: () => void,
    save: () => void,
  ) => React.ReactNode;
}

export function TrainingApp(props: {
  initialWorld: World;
  onExit: (current: World) => void;
}) {
  return <BattleDesk {...props} />;
}

export function BattleDesk({
  initialWorld,
  onExit: leave,
  session,
  online,
}: {
  initialWorld: World;
  onExit: (current: World) => void;
  session?: CampaignSession;
  online?: OnlineGame;
}) {
  const currentSession = useRef(session);
  currentSession.current = session;
  const worldRef = useRef(initialWorld),
    world = online?.world ?? worldRef.current;
  const onExit = () => leave(world);
  useEffect(() => {
    setMusicScene(world.phase === "battle" ? "battle" : "field");
  }, [world.phase]);
  useEffect(() => () => setMusicScene("field"), []);
  const send: Submit =
    online?.submit ?? ((a) => executeAction(world, "sheng", a));
  const returnPause = useRef(true);
  const reorgPause = useRef(true);
  const manualPause = useRef(true);
  const deployRef = useRef<HTMLButtonElement>(null);
  const [fundsPreview, setFundsPreview] = useState<{
    money: number;
    income: number;
  }>();
  const dialogRef = useRef<HTMLDivElement>(null);
  const localUI = useUI();
  const ui = online
      ? { ...localUI, paused: false, setPaused: () => {} }
      : localUI,
    [revision, setRevision] = useState(0),
    [toast, setToast] = useState(""),
    [modal, setModal] = useState(
      initialWorld.phase === "camp"
        ? "camp"
        : initialWorld.phase === "report"
          ? "report"
          : "",
    );
  const s = online ? seatObservation(world) : observe(world, "sheng"),
    scenario = scenarios.find((c) => c.id === world.scenarioId)!,
    selected = s.armies.filter((a) => ui.selected.includes(a.id)),
    army = selected[0];
  const skill = army ? specialty(army) : null;
  const cooling = Math.max(
    0,
    ...selected.map((a) => (a.skill?.readyAt ?? 0) - s.tick),
  );
  const [board, setBoard] = useState(0);
  const [highlighted, highlight] = useState<string>();
  useEffect(() => {
    if (highlighted)
      document
        .querySelector(".army-card[data-pointed], .enemy-target[data-pointed]")
        ?.scrollIntoView({ block: "nearest" });
  }, [highlighted]);
  const mission = online
    ? duelMission(world, online.east)
    : (session?.mission ?? (world.training && trainingMission(world)));
  const identity = world.identity ?? defaultIdentity;
  const historic = marchStage(world.scenarioId);
  const mode = army
    ? (ui.orderModes[army.id] ?? army.orders[0]?.kind ?? "move")
    : "move";
  useEffect(() => {
    const fn = () => setModal("march");
    window.addEventListener("march-briefing", fn);
    return () => window.removeEventListener("march-briefing", fn);
  }, []);
  const orderNames = orderLabels;
  const activeOrder = army?.orders[0],
    activeTarget = s.contacts.find((c) => c.id === activeOrder?.targetArmyId);
  const cover =
    army && activeOrder?.kind === "defend" && activeOrder.garrisonId
      ? siteDefense(world, army)
      : 1;
  useEffect(() => {
    if (online) return;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now(),
        state = useUI.getState();
      const dt = Math.min((now - last) / 1000, 0.5);
      const active = currentSession.current;
      if (!active) advance(worldRef.current, dt, state.speed, state.paused);
      else if (
        !active.blocked &&
        !state.paused &&
        worldRef.current.phase === "battle"
      )
        active.advance(dt, state.speed);
      last = now;
      if (!state.paused) setRevision((n) => n + 1);
    }, 100);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (online?.notice) {
      setToast(online.notice.message);
      if (online.notice.ok && online.notice.id) {
        const unit = world.armies.find((a) => a.id === online.notice?.id);
        if (unit) {
          ui.select([unit.id]);
          window.dispatchEvent(
            new CustomEvent("battle-camera", { detail: unit.position }),
          );
        }
      }
    }
  }, [online?.notice]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!modal) return;
    if (!online) useUI.getState().setPaused(true);
    const previous = document.activeElement as HTMLElement | null,
      node = dialogRef.current;
    node?.focus();
    const trap = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeModal();
        return;
      }
      if (e.key !== "Tab" || !node) return;
      const items = Array.from(
        node.querySelectorAll<HTMLElement>(
          'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex="0"]',
        ),
      ).filter((el) => el.getClientRects().length > 0);
      const first = items[0],
        last = items.at(-1);
      if (!first || !last) {
        e.preventDefault();
        node.focus();
        return;
      }
      if (
        e.shiftKey &&
        (document.activeElement === first || document.activeElement === node)
      ) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    node?.addEventListener("keydown", trap);
    return () => {
      node?.removeEventListener("keydown", trap);
      if (previous?.isConnected) previous.focus();
    };
  }, [modal]);
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (session?.blocked) return;
      if (session && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveSession();
        return;
      }
      if (
        ["INPUT", "SELECT", "TEXTAREA"].includes(
          (e.target as HTMLElement).tagName,
        )
      )
        return;
      if (e.key === "Escape") {
        if (!modal && (attackRoute.cancel() || field.cancel())) return;
        closeModal();
        return;
      }
      if (modal || field.editing || attackRoute.editing) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (!online && (!session || world.phase === "battle"))
          ui.setPaused(!useUI.getState().paused);
      }
      if (/^F[1-4]$/.test(e.key)) {
        e.preventDefault();
        ui.setLayer(layers[Number(e.key[1]) - 1].id);
      }
      if (/^[1-9]$/.test(e.key)) {
        if (e.ctrlKey) {
          e.preventDefault();
          ui.setGroup(e.key, ui.selected);
          setToast(`已设置第 ${e.key} 编组`);
        } else if (ui.groups[e.key]) ui.select(ui.groups[e.key]);
      }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  });
  const command = (kind: OrderMode) => {
    attackRoute.cancel();
    if (online && world.phase === "deployment" && kind !== "move") {
      setToast("部署期间请右键选择本方区域，开战后可下达其他军令");
      return;
    }
    if (!selected.length) {
      setToast("请选择我方军团");
      return;
    }
    playDrum();
    if (kind === "ambushAttack") {
      if (selected.some((a) => !isConcealed(a))) {
        setToast("伏击须选择已经隐蔽的军团");
        return;
      }
      ui.setOrderMode(ui.selected, kind);
      setToast("伏击：点击10格内具体敌军，现身绕侧接敌，突袭×1.30");
      return;
    }
    if (kind === "ambush") {
      ui.setOrderMode(ui.selected, kind);
      if (selected.every((a) => ambushTerrain(world, a.position)))
        setToast(
          send({ op: "order", ids: ui.selected, kind: "ambush" }).message,
        );
      else
        setToast(
          "埋伏：右键丘陵山地或森林前往设伏；到位准备2秒，8格内有已见敌军不能隐蔽",
        );
      setRevision((n) => n + 1);
      return;
    }
    if (kind === "charge" && selected.some((a) => !isCavalry(a))) {
      setToast("蓄力冲锋仅适用于骑兵，请选择骑兵军团");
      return;
    }
    if (kind === "attack" && selected.some((a) => marching(a, s.tick))) {
      const result = send({ op: "engage", ids: ui.selected });
      ui.setOrderMode(ui.selected, kind);
      setToast(result.message);
    } else if (["rest", "defend", "retreat"].includes(kind)) {
      const result = send({
        op: "order",
        ids: ui.selected,
        kind,
        point:
          kind === "retreat"
            ? world.map.facilities.find((f) => f.id === "west")?.position
            : undefined,
      });
      if (result.ok) ui.setOrderMode(ui.selected, kind);
      setToast(result.message);
    } else {
      ui.setOrderMode(ui.selected, kind);
      setToast(
        kind === "charge"
          ? army?.cohorts[0].troopType === "mountedRifles"
            ? "骑射突击 · 点击至少11格外的敌军，助跑4格后齐射×1.85"
            : "冲锋：点击具体敌军，需7格距离；蓄势3秒、助跑4格后冲击×1.85"
          : kind === "attack"
            ? world.economy
              ? "点击敌军锁定，点击己方据点进驻，敌营或敌关则攻打"
              : "进攻 · 点击敌军或从右栏选择目标"
            : kind === "forcedMarch"
              ? "急行军 · 右键选择目的地，速度 ×1.6，消耗更多体力、组织和粮食"
              : "行军：右键地图指定目的地",
      );
    }
    setRevision((n) => n + 1);
  };
  const targetEnemy = (id: string, append = false) => {
    attackRoute.cancel();
    if (!selected.length) {
      setToast("请先选择我方军团，再点击敌军指定攻击目标");
      return;
    }
    playDrum();
    const messages: string[] = [];
    for (const a of selected) {
      const intent = ui.orderModes[a.id] ?? a.orders[0]?.kind ?? "move";
      if (intent === "ambushAttack") {
        const result = send({
          op: "target",
          kind: "ambushAttack",
          ids: [a.id],
          id,
        });
        messages.push(result.message);
        if (result.ok) ui.setOrderMode([a.id], "attack");
        continue;
      }
      if (intent === "ambush" && isConcealed(a)) {
        messages.push(`${a.name}保持潜伏，请先点击“伏击”再指定敌军`);
        continue;
      }
      const kind =
        intent === "charge" && (a.charge?.readyAt ?? 0) <= s.tick
          ? "charge"
          : "attack";
      const result = send({ op: "target", kind, ids: [a.id], id, append });
      messages.push(result.message);
      if (result.ok) ui.setOrderMode([a.id], "attack");
    }
    setToast(messages.join("；"));
    setRevision((n) => n + 1);
  };
  const order = (target: Point, append: boolean) => {
    playDrum();
    const messages: string[] = [];
    const groups = new Map<OrderKind, string[]>();
    for (const a of selected) {
      const kind = ui.orderModes[a.id] ?? a.orders[0]?.kind ?? "move";
      if (kind === "attack" || kind === "charge" || kind === "ambushAttack") {
        messages.push(`${a.name}：请点击具体敌军，锁定进攻对象`);
        continue;
      }
      groups.set(kind, [...(groups.get(kind) ?? []), a.id]);
    }
    for (const [kind, ids] of groups)
      messages.push(
        send({ op: "order", kind, ids, point: target, append }).message,
      );
    setToast(messages.join("；") || "请选择我方军团");
    setRevision((n) => n + 1);
  };
  useEffect(() => {
    if (world.result) {
      if (!session && !online) settleBattle(world);
      ui.setPaused(true);
      const posted = s.armies.find(
        (a) =>
          a.orders[0]?.kind === "defend" &&
          a.orders[0].garrisonId &&
          a.orders[0].issuedAt === world.tick,
      );
      if (posted && !online && world.tick > 0) {
        window.dispatchEvent(
          new CustomEvent("battle-camera", {
            detail: { ...posted.position, capture: true },
          }),
        );
        const timer = window.setTimeout(() => setModal("report"), 1450);
        return () => window.clearTimeout(timer);
      }
      setModal("report");
    }
  }, [s.result?.tick, s.scenarioId]);
  const camera = (value: number | string) =>
    window.dispatchEvent(new CustomEvent("battle-camera", { detail: value }));
  const requestExit = () => {
    returnPause.current = useUI.getState().paused;
    ui.setPaused(true);
    if (world.phase === "battle" && !world.result) setModal("exit");
    else onExit();
  };
  function saveSession() {
    ui.setPaused(true);
    if (!world.result || !session?.settleOnClose) setModal("");
    session?.save();
  }
  const openMenu = () => {
    if (online) {
      setModal(world.result ? "report" : "exit");
      return;
    }
    if (session) ui.setPaused(true);
    setModal(session ? "orders" : "menu");
  };
  const closeModal = () => {
    if (
      session?.settleOnClose &&
      world.result &&
      (modal === "report" || modal === "orders")
    ) {
      onExit();
      return;
    }
    if (modal === "camp" && world.training && deployRef.current) {
      deployRef.current.click();
      return;
    }
    if (modal === "exit" || modal === "exit-save") {
      setModal("");
      ui.setPaused(returnPause.current);
    } else if (modal === "manual") {
      setModal("");
      ui.setPaused(manualPause.current);
    } else if (modal === "split" || modal === "merge") {
      setModal("");
      ui.setPaused(reorgPause.current);
    } else if (modal) setModal("");
    else openMenu();
  };
  const openReorganization = (kind: "split" | "merge") => {
    reorgPause.current = useUI.getState().paused;
    ui.setPaused(true);
    setModal(kind);
  };
  const openManual = () => {
    manualPause.current = useUI.getState().paused;
    ui.setPaused(true);
    setModal("manual");
  };
  const completeReorganization = (id: string, removedId?: string) => {
    const live = new Set(
      world.armies.filter((a) => a.factionId === "sheng").map((a) => a.id),
    );
    useUI.setState((state) => ({
      selected: [id],
      paused: !online,
      orderModes: Object.fromEntries(
        Object.entries(state.orderModes).filter(
          ([key]) => live.has(key) && key !== id,
        ),
      ),
      groups: Object.fromEntries(
        Object.entries(state.groups).map(([key, ids]) => [
          key,
          [
            ...new Set(
              ids
                .map((old) => (old === removedId ? id : old))
                .filter((old) => live.has(old)),
            ),
          ],
        ]),
      ),
    }));
    setModal("");
    setRevision((n) => n + 1);
    setToast(
      online ? "已提交整编军令" : "军团调整完成；战局保持暂停，可继续下达军令",
    );
  };
  const field = useFieldOrders({
    world,
    fundsPreview: modal === "camp" && world.training ? fundsPreview : undefined,
    send,
    army,
    selected,
    mode,
    modal,
    setModal,
    order: (p) => {
      if (mode === "ambush" || mode === "forcedMarch") return order(p, false);
      const result = send({
        op: "order",
        kind: "move",
        ids: ui.selected,
        point: p,
      });
      if (result.ok) {
        void playDrum();
        ui.setOrderMode(ui.selected, "move");
      }
      setToast(result.message);
      setRevision((n) => n + 1);
    },
    notify: setToast,
    refresh: () => setRevision((n) => n + 1),
  });
  const attackRoute = useAttackRoute({
    world,
    army:
      !modal && !field.editing && selected.length === 1 && mode === "attack"
        ? army
        : undefined,
    send,
    notify: setToast,
    closeField: field.cancel,
    context: field.onContext,
  });
  const mergeReason = mergeEntryProblem(world, ui.selected);
  return (
    <div className="game-shell war-desk">
      {world.phase === "deployment" && <Passage scene="deployment" />}
      <header className="topbar">
        <button className="brand" aria-label="战场菜单" onClick={openMenu}>
          <span className="brand-seal">
            山<br />河
          </span>
          <span>
            <b>山河兵略</b>
            <small>SHANHE · ART OF WAR</small>
          </span>
        </button>
        <div className="campaign-heading">
          <span className="chapter">
            {online
              ? "联机"
              : session
                ? "军役"
                : mission
                  ? "演武"
                  : scenario.chapter}
          </span>
          <div>
            <h1>
              {campaignName(world) ??
                session?.mission.name ??
                world.map.customName ??
                scenario.name}{" "}
              <ChevronDown size={13} />
            </h1>
            <span>
              {world.theater
                ? seasonName(world.theater.realm.season)
                : (session?.date ??
                  (historic ? historic.date : "景和三年 · 秋"))}{" "}
              ·{" "}
              {world.theater
                ? "三国"
                : world.map.customName
                  ? "自绘战场"
                  : scenario.region}
            </span>
          </div>
        </div>
        <div className="top-resources">
          {session && !world.economy ? (
            <>
              <span>
                <Wheat size={15} />
                <b>{session.food}</b>
                <small>出征粮</small>
              </span>
              <span style={{ whiteSpace: "nowrap" }}>
                {s.tick}/{session.mission.limit}刻
              </span>
            </>
          ) : (
            (field.headline ?? (
              <>
                <span>
                  <Wheat size={15} />
                  <b>{(s.resources.food / 10000).toFixed(1)}万</b>
                  <small>粮草</small>
                </span>
                <span>
                  <Users size={15} />
                  <b>{s.resources.recruits.toLocaleString()}</b>
                  <small>预备兵</small>
                </span>
              </>
            ))
          )}
        </div>
        <div className="top-actions">
          {online ? (
            <>
              <strong className="duel-side">
                {online.east ? "东军 · 客方" : "西军 · 房主"}
              </strong>
              <button onClick={openMenu}>
                {world.result ? "战果" : "退出对战"}
              </button>
              <button title="设置" onClick={() => setModal("settings")}>
                <Settings size={18} />
              </button>
            </>
          ) : session ? (
            <>
              <button onClick={openMenu}>
                <Tent size={17} />
                {world.result ? "战报" : "查看军令"}
              </button>
              <button onClick={saveSession} title="保存战役断点 (Ctrl+S)">
                <Save size={18} />
                存档
              </button>
              <button onClick={openManual}>作战手册</button>
            </>
          ) : (
            <>
              <button onClick={requestExit}>
                {world.theater ? "返回天下图" : "返回主菜单"}
              </button>
              <button
                onClick={() => {
                  if (world.longMarch) {
                    setModal("march");
                    return;
                  }
                  if (world.training && world.result) {
                    setModal("report");
                    return;
                  }
                  if (
                    world.tick === 0 ||
                    world.phase === "camp" ||
                    world.phase === "report"
                  ) {
                    world.phase = "camp";
                    ui.setPaused(true);
                    setModal("camp");
                  } else setToast("战役中不能整军，请先完成本战役");
                }}
              >
                <Tent size={17} />
                {historic
                  ? "作战简报"
                  : world.training && world.result
                    ? "战报"
                    : "军营"}
              </button>
              <button title="存档管理" onClick={() => setModal("save")}>
                <Save size={18} />
              </button>
              <button title="设置" onClick={() => setModal("settings")}>
                <Settings size={18} />
              </button>
            </>
          )}
        </div>
      </header>
      <main className="war-room">
        <aside className="roster">
          <div className="roster-title">
            <div>
              <span className="eyebrow">
                {historic ? "THE RED ARMY" : "THE IMPERIAL ARMY"}
              </span>
              <h2>
                {historic
                  ? "中国工农红军"
                  : identity.sheng + " · " + identity.command}
              </h2>
            </div>
            <span className="faction-symbol">
              {historic ? "红" : banner(identity, "sheng")}
            </span>
          </div>
          <div className="roster-summary">
            <span>
              参战军团 <b>{s.armies.length}</b>
            </span>
            <span>
              总兵力{" "}
              <b>
                {s.armies.reduce((n, a) => n + strength(a), 0).toLocaleString()}
              </b>
            </span>
          </div>
          {world.phase === "deployment" &&
            !online &&
            ((session && world.training) || world.longMarch) &&
            formationCount(world) <= OPENING_LIMIT && (
              <div
                className="sortie-count"
                title="增编从大军分兵，缩编合并小队。原部队兵源不变。"
              >
                <FormationPicker
                  count={formationCount(world)}
                  onChange={(count) => {
                    try {
                      arrangeFormations(world, "sheng", count);
                      refreshMuster(world);
                      ui.select([
                        world.armies.find(
                          (a) => a.factionId === "sheng" && strength(a),
                        )!.id,
                      ]);
                      setRevision((n) => n + 1);
                      setToast("已整编为 " + count + " 军，保留原有兵源");
                    } catch (error) {
                      setToast((error as Error).message);
                    }
                  }}
                />
              </div>
            )}
          <div className="roster-section">
            <span>军团序列</span>
            <button
              onClick={() =>
                ui.select(s.armies.filter((a) => strength(a)).map((a) => a.id))
              }
            >
              全选 <ChevronRight size={12} />
            </button>
          </div>
          {(!session || world.training) && (
            <div className="reorg-actions">
              <button
                disabled={
                  world.phase !== "battle" ||
                  !!world.result ||
                  selected.length !== 1 ||
                  !army ||
                  strength(army) < 2 ||
                  army.status === "routed"
                }
                title="战中将一支军团分为前后两队；前队保持军令，后队撤退"
                onClick={() => openReorganization("split")}
              >
                分离军团
              </button>
              <button
                disabled={!!mergeReason}
                title={mergeReason || "同兵种且6格内，命名合军"}
                onClick={() => openReorganization("merge")}
              >
                合并军团
              </button>
            </div>
          )}
          <div className="ambush-actions">
            <button
              aria-label="埋伏"
              className={mode === "ambush" ? "active" : ""}
              disabled={
                world.phase !== "battle" ||
                !!world.result ||
                !selected.length ||
                selected.some(
                  (a) => a.status === "routed" || a.status === "fighting",
                )
              }
              title="就地或右键丘陵/森林设伏，到位准备2秒，8格内不能有已见敌军"
              onClick={() => command("ambush")}
            >
              埋伏
            </button>
            <button
              aria-label="伏击"
              className={mode === "ambushAttack" ? "active" : ""}
              disabled={
                !selected.length ||
                selected.some((a) => !isConcealed(a)) ||
                !s.contacts.some(
                  (c) =>
                    c.current &&
                    selected.every(
                      (a) =>
                        distance(a.position, c.position) <=
                        balance.ambush.triggerDistance,
                    ),
                )
              }
              title="敌军进入10格内后，点击伏击，再点地图敌军或右侧目标；接敌后突袭×1.30"
              onClick={() => command("ambushAttack")}
            >
              伏击
            </button>
            <button
              aria-label="取消埋伏"
              disabled={!selected.some((a) => a.ambush)}
              title="立即现身并转为原地防御"
              onClick={() => command("defend")}
            >
              取消埋伏
            </button>
          </div>
          <div className="army-list">
            {s.armies.map((a) => (
              <button
                key={a.id}
                className={`army-card ${ui.selected.includes(a.id) ? "selected" : ""}`}
                data-pointed={highlighted === a.id || undefined}
                onPointerEnter={() => highlight(a.id)}
                onPointerLeave={() => highlight(undefined)}
                onClick={(e) =>
                  ui.select(
                    e.shiftKey ? [...new Set([...ui.selected, a.id])] : [a.id],
                  )
                }
              >
                <span className="army-crest">
                  <Shield size={24} />
                  <i>{units[a.cohorts[0].troopType].name[0]}</i>
                </span>
                <span className="army-card-content">
                  <span className="army-name">
                    {a.name}
                    <small className={a.status === "fighting" ? "danger" : ""}>
                      {!strength(a)
                        ? returneeCount(a)
                          ? "待收拢 " + returneeCount(a)
                          : "覆没"
                        : world.economy && !a.food
                          ? "断粮"
                          : a.ambush?.phase === "hidden"
                            ? "潜伏"
                            : a.ambush?.phase === "preparing"
                              ? "设伏"
                              : a.autoResting &&
                                  (a.status === "idle" ||
                                    a.status === "marching")
                                ? "休整"
                                : statusNames[a.status]}
                    </small>
                  </span>
                  <span className="army-subtitle">
                    {units[a.cohorts[0].troopType].name}
                    <b>
                      {strength(a).toLocaleString()} <small>人</small>
                    </b>
                  </span>
                  {strength(a) > 0 && (
                    <span className="army-vitals">
                      <span
                        className={
                          a.food <=
                          (world.economy?.rations.capacity ?? 100) * 0.2
                            ? "risk"
                            : ""
                        }
                      >
                        粮{" "}
                        <b>
                          {world.economy
                            ? days(a.food).replace(" ", "")
                            : Math.round(a.food) + "%"}
                        </b>
                      </span>
                      <span className={a.organization < 40 ? "risk" : ""}>
                        组织 <b>{Math.round(a.organization)}</b>
                      </span>
                      <span className={a.morale < 50 ? "risk" : ""}>
                        士气 <b>{Math.round(a.morale)}</b>
                      </span>
                    </span>
                  )}
                  <span className="mini-bar">
                    <i
                      style={{
                        width: `${Math.min(100, (strength(a) / Math.max(1, armyInitialStrength(a))) * 100)}%`,
                      }}
                    />
                  </span>
                </span>
              </button>
            ))}
          </div>
          {field.sidebar}
        </aside>
        <section className="map-section">
          <div className="map-toolbar">
            <div className="live-status">
              <span
                className={ui.paused ? "status-dot paused" : "status-dot"}
              />
              {online
                ? world.result
                  ? "战局结束"
                  : s.phase === "deployment"
                    ? "部署 · " + online.remaining + " 秒"
                    : "联机中"
                : s.phase === "deployment"
                  ? "部署阶段"
                  : ui.paused
                    ? "战局已暂停"
                    : "战局进行中"}
              <span className="toolbar-divider" />
              {timeLabel(s.tick)}
            </div>
            {online ? (
              <div className="duel-clock">
                <strong>固定 2×</strong>
                {s.phase === "deployment" && (
                  <>
                    <span>
                      {online.opponentReady ? "对方已就绪" : "对方部署中"}
                    </span>
                    <button disabled={online.ready} onClick={online.start}>
                      {online.ready ? "已就绪" : "开始战役"}
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="time-controls">
                <button
                  aria-label={
                    s.phase === "deployment"
                      ? "开始战役"
                      : ui.paused
                        ? "继续战役"
                        : "暂停战役"
                  }
                  className="play-button"
                  disabled={
                    field.editing ||
                    attackRoute.editing ||
                    !!(session && world.result)
                  }
                  onClick={() => {
                    if (world.phase === "deployment" && session) {
                      session.begin();
                      ui.setPaused(false);
                      setRevision((n) => n + 1);
                    } else if (world.phase === "deployment") {
                      setToast("");
                      world.armies.forEach((a) => {
                        a.formationStrength ??= a.initialStrength;
                        delete a.strengthRoutTriggered;
                        delete a.rallyBlockedSupportIds;
                        a.initialStrength = strength(a);
                        for (const c of a.cohorts) {
                          c.battleStartCount = c.count;
                          c.battleStartExperience = c.experience;
                        }
                      });
                      world.phase = "battle";
                      ui.setPaused(false);
                      setRevision((n) => n + 1);
                    } else if (world.phase === "camp") setModal("camp");
                    else ui.setPaused(!ui.paused);
                  }}
                >
                  {ui.paused ? <Play size={13} /> : <Pause size={13} />}
                </button>
                {[0.5, 1, 2, 4].map((speed) => (
                  <button
                    key={speed}
                    className={ui.speed === speed ? "active" : ""}
                    onClick={() => ui.setSpeed(speed)}
                  >
                    {speed}×
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="map-viewport">
            <Battlefield
              key={board}
              snapshot={s}
              highlighted={highlighted}
              onHover={highlight}
              deploymentSide={
                online ? (online.east ? "east" : "west") : undefined
              }
              supply={field.supply}
              onContext={field.onContext}
              onPoint={attackRoute.onPoint ?? field.onPoint}
              onAttackPoint={attackRoute.start}
              attackRoute={attackRoute.view}
              onEnemyTarget={targetEnemy}
              onSiteTarget={
                world.economy && mode === "attack"
                  ? field.attackSite
                  : undefined
              }
              onOrder={order}
              onSelect={ui.select}
            />
            {field.mapTools}
            {attackRoute.panel}
            <BattleFeed s={s} />
            {s.phase === "deployment" && (
              <div className="deployment-note">
                {online
                  ? online.ready
                    ? "已确认部署，等待开战"
                    : (online.east ? "右键部署于东侧" : "右键部署于西侧") +
                      " · 双方就绪或倒计时结束即开战"
                  : historic
                    ? "在本军集结圈内右键部署 · 完成后点击开始战役"
                    : "右键部署于西侧 · 完成后点击上方开始战役"}
              </div>
            )}

            <div
              className="compass"
              style={
                historic && !world.map.battlefield?.northUp
                  ? { display: "none" }
                  : undefined
              }
            >
              <Compass size={50} strokeWidth={0.7} />
              <b>北</b>
            </div>

            <div className="map-legend">
              <span>
                <i className="friendly" />
                {historic ? "红军" : identity.sheng + "军"}
              </span>
              <span>
                <i className="enemy" />
                {historic ? "追堵部队" : identity.shuo + "军"}
              </span>
              <span>
                <i className="objective" />
                战略要地
              </span>
            </div>
            <MiniMap key={"mini-" + board} snapshot={s} supply={field.supply} />
            <div className="zoom-controls">
              <button title="放大地图" onClick={() => camera(1.2)}>
                <Plus size={16} />
              </button>
              <button title="缩小地图" onClick={() => camera(1 / 1.2)}>
                <Minus size={16} />
              </button>
              <button title="重置镜头" onClick={() => camera("reset")}>
                <Maximize size={15} />
              </button>
            </div>
          </div>
          <div className="layer-bar">
            <div>
              {layers.map((l) => (
                <button
                  title={l.label + "视图"}
                  className={ui.layer === l.id ? "active" : ""}
                  key={l.id}
                  onClick={() => ui.setLayer(l.id)}
                >
                  <l.icon size={14} />
                  {l.label}
                </button>
              ))}
            </div>
            <span>拖空地平移 · Shift拖框 · 滚轮缩放</span>
          </div>
        </section>
        <aside className="intel-panel">
          <section className="objective-scroll" aria-label="战役目标">
            <div className="intel-heading">
              <Crosshair size={18} />
              <h2>{mission?.name ?? "战役目标"}</h2>
              <span>
                剩余{" "}
                {Math.ceil(
                  Math.max(
                    0,
                    (mission?.limit ??
                      world.longMarch?.limit ??
                      scenario.limit) - s.tick,
                  ) / 60,
                )}{" "}
                时
              </span>
            </div>
            {historic ? (
              <MarchMission
                world={world}
                selected={!!selected.length}
                attackSite={field.attackSite}
              />
            ) : (
              <div className="mission-title">
                <p>{mission?.description ?? scenario.objective}</p>
                {world.economy &&
                  world.phase === "battle" &&
                  s.map.facilities.some((f) => f.id === "city") && (
                    <button
                      disabled={!selected.length}
                      onClick={() => field.attackSite?.("city")}
                    >
                      {s.map.facilities.find((f) => f.id === "city")?.owner ===
                      "sheng"
                        ? "进驻占领营寨"
                        : "攻打敌营"}
                    </button>
                  )}
                {(mission?.target ?? scenario.target) &&
                  world.training?.victory !== "annihilate" && (
                    <button
                      onClick={() => {
                        const f = s.map.facilities.find(
                          (f) => f.id === (mission?.target ?? scenario.target),
                        );
                        if (f)
                          window.dispatchEvent(
                            new CustomEvent("battle-camera", {
                              detail: f.position,
                            }),
                          );
                      }}
                    >
                      定位目标
                    </button>
                  )}
              </div>
            )}
          </section>
          <EnemyIntel
            s={s}
            onTarget={targetEnemy}
            highlighted={highlighted}
            onHover={highlight}
          />
          <section className="journal">
            <div className="intel-heading">
              <ScrollText size={17} />
              <h2>战场纪要</h2>
            </div>
            <div className="event-list">
              {!s.events.length && <p>暂无军报</p>}
              {s.events
                .slice(-25)
                .reverse()
                .map((ev, i) => (
                  <div className="event" key={i}>
                    <i />
                    <small>{timeLabel(ev.tick)}</small>
                    <p>{ev.text}</p>
                  </div>
                ))}
            </div>
          </section>
          <button
            className="help-button"
            aria-label="战争手册"
            onClick={openManual}
          >
            <BookOpen size={14} />
            战争手册 <span>?</span>
          </button>
        </aside>
      </main>
      <div className="army-order-readout" aria-live="polite">
        {army?.ambush && (
          <span
            className={`ambush-readout ${army.ambush.phase === "hidden" ? "concealed" : ""}`}
          >
            {army.ambush.phase === "preparing"
              ? `设伏准备 ${army.ambush.progress.toFixed(0)}% · 到位后2秒`
              : army.ambush.phase === "hidden"
                ? "潜伏中 · 敌军看不到 · 等待10格内目标后主动伏击"
                : army.ambush.phase === "attacking"
                  ? "伏击现身 · 侧翼接敌 · 首次接触触发突袭"
                  : `伏击突袭×1.30 · 侧击至少×1.12 · 剩余${Math.max(0, (army.ambush.impactUntil - s.tick) / 10).toFixed(1)}秒（1×）`}
          </span>
        )}
        <span>
          <Flag size={13} />
          {army?.name ?? "未选军团"} · 当前军令：
          <b>
            {activeOrder?.garrisonId
              ? (activeOrder.kind === "defend" ? "驻守 · 防御 → " : "进驻 → ") +
                s.map.facilities.find((f) => f.id === activeOrder.garrisonId)
                  ?.name
              : activeOrder
                ? `${activeOrder.source === "auto" ? "自动" : ""}${orderNames[activeOrder.kind]}`
                : army?.autoResting
                  ? "自动休整"
                  : "待命"}
            {activeOrder?.targetSiteId &&
              " → " +
                s.map.facilities.find((f) => f.id === activeOrder.targetSiteId)
                  ?.name}
            {army?.supplyPaused && " · 已断粮停运"}
            {army?.marchUntil && army.marchUntil > s.tick
              ? " · 停火 " + Math.ceil((army.marchUntil - s.tick) / 10) + "秒"
              : ""}
            {activeOrder?.targetArmyId
              ? ` → ${activeTarget?.name ?? "最后已知敌军"}`
              : ""}
            {activeOrder?.attackVia &&
              " · 途经 " + activeOrder.attackVia.length + " 点"}
          </b>
          {attackRoute.entry}
          {activeOrder?.targetArmyId && !activeTarget?.current && (
            <em>目标脱离视野，仅搜索旧报位置</em>
          )}
        </span>
        {army && (
          <small
            className={
              army.status === "routed"
                ? "routed-help"
                : "initial-strength-readout"
            }
          >
            初始 {armyInitialStrength(army).toLocaleString()} 人 · 兵力溃散线
            &lt;
            {routStrengthLine(army).toLocaleString(undefined, {
              maximumFractionDigits: 2,
            })}{" "}
            人
            {army.status === "routed"
              ? world.economy && !army.food
                ? " · 断粮溃散，等待粮车或友军送粮"
                : " · 请将未溃散友军调至6格内支援，重整组织50/士气100"
              : ""}
          </small>
        )}
        <span>
          {army?.encircled && <b className="routed-help">遭夹击 · 防御 −20%</b>}
          {cover > 1 && (
            <b className="formation-badge">
              {cover === 1.65 ? "关隘" : "营城"}防御×{cover}
            </b>
          )}
          {army?.guardResting && cover === 1 && (
            <b className="formation-badge">驻防休整 · 半速</b>
          )}
          {activeOrder?.runupUntil && (
            <b className="charge-badge">拉开冲锋距离</b>
          )}
          {activeOrder &&
            army?.autoResting &&
            world.phase === "battle" &&
            strength(army) > 0 && <b className="formation-badge">自动休整</b>}
          {army && inFormation(army) && (
            <b className="formation-badge">步兵防御方阵 · 防御×1.50</b>
          )}
          {army?.skill && skill && cooling > 0 && (
            <b className="charge-badge">
              {skill.name}{" "}
              {army.skill.until > s.tick
                ? "生效 " + Math.ceil((army.skill.until - s.tick) / 10)
                : "冷却 " + Math.ceil(cooling / 10)}{" "}
              秒
            </b>
          )}
          {army?.charge?.phase === "preparing" && (
            <b className="charge-badge">
              冲锋蓄势 {army.charge.progress.toFixed(0)}%
            </b>
          )}
          {army?.charge?.phase === "charging" && (
            <b className="charge-badge">
              冲锋助跑 {army.charge.runup.toFixed(1)}/4格
            </b>
          )}
          {army?.charge?.phase === "impact" &&
            s.tick < army.charge.impactUntil && (
              <b className="charge-badge">冲锋冲击 ×1.85</b>
            )}
          {army?.charge &&
            s.tick < army.charge.readyAt &&
            army.charge.phase === "cooldown" && (
              <b className="charge-badge">
                冲锋冷却 {Math.ceil((army.charge.readyAt - s.tick) / 10)}
                秒（1×）
              </b>
            )}
        </span>
      </div>
      <footer className="command-panel">
        <div className="selected-banner">
          <div className="large-crest">
            <Shield size={39} />
            <span>{historic ? "红" : banner(identity, "sheng")}</span>
          </div>
          <div>
            <span className="eyebrow">
              {selected.length > 1
                ? `已选择 ${selected.length} 支军团`
                : "当前选中军团"}
            </span>
            <h2>{army?.name ?? "请选择军团"}</h2>
            <p>
              {army
                ? units[army.cohorts[0].troopType].name
                : "左键选择 · 拖框多选"}{" "}
              {army && (
                <span>
                  · 训练 {average(army, "training").toFixed(0)} · 经验{" "}
                  {average(army, "experience").toFixed(0)}
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="army-metrics">
          <div className="strength-metric">
            <span>现有兵力</span>
            <b>
              {selected.reduce((n, a) => n + strength(a), 0).toLocaleString()}
              <small> 人</small>
            </b>
            <span>
              老兵比例{" "}
              <em>
                {army
                  ? Math.round(
                      (veterans(army) / Math.max(1, strength(army))) * 100,
                    )
                  : 0}
                %
              </em>
            </span>
          </div>
          {army &&
            [
              ["士气", army.morale],
              ["组织", army.organization],
              ["体力", army.stamina],
              ["补给", army.food],
            ].map(([label, value]) => (
              <div className="metric" key={label}>
                <span>
                  {label}
                  <b>
                    {label === "补给"
                      ? world.economy
                        ? days(Number(value))
                        : Math.ceil(Number(value))
                      : label === "体力"
                        ? Math.ceil(Number(value))
                        : Math.round(Number(value))}
                  </b>
                </span>
                <div className="meter">
                  <i
                    style={{
                      width: `${Math.min(100, (Number(value) * 100) / (label === "补给" && world.economy ? world.economy.rations.capacity : 100))}%`,
                    }}
                  />
                </div>
              </div>
            ))}
        </div>
        <div className="command-actions">
          <span className="eyebrow">
            下达军令 <small>锁定敌军 · 自动战技</small>
          </span>
          <div>
            {[
              { id: "move", name: "行军", icon: Route },
              { id: "forcedMarch", name: "急行军", icon: ChevronsRight },
              { id: "attack", name: "进攻", icon: Swords },
              {
                id: "charge",
                name:
                  skill?.name ??
                  (army?.cohorts[0].troopType === "mountedRifles"
                    ? "骑射突击"
                    : "冲锋"),
                icon: Zap,
              },
              { id: "defend", name: "防御", icon: Shield },
              { id: "retreat", name: "撤退", icon: ArrowUpRight },
              { id: "rest", name: "休整", icon: Tent },
            ].map((c) => (
              <button
                key={c.id}
                className={
                  mode === c.id ||
                  (c.id === "charge" && (army?.skill?.until ?? 0) > s.tick)
                    ? "active"
                    : ""
                }
                title={
                  c.id === "forcedMarch"
                    ? "急行军 · 速度×1.6，每分钟体力−0.06、组织−0.025、耗粮×2.5"
                    : c.id === "charge" && skill
                      ? skill.name +
                        " · 攻击×" +
                        skill.attack +
                        " 防御×" +
                        skill.defense +
                        " 速度×" +
                        skill.speed +
                        (skill.range ? " 射程" + skill.range + "格" : "") +
                        " · 持续" +
                        skill.duration / 10 +
                        "秒，冷却" +
                        skill.cooldown / 10 +
                        "秒"
                      : c.id === "defend"
                        ? "步兵结防御方阵：防御×1.50，只还击不追击"
                        : c.id === "charge"
                          ? "骑兵专用：蓄势3秒、助跑4格、冲击×1.85，体力-15，冷却60秒（均1×）"
                          : c.name
                }
                disabled={
                  !selected.length ||
                  (c.id === "charge" &&
                    (world.phase !== "battle" ||
                      (skill
                        ? cooling > 0 ||
                          selected.some((a) => specialty(a) !== skill)
                        : selected.some((a) => !isCavalry(a)))))
                }
                onClick={() => {
                  if (c.id !== "charge" || !skill)
                    return command(c.id as OrderKind);
                  const result = send({ op: "skill", ids: ui.selected });
                  if (result.ok) {
                    playDrum();
                    // The skill may either start a fight or leave the route intact.
                    const orderModes = { ...ui.orderModes };
                    for (const a of selected)
                      if (marching(a, s.tick)) delete orderModes[a.id];
                    useUI.setState({ orderModes });
                  }
                  setToast(result.message);
                  setRevision((n) => n + 1);
                }}
              >
                <c.icon size={21} />
                <span>{c.name}</span>
              </button>
            ))}
          </div>
        </div>
      </footer>

      {toast && (
        <div role="status" className="toast">
          <Flag size={16} />
          {toast}
        </div>
      )}
      {modal && (
        <div
          className={`modal-backdrop ${modal === "menu" ? "menu-backdrop" : ""}`}
          onClick={closeModal}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={
              session
                ? world.result
                  ? "自由战役真实战报"
                  : "自由战役菜单"
                : "战场训练营面板"
            }
            tabIndex={-1}
            data-window={modal}
            className={`modal ${modal === "camp" || modal === "split" || modal === "merge" ? "wide-modal" : ""} ${modal === "menu" ? "menu-modal" : ""} ${modal === "split" || modal === "merge" ? "reorg-modal" : ""} ${modal === "manual" ? "manual-modal" : ""}`}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              aria-label="关闭面板"
              className="close-modal"
              onClick={closeModal}
            >
              ×
            </button>
            {modal === "headquarters" ? (
              field.hq
            ) : modal === "march" ? (
              <MarchBriefing world={world} onClose={closeModal} />
            ) : modal === "manual" ? (
              <WarManual online={!!online} onClose={closeModal} />
            ) : online && modal === "settings" ? (
              <>
                <h2>联机设置</h2>
                <SoundSettings />
                <p>战局继续 · 固定 2×</p>
              </>
            ) : online &&
              world.result &&
              (modal === "report" || modal === "exit") ? (
              <BattleReport w={world} east={online.east}>
                <button onClick={closeModal}>返回战场</button>
                <button className="primary-button" onClick={onExit}>
                  返回联机大厅
                </button>
              </BattleReport>
            ) : online && modal === "exit" ? (
              <div className="duel-report">
                <span className="eyebrow">
                  双人对战 · {online.east ? "东军" : "西军"}
                </span>
                <h2>退出对战？</h2>
                <p>
                  {world.phase === "battle"
                    ? "确认退出将认输，双方进入战役结算。"
                    : "部署时退出将解散房间。"}
                  确认期间计时继续。
                </p>
                <div className="inline-actions">
                  <button
                    className="primary-button"
                    onClick={world.phase === "battle" ? online.concede : onExit}
                  >
                    确认退出
                  </button>
                  <button onClick={closeModal}>返回战场</button>
                </div>
              </div>
            ) : session && modal !== "split" && modal !== "merge" ? (
              session.report(closeModal, openManual, saveSession)
            ) : modal === "split" || modal === "merge" ? (
              <Reorganization
                submit={online?.submit}
                kind={modal}
                world={world}
                ids={ui.selected}
                onCancel={closeModal}
                onComplete={completeReorganization}
                onRendezvous={(anchorId, partnerId) => {
                  ui.setOrderMode([anchorId], "defend");
                  ui.setOrderMode([partnerId], "move");
                  ui.select([anchorId, partnerId]);
                  ui.setPaused(true);
                  setModal("");
                  setRevision((n) => n + 1);
                  setToast("已下令会合，到位后再次打开合并确认");
                }}
              />
            ) : modal === "exit" ? (
              <>
                <span className="eyebrow">LEAVE THE TRAINING FIELD</span>
                <h2>{world.theater ? "返回天下图" : "返回游戏主菜单"}</h2>
                <p>战局已暂停。请保存当前训练进度，或放弃本次未保存的变化。</p>
                <div className="inline-actions exit-actions">
                  <button
                    className="primary-button"
                    onClick={() => setModal("exit-save")}
                  >
                    保存后返回
                  </button>
                  <button onClick={onExit}>不保存返回</button>
                  <button onClick={closeModal}>取消返回</button>
                </div>
              </>
            ) : modal === "exit-save" ? (
              <>
                <SaveManager
                  world={world}
                  onMessage={setToast}
                  onLoad={(n) => {
                    worldRef.current = n;
                    setBoard((i) => i + 1);
                    setModal(
                      n.phase === "camp"
                        ? "camp"
                        : n.phase === "report"
                          ? "report"
                          : "",
                    );
                    ui.resetOrders();
                    ui.select([
                      n.armies.find((a) => a.factionId === "sheng")!.id,
                    ]);
                    setRevision((v) => v + 1);
                  }}
                  onSaved={onExit}
                />
                <button onClick={closeModal}>取消返回</button>
              </>
            ) : (
              <>
                <nav className="training-breadcrumb">
                  <span>战场训练营</span>
                  <button onClick={requestExit}>
                    {world.theater ? "返回天下图" : "返回游戏主菜单"}
                  </button>
                </nav>
                <Dialogs
                  deployRef={deployRef}
                  onTheater={onExit}
                  onPreview={setFundsPreview}
                  modal={modal}
                  world={world}
                  onModal={(kind) =>
                    kind === "manual" ? openManual() : setModal(kind)
                  }
                  onUpdate={() => setRevision((n) => n + 1)}
                  onMessage={setToast}
                  onReplace={(n) => {
                    setFundsPreview(undefined);
                    worldRef.current = n;
                    setBoard((i) => i + 1);
                    ui.resetOrders();
                    ui.setPaused(true);
                    ui.select(
                      n.armies
                        .filter((a) => a.factionId === "sheng")
                        .slice(0, 1)
                        .map((a) => a.id),
                    );
                    setRevision((v) => v + 1);
                  }}
                />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
