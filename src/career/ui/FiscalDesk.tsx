import { useState } from "react";
import { Coins, ScrollText, Wheat, Landmark } from "lucide-react";
import type { CareerState } from "../types";
import { changeTax, fiscalStatement, taxOptions } from "../finance";
import { officeBudget, bureau } from "../departments";
import { scope, centralOffice } from "../mandate";
import { silver } from "../vitality";
import { SortableTable } from "../../ui/SortableTable";
import "./fiscal.css";

const money = (x: number) => (x < 0 ? "−" : "") + silver(Math.abs(x)) + " 两";
const signed = (x: number) => (x > 0 ? "+" : "") + x;
export function FiscalDesk({
  s,
  tax,
  commit,
  visit,
}: {
  s: CareerState;
  tax: boolean;
  commit: (n: CareerState) => void;
  visit: (p: string) => void;
}) {
  const a = fiscalStatement(s),
    b = officeBudget(s),
    g = s.expansion!.government;
  const [message, set] = useState("");
  const received =
    (g.affairs?.month === s.month ? g.affairs.received : 0) +
    bureau(s)
      .ledger.filter(
        (r) => r.month === s.month && r.office === s.player.positionId,
      )
      .reduce((n, r) => n + r.grant, 0);
  const unit = scope(s);
  if (tax)
    return (
      <section className="tax-desk">
        <h3>{unit} · 定税</h3>
        <p>
          现行{" "}
          <b>
            {a.tax.name} {a.rate}%
          </b>
          　各县按产值计征，以下为扣除匪患损失后的预计月入。
        </p>
        <div className="tax-options">
          {taxOptions.map((t) => {
            const bill = fiscalStatement(s, t.rate);
            return (
              <button
                key={t.rate}
                aria-label={t.name + " " + t.rate + "%"}
                aria-pressed={a.rate === t.rate}
                onClick={() => {
                  try {
                    if (t.rate !== a.rate) commit(changeTax(s, t.rate));
                    set(
                      "本月施行" +
                        t.name +
                        "，" +
                        unit +
                        "税率 " +
                        t.rate +
                        "%。",
                    );
                  } catch (e) {
                    set((e as Error).message);
                  }
                }}
              >
                <span>{t.name}</span>
                <strong>{t.rate}%</strong>
                <span>{money(bill.income)}</span>
                <span>民生 {signed(t.mood)}</span>
              </button>
            );
          })}
        </div>
        <p>
          点击税档即可施行。月末按最后选定的税档结算一次，下月沿用。民生越低，山匪越易壮大，民心过低还可能引发县城叛乱。
        </p>
        <div className="desk-actions">
          <button onClick={() => visit("收支表")}>查看收支表</button>
        </div>
        <p role="status">{message}</p>
      </section>
    );
  const metrics = [
    { name: "生产总值", value: a.production, icon: Wheat },
    { name: "每月收入", value: a.income, icon: Coins },
    { name: "本月固定支出", value: a.fixed, icon: ScrollText },
    {
      name: a.net < 0 ? "府库净支出" : "纳入府库",
      value: Math.abs(a.net),
      icon: Landmark,
    },
  ];
  return (
    <section className="fiscal-desk">
      <header>
        <h3>
          {unit} · {a.rows.length} 县合计
        </h3>
        <button onClick={() => visit("税率调整")}>
          税率 {a.rate}% · {a.tax.name}
        </button>
      </header>
      <div className="fiscal-metrics">
        {metrics.map(({ name, icon: Icon, value }) => (
          <div key={name}>
            <span>
              <Icon size={17} />
              {name}
            </span>
            <strong>{money(value)}</strong>
          </div>
        ))}
      </div>
      <div className="fiscal-balance">
        <div>
          <h4>户籍与物产</h4>
          <dl>
            <dt>在籍人口</dt>
            <dd>{a.population.toLocaleString()} 人</dd>
            <dt>预计新增</dt>
            <dd>+{a.populationGain} 人</dd>
            <dt>农业 / 商业 / 矿业</dt>
            <dd>
              {a.farm} / {a.market} / {a.mine}
            </dd>
            <dt>仓粮</dt>
            <dd>{a.grain.toLocaleString()} 石</dd>
            <dt>民生 / 治安</dt>
            <dd>
              {a.livelihood} / {a.security}
            </dd>
          </dl>
        </div>
        <div>
          <h4>本月应付</h4>
          <dl>
            <dt>官员俸禄</dt>
            <dd>{money(a.officerPay)}</dd>
            <dt>工匠月钱</dt>
            <dd>{money(a.wages)}</dd>
            <dt>军费</dt>
            <dd>{money(a.army)}</dd>
            <dt>在册兵力</dt>
            <dd>{(a.reserve + a.field + a.regular).toLocaleString()} 人</dd>
            <dt>匪乱减收</dt>
            <dd>{money(a.loss)}</dd>
          </dl>
        </div>
        <div>
          <h4>库银往来</h4>
          <dl>
            <dt>本月拨入</dt>
            <dd>{money(received)}</dd>
            <dt>已支公款</dt>
            <dd>{money(b.posted)}</dd>
            <dt>当前可用</dt>
            <dd>{money(b.available)}</dd>
            <dt>预计月末</dt>
            <dd>{money(b.available + a.net)}</dd>
            <dt>个人家财</dt>
            <dd>{money(s.treasury.household)}</dd>
          </dl>
        </div>
      </div>
      {(a.arrears > 0 || a.unpaid > 0) && (
        <p>
          前欠 {money(a.arrears)}，本月合计实付 {money(a.paid)}，尚欠{" "}
          {money(a.unpaid)}，留待下月补付。
        </p>
      )}
      <div className="fiscal-counties">
        <SortableTable aria-label="分县收支">
          <thead>
            <tr>
              <th>属县</th>
              <th>人口</th>
              <th>农业</th>
              <th>商业</th>
              <th>矿业</th>
              <th>仓粮</th>
              <th>民生</th>
              <th>治安</th>
              <th>产值</th>
              <th>月入</th>
              {!centralOffice(s) && <th>库银</th>}
              <th>匪情</th>
            </tr>
          </thead>
          <tbody>
            {a.rows.map((r) => (
              <tr key={r.id}>
                <td>
                  {a.rows.length > 4 ? r.province : ""}
                  {r.name}
                </td>
                <td>{r.population.toLocaleString()}</td>
                <td>{r.farm}</td>
                <td>{r.market}</td>
                <td>{r.mine}</td>
                <td>{r.grain}</td>
                <td>{r.data.livelihood}</td>
                <td>{r.data.security}</td>
                <td data-sort-value={r.production}>{silver(r.production)}</td>
                <td data-sort-value={r.receipts}>{silver(r.receipts)}</td>
                {!centralOffice(s) && (
                  <td data-sort-value={r.balance}>{silver(r.balance)}</td>
                )}
                <td>{r.enemy ? <b>{r.enemy}</b> : "—"}</td>
              </tr>
            ))}
          </tbody>
        </SortableTable>
      </div>
      <small>
        分县银两按两计。月入已扣匪乱减收，拨入与已支公款已计入当前余额。军费按在册兵力每五十人一两，不足五十人按五十人计。
      </small>
    </section>
  );
}
