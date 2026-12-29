import { useEffect, useState } from "react";
import {
  BookOpen,
  CalendarDays,
  Castle,
  ChevronDown,
  ChevronRight,
  Coins,
  Feather,
  Flag,
  Heart,
  House,
  Landmark,
  MapPin,
  MessagesSquare,
  ScrollText,
  ShoppingBasket,
  Swords,
  Users,
  Waves,
} from "lucide-react";
import { EXAMS } from "../origins";
import { FOCUSES } from "../catalog";
import { getLife, localEncounter, marriageCandidates } from "../life";
import { dateText, lands, subjectNames } from "../journey";
import { dispatch, roster } from "../campLife";
import { missions, rankOf, ranks } from "../frontier";
import { street, takeDay, type Outing } from "../streets";
import { backgrounds } from "./assets";
import type { Props } from "./OriginView";
import { PersonPortrait } from "./PersonPortrait";
import { SceneHeader } from "./PersonalScroll";
export type FocusRoom = "books" | "dates" | "camp" | "practice";
type Place = "town" | "home" | "people" | "river" | "market";

export function FirstTown({
  state: s,
  open,
  change,
  enter,
}: Props & { enter: (r: FocusRoom) => void }) {
  const p = s.prologue!;
  const { date, place, day, step, home, reason, trip, guests, done, tale } =
    street(s);
  const civil = p.path === "civil";
  const [show, guide] = useState(true);
  const [market, setMarket] = useState(false);
  const scene = market
    ? "market"
    : s.ui.scene === "office"
      ? "town"
      : s.ui.scene;
  const [feedback, tell] = useState("");
  const [person, choose] = useState("");
  const life = getLife(s),
    encounter = localEncounter(s);
  const contact =
    guests.find((v) => v.id === person) ??
    guests.find((v) => v.id === encounter?.id) ??
    guests[0];
  const story = encounter && contact?.id === encounter.id ? encounter : null;
  const spouse = life.family.some((r) => r.alive && r.relation === "spouse");
  const partner = marriageCandidates(s).find((v) => v.id === contact?.id);
  function go(where: Place) {
    setMarket(where === "market");
    tell("");
    change({
      ...s,
      ui: { ...s.ui, scene: where === "market" ? "town" : where },
    });
  }
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (!s.ui.panel && event.key === "Escape" && scene !== "town") {
        event.preventDefault();
        go("town");
      }
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  });
  function act(a: Outing) {
    try {
      const next = takeDay(s, a);
      change(next, "城中见闻");
      tell(next.prologue!.feedback);
    } catch (error) {
      tell((error as Error).message);
    }
  }
  const notices = feedback || reason || s.history.at(-1)?.text;
  const hint = trip
    ? trip.gap.some(Boolean)
      ? "尚缺 " +
        trip.gap
          .map((n, i) => (n ? subjectNames[i] + n + "点" : ""))
          .filter(Boolean)
          .join("、")
      : trip.travel
        ? "需行 " + trip.travel + " 日，请预留行程。"
        : trip.remaining
          ? "条件已足，可直接候考。"
          : "今日正期，可入场。"
    : "";
  const portrait =
    scene === "home"
      ? backgrounds.home
      : scene === "river"
        ? backgrounds.river
        : backgrounds.town;
  const mission = missions[step];
  const focus = () => enter(civil ? "dates" : "camp");
  const shop = [
    {
      label: "城镇",
      icon: Castle,
      action: () => go("town"),
      active: scene === "town",
    },
    {
      label: civil ? "书斋" : "军营",
      icon: civil ? BookOpen : Flag,
      action: () => enter(civil ? "books" : "camp"),
      active: false,
    },
    {
      label: "人物",
      icon: Users,
      action: () => go("people"),
      active: scene === "people",
    },
    {
      label: "家庭",
      icon: House,
      action: () => go("home"),
      active: scene === "home",
    },
    {
      label: "街市",
      icon: ShoppingBasket,
      action: () => go("market"),
      active: scene === "market",
    },
    {
      label: "郊外",
      icon: Waves,
      action: () => go("river"),
      active: scene === "river",
    },
  ];
  const labels = {
    town: place,
    river: "渡口见闻",
    market: "长街百业",
    home: "家书与灯火",
    people: "城中故人",
  };
  return (
    <main
      className={
        "career-game life-frame first-town" + (!civil ? " in-red" : "")
      }
      inert={!!s.ui.panel}
    >
      <SceneHeader state={s} date={date} place={place} open={open}>
        <button onClick={() => go("people")}>
          <Users />
          访友
        </button>
      </SceneHeader>
      <div className="monthly-strip town-strip">
        <button
          className="monthly-toggle"
          aria-expanded={show}
          onClick={() => guide(!show)}
        >
          <ScrollText size={16} />
          行程指引
          <ChevronDown size={16} />
        </button>
        {FOCUSES.map((v, i) => (
          <span key={v.id}>
            {civil ? (i === 0 ? "学识" : i === 4 ? "洞察" : v.name) : v.name}
            <b>{s.player.abilities[v.id]}</b>
          </span>
        ))}
        <span>
          健康 <b>{s.player.health}</b>
        </span>
        <span>
          压力 <b>{s.player.stress}</b>
        </span>
        <span>
          {civil ? "距考" : "军功"}{" "}
          <b>{trip ? trip.remaining + " 日" : s.player.militaryMerit}</b>
        </span>
      </div>
      <div
        className="career-stage"
        style={{ backgroundImage: "url(" + portrait + ")" }}
      >
        <div className="career-scene-shade" />
        <nav aria-label="城镇去处" className="districts">
          {shop.map(({ label, icon: Icon, active, action }) => (
            <button key={label} aria-pressed={active} onClick={action}>
              <Icon size={20} />
              {label}
              <ChevronRight size={14} />
            </button>
          ))}
        </nav>
        {show && (
          <aside className="town-goals">
            <small>
              <MapPin size={15} />
              {home[0]}籍　／　{civil ? "游学" : "行伍"}第{" "}
              {day + (civil ? 1 : 0)} 日
            </small>
            <h2>{trip ? EXAMS[step][0] : mission?.name}</h2>
            {trip ? (
              <>
                <p>
                  {dateText(trip.date).split(" · ")[1]}
                  {"　"}
                  {trip.route[trip.dest][0]}
                </p>
                <p>{hint}</p>
                <div className="town-stages">
                  {["童试", "科试", "乡试", "会试", "殿试"].map((v, i) => (
                    <span
                      key={v}
                      className={
                        step >= [3, 4, 7, 10, 11][i]
                          ? "passed"
                          : step >= [0, 3, 4, 7, 10][i]
                            ? "current"
                            : ""
                      }
                    >
                      {v}
                    </span>
                  ))}
                </div>
              </>
            ) : (
              p.path === "martial" && (
                <>
                  <p>{dispatch(p.camp, step)}</p>
                  <p>{mission?.guide}</p>
                  <small>
                    {roster(step).join("、")}　·　再胜 {3 - (step % 3)} 战升
                    {ranks[rankOf(step) + 1]}
                  </small>
                </>
              )
            )}
            <button onClick={focus}>
              {civil ? "查阅考引" : "入帐接令"}
              <ChevronRight size={16} />
            </button>
          </aside>
        )}
        {scene === "town" ? (
          <>
            <div className="street-title">
              <small>
                {civil
                  ? "大 晟　／　游 学"
                  : p.path === "martial"
                    ? lands[p.camp.post][5]
                    : ""}
              </small>
              <h1>{labels[scene]}</h1>
            </div>
            <button
              className="hearsay"
              onClick={() => go(!done("tale") ? "river" : "people")}
            >
              <small>
                <MessagesSquare size={16} />坊 间 见 闻
              </small>
              {!done("tale") ? (
                <>
                  <strong>{tale[0]}</strong>
                  <span>{tale[1]}</span>
                </>
              ) : (
                <>
                  <strong>{encounter?.title ?? "故人有约"}</strong>
                  <span>
                    {encounter?.line ??
                      "路过茶楼，进来坐坐，别忘了给家里捎个平安。"}
                  </span>
                </>
              )}
            </button>
          </>
        ) : (
          <section className="street-room">
            <header>
              <small>{place}　·　每事一日</small>
              <h2>{labels[scene]}</h2>
            </header>
            {scene === "home" ? (
              <>
                <p>
                  {civil && p.calendar.site === 0
                    ? "饭菜刚热过，家里人在等你。"
                    : "驿卒收信前，还有工夫多写几行。"}{" "}
                  家财 {s.treasury.household} 两。
                </p>
                {life.family
                  .filter((r) => r.alive)
                  .map((r) => (
                    <div className="relative-row" key={r.id}>
                      <div>
                        <b>{r.name}</b>
                        <small>
                          {r.age} 岁　亲情 {r.affection}　健康{" "}
                          {Math.round(r.health)}
                        </small>
                      </div>
                      <button
                        disabled={!!reason}
                        onClick={() => act({ kind: "visit", id: r.id })}
                      >
                        {civil && p.calendar.site === 0 ? "陪伴" : "寄家书"}
                      </button>
                      <button
                        disabled={!!reason || s.treasury.household < 5}
                        onClick={() => act({ kind: "care", id: r.id })}
                      >
                        请医 · 5 两
                      </button>
                    </div>
                  ))}
                {!spouse && (
                  <button onClick={() => go("people")}>出门访友</button>
                )}
              </>
            ) : scene === "people" ? (
              <>
                <div className="local-list">
                  {guests.map((v) => (
                    <button
                      key={v.id}
                      aria-pressed={v === contact}
                      onClick={() => {
                        choose(v.id);
                        tell("");
                      }}
                    >
                      {v.name}
                      {v.id === encounter?.id ? " · 缘" : ""}
                    </button>
                  ))}
                </div>
                {contact && (
                  <>
                    <div className="town-person">
                      <PersonPortrait person={contact} />
                      <div>
                        <b>
                          {contact.name}　{contact.personality}
                        </b>
                        <small>
                          好感 {contact.affection}　信任 {contact.trust}
                        </small>
                        <p>{story?.line ?? contact.specialty}</p>
                      </div>
                    </div>
                    <div className="place-actions">
                      {story?.choices.map((t, i) => (
                        <button
                          key={t}
                          disabled={!!reason}
                          onClick={() => {
                            choose(contact.id);
                            act({
                              kind: "encounter",
                              id: contact.id,
                              choice: i === 0 ? 0 : 1,
                            });
                          }}
                        >
                          {t}
                        </button>
                      ))}
                      <button
                        disabled={!!reason}
                        onClick={() => act({ kind: "greet", id: contact.id })}
                      >
                        探访
                      </button>
                      <button
                        disabled={!!reason || done("learn-" + contact.id)}
                        onClick={() => act({ kind: "learn", id: contact.id })}
                      >
                        请教
                      </button>
                      {partner && !spouse && (
                        <button
                          disabled={
                            !!reason ||
                            partner.trust < 45 ||
                            partner.affection < 65 ||
                            s.treasury.household < 8
                          }
                          onClick={() => act({ kind: "marry", id: partner.id })}
                        >
                          商议成婚 · 好感 65 信任 45 家财 8 两
                        </button>
                      )}
                    </div>
                  </>
                )}
              </>
            ) : scene === "river" ? (
              <>
                <h3>{tale[0]}</h3>
                <p>{tale[1]}</p>
                {done("tale") ? (
                  <p>
                    {
                      s.history.find((h) => h.id === street(s).key + "-tale")
                        ?.text
                    }
                  </p>
                ) : (
                  <div className="place-actions">
                    <button
                      disabled={!!reason}
                      onClick={() => act({ kind: "tale", choice: 0 })}
                    >
                      {tale[2]} · {civil ? "洞察" : "统率"} +2
                    </button>
                    <button
                      disabled={!!reason}
                      onClick={() => act({ kind: "tale", choice: 1 })}
                    >
                      {tale[3]} · 家财 +5
                    </button>
                  </div>
                )}
              </>
            ) : (
              <>
                <p>南街的笔墨摊正缺人手。隔壁茶楼也开了新书场。</p>
                <div className="place-actions">
                  <button
                    disabled={!!reason || done("work")}
                    onClick={() => act({ kind: "work" })}
                  >
                    <Feather />
                    代写家书 · 家财 +4　交际 +1
                  </button>
                  <button
                    disabled={
                      !!reason || done("tea") || s.treasury.household < 2
                    }
                    onClick={() => act({ kind: "tea" })}
                  >
                    <Coins />
                    听书 · 花 2 两　学识 +1　压力 −4
                  </button>
                </div>
                <small>每过一场考试或一战，街市有新活，郊外有新事。</small>
              </>
            )}
            <div className="day-note" role="status">
              {reason || notices || "日常随心安排，随时能回城。"}
            </div>
          </section>
        )}
        <nav className="place-tiles" aria-label="常去之处">
          <button
            style={{
              backgroundImage:
                "url(" + (civil ? backgrounds.office : backgrounds.camp) + ")",
            }}
            onClick={focus}
          >
            {civil ? <CalendarDays /> : <Swords />}
            <span>{civil ? "考历" : "军令"}</span>
          </button>
          <button
            style={{
              backgroundImage:
                "url(" + (civil ? backgrounds.home : backgrounds.camp) + ")",
            }}
            onClick={() => enter(civil ? "books" : "practice")}
          >
            {civil ? <Feather /> : <Flag />}
            <span>{civil ? "研习" : "习武"}</span>
          </button>
          <button
            style={{ backgroundImage: "url(" + backgrounds.town + ")" }}
            onClick={() => go("people")}
          >
            <Heart />
            <span>相逢</span>
          </button>
          <button
            style={{ backgroundImage: "url(" + backgrounds.river + ")" }}
            onClick={() => go("river")}
          >
            <Landmark />
            <span>渡口</span>
          </button>
        </nav>
      </div>
    </main>
  );
}
