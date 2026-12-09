import { useState } from "react";
import { GitFork, Merge, Shield, ArrowDownRight } from "lucide-react";
import type { Army, World } from "../core/types";
import { strength } from "../core/world";
import { distance } from "../systems/map";
import {
  attributeKeys,
  attributeRange,
  currentCommand,
  mergeBattleArmies,
  mergeProblem,
  splitBattleArmy,
  type AttributeKey,
} from "../systems/reorganization";
import units from "../../data/units.json";

const attributeNames: Record<AttributeKey, string> = {
  morale: "士气",
  organization: "组织",
  stamina: "体力",
  food: "随军补给",
  equipmentReserve: "军械储备",
};
type Props = {
  world: World;
  ids: string[];
  kind: "split" | "merge";
  onCancel: () => void;
  onComplete: (keptId: string, removedId?: string) => void;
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
function SplitPanel({ world, ids, onCancel, onComplete }: Props) {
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
      splitBattleArmy(world, a.id, {
        frontName,
        rearName,
        frontCounts: Object.fromEntries(
          Object.entries(counts).map(([id, n]) => [id, Number(n)]),
        ),
        frontAttributes: Object.fromEntries(
          attributeKeys.map((k) => [k, Number(attrs[k])]),
        ),
      });
      onComplete(a.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "分离失败");
    }
  };
  return (
    <>
      <span className="eyebrow">DIVIDE THE BANNERS · SIMULATION PAUSED</span>
      <h2>
        <GitFork size={24} />
        分离军团
      </h2>
      <p className="reorg-intro">
        战局已暂停。前队留在原位，保持当前军令；后队在身后空位集结并撤向我方军营。确认后仍暂停，便于继续调度。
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
        状态分配 <small>调整前队，后队自动按人数守恒计算；两队均为0～100</small>
      </h3>
      <div className="attribute-allocation">
        {attributeKeys.map((k) => {
          const range = attributeRange(a[k], total, front),
            back =
              rear > 0 ? (a[k] * total - Number(attrs[k]) * front) / rear : NaN;
          return (
            <label key={k}>
              <span>
                {attributeNames[k]}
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
                    back < -0.00001 || back > 100.00001 ? "invalid-value" : ""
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
function MergePanel({ world, ids, onCancel, onComplete }: Props) {
  const [name, setName] = useState(""),
    [error, setError] = useState("");
  const armies = ids.map((id) => world.armies.find((a) => a.id === id)!),
    [a, b] = armies,
    total = strength(a) + strength(b),
    problem = mergeProblem(world, ids);
  const fighting = armies.some((a) => a.status === "fighting"),
    anchor = armies.find((a) => a.status === "fighting") ?? a,
    donor = anchor.orders.length ? anchor : anchor === a ? b : a;
  return (
    <>
      <span className="eyebrow">UNITE THE BANNERS · SIMULATION PAUSED</span>
      <h2>
        <Merge size={24} />
        合并军团
      </h2>
      <p className="reorg-intro">
        同兵种、距离不超过6格且地面连通时可以合并。任一军团正在交战，合军就继续交战；确认后战局仍暂停。
      </p>
      <div className="merge-sources">
        {armies.map((a) => (
          <article key={a.id}>
            <Shield size={24} />
            <div>
              <b>{a.name}</b>
              <small>
                {units[a.cohorts.find((c) => c.count)!.troopType].name} ·{" "}
                {currentCommand(a)}
                {a.status === "fighting" ? " · 交战中" : ""}
              </small>
            </div>
            <strong>{strength(a).toLocaleString()} 人</strong>
          </article>
        ))}
      </div>
      <div className="reorg-summary merge-result">
        <article>
          <span>
            合军 · {fighting ? "继续交战" : `保持${currentCommand(donor)}`}
          </span>
          <strong>
            {total.toLocaleString()}
            <small> 人</small>
          </strong>
          <label>
            合并后番号
            <input
              aria-label="合并后番号"
              value={name}
              placeholder="请为合军命名"
              maxLength={24}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        </article>
        <article>
          <span>会合距离</span>
          <strong>
            {distance(a.position, b.position).toFixed(1)}
            <small> / 6 格</small>
          </strong>
          <p>
            保留全部兵员组、训练、经验、装备与荣誉。合并会中止冲锋，冷却不会清零。
          </p>
        </article>
      </div>
      <h3 className="reorg-section-title">
        合并状态 <small>按两队当前人数加权平均</small>
      </h3>
      <div className="merge-attributes">
        {attributeKeys.map((k) => (
          <div key={k}>
            <span>{attributeNames[k]}</span>
            <small>
              {a[k].toFixed(1)} + {b[k].toFixed(1)}
            </small>
            <b>
              {((a[k] * strength(a) + b[k] * strength(b)) / total).toFixed(1)}
            </b>
          </div>
        ))}
      </div>
      {(error || problem) && (
        <p role="alert" className="reorg-error">
          {error || problem}
        </p>
      )}
      <div className="inline-actions reorg-confirm">
        <button
          className="primary-button"
          disabled={!!problem || !name.trim()}
          onClick={() => {
            try {
              const id = mergeBattleArmies(world, ids, name);
              onComplete(id, b.id);
            } catch (e) {
              setError(e instanceof Error ? e.message : "合并失败");
            }
          }}
        >
          确认合并
        </button>
        <button onClick={onCancel}>取消合并</button>
      </div>
    </>
  );
}
