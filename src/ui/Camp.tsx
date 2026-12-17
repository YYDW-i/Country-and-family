import { useState } from "react";
import {
  ChevronRight,
  RotateCcw,
  Shield,
  Users,
  Check,
  ArrowLeft,
} from "lucide-react";
import type { World, Faction, TroopType } from "../core/types";
import { strength, average, veterans } from "../core/world";
import {
  applyArmySetup,
  trainingTroopTypes,
  type ArmySetup,
} from "../systems/setup";
import { initEconomy } from "../systems/economy";
import { trainingMission } from "../systems/training";
import {
  fundsDraft,
  fundsError,
  readFunds,
  readRations,
  sides,
  TrainingFunds,
} from "./TrainingFunds";
import units from "../../data/units.json";
type Draft = {
  troopType: TroopType;
  count: string;
  veteranPercent: string;
  training: string;
  dirty: boolean;
};
export function Camp({
  world,
  onUpdate,
  onStart,
  onMessage,
  onChoose,
}: {
  world: World;
  onUpdate: () => void;
  onStart: () => void;
  onMessage: (s: string) => void;
  onChoose?: () => void;
}) {
  const [side, setSide] = useState<Faction>("sheng");
  const [funds, setFunds] = useState(() => fundsDraft(world));
  const accounts = readFunds(funds);
  const armies = world.armies.filter(
    (a) => world.training || a.factionId === "sheng",
  );
  const shown = armies.filter((a) => a.factionId === side);
  const initial = () =>
    Object.fromEntries(
      armies.map((a) => [
        a.id,
        {
          troopType: a.cohorts[0].troopType,
          count: String(strength(a)),
          veteranPercent: String(
            Math.round((veterans(a) / Math.max(1, strength(a))) * 1000) / 10,
          ),
          training: String(Math.round(average(a, "training") * 10) / 10),
          dirty: false,
        },
      ]),
    );
  const [drafts, setDrafts] = useState<Record<string, Draft>>(initial);
  const edit = (id: string, field: keyof Omit<Draft, "dirty">, value: string) =>
    setDrafts((d) => ({
      ...d,
      [id]: { ...d[id], [field]: value, dirty: true },
    }));
  const current = shown.map((a) => drafts[a.id]);
  const total = current.reduce((n, d) => n + (Number(d.count) || 0), 0),
    veteranTotal = current.reduce(
      (n, d) =>
        n +
        Math.round(
          ((Number(d.count) || 0) * (Number(d.veteranPercent) || 0)) / 100,
        ),
      0,
    );
  const apply = () => {
    if (world.training && !accounts) {
      onMessage(fundsError);
      return false;
    }
    const changes: ArmySetup[] = [];
    for (const a of armies) {
      const d = drafts[a.id];
      if (!d.dirty) continue;
      if (
        !d.count.trim() ||
        !d.veteranPercent.trim() ||
        !d.training.trim() ||
        !Number.isInteger(Number(d.count)) ||
        Number(d.count) < 1 ||
        Number(d.count) > 100000 ||
        [d.veteranPercent, d.training].some(
          (value) => !(Number(value) >= 0 && Number(value) <= 100),
        )
      ) {
        setSide(a.factionId);
        onMessage(
          `${a.name}的人数须为 1–100000 整数，老兵比例和训练度须为 0–100`,
        );
        return false;
      }
      changes.push({
        armyId: a.id,
        troopType: d.troopType,
        count: Number(d.count),
        veteranPercent: Number(d.veteranPercent),
        training: Number(d.training),
      });
    }
    const result = applyArmySetup(world, changes);
    if (!result.ok) {
      onMessage(result.message);
      return false;
    }
    if (world.training && accounts)
      initEconomy(world, accounts, readRations(funds)!);
    onMessage(world.training ? "双方军团与军费配置已应用" : result.message);
    onUpdate();
    setDrafts(initial());
    return true;
  };
  return (
    <section className="training-camp">
      <header>
        <h2>战前军营</h2>
        {world.map.customName && <strong>{world.map.customName}</strong>}
        {onChoose && (
          <button onClick={onChoose}>
            <ArrowLeft size={16} />
            重选剧本
          </button>
        )}
        <p>
          {world.training
            ? trainingMission(world).description
            : "选兵种，定人数，配置好便可出征。"}
        </p>
      </header>
      {world.training && (
        <>
          <TrainingFunds draft={funds} onChange={setFunds} />
          {!accounts && <p role="alert">{fundsError}</p>}
        </>
      )}
      <div className="setup-summary">
        {world.training && (
          <div className="training-sides">
            {sides.map((id) => (
              <button
                key={id}
                className={id}
                aria-pressed={side === id}
                onClick={() => setSide(id)}
              >
                {id === "sheng" ? "我方军团" : "敌方军团"}
              </button>
            ))}
          </div>
        )}
        <span>
          <Shield size={17} />
          {shown.length} 支军团
        </span>
        <span>
          <Users size={17} />
          <b>{total.toLocaleString()}</b> 总兵力
        </span>
        <span>
          老兵 <b>{veteranTotal.toLocaleString()}</b> 人
        </span>
      </div>
      <div className="setup-table">
        <div className="setup-header">
          <span>军团</span>
          <span>兵种</span>
          <span>人数</span>
          <span>老兵比例 %</span>
          <span>训练度 /100</span>
        </div>
        {shown.map((a) => {
          const d = drafts[a.id];
          return (
            <div
              key={a.id}
              className={"setup-row " + (d.dirty ? "modified" : "")}
            >
              <span className="setup-army-name">
                <b>{a.name}</b>
                <small>
                  {Math.round(
                    ((Number(d.count) || 0) * (Number(d.veteranPercent) || 0)) /
                      100,
                  ).toLocaleString()}{" "}
                  老兵
                </small>
              </span>
              <select
                aria-label={a.name + "兵种"}
                value={d.troopType}
                onChange={(e) => edit(a.id, "troopType", e.target.value)}
              >
                {trainingTroopTypes.map((id) => (
                  <option key={id} value={id}>
                    {units[id].name}
                  </option>
                ))}
              </select>
              <input
                aria-label={a.name + "人数"}
                type="number"
                min="1"
                max="100000"
                step="1"
                value={d.count}
                onChange={(e) => edit(a.id, "count", e.target.value)}
              />
              <input
                aria-label={a.name + "老兵比例"}
                type="number"
                min="0"
                max="100"
                step="any"
                value={d.veteranPercent}
                onChange={(e) => edit(a.id, "veteranPercent", e.target.value)}
              />
              <input
                aria-label={a.name + "训练度"}
                type="number"
                min="0"
                max="100"
                step="any"
                value={d.training}
                onChange={(e) => edit(a.id, "training", e.target.value)}
              />
            </div>
          );
        })}
      </div>
      <p className="camp-hint">
        每军 1–100000 人，老兵比例与训练度 0–100。普通兵经验 18，老兵经验 55。
        {world.training && "每 60 战场分钟结算收入。"}
      </p>
      <div className="setup-actions">
        <button
          onClick={() => {
            setDrafts(initial());
            setFunds(fundsDraft(world));
          }}
        >
          <RotateCcw size={14} />
          恢复当前配置
        </button>
        <button onClick={apply}>
          <Check size={14} />
          应用配置
        </button>
        <button
          className="primary-button"
          onClick={() => {
            if (apply()) onStart();
          }}
        >
          {world.result ? "完成配置，返回战报" : "完成配置，进入部署"}
          <ChevronRight size={16} />
        </button>
      </div>
    </section>
  );
}
