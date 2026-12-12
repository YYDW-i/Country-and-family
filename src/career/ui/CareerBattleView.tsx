import { useEffect, useRef, useState } from "react";
import type { OrderKind, Point } from "../../core/types";
import type { CareerState } from "../types";
import type { CareerBattleViewProps } from "../militaryTypes";
import { average, strength } from "../../core/world";
import { observe } from "../../systems/intelligence";
import { Battlefield } from "../../rendering/Battlefield";
import { useUI } from "../../store/ui";
import {
  checkpointCareerBattle,
  getMilitary,
  issueCareerBattleOrder,
  settleCareerBattle,
  startCareerBattle,
  tickCareerBattle,
} from "../military";

const commands: [OrderKind | "ambushAttack", string][] = [
  ["move", "行军"],
  ["attack", "进攻"],
  ["defend", "防御"],
  ["retreat", "撤退"],
  ["rest", "休整"],
  ["ambush", "埋伏"],
  ["ambushAttack", "发动伏击"],
  ["charge", "冲锋"],
];
export function CareerBattleView({
  state,
  update,
  onCheckpoint,
  onSave,
}: CareerBattleViewProps) {
  const [initial] = useState(() => structuredClone(state));
  const live = useRef<CareerState>(initial),
    sent = useRef<CareerState | null>(null),
    callbacks = useRef({ onCheckpoint, onSave }),
    [, render] = useState(0),
    [mode, setMode] = useState<OrderKind | "ambushAttack">("move"),
    [message, setMessage] = useState("部署于西侧合法区域，开始后守住苍梧隘。"),
    [menu, setMenu] = useState(false),
    dialog = useRef<HTMLDivElement>(null);
  callbacks.current = { onCheckpoint, onSave };
  const p = getMilitary(live.current).pending;
  useEffect(() => {
    if (state !== sent.current) live.current = structuredClone(state);
    const n = getMilitary(live.current).pending;
    if (n) {
      useUI.getState().select(n.selected);
      useUI.getState().setPaused(n.paused);
    }
    render((v) => v + 1);
  }, [state]);
  function checkpoint(save = false) {
    try {
      const snap = checkpointCareerBattle(live.current);
      live.current = snap;
      sent.current = snap;
      useUI.getState().setPaused(true);
      callbacks.current.onCheckpoint(snap);
      if (save) callbacks.current.onSave(snap);
      render((v) => v + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  }
  const saveRef = useRef(checkpoint);
  saveRef.current = checkpoint;
  useEffect(() => {
    const previousUI = useUI.getState();
    const current = getMilitary(live.current).pending;
    if (current) {
      useUI.getState().select(current.selected);
      useUI.getState().setPaused(true);
      useUI.getState().setLayer("standard");
    }
    let frame = 0,
      last = 0,
      fraction = 0,
      lastDraw = 0;
    const animate = (now: number) => {
      const n = getMilitary(live.current).pending;
      if (n && last && !n.paused && n.phase === "battle") {
        fraction += Math.min(0.25, (now - last) / 1000) * n.speed;
        const ticks = Math.floor((fraction + 1e-9) / 0.1);
        if (ticks) {
          fraction -= ticks * 0.1;
          tickCareerBattle(n, ticks);
        }
        if (n.world.result) {
          fraction = 0;
          saveRef.current(false);
        }
      } else fraction = 0;
      last = now;
      if (now - lastDraw > 90) {
        render((v) => v + 1);
        lastDraw = now;
      }
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    const key = (e: KeyboardEvent) => {
      // The parent save dialog owns its keys and focus trap while it is open.
      if (live.current.ui.panel) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        e.stopImmediatePropagation();
        saveRef.current(true);
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        saveRef.current(false);
        setMenu((v) => !v);
      }
      if (
        e.code === "Space" &&
        !["INPUT", "TEXTAREA", "BUTTON"].includes(
          (e.target as HTMLElement)?.tagName,
        )
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const b = getMilitary(live.current).pending;
        if (b?.phase === "battle") {
          b.paused = !b.paused;
          useUI.getState().setPaused(b.paused);
          render((v) => v + 1);
        }
      }
    };
    window.addEventListener("keydown", key, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", key, true);
      useUI.setState({
        selected: previousUI.selected,
        paused: previousUI.paused,
        layer: previousUI.layer,
        orderModes: previousUI.orderModes,
        groups: previousUI.groups,
      });
    };
  }, []);
  useEffect(() => {
    if (!menu && p?.phase !== "report") return;
    const node = dialog.current;
    if (!node) return;
    const previous = document.activeElement as HTMLElement | null;
    node.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = [
        ...node.querySelectorAll<HTMLElement>(
          'button:not(:disabled), summary, input:not(:disabled), [tabindex="0"]',
        ),
      ].filter((el) => el.getClientRects().length);
      if (!items.length) {
        event.preventDefault();
        return;
      }
      const first = items[0],
        last = items.at(-1)!;
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === node)
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || document.activeElement === node)
      ) {
        event.preventDefault();
        first.focus();
      }
    };
    node.addEventListener("keydown", trap);
    return () => {
      node.removeEventListener("keydown", trap);
      if (previous?.isConnected) previous.focus();
    };
  }, [menu, p?.phase]);
  if (!p) return null;
  const snapshot = observe(p.world, "sheng"),
    selected = snapshot.armies.filter((a) => p.selected.includes(a.id));
  function select(ids: string[]) {
    const n = getMilitary(live.current).pending!;
    n.selected = ids.filter((id) => n.request.armyIds.includes(id));
    useUI.getState().select(n.selected);
    render((v) => v + 1);
  }
  function order(target?: Point, append = false, enemyId?: string) {
    try {
      const n = getMilitary(live.current).pending!;
      live.current = issueCareerBattleOrder(
        live.current,
        n.selected,
        n.phase === "deployment" ? "move" : mode,
        target,
        append,
        enemyId,
      );
      setMessage("军令已下达，按真实战场规则执行");
      render((v) => v + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  }
  function pause() {
    if (p!.phase === "deployment")
      live.current = startCareerBattle(live.current);
    else if (p!.phase === "battle") p!.paused = !p!.paused;
    useUI.getState().setPaused(getMilitary(live.current).pending!.paused);
    render((v) => v + 1);
  }
  return (
    <div
      className="career-battle-view"
      style={{
        position: "fixed",
        inset: 0,
        display: "grid",
        gridTemplateRows: "auto minmax(0, 1fr) auto",
        background: "#e5e0ca",
        color: "#304b40",
        zIndex: 20,
        fontFamily: '"Microsoft YaHei", sans-serif',
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 16,
          padding: "12px 22px",
          background: "#173c33",
          color: "#ede5c9",
        }}
      >
        <strong>自由军役 · 苍梧守隘</strong>
        <span>第{p.request.lockedMonth}月 · 外层月历锁定</span>
        <span>
          {p.world.tick}/{p.request.maxTicks}刻
        </span>
        <button onClick={pause} disabled={p.phase === "report"}>
          {p.phase === "deployment"
            ? "开始战役"
            : p.paused
              ? "继续战役"
              : "暂停战役"}
        </button>
        {[0.5, 1, 2, 4].map((speed) => (
          <button
            key={speed}
            aria-pressed={p.speed === speed}
            onClick={() => {
              p.speed = speed;
              render((v) => v + 1);
            }}
          >
            {speed}×
          </button>
        ))}
        <button onClick={() => checkpoint(true)}>暂停并保存 Ctrl+S</button>
        <button
          onClick={() => {
            checkpoint();
            setMenu(true);
          }}
        >
          菜单 Esc
        </button>
      </header>
      <main
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr) 260px",
          minHeight: 0,
        }}
      >
        <section
          className="map-viewport"
          style={{ position: "relative", minHeight: 0 }}
        >
          <Battlefield
            snapshot={snapshot}
            onSelect={select}
            onOrder={(target, append) => order(target, append)}
            onEnemyTarget={(id, append) => order(undefined, append, id)}
          />
          <span
            style={{
              position: "absolute",
              left: 16,
              bottom: 12,
              background: "#eff0d8db",
              padding: 10,
            }}
          >
            {p.phase === "deployment"
              ? "右键部署 · 点击开始"
              : p.paused
                ? "战役暂停 · 空格继续"
                : "战役进行中"}{" "}
            · 拖空地平移 / 滚轮缩放
          </span>
        </section>
        <aside
          style={{
            padding: 18,
            overflow: "auto",
            borderLeft: "1px solid #a6ae95",
          }}
        >
          <h3>有限军令</h3>
          <p style={{ lineHeight: 1.8, fontSize: 13 }}>
            {p.request.objective.text}
          </p>
          <p>
            授权{p.request.armyIds.length}支 · 调拨军粮{p.request.committedFood}
            份
          </p>
          <h4>军团</h4>
          {snapshot.armies.map((a) => (
            <button
              key={a.id}
              aria-pressed={p.selected.includes(a.id)}
              onClick={() => select([a.id])}
              style={{
                display: "block",
                width: "100%",
                marginBottom: 8,
                padding: 10,
              }}
            >
              {a.name} · {strength(a)}人 ·{" "}
              {a.status === "routed" ? "溃散" : "在阵"}
            </button>
          ))}
          <h4>可见敌军</h4>
          {snapshot.contacts
            .filter((c) => c.current)
            .map((c) => (
              <button
                key={c.id}
                onClick={() => order(undefined, false, c.id)}
                style={{ display: "block", marginBottom: 8 }}
              >
                {c.name} · {c.count ?? "兵力不明"}
              </button>
            ))}
          <details>
            <summary>战场纪要</summary>
            {snapshot.events
              .slice(-15)
              .reverse()
              .map((e, i) => (
                <p key={i} style={{ fontSize: 12 }}>
                  {e.tick}刻 · {e.text}
                </p>
              ))}
          </details>
        </aside>
      </main>
      <footer
        style={{
          padding: "10px 22px",
          borderTop: "1px solid #a6ae95",
          background: "#d9ddc4",
        }}
      >
        <p style={{ margin: "0 0 8px", fontSize: 12 }}>
          {selected
            .map(
              (a) =>
                `${a.name}：${strength(a)}人，士气${a.morale.toFixed(0)}，组织${a.organization.toFixed(0)}，粮${a.food.toFixed(0)}，经验${average(a, "experience").toFixed(1)}`,
            )
            .join("；") || "请选择授权军团"}
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {commands.map(([id, label]) => (
            <button
              key={id}
              aria-pressed={mode === id}
              disabled={!selected.length || p.phase !== "battle"}
              onClick={() => {
                setMode(id);
                useUI.getState().setOrderMode(p.selected, id);
                if (["defend", "rest"].includes(id)) {
                  try {
                    live.current = issueCareerBattleOrder(
                      live.current,
                      p.selected,
                      id as OrderKind,
                    );
                    render((v) => v + 1);
                  } catch (error) {
                    setMessage(String(error));
                  }
                }
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <p role="status" style={{ margin: "8px 0 0", fontSize: 12 }}>
          {message} · 选择军令后右键地点 / 点击可见敌军
        </p>
      </footer>
      {p.phase === "report" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="自由战役真实战报"
          ref={dialog}
          tabIndex={-1}
          style={{
            position: "absolute",
            inset: "12% 18%",
            background: "#ece6d0",
            padding: 32,
            boxShadow: "0 0 0 200vmax #0b211ac9",
            overflow: "auto",
          }}
        >
          <h2>
            {p.world.result?.winner === "sheng" ? "守隘告捷" : "守隘失利"}
          </h2>
          <p>{p.world.result?.reason}</p>
          {p.request.initialArmies.map((a) => {
            const real = p.world.armies.find((b) => b.id === a.id)!;
            return (
              <p key={a.id}>
                {a.name}：战前{strength(a)}，幸存{strength(real)}，战损
                {strength(a) - strength(real)}；幸存经验
                {average(real, "experience").toFixed(1)}
              </p>
            );
          })}
          <p>结算按当前真实世界的兵员组、目标和战报写回，军令仅结算一次。</p>
          <div className="career-button-row">
            <button onClick={() => checkpoint(true)}>保存战报断点</button>
            <button
              className="career-primary"
              onClick={() => {
                const snap = checkpointCareerBattle(live.current);
                onCheckpoint(snap);
                update(
                  () => settleCareerBattle(snap, p.request.id),
                  "战后损益已一次结算",
                );
              }}
            >
              结算并返回军营
            </button>
          </div>
          <details>
            <summary>查看战报</summary>
            {p.world.events.map((e, i) => (
              <p key={i}>
                {e.tick}刻：{e.text}
              </p>
            ))}
          </details>
        </div>
      )}
      {menu && p.phase !== "report" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="自由战役菜单"
          ref={dialog}
          tabIndex={-1}
          style={{
            position: "absolute",
            left: "35%",
            right: "35%",
            top: "30%",
            padding: 30,
            background: "#ece6d0",
            boxShadow: "0 0 0 200vmax #0b211aab",
          }}
        >
          <h2>军令暂歇</h2>
          <p>
            已在固定模拟步暂停。保存保留军团、命令队列和随机状态；战役结束后统一结算。
          </p>
          <div className="career-button-row">
            <button onClick={() => checkpoint(true)}>存档</button>
            <button onClick={() => setMenu(false)}>返回战场</button>
          </div>
        </div>
      )}
    </div>
  );
}
