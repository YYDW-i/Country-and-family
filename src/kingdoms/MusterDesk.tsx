import { SortableTable } from "../ui/SortableTable";
import { useState } from "react";
import { ArrowLeftRight, Flag, Shield } from "lucide-react";
import { holdings, type Realm } from "./realm";
import {
  availableLevy,
  enlist,
  headcount,
  levyCost,
  national,
  output,
  service,
  transferTroops,
} from "./register";
import "./muster.css";

export function MusterDesk({
  r,
  town,
  choose,
  update,
}: {
  r: Realm;
  town: string;
  choose: (name: string) => void;
  update: (fn: (next: Realm) => boolean) => void;
}) {
  const [amount, setAmount] = useState("500");
  const n = Number(amount),
    valid = Number.isSafeInteger(n) && n > 0;
  const k = r.player,
    country = national(r, k),
    local = r.rolls.towns[town];
  const limit = availableLevy(r, town),
    guard = headcount(local.guard);
  const number = (n: number) => n.toLocaleString("zh-CN");
  const post = (verb: "征兵" | "入城" | "出城") =>
    update((next) => {
      const ok =
        verb === "征兵"
          ? enlist(next, town, n)
          : transferTroops(next, town, n, verb === "入城" ? "in" : "out");
      if (!ok) return false;
      next.news.unshift(
        town +
          " · " +
          (verb === "征兵"
            ? "新征 " + number(n) + " 人，支用 " + levyCost(n) + " 金"
            : verb === "入城"
              ? "机动军调入 " + number(n) + " 人驻防"
              : "调出 " + number(n) + " 人归入机动军"),
      );
      next.news.length = Math.min(24, next.news.length);
      return true;
    });
  return (
    <div className="muster">
      <div className="muster-total">
        <div>
          <small>全国兵力</small>
          <b>{number(country.total)}</b>
        </div>
        <div>
          <small>在籍民口</small>
          <strong>{number(country.people)}</strong>
        </div>
      </div>
      <div className="muster-share">
        <i
          style={{
            width: (100 * country.field) / Math.max(1, country.total) + "%",
          }}
        />
      </div>
      <div className="muster-keys">
        <span>机动 {number(country.field)}</span>
        <span>驻防 {number(country.guards)}</span>
      </div>
      <label>
        城邑
        <select
          aria-label="调防城邑"
          value={town}
          onChange={(e) => choose(e.target.value)}
        >
          {holdings(r, k).map(({ name }) => (
            <option key={name} value={name}>
              {name}　守军 {number(headcount(r.rolls.towns[name].guard))}
            </option>
          ))}
        </select>
      </label>
      <small>
        民口 {number(local.people)}　季入 {output(r, town)} 金　可征{" "}
        {number(limit)} 人
      </small>
      <SortableTable>
        <thead>
          <tr>
            <th>兵籍</th>
            <th>人数</th>
            <th>训练</th>
            <th>老兵</th>
          </tr>
        </thead>
        <tbody>
          {[local.guard, r.rolls.field[k]].map((pool, i) => {
            const p = service(pool);
            return (
              <tr key={i}>
                <th>
                  {i ? <Flag size={14} /> : <Shield size={14} />}
                  {i ? "机动" : "本城"}
                </th>
                <td>{number(headcount(pool))}</td>
                <td>{p.training.toFixed(1)}</td>
                <td>{p.veteranPercent.toFixed(1)}%</td>
              </tr>
            );
          })}
        </tbody>
      </SortableTable>
      {r.threat ? (
        <p>敌军已至，处理军情后可再征调。</p>
      ) : (
        <>
          <label>
            人数
            <input
              type="number"
              aria-label="征调人数"
              min={1}
              step={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <button onClick={() => setAmount(String(limit))}>可征上限</button>
          </label>
          <button
            className="world-normal levy"
            disabled={!valid || n > limit}
            onClick={() => post("征兵")}
          >
            征入本城 · {valid ? levyCost(n) : 0} 金
          </button>
          <div className="world-line">
            <button
              disabled={!valid || n >= guard}
              onClick={() => post("出城")}
            >
              编入机动军
            </button>
            <ArrowLeftRight size={26} />
            <button
              disabled={!valid || n > country.field}
              onClick={() => post("入城")}
            >
              调回本城
            </button>
          </div>
          <small>
            每 10 人耗 1 金，按整金进位。守城至少留 1 人。新兵服役满 6
            季转为老兵，调防保留兵龄。
          </small>
        </>
      )}
    </div>
  );
}
