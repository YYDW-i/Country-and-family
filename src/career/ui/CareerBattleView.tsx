import { useLayoutEffect, useRef, useState } from "react";
import type { CareerBattleViewProps } from "../militaryTypes";
import { average, strength } from "../../core/world";
import { BattleDesk } from "../../ui/App";
import { useUI } from "../../store/ui";
import { dateLabel } from "./Primitives";
import {
  beginDeployment,
  checkpointCareerBattle,
  getMilitary,
  settleCareerBattle,
  tickCareerBattle,
} from "../military";

// A loaded save mounts a new session. Opening a save window must not replace the
// world the battlefield is observing or lose commands queued since the last save.
export function CareerBattleView({
  state,
  update,
  onSave,
}: CareerBattleViewProps) {
  const [live] = useState(() => structuredClone(state));
  const p = getMilitary(live).pending!;
  const { request, world } = p;
  const fraction = useRef(0);
  useLayoutEffect(() => {
    const previous = useUI.getState();
    useUI.setState({
      selected: p.selected,
      paused: true,
      speed: p.speed,
      layer: "standard",
      groups: {},
      orderModes: {},
    });
    return () => useUI.setState(previous);
  }, [p]);
  function snapshot() {
    const ui = useUI.getState();
    p.selected = ui.selected.filter((id) => request.armyIds.includes(id));
    p.speed = ui.speed;
    return checkpointCareerBattle(live);
  }
  function settle() {
    update(
      () => settleCareerBattle(snapshot(), request.id),
      "战后损益已一次结算",
    );
  }
  return (
    <BattleDesk
      initialWorld={world}
      onExit={settle}
      session={{
        date: dateLabel(live.month),
        food: request.committedFood,
        mission: {
          name: "苍梧守隘",
          description: request.objective.text,
          limit: request.maxTicks,
          target: request.objective.facilityId,
        },
        blocked: !!state.ui.panel,
        begin: () => beginDeployment(p),
        advance: (dt, speed) => {
          fraction.current += dt * speed * 10;
          const ticks = Math.floor(fraction.current + 1e-9);
          if (ticks) {
            fraction.current -= ticks;
            tickCareerBattle(p, ticks);
          }
        },
        save: () => onSave(snapshot()),
        report: (close, manual, save) => (
          <section className="career-orders">
            <h2>
              {world.result
                ? world.result.winner === "sheng"
                  ? "守隘告捷"
                  : "守隘失利"
                : "自由军役 · 苍梧守隘"}
            </h2>
            <p>{world.result?.reason ?? request.objective.text}</p>
            <p>
              {dateLabel(live.month)} · 已过 {world.tick} / {request.maxTicks}{" "}
              刻 · 调粮 {request.committedFood} 份
            </p>
            {request.initialArmies.map((a) => {
              const real = world.armies.find((b) => b.id === a.id)!;
              return (
                <p key={a.id}>
                  <b>{a.name}</b>　出征 {strength(a)}　现员 {strength(real)}
                  　战损 {strength(a) - strength(real)}　经验{" "}
                  {average(real, "experience").toFixed(1)}
                </p>
              );
            })}
            <p>
              {world.result
                ? "结算后将更新军功、军粮和各部兵员。"
                : "奉令出征期间编制固定。存档会保留军团位置、军令队列和战役进度。"}
            </p>
            <div className="inline-actions exit-actions">
              {world.result ? (
                <button className="primary-button" onClick={settle}>
                  结算并返回军营
                </button>
              ) : (
                <button onClick={close}>返回战场</button>
              )}
              <button onClick={save}>
                {world.result ? "保存战报断点" : "保存战役断点"}
              </button>
              <button onClick={manual}>作战手册</button>
            </div>
            {world.result && (
              <details>
                <summary>查看战报</summary>
                {world.events.map((e, i) => (
                  <p key={i}>
                    {e.tick}刻 · {e.text}
                  </p>
                ))}
              </details>
            )}
          </section>
        ),
      }}
    />
  );
}
