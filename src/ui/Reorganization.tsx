import { attributeLimit } from "../systems/rations";
import { useMemo, useState } from "react";
import { GitFork, Merge, Shield, ArrowDownRight } from "lucide-react";
import type { Army, World } from "../core/types";
import { strength } from "../core/world";
import { distance } from "../systems/map";
import {
  attributeKeys,
  attributeRange,
  currentCommand,
  mergeBattleArmies,
  assessMerge,
  mergeDistanceText,
  planMergeRendezvous,
  issueMergeRendezvous,
  mergeCommandSource,
  splitBattleArmy,
  type AttributeKey,
} from "../systems/reorganization";
import units from "../../data/units.json";
import "./merge.css";

const attributeNames: Record<AttributeKey, string> = {
  morale: "士气",
  organization: "组织",
  stamina: "体力",
  food: "随军补给",
  equipmentReserve: "军械储备",
};
type Props = {
  submit?: import("../online/actions").Submit;
  world: World;
  ids: string[];
  kind: "split" | "merge";
  onCancel: () => void;
  onComplete: (keptId: string, removedId?: string) => void;
  onRendezvous?: (anchorId: string, partnerId: string) => void;
};

export function Reorganization(props: Props) {
  return props.kind === "split" ? (
    <SplitPanel {...props} />
  ) : (
    <MergePanel {...props} />
  );
}
function initialCounts(a: Army) {
  const counts = Object.fromEntries(
    a.cohorts.map((c) => [c.id, Math.floor(c.count / 2)]),
  );
  let left =
    Math.floor(strength(a) / 2) -
    Object.values(counts).reduce((n, c) => n + c, 0);
  for (const c of a.cohorts)
    if (left > 0 && counts[c.id] < c.count) {
      counts[c.id]++;
      left--;
    }
  return Object.fromEntries(
    Object.entries(counts).map(([id, n]) => [id, String(n)]),
  );
}
function SplitPanel({ submit, world, ids, onCancel, onComplete }: Props) {
  const a = world.armies.find((a) => a.id === ids[0])!;
  const [frontName, setFrontName] = useState(a.name),
    [rearName, setRearName] = useState(`${a.name.slice(0, 21)}后队`);
  const [counts, setCounts] = useState(() => initialCounts(a)),
    [attrs, setAttrs] = useState(() =>
      Object.fromEntries(attributeKeys.map((k) => [k, String(a[k])])),
    );
  const [error, setError] = useState("");
  const total = strength(a),
    front = a.cohorts.reduce((n, c) => n + (Number(counts[c.id]) || 0), 0),
    rear = total - front;
  const validCounts =
    a.cohorts.every(
      (c) =>
        counts[c.id].trim() !== "" &&
        Number.isInteger(Number(counts[c.id])) &&
        Number(counts[c.id]) >= 0 &&
        Number(counts[c.id]) <= c.count,
    ) &&
    front > 0 &&
    rear > 0;
  const confirm = () => {
    try {
      if (!validCounts || attributeKeys.some((k) => !attrs[k].trim()))
        throw new Error("请完整填写分配参数，前后队都须至少保留1人");
      const options = {
        frontName,
        rearName,
        frontCounts: Object.fromEntries(
          Object.entries(counts).map(([id, n]) => [id, Number(n)]),
        ),
        frontAttributes: Object.fromEntries(
          attributeKeys.map((k) => [k, Number(attrs[k])]),
        ),
      };
      if (submit) {
        const r = submit({ op: "split", id: a.id, options });
        if (!r.ok) throw Error(r.message);
      } else splitBattleArmy(world, a.id, options);
      onComplete(a.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "分离失败");
    }
  };
  return (
    <>
      <span className="eyebrow">
        DIVIDE THE BANNERS · {world.duel ? "LIVE" : "SIMULATION PAUSED"}
      </span>
      <h2>
        <GitFork size={24} />
        分离军团
      </h2>
      <p className="reorg-intro">
        {world.duel ? "战局继续，兵力变化时需重新分配。" : "战局已暂停。"}
        前队保持军令，后队在身后空位集结并撤向我方军营。
      </p>
      <div className="reorg-summary">
        <article>
          <span>
            <Shield size={17} />
            前队 · 保持{currentCommand(a)}
          </span>
          <strong>
            {front.toLocaleString()}
            <small> 人</small>
          </strong>
          <label>
            前队番号
            <input
              aria-label="前队番号"
              maxLength={24}
              value={frontName}
              onChange={(e) => setFrontName(e.target.value)}
            />
          </label>
        </article>
        <article>
          <span>
            <ArrowDownRight size={17} />
            后队 · 默认撤退
          </span>
          <strong>
            {rear.toLocaleString()}
            <small> 人</small>
          </strong>
          <label>
            后队番号
            <input
              aria-label="后队番号"
              maxLength={24}
              value={rearName}
              onChange={(e) => setRearName(e.target.value)}
            />
          </label>
        </article>
      </div>
      <h3 className="reorg-section-title">
        兵员分配 <small>兵员的训练、经验与装备随人保留</small>
      </h3>
      <div className="reorg-table">
        <div className="reorg-table-head">
          <span>原兵员档案</span>
          <span>原人数</span>
          <span>前队人数</span>
          <span>后队人数</span>
        </div>
        {a.cohorts.map((c, i) => (
          <div key={c.id}>
            <span>
              <b>
                {units[c.troopType].name} ·{" "}
                {c.experience >= 40 ? "老兵" : "常备兵"}
              </b>
              <small>
                训练 {c.training.toFixed(0)} · 经验 {c.experience.toFixed(0)} ·
                装备 {c.equipment.toFixed(0)}
              </small>
            </span>
            <span>{c.count.toLocaleString()}</span>
            <input
              aria-label={`第${i + 1}组前队人数`}
              type="number"
              min={0}
              max={c.count}
              step={1}
              value={counts[c.id]}
              onChange={(e) => setCounts({ ...counts, [c.id]: e.target.value })}
            />
            <span>
              {(c.count - (Number(counts[c.id]) || 0)).toLocaleString()}
            </span>
          </div>
        ))}
      </div>
      <h3 className="reorg-section-title">
        状态分配{" "}
        <small>
          调整前队，后队自动按人数守恒计算；士气上限130，粮食按各队人数折算
        </small>
      </h3>
      <div className="attribute-allocation">
        {attributeKeys.map((k) => {
          const limit = attributeLimit(k, world.economy?.rations),
            range = attributeRange(a[k], total, front, limit),
            back =
              rear > 0 ? (a[k] * total - Number(attrs[k]) * front) / rear : NaN;
          return (
            <label key={k}>
              <span>
                {attributeNames[k]}
                {world.economy && k === "food" ? "（天）" : ""}
                <small>原 {a[k].toFixed(1)}</small>
              </span>
              <span>
                前队
                <input
                  aria-label={`前队${attributeNames[k]}`}
                  type="number"
                  min={range.min}
                  max={range.max}
                  step="any"
                  value={attrs[k]}
                  onChange={(e) => setAttrs({ ...attrs, [k]: e.target.value })}
                />
              </span>
              <span>
                后队
                <output
                  className={
                    back < -0.00001 || back > limit + 0.00001
                      ? "invalid-value"
                      : ""
                  }
                >
                  {validCounts && Number.isFinite(back) ? back.toFixed(1) : "—"}
                </output>
              </span>
            </label>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="reorg-error">
          {error}
        </p>
      )}
      <div className="inline-actions reorg-confirm">
        <button
          className="primary-button"
          disabled={!validCounts}
          onClick={confirm}
        >
          确认分离
        </button>
        <button onClick={onCancel}>取消分离</button>
      </div>
    </>
  );
}
function MergePanel(props: Props) {
  const { world, ids, onCancel } = props;
  const anchor = world.armies.find(
    (a) => a.id === ids[0] && a.factionId === "sheng" && strength(a) > 0,
  );
  const choices = anchor
    ? world.armies
        .filter(
          (a) => a.factionId === "sheng" && strength(a) > 0 && a !== anchor,
        )
        .map((army) => {
          const { problem, needsMeeting } = assessMerge(world, [
            anchor.id,
            army.id,
          ]);
          const rank = !problem ? 0 : needsMeeting ? 1 : 2;
          return { army, rank, gap: distance(anchor.position, army.position) };
        })
        .sort((a, b) => a.rank - b.rank || a.gap - b.gap)
    : [];
  // Keep the chosen pair stable in a live match even as nearby armies move.
  const [partnerId, setPartnerId] = useState(
    () => ids[1] ?? choices[0]?.army.id ?? "",
  );
  const partner = choices.find((c) => c.army.id === partnerId)?.army;
  return (
    <section className="merge-board">
      <header>
        <div>
          <span>兵部</span>
          <h2>合并军团</h2>
        </div>
        <p>
          {world.duel ? "联机 · 战局继续" : "战局已暂停"}　同兵种相距不超过 6
          格，地面通路不超过 12 格即可合军。
        </p>
      </header>
      {anchor && choices.length > 0 && (
        <label className="merge-pick">
          合并对象
          <select
            aria-label="合并对象"
            value={partnerId}
            onChange={(e) => setPartnerId(e.target.value)}
          >
            {!partner && <option value="">请重新选择友军</option>}
            {choices.map(({ army, rank, gap }) => (
              <option key={army.id} value={army.id}>
                {army.name}　{unitName(army)} · {mergeDistanceText(gap)}格 ·{" "}
                {["可直接合并", "需会合", "不可合并"][rank]}
              </option>
            ))}
          </select>
        </label>
      )}
      {anchor && partner ? (
        <MergeDetails
          key={anchor.id + ":" + partner.id}
          {...props}
          ids={[anchor.id, partner.id]}
          a={anchor}
          b={partner}
        />
      ) : (
        <footer>
          <p role="alert">
            {!anchor
              ? "请重新选择存活的主军。"
              : choices.length
                ? "请在上方选择另一支友军。"
                : "暂无其他存活的友军可合并。"}
          </p>
          <button onClick={onCancel}>取消合并</button>
        </footer>
      )}
    </section>
  );
}

function unitName(a: Army) {
  const live = a.cohorts.filter((c) => c.count > 0);
  return live.some((c) => c.troopType !== live[0].troopType)
    ? "混编"
    : units[live[0].troopType].name;
}

function MergeDetails({
  world,
  ids,
  a,
  b,
  onCancel,
  onComplete,
  submit,
  onRendezvous,
}: Props & { a: Army; b: Army }) {
  const [name, setName] = useState(a.name.slice(0, 24));
  const [error, setError] = useState("");
  const na = strength(a),
    nb = strength(b),
    total = na + nb;
  const { problem, needsMeeting } = assessMerge(world, ids);
  const gap = distance(a.position, b.position);
  const fighting = a.status === "fighting" || b.status === "fighting";
  const donor = mergeCommandSource(a, b);
  const plan = useMemo(
    () => (needsMeeting ? planMergeRendezvous(world, ids) : null),
    [world, a.id, b.id, needsMeeting, problem],
  );
  const finalName = name.trim() || a.name.slice(0, 24);
  const confirm = () => {
    try {
      if (submit) {
        const r = submit({ op: "merge", ids, name: finalName });
        if (!r.ok) throw Error(r.message);
      } else mergeBattleArmies(world, ids, finalName);
      onComplete(a.id, b.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "合并失败");
    }
  };
  return (
    <>
      <div className="merge-pair">
        {[a, b].map((army, i) => (
          <article key={army.id}>
            <span>{i ? "并入" : "主军"}</span>
            <div>
              <b title={army.name}>{army.name}</b>
              <small>
                {unitName(army)} · {currentCommand(army)}
                {army.status === "fighting" && " · 交战中"}
              </small>
            </div>
            <strong>
              {strength(army).toLocaleString()} <small>人</small>
            </strong>
          </article>
        ))}
        <div className="merge-gap">
          <Merge size={20} />
          {mergeDistanceText(gap)}格
        </div>
      </div>
      <div className="reorg-summary merge-roll">
        <div>
          <span>合军兵力</span>
          <strong>{total.toLocaleString()}</strong> 人
          <small>
            {fighting ? "继续交战" : "保持" + currentCommand(donor)}
          </small>
        </div>
        <label>
          合并后番号
          <input
            aria-label="合并后番号"
            value={name}
            placeholder={"沿用" + a.name}
            maxLength={24}
            onChange={(e) => {
              setName(e.target.value);
              setError("");
            }}
          />
        </label>
      </div>
      <div className="merge-ledger">
        {attributeKeys.map((k) => {
          const value = (a[k] * na + b[k] * nb) / total;
          return (
            <div key={k}>
              <span>
                {attributeNames[k]}
                {world.economy && k === "food" ? "（天）" : ""}
              </span>
              <b>{value.toFixed(1)}</b>
              <small>
                {a[k].toFixed(1)}　/　{b[k].toFixed(1)}
              </small>
            </div>
          );
        })}
      </div>
      <p className="merge-note">
        合军状态按人数加权。小字依次为主军和并入部队的原值。保留兵员经历和装备，冲锋中止，冷却延续。
      </p>
      <footer>
        <div className={problem || error ? "merge-blocked" : ""}>
          <b>{!problem ? "可直接合并" : plan?.ok ? "需会合" : "暂不能合并"}</b>
          {error || problem ? (
            <p role="alert">
              {error || (plan && !plan.ok ? plan.message : problem)}
              {!error && plan?.ok && "。主军原地防御，友军靠近后再确认。"}
            </p>
          ) : (
            <p>可直接沿用主军番号，也可改名。</p>
          )}
        </div>
        <button onClick={onCancel}>取消合并</button>
        {plan && (
          <button
            disabled={!plan.ok}
            className="merge-action"
            onClick={() => {
              const result = submit
                ? submit({ op: "meet", ids })
                : issueMergeRendezvous(world, ids);
              if (!result.ok) return setError(result.message);
              if (onRendezvous) onRendezvous(a.id, b.id);
              else onCancel();
            }}
          >
            下令会合
          </button>
        )}
        <button className="merge-action" disabled={!!problem} onClick={confirm}>
          确认合并
        </button>
      </footer>
    </>
  );
}
