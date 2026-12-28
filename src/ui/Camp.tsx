import { defaultIdentity, validIdentity } from "../core/identity";
import { battlePool, headcount, battleBudget } from "../kingdoms/register";
import { terrainBook } from "../kingdoms/seatMap";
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
import { configureOpening, type WarEconomy } from "../systems/economy";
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
  onPreview,
  deployRef,
}: {
  world: World;
  onUpdate: () => void;
  onStart: () => void;
  onMessage: (s: string) => void;
  onChoose?: () => void;
  onPreview?: (account: WarEconomy["accounts"]["sheng"]) => void;
  deployRef?: React.Ref<HTMLButtonElement>;
}) {
  const [side, setSide] = useState<Faction>("sheng");
  const [funds, setFunds] = useState(() => fundsDraft(world));
  const [identity, setIdentity] = useState(world.identity ?? defaultIdentity);
  const armyNames = () =>
    Object.fromEntries(world.armies.map((a) => [a.id, a.name]));
  const [names, rename] = useState(armyNames);
  const accounts = readFunds(funds);
  const limit =
    world.theater && !world.theater.legacy
      ? battleBudget(world.theater, "sheng")
      : null;
  const overBudget =
    limit &&
    accounts &&
    (accounts.sheng.money > limit.money ||
      accounts.sheng.income > limit.income);
  const preview = (draft: ReturnType<typeof fundsDraft>) => {
    setFunds(draft);
    const account = readFunds(draft)?.sheng;
    if (account) onPreview?.(account);
  };
  const applyFunds = () => {
    if (world.training && accounts)
      configureOpening(world, accounts, readRations(funds)!, funds.recruitment);
  };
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
  const edit = (
    id: string,
    field: keyof Omit<Draft, "dirty">,
    value: string,
  ) => {
    onMessage("");
    setDrafts((d) => ({
      ...d,
      [id]: { ...d[id], [field]: value, dirty: true },
    }));
  };
  const current = shown.map((a) => drafts[a.id]);
  const cap = world.theater
    ? headcount(battlePool(world.theater, side))
    : Infinity;
  const readOnly = !!world.theater && side === "shuo";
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
    if (overBudget) {
      onMessage("本次军费超过国家预算");
      return false;
    }
    if (world.training && !accounts) {
      onMessage(fundsError);
      return false;
    }
    const next = {
      sheng: identity.sheng.trim(),
      shuo: identity.shuo.trim(),
      command: identity.command.trim(),
    };
    if (world.training && !validIdentity(next)) {
      onMessage("请填写军号及双方国号，双方国号须不同");
      return false;
    }
    const seen = new Set<string>();
    const changes: ArmySetup[] = [];
    for (const a of armies) {
      const d = drafts[a.id];
      if (world.training) {
        const name = names[a.id].trim();
        if (!name || seen.has(name)) {
          setSide(a.factionId);
          onMessage("军团番号不能为空或重复");
          return false;
        }
        seen.add(name);
      }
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
    if (world.training && accounts) {
      world.identity = next;
      setIdentity(next);
      for (const a of world.armies) a.name = names[a.id].trim();
      rename(armyNames());
      applyFunds();
    }
    onMessage(world.training ? "双方军团与军费配置已应用" : result.message);
    onUpdate();
    setDrafts(initial());
    return true;
  };
  return (
    <section className="training-camp">
      <header>
        <h2>战前军营</h2>
        {world.theater && <strong>{terrainBook[world.theater.to][0]}</strong>}
        {world.map.customName && <strong>{world.map.customName}</strong>}
        {onChoose && (
          <button
            onClick={() => {
              if (world.training && !accounts) return onMessage(fundsError);
              applyFunds();
              onChoose();
            }}
          >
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
          <div className="army-identity">
            {(["sheng", "command", "shuo"] as const).map((k) => (
              <label key={k}>
                {
                  { sheng: "我方国号", command: "我方军号", shuo: "敌方国号" }[
                    k
                  ]
                }
                <input
                  value={identity[k]}
                  maxLength={k === "command" ? 10 : 5}
                  onChange={(e) =>
                    setIdentity({ ...identity, [k]: e.target.value })
                  }
                />
              </label>
            ))}
            <small>军旗取国号末字</small>
          </div>
          <TrainingFunds
            draft={funds}
            onChange={preview}
            theater={!!world.theater}
          />
          {!accounts && <p role="alert">{fundsError}</p>}
          {overBudget && (
            <p role="alert">
              超出预算，初始至多 {limit.money} 钱，每时至多 {limit.income} 钱。
            </p>
          )}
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
          <b>{total.toLocaleString()}</b>{" "}
          {world.theater
            ? " / " +
              cap.toLocaleString() +
              ((side === "sheng") === world.theater.defending
                ? " 守军"
                : " 机动军")
            : "总兵力"}
        </span>
        <span>
          老兵 <b>{veteranTotal.toLocaleString()}</b> 人
        </span>
      </div>
      <div className="setup-table">
        <div className="setup-header">
          <span>{world.training ? "军团番号" : "军团"}</span>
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
                {world.training ? (
                  <input
                    aria-label={a.name + "番号"}
                    readOnly={readOnly}
                    value={names[a.id]}
                    maxLength={12}
                    onChange={(e) =>
                      rename({ ...names, [a.id]: e.target.value })
                    }
                  />
                ) : (
                  <b>{a.name}</b>
                )}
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
                disabled={readOnly}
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
                readOnly={readOnly}
                type="number"
                min="1"
                max="100000"
                step="1"
                value={d.count}
                onChange={(e) => edit(a.id, "count", e.target.value)}
              />
              <input
                aria-label={a.name + "老兵比例"}
                readOnly={!!world.theater}
                type="number"
                min="0"
                max="100"
                step="any"
                value={d.veteranPercent}
                onChange={(e) => edit(a.id, "veteranPercent", e.target.value)}
              />
              <input
                aria-label={a.name + "训练度"}
                readOnly={!!world.theater}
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
        {world.theater ? (
          total > cap ? (
            <strong role="alert">
              超过兵籍上限 {(total - cap).toLocaleString()} 人，请调减。
            </strong>
          ) : (
            "训练度和老兵比例按兵龄计算。" +
            (readOnly
              ? "敌方编制仅供查阅。"
              : "可调兵种与人数，尚余 " +
                (cap - total).toLocaleString() +
                " 人。")
          )
        ) : (
          "每军 1–100000 人，老兵比例与训练度 0–100。普通兵经验 18，老兵经验 55。"
        )}
        {world.training &&
          !world.theater &&
          "每个战场小时结算一次收入。关闭军营也会应用配置并进入部署。"}
      </p>
      <div className="setup-actions">
        <button
          onClick={() => {
            setDrafts(initial());
            preview(fundsDraft(world));
            rename(armyNames());
            setIdentity(world.identity ?? defaultIdentity);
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
          ref={deployRef}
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
