import { HistoricalName } from "./HistoricalName";
import { useState } from "react";
import { Swords, Shield, Apple, FlaskRound } from "lucide-react";
import type { CareerState, CareerPerson } from "../types";
import { buyItem, goodsFor, inventory, useItem, goods } from "../inventory";
import { silver } from "../vitality";
import { useListSort } from "../../ui/SortableTable";
export function Bag({
  s,
  commit,
  seller,
}: {
  s: CareerState;
  commit: (n: CareerState) => void;
  seller?: CareerPerson;
}) {
  const [msg, note] = useState(""),
    bag = inventory(s);
  const list = seller
    ? goodsFor(s, seller.id)
    : goods
        .filter((x) => bag.counts[x.name])
        .map((x) => ({ ...x, sold: false }));
  const items = useListSort(
    list,
    {
      名称: (x) => x.name,
      类别: (x) => x.kind,
      [seller ? "价格" : "数量"]: (x) =>
        seller ? x.price : bag.counts[x.name],
      体力: (x) => ("stamina" in x ? x.stamina || null : null),
      健康: (x) => ("health" in x ? x.health || null : null),
      加成: (x) => ("bonus" in x ? x.bonus : null),
    },
    seller ? "商品" : "背包",
    seller?.id,
  );
  return (
    <section className="item-sheet">
      <h3>
        {seller ? (
          <>
            <HistoricalName person={seller} />
            的行囊
          </>
        ) : (
          "随身背包"
        )}
        　·　家财 {silver(s.treasury.household)} 两
      </h3>
      <p role="status">
        {msg ||
          (seller
            ? "每月换货，每格一件。点物品即可购入。"
            : "点物品食用、穿戴或卸下。换装会扣回原有加成。")}
      </p>
      {items.controls}
      <div className="item-grid">
        {items.rows.map((x) => {
          const Icon = {
            武器: Swords,
            护具: Shield,
            食物: Apple,
            丹药: FlaskRound,
          }[x.kind];
          const equipped = "bonus" in x && bag[x.kind]?.name === x.name;
          return (
            <button
              key={x.name}
              disabled={x.sold}
              onClick={() => {
                try {
                  const n = seller
                    ? buyItem(s, seller.id, x.name)
                    : useItem(s, x.name);
                  commit(n);
                  note(n.history.at(-1)!.text);
                } catch (e) {
                  note((e as Error).message);
                }
              }}
            >
              <Icon size={29} />
              <strong>{x.name}</strong>
              <small>
                {"bonus" in x
                  ? (x.ability === "insight" ? "识见" : "统率") + " +" + x.bonus
                  : [
                      x.stamina ? "体力 +" + x.stamina : "",
                      x.health ? "健康 +" + x.health : "",
                    ]
                      .filter(Boolean)
                      .join(" / ")}
              </small>
              <b>
                {seller
                  ? x.sold
                    ? "售罄"
                    : x.price + " 两"
                  : equipped
                    ? "已装备"
                    : "× " + bag.counts[x.name]}
              </b>
            </button>
          );
        })}
      </div>
      {!list.length && <p>行囊空空，可向城中路人购买物资。</p>}
    </section>
  );
}
