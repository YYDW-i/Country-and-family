import { useState } from "react";
import { ChevronRight, RotateCcw, Shield, Users, Check } from "lucide-react";
import type { World, TroopType } from "../core/types";
import { strength, average, veterans } from "../core/world";
import { applyArmySetup, type ArmySetup } from "../systems/setup";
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
}: {
  world: World;
  onUpdate: () => void;
  onStart: () => void;
  onMessage: (s: string) => void;
}) {
  const armies = world.armies.filter((a) => a.factionId === "sheng");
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
  const total = Object.values(drafts).reduce(
      (n, d) => n + (Number(d.count) || 0),
      0,
    ),
    veteranTotal = Object.values(drafts).reduce(
      (n, d) =>
        n +
        Math.round(
          ((Number(d.count) || 0) * (Number(d.veteranPercent) || 0)) / 100,
        ),
      0,
    );
  const apply = () => {
    const changes: ArmySetup[] = [];
    for (const a of armies) {
      const d = drafts[a.id];
      if (!d.dirty) continue;
      if (!d.count.trim() || !d.veteranPercent.trim() || !d.training.trim()) {
        onMessage("请填写人数、老兵比例和训练度");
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
    onMessage(result.message);
    if (!result.ok) return false;
    onUpdate();
    setDrafts(initial());
    return true;
  };
  return (
    <>
      <span className="eyebrow">ARMY SETUP · READY FOR BATTLE</span>
      <h2>战前军营</h2>
      <p>选兵种，定人数，配置好便可出征。</p>
      <div className="setup-summary">
        <span>
          <Shield size={17} />
          {armies.length} 支军团
        </span>
        <span>
          <Users size={17} />
          <b>{total.toLocaleString()}</b> 总兵力
        </span>
        <span>
          老兵 <b>{veteranTotal.toLocaleString()}</b> 人
        </span>
        <small>自由配置 · 不消耗资源 · 无需等待</small>
      </div>
      <div className="setup-table">
        <div className="setup-header">
          <span>军团</span>
          <span>兵种</span>
          <span>人数</span>
          <span>老兵比例 %</span>
          <span>训练度 /100</span>
        </div>
        {armies.map((a) => {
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
                {Object.entries(units)
                  .filter(
                    ([id]) =>
                      ![
                        "rifleInfantry",
                        "mountedRifles",
                        "machineGunners",
                        "engineers",
                      ].includes(id),
                  )
                  .map(([id, u]) => (
                    <option key={id} value={id}>
                      {u.name}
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
                step="1"
                value={d.veteranPercent}
                onChange={(e) => edit(a.id, "veteranPercent", e.target.value)}
              />
              <input
                aria-label={a.name + "训练度"}
                type="number"
                min="0"
                max="100"
                step="1"
                value={d.training}
                onChange={(e) => edit(a.id, "training", e.target.value)}
              />
            </div>
          );
        })}
      </div>
      <p className="setup-note">
        人数1–100000，老兵比例和训练度0–100。按人数计算老兵；普通兵经验18，老兵经验55，训练度独立配置。未修改的军团保留原有经验和档案。
      </p>
      <div className="setup-actions">
        <button onClick={() => setDrafts(initial())}>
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
    </>
  );
}
