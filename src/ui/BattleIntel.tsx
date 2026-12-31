import { days } from "../systems/rations";
import { Crosshair, Swords } from "lucide-react";
import units from "../../data/units.json";
import type { Army, ArmyStatus, Observation } from "../core/types";
import { useUI } from "../store/ui";
import { recentCombat } from "../systems/intelligence";
import "./battleIntel.css";

const status: Record<ArmyStatus, string> = {
  idle: "待命",
  marching: "行军",
  defending: "防御",
  resting: "休整",
  fighting: "交战",
  retreating: "撤退",
  routed: "崩溃（溃散）",
};

export function EnemyIntel({
  s,
  onTarget,
  highlighted,
  onHover,
}: {
  s: Observation;
  onTarget: (id: string) => void;
  highlighted?: string;
  onHover?: (id?: string) => void;
}) {
  const selected = useUI((state) => state.selected);
  const current = s.contacts.filter((c) => c.current);
  const previous = s.contacts.filter((c) => !c.current);
  const rows = current.map((c) => {
    const detail = c.level === "detailed";
    const target =
      detail && c.combat?.tick === c.seenAt && c.combat.targetArmyId;
    const opponents = s.armies.filter(
      (a) =>
        a.id === target ||
        (a.combat?.tick === s.tick && a.combat.targetArmyId === c.id),
    );
    const targeted = s.armies.some(
      (a) => selected.includes(a.id) && a.orders[0]?.targetArmyId === c.id,
    );
    return { c, detail, opponents, targeted };
  });
  rows.sort(
    (a, b) => Number(!!b.opponents.length) - Number(!!a.opponents.length),
  );
  return (
    <section className="contacts-panel enemy-intel" aria-label="敌军情报">
      <h3>
        <Swords size={17} />
        敌军情报
        <small>
          可见 {current.length} · 旧报 {previous.length}
        </small>
      </h3>
      <div className="enemy-list">
        {!s.contacts.length && <p>视野内暂未发现敌军</p>}
        {rows.map(({ c, detail, opponents, targeted }) => {
          const state = detail ? c.status : undefined;
          const names = opponents.map((a) => a.name).join("、");
          return (
            <button
              key={c.id}
              className={targeted ? "enemy-target targeted" : "enemy-target"}
              aria-label={`攻击 ${c.name}`}
              data-pointed={highlighted === c.id || undefined}
              onPointerEnter={() => onHover?.(c.id)}
              onPointerLeave={() => onHover?.()}
              title={`点击指定${c.name}为目标${names && " · 交手 " + names}`}
              onClick={() => onTarget(c.id)}
            >
              <span className="enemy-title">
                {targeted && <Crosshair size={15} />}
                <strong>{c.name}</strong>
                <span className="enemy-state" data-state={state}>
                  {state ? status[state] : "状态不明"}
                </span>
              </span>
              <span className="enemy-numbers">
                {c.type && units[c.type].name}
                {c.count == null
                  ? "兵力不明"
                  : ` ${detail ? "" : "约"}${c.count.toLocaleString("zh-CN")}人`}
                {detail &&
                  c.food != null &&
                  (c.food === 0 ? " · 断粮" : " · 粮 " + days(c.food))}
              </span>
              {detail && c.morale != null && c.organization != null && (
                <span className="enemy-vitals">
                  士气 {Math.round(c.morale)} · 组织{" "}
                  {Math.round(c.organization)}
                  {c.formation
                    ? " · 防御阵形"
                    : c.intent === "charge"
                      ? " · 冲锋"
                      : ""}
                </span>
              )}
              {names && <span className="enemy-opponents">交手 · {names}</span>}
            </button>
          );
        })}
        {previous.map((c) => (
          <div className="enemy-old" key={c.id}>
            <span>旧报 · {c.name}</span>
            <span>
              {s.tick - c.seenAt} 分钟前位于（{Math.round(c.position.x)},{" "}
              {Math.round(c.position.y)}）
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

const bonus = (factor: number) => `+${Math.round((factor - 1) * 1000) / 10}%`;
const directions = { front: "正面攻击", flank: "侧翼袭击", rear: "背后袭击" };

function strike(
  attacker: Pick<Army, "id" | "name">,
  defender: Pick<Army, "name">,
  combat: NonNullable<Army["combat"]>,
  enemy: boolean,
) {
  const {
    directionMultiplier: angle = 1,
    chargeMultiplier: charge = 1,
    ambushMultiplier: ambush = 1,
    skillMultiplier: skill = 1,
  } = combat;
  const modifiers = [
    { name: directions[combat.direction], value: angle },
    { name: "冲锋", value: charge },
    { name: "伏击", value: ambush },
    { name: combat.skillName ?? "战技", value: skill },
  ].filter((m) => m.value > 1);
  return {
    id: attacker.id,
    attacker: attacker.name,
    defender: defender.name,
    enemy,
    tick: combat.tick,
    factor: angle * charge * ambush * skill,
    defense: combat.defenseMultiplier,
    label:
      modifiers.length > 1
        ? modifiers.map((m) => `${m.name} ${bonus(m.value)}`).join(" · ")
        : (modifiers[0]?.name ?? directions.front),
  };
}

export function BattleFeed({ s }: { s: Observation }) {
  const visible = s.contacts.filter((c) => c.current && c.level !== "vague");
  const strikes = [];
  for (const a of s.armies) {
    const combat = recentCombat(a.combat, s.tick);
    if (!combat) continue;
    const target = visible.find((c) => c.id === combat.targetArmyId);
    if (target) strikes.push(strike(a, target, combat, false));
  }
  for (const c of visible) {
    const combat = c.level === "detailed" && recentCombat(c.combat, s.tick);
    if (!combat) continue;
    const target = s.armies.find((a) => a.id === combat.targetArmyId);
    if (target) strikes.push(strike(c, target, combat, true));
  }
  if (!strikes.length) return null;
  strikes.sort((a, b) => b.factor - a.factor || b.tick - a.tick);
  return (
    <section className="battle-feed" aria-label="近期攻击加成">
      {strikes.slice(0, 2).map((hit) => (
        <div className="battle-hit" key={hit.id}>
          <div className="battle-pair">
            <span className={hit.enemy ? "foe" : "ally"}>{hit.attacker}</span>→
            <span className={hit.enemy ? "ally" : "foe"}>{hit.defender}</span>
          </div>
          <div className="battle-bonus">
            {hit.label}
            {hit.factor > 1 && <strong>伤害 {bonus(hit.factor)}</strong>}
            {hit.defense > 1 && <strong>守方防御 {bonus(hit.defense)}</strong>}
          </div>
        </div>
      ))}
    </section>
  );
}
