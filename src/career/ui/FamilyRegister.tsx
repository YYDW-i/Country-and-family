import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import type { Relative } from "../lifeTypes";
import type { CareerState } from "../types";
import { getLife, type FamilyAction } from "../life";
import { childGender, dueFor, familyChance, kinship } from "../household";
import { displayMonth, seasonDate, worldMonth } from "../journey";
import { silver } from "../vitality";
import { HistoricalName, HistoricalText } from "./HistoricalName";
import { PersonPortrait } from "./PersonPortrait";
import { Scenery } from "./Scenes";
import { useListSort } from "../../ui/SortableTable";

export type Register = "妻妾" | "儿子" | "女儿";

export function RelativePortrait({
  s,
  relative: r,
}: {
  s: CareerState;
  relative: Relative;
}) {
  const adult = s.people.find((p) => p.id === r.adultPersonId);
  return (
    <PersonPortrait
      person={{
        id: adult?.id ?? r.id,
        name: r.name,
        age: r.age,
        historical: adult?.historical,
        gender:
          r.relation === "child"
            ? childGender(r)
            : r.relation === "spouse"
              ? "female"
              : r.gender,
      }}
    />
  );
}

const education = { literature: "文读", military: "习武", commerce: "经商" };
const pageSize = 7;

export function FamilyRegister({
  s,
  list,
  members,
  who,
  choose,
  act,
  note,
  say,
  close,
}: {
  s: CareerState;
  list: Register;
  members: Relative[];
  who?: Relative;
  choose: (id: string) => void;
  act: (action: FamilyAction) => void;
  note: string;
  say: (text: string) => void;
  close: () => void;
}) {
  const spouses = list === "妻妾",
    room = spouses ? "卧房" : "童安居",
    title = spouses ? "妻妾名册" : list + "列表",
    rank = (r: Relative) => (spouses ? (members[0] === r ? "妻" : "妾") : list);
  const order = useListSort(
    members,
    {
      姓名: (r) => r.name,
      年龄: (r) => r.age,
      亲情: (r) => r.affection,
      健康: (r) => r.health,
    },
    title,
    list,
  );
  const page = who ? Math.floor(order.rows.indexOf(who) / pageSize) : 0,
    pages = Math.ceil(members.length / pageSize),
    start = page * pageSize;
  const family = getLife(s).family,
    npc = s.people.find((p) => p.id === who?.adultPersonId),
    mother =
      family.find((r) => r.id === who?.motherId) ??
      s.people.find((p) => "spouse-" + p.id === who?.motherId);
  const children =
    who && spouses
      ? family.filter(
          (r) =>
            r.alive &&
            r.relation === "child" &&
            (r.motherId ? r.motherId === who.id : who === members[0]),
        )
      : [];
  const due = who && spouses ? dueFor(s, who.id) : undefined;
  const hint = !who
    ? spouses
      ? "尚未成家。可到街市、郊外或客栈结识有缘人。"
      : "家谱中尚无" + list + "。"
    : spouses
      ? (due
          ? "预计" +
            displayMonth(worldMonth(s) + Math.max(0, due - s.month)) +
            "临盆。"
          : "花前月下，有喜几率 " + familyChance(s, who.age) + "%。") +
        "游园花费 2 两。"
      : who.age < 18
        ? "选定教养方向后，每月另支束脩 3 两。"
        : "孩子已成年，可以一同叙话。";
  return (
    <section className="family-register scene-arrive" aria-label={title}>
      <div className="register-page">
        <header>
          <strong>后院　·　{room}</strong>
          <span>{seasonDate(s)}</span>
          <span>家财　{silver(s.treasury.household)} 两</span>
        </header>
        <div className="register-body">
          <div className="register-window">
            <Scenery area={spouses ? 5 : 4} />
          </div>
          {who ? (
            <>
              <div className="register-portrait" key={who.id}>
                <RelativePortrait s={s} relative={who} />
              </div>
              <article className="register-record">
                <h2>
                  <HistoricalName name={who.name} />
                  <span>{rank(who)}</span>
                </h2>
                <dl>
                  <div>
                    <dt>年龄</dt>
                    <dd>{who.age} 岁</dd>
                  </div>
                  <div>
                    <dt>亲情</dt>
                    <dd>{Math.round(who.affection)}</dd>
                  </div>
                  <div>
                    <dt>健康</dt>
                    <dd>{Math.round(who.health)}</dd>
                  </div>
                  {spouses ? (
                    <>
                      <div>
                        <dt>性情</dt>
                        <dd>{npc?.personality ?? "温和"}</dd>
                      </div>
                      <div>
                        <dt>子女</dt>
                        <dd>{children.length} 人</dd>
                      </div>
                      <div>
                        <dt>身孕</dt>
                        <dd>{due ? "有喜" : "无"}</dd>
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <dt>生母</dt>
                        <dd>
                          <HistoricalName name={mother?.name ?? "未载"} />
                        </dd>
                      </div>
                      <div>
                        <dt>教养</dt>
                        <dd>
                          {who.education ? education[who.education] : "未定"}
                        </dd>
                      </div>
                      <div>
                        <dt>受教</dt>
                        <dd>{who.educationMonths} 月</dd>
                      </div>
                    </>
                  )}
                </dl>
                <div className="register-actions">
                  {spouses && (
                    <>
                      <button
                        disabled={!s.ap}
                        onClick={() => act("plan-child")}
                      >
                        花前月下
                      </button>
                      <button onClick={() => act("outing")}>陪伴游玩</button>
                      <button
                        onClick={() =>
                          say(
                            children
                              .map(
                                (r) =>
                                  kinship(r) +
                                  " " +
                                  r.name +
                                  " · " +
                                  r.age +
                                  "岁",
                              )
                              .join("、") || "膝下尚无子女。",
                          )
                        }
                      >
                        子女
                      </button>
                    </>
                  )}
                  <button onClick={() => act("visit")}>陪伴</button>
                  <button onClick={() => act("care")}>请医 · 5 两</button>
                  {spouses ? (
                    <button onClick={() => act("divorce")}>和离</button>
                  ) : (
                    who.age < 18 && (
                      <>
                        {(["literature", "military", "commerce"] as const).map(
                          (k) => (
                            <button
                              key={k}
                              aria-pressed={who.education === k}
                              onClick={() => act(k)}
                            >
                              {education[k]} · 3 两
                            </button>
                          ),
                        )}
                      </>
                    )
                  )}
                </div>
                <p role="status">
                  <HistoricalText text={note || hint} />
                </p>
              </article>
            </>
          ) : (
            <article className="register-record register-empty">
              <h2>{title}</h2>
              <p role="status">
                <HistoricalText text={note || hint} />
              </p>
            </article>
          )}
        </div>
        <footer>
          <button onClick={close}>
            <ArrowLeft />
            返回{room}
          </button>
          {who && <span>每次相处占一个时段</span>}
        </footer>
      </div>
      <nav className="register-roster" aria-label={title}>
        <h2>{title}</h2>
        <small>在册 {members.length} 人</small>
        {order.controls}
        <div className="register-names" key={page}>
          {order.rows.slice(start, start + pageSize).map((r) => (
            <button
              key={r.id}
              aria-pressed={r === who}
              onClick={() => choose(r.id)}
            >
              <span>{spouses ? rank(r) : r.age + "岁"}</span>
              <HistoricalName name={r.name} />
            </button>
          ))}
        </div>
        {pages > 1 && (
          <div className="register-pager">
            <button
              aria-label="上一页"
              disabled={!page}
              onClick={() => choose(order.rows[start - pageSize].id)}
            >
              <ChevronLeft />
            </button>
            <span>
              {page + 1} / {pages}
            </span>
            <button
              aria-label="下一页"
              disabled={page + 1 === pages}
              onClick={() => choose(order.rows[start + pageSize].id)}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </nav>
    </section>
  );
}
