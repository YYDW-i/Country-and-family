import { worldMonth } from "../journey";
import { useLayoutEffect, useRef, useState } from "react";
import type { CareerBattleViewProps } from "../militaryTypes";
import { average, strength } from "../../core/world";
import { BattleDesk } from "../../ui/App";
import { BattleReport } from "../../ui/BattleReport";
import { useUI } from "../../store/ui";
import { dateLabel } from "./Primitives";
import {
  beginDeployment,
  checkpointCareerBattle,
  getMilitary,
  homeArmy,
  fieldReport,
  withdrawFromField,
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
    p.selected = ui.selected.filter((id) =>
      world.armies.some((a) => a.id === id && a.factionId === "sheng"),
    );
    p.speed = ui.speed;
    return checkpointCareerBattle(live);
  }
  function settle() {
    update((current) => {
      if (current.expansion?.military.pending?.request.id !== request.id)
        return current;
      return settleCareerBattle(snapshot(), request.id);
    }, "战后损益已一次结算");
  }
  return (
    <BattleDesk
      initialWorld={world}
      onExit={settle}
      session={{
        date: dateLabel(worldMonth(live)),
        food: request.committedFood,
        mission: {
          name: request.campaign
            ? world.identity!.command + " · 讨" + world.identity!.shuo
            : request.plan
              ? { capture: "攻占", defend: "死守", annihilate: "全歼" }[
                  request.plan.victory
                ] +
                " · " +
                request.plan.days +
                "日"
              : "苍梧守隘",
          description: request.objective.text,
          limit: request.maxTicks,
          target: request.objective.facilityId,
        },
        blocked: !!state.ui.panel,
        settleOnClose: !!request.campaign,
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
        report: (close, manual, save) =>
          world.result && request.plan ? (
            <BattleReport w={fieldReport(world)}>
              <button onClick={save}>保存战报断点</button>
              <button className="primary-button" onClick={settle}>
                {request.campaign ? "结算并继续月末" : "结算并返回军营"}
              </button>
            </BattleReport>
          ) : (
            <section className="career-orders">
              <h2>
                {world.result
                  ? world.result.winner === "sheng"
                    ? "出征告捷"
                    : "出征失利"
                  : request.plan
                    ? request.campaign
                      ? world.identity!.command + " · 讨" + world.identity!.shuo
                      : "自由军役 · 战场军令"
                    : "自由军役 · 苍梧守隘"}
              </h2>
              <p>{world.result?.reason ?? request.objective.text}</p>
              <p>
                {dateLabel(worldMonth(live))} · 已过 {world.tick} /{" "}
                {request.maxTicks} 刻 ·{" "}
                {request.campaign
                  ? "随军携粮四日"
                  : "调粮 " + request.committedFood + " 份"}
              </p>
              {request.initialArmies.map((a) => {
                const real = homeArmy(world, a);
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
                  : request.campaign
                    ? "各部兵额按出征名册核定。军费仅供在大本营收拢本部溃兵，战后按幸存者归建。"
                    : request.plan
                      ? "原营兵员按出身归建。战时新募只在本役使用，军费结算时实扣府库。"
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
                {request.plan && !world.result && world.tick > 0 && (
                  <button
                    onClick={() => {
                      if (
                        window.confirm(
                          "现在收兵？本役记为失利，保留现有伤亡，不获胜利军功。",
                        )
                      )
                        update(
                          () => withdrawFromField(snapshot()),
                          request.campaign
                            ? "已收兵，省图战损已入册"
                            : "已收兵归营，战损已入册",
                        );
                    }}
                  >
                    收兵归营
                  </button>
                )}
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
