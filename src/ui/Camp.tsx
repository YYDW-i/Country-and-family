import { useState } from "react";
import { Tent, Shield, Users, Wheat, ChevronRight, Swords } from "lucide-react";
import type { World, TroopType } from "../core/types";
import { strength, average, veterans } from "../core/world";
import {
  train,
  reinforce,
  splitArmy,
  mergeArmies,
  transferVeterans,
  rearm,
} from "../systems/growth";
import units from "../../data/units.json";
export function Camp({
  world,
  onUpdate,
  onStart,
  onMessage,
}: {
  world: World;
  onUpdate: () => void;
  onStart: () => void;
  onMessage: (s: string) => void;
}) {
  const [id, setId] = useState(
      world.armies.find((a) => a.factionId === "sheng")!.id,
    ),
    [target, setTarget] = useState(""),
    [days, setDays] = useState(5),
    [count, setCount] = useState(500),
    [troop, setTroop] = useState<TroopType>("heavyInfantry"),
    [preview, setPreview] = useState<{ text: string; run: () => void } | null>(
      null,
    );
  const armies = world.armies.filter((a) => a.factionId === "sheng"),
    a = armies.find((a) => a.id === id) ?? armies[0];
  const action = (
    operation: (w: World) => { ok: boolean; message: string },
    text: string,
  ) => {
    const copy = structuredClone(world),
      result = operation(copy);
    if (!result.ok) {
      onMessage(result.message);
      return;
    }
    const before = average(a, "training"),
      after = copy.armies.find((c) => c.id === a.id);
    setPreview({
      text: `${text}。${after ? `兵力 ${strength(a)} → ${strength(after)}；训练 ${before.toFixed(1)} → ${average(after, "training").toFixed(1)}；老兵 ${Math.round((veterans(after) / Math.max(1, strength(after))) * 100)}%。` : ""} 粮草消耗 ${(world.resources.sheng.food - copy.resources.sheng.food).toFixed(0)}，军械消耗 ${world.resources.sheng.equipment - copy.resources.sheng.equipment}。`,
      run: () => {
        onMessage(operation(world).message);
        onUpdate();
        setPreview(null);
      },
    });
  };
  return (
    <>
      <span className="eyebrow">MUSTER · TRAIN · INHERIT</span>
      <h2>战前军营</h2>
      <p>老兵薪火相传，诸军整装待发。</p>
      <div className="camp-resources">
        <span>
          <Wheat size={15} />
          {world.resources.sheng.food.toFixed(0)} 粮
        </span>
        <span>
          <Swords size={15} />
          {world.resources.sheng.equipment} 军械
        </span>
        <span>
          <Users size={15} />
          {world.resources.sheng.recruits} 预备兵
        </span>
        <span>
          <Tent size={15} />
          军营 {world.campDays} 日
        </span>
      </div>
      <label className="field">
        整军军团
        <select
          value={a.id}
          onChange={(e) => {
            setId(e.target.value);
            setPreview(null);
          }}
        >
          {armies.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} · {strength(a)}人
            </option>
          ))}
        </select>
      </label>
      <div className="camp-stats">
        <span>
          训练 <b>{average(a, "training").toFixed(1)}</b>
        </span>
        <span>
          经验 <b>{average(a, "experience").toFixed(1)}</b>
        </span>
        <span>
          老兵{" "}
          <b>{Math.round((veterans(a) / Math.max(1, strength(a))) * 100)}%</b>
        </span>
        <span>
          荣誉 <b>{a.honors.join("、") || "初出茅庐"}</b>
        </span>
      </div>
      <div className="camp-actions">
        <div>
          <h3>
            <Shield size={16} />
            兵种改编
          </h3>
          <p>重新配发武器，保留人员训练与经验，消耗每人0.3份军械。</p>
          <select
            aria-label="改编兵种"
            value={troop}
            onChange={(e) => setTroop(e.target.value as TroopType)}
          >
            {Object.entries(units).map(([id, u]) => (
              <option value={id} key={id}>
                {u.name}
              </option>
            ))}
          </select>
          <button
            onClick={() =>
              action((w) => rearm(w, a.id, troop), `改编为${units[troop].name}`)
            }
          >
            预览改编
          </button>
        </div>
        <div>
          <h3>
            <Tent size={16} />
            老兵指导训练
          </h3>
          <p>本军团老兵指导新兵，增加训练度；实战经验须在战场取得。</p>
          <select
            aria-label="训练天数"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            {[1, 5, 10, 20].map((n) => (
              <option key={n} value={n}>
                {n} 日
              </option>
            ))}
          </select>
          <button
            onClick={() => action((w) => train(w, a.id, days), `训练${days}日`)}
          >
            预览训练
          </button>
        </div>
        <div>
          <h3>
            <Users size={16} />
            补充新兵
          </h3>
          <p>新兵训练15、经验0。补员会稀释军团的平均素质与老兵占比。</p>
          <select
            aria-label="补员人数"
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
          >
            {[100, 500, 1000, 2000].map((n) => (
              <option key={n} value={n}>
                {n} 人
              </option>
            ))}
          </select>
          <button
            onClick={() =>
              action((w) => reinforce(w, a.id, count), `补员${count}人`)
            }
          >
            预览补员
          </button>
        </div>
        <div>
          <h3>
            <Shield size={16} />
            军团整编
          </h3>
          <p>保留兵员分组、训练与经验，战役中禁止整编。</p>
          <select
            aria-label="整编目标"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          >
            <option value="">选择另一军团</option>
            {armies
              .filter((b) => b.id !== a.id)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
          </select>
          <div className="inline-actions">
            <button
              onClick={() =>
                action((w) => splitArmy(w, a.id), "均分为两支军团")
              }
            >
              分拆
            </button>
            <button
              onClick={() =>
                action((w) => mergeArmies(w, a.id, target), "合并目标军团")
              }
            >
              合编
            </button>
            <button
              onClick={() =>
                action(
                  (w) => transferVeterans(w, a.id, target, 100),
                  "调拨100名老兵至目标军团",
                )
              }
            >
              调拨骨干
            </button>
          </div>
        </div>
      </div>
      {preview && (
        <div className="preview-box">
          <p>{preview.text}</p>
          <button className="primary-button" onClick={preview.run}>
            确认整军
          </button>
        </div>
      )}
      <details className="archives">
        <summary>军团档案与兵员分组</summary>
        <p>
          建军：{a.founded} · 参战 {a.battlesParticipated} · 胜 {a.battlesWon}·
          累计补员 {a.recruitsTotal ?? 0} · 累计损失{" "}
          {a.history.reduce((n, h) => n + h.losses, 0)}
        </p>
        {a.cohorts.map((c) => (
          <p key={c.id}>
            {units[c.troopType].name} {c.count}人 · 训练{c.training.toFixed(1)}{" "}
            · 经验{c.experience.toFixed(1)} · 装备{c.equipment}
          </p>
        ))}
        {a.history.map((h, i) => (
          <p key={i}>
            {h.scenarioId} · {h.won ? "胜" : "败"} · 损失{h.losses}人 · 训练
            {h.training.toFixed(1)}
          </p>
        ))}
      </details>
      <button className="primary-button" onClick={onStart}>
        完成整军，进入部署 <ChevronRight size={16} />
      </button>
    </>
  );
}
