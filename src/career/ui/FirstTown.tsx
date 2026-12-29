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
import { localEncounter } from "../life";
import {
  here,
  atlas,
  capital,
  displayMonth,
  worldMonth,
  idle,
  landmarks,
  lands,
  subjectNames,
} from "../journey";
import { dispatch, roster } from "../campLife";
import { missions, rankOf, ranks } from "../frontier";
import { street, takeDay, type Outing } from "../streets";
import { backgrounds, portraits } from "./assets";
import type { Props } from "./OriginView";
import { PersonPortrait } from "./PersonPortrait";
import { SceneHeader } from "./PersonalScroll";

import { RouteMap } from "./RouteMap";
import { Estate, Neighbours, Scenery } from "./Scenes";
export type FocusRoom = "books" | "dates" | "exam" | "camp" | "practice";
type Place =
  | "城镇"
  | "自宅"
  | "人物"
  | "郊外"
  | "街市"
  | "衙门"
  | "提学试院"
  | "贡院"
  | "军营"
  | "皇城"
  | "见闻";
export function FirstTown({
  state: s,
  open,
  change,
  enter,
}: Props & { enter: (r: FocusRoom) => void }) {
  const p = s.prologue!,
    civil = p.path === "civil";
  const { place, step, home, reason, trip, guests, done, tale } = street(s);
  const [show, guide] = useState(true),
    [map, showMap] = useState(false),
    [scene, move] = useState<Place>("城镇"),
    [notice, tell] = useState("");
  const current = here(s),
    pending = atlas.find((a) => a.id === s.voyage?.to);
  const encounter = localEncounter(s),
    face = guests.find((g) => g.id === encounter?.id) ?? guests[0];
  const go = (where: Place) => {
    move(where);
    tell("");
  };
  const exit = () => go("城镇");
  useEffect(() => {
    const escape = (ev: KeyboardEvent) => {
      if (!s.ui.panel && ev.key === "Escape" && (map || scene !== "城镇")) {
        ev.preventDefault();
        ev.stopPropagation();
        if (map) showMap(false);
        else exit();
      }
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  });
  const commit = (n: typeof s) => {
    if (worldMonth(n) !== worldMonth(s)) exit();
    showMap(false);
    change(n, "城中日程");
    tell(n.prologue!.feedback);
  };
  const act = (a: Outing) => {
    try {
      commit(takeDay(s, a));
    } catch (e) {
      tell((e as Error).message);
    }
  };
  const focus = () => enter(civil ? "dates" : "camp"),
    mission = missions[step];
  const site = trip?.route[trip.dest][0],
    building = !trip
      ? ""
      : trip.dest < 2
        ? "衙门"
        : trip.dest === 2
          ? "提学试院"
          : "贡院";
  const examDate = trip ? displayMonth(Math.floor(trip.date / 30) + 1) : "";
  const hint = !trip
    ? ""
    : trip.travel && !trip.remaining
      ? "已赶不上本期。请先在地图安排下次赴考。"
      : trip.gap.some(Boolean)
        ? "尚缺 " +
          trip.gap
            .map((n, i) => (n ? subjectNames[i] + n + "点" : ""))
            .filter(Boolean)
            .join("、")
        : trip.travel
          ? pending?.id === trip.city
            ? "下月清晨抵达考地。"
            : "请在地图添加行程，次月抵达。"
          : trip.remaining
            ? "已在考地，可在考历中候至考月。"
            : !trip.ok
              ? "本月已不足三个时段，无法入闱。"
              : trip.dest === 5
                ? "持礼部名帖，随引礼官赴殿试。"
                : "本月开考，前往" +
                  building +
                  "。" +
                  (trip.needed === 3 ? "最晚晌午入闱。" : "");
  const calls = [
    "县丞展开籍册，唤到你的名字。把考引递上去，按座次落座。",
    "府署庭前响起三通鼓。书吏核过县试名册，示意你入堂。",
    "提学官已升座。两名差役推开试院大门，请众童生列队。",
    "提学官点验生员名册。此试取中，方有资格赴秋闱。",
    "明远楼鸣鼓，号舍次第开门。请领号签，三卷交齐再出闱。",
    "春寒未尽，礼部官员正在逐一勘验举人文书。请随众入闱。",
    "引礼官递来名帖，领你随班入皇极殿。此行只为御前对策。",
  ];
  const skipMonth = () => {
    if (
      trip?.ok &&
      !window.confirm(
        "本月" +
          EXAMS[step][0] +
          "已开场，留在" +
          place +
          "可去" +
          building +
          "应试。确定放弃本期并进入下月？",
      )
    )
      return;
    commit(idle(s, true));
  };
  const hall = ["衙门", "提学试院", "贡院"].includes(scene);
  const rightHall = scene === building && trip && !trip.travel;
  const portrait =
    scene === "郊外" || scene === "见闻"
      ? backgrounds.river
      : scene === "军营"
        ? backgrounds.camp
        : scene === "皇城"
          ? backgrounds.court
          : hall
            ? backgrounds.office
            : backgrounds.town;
  const shop: [Place | "书斋", typeof Castle][] = [
    ["城镇", Castle],
    civil ? ["书斋", BookOpen] : ["军营", Flag],
    ["衙门", Landmark],
    ["提学试院", ScrollText],
    ["贡院", BookOpen],
    ["自宅", House],
    ["人物", Users],
    ["街市", ShoppingBasket],
    ["郊外", Waves],
  ];
  if (current.id === capital) shop.splice(5, 0, ["皇城", Castle]);
  const pin = (label: string, action: () => void) => (
    <button className="story-pin" onClick={action}>
      {face ? (
        <PersonPortrait person={face} />
      ) : (
        <img alt="" src={portraits["ordinary-elder"]} />
      )}
      <b>{label}</b>
    </button>
  );
  return (
    <>
      <main
        className={
          "career-game life-frame first-town" + (!civil ? " in-red" : "")
        }
        inert={!!s.ui.panel || map}
        data-hour={s.ap}
      >
        <SceneHeader
          state={s}
          date={displayMonth(worldMonth(s))}
          place={place}
          open={open}
        >
          <button onClick={() => showMap(true)}>
            <MapPin />
            地图{pending ? " · " + pending.name : ""}
          </button>
          <button onClick={() => commit(idle(s))}>休息</button>
          <button onClick={skipMonth} title="放弃本月剩余时段，进入下月清晨">
            进入下月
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
            <b>
              {trip
                ? trip.remaining
                  ? trip.remaining + " 月"
                  : "本月"
                : s.player.militaryMerit}
            </b>
          </span>
        </div>
        <div
          className="career-stage"
          style={{ backgroundImage: "url(" + portrait + ")" }}
        >
          {current.id === capital && scene === "城镇" ? (
            <Scenery area={3} />
          ) : (
            scene === "贡院" && <Scenery area={2} />
          )}
          <div className="career-scene-shade" />
          <div className="watch-sky" />
          {scene === "自宅" ? (
            <Estate s={s} commit={commit} open={open} exit={exit} />
          ) : (
            <>
              <nav className="districts" aria-label="城镇去处">
                {shop.map(([label, Icon]) => (
                  <button
                    key={label}
                    onClick={() =>
                      label === "书斋" ? enter("books") : go(label)
                    }
                    aria-pressed={label === scene}
                    data-open={trip?.ok && label === building}
                  >
                    <Icon size={18} />
                    {label}
                    <ChevronRight size={14} />
                  </button>
                ))}
              </nav>
              {show && scene === "城镇" && (
                <aside className="town-goals">
                  <small>
                    <MapPin size={15} />
                    {home[0]}籍　／　{civil ? "游学" : "行伍"} ·{" "}
                    {landmarks[current.region]}
                  </small>
                  <h2>{trip ? EXAMS[step][0] : mission?.name}</h2>
                  {trip ? (
                    <>
                      <p>
                        {examDate}　{site}
                      </p>
                      <p>{hint}</p>
                      <div className="town-stages">
                        {["童试", "科试", "乡试", "会试", "殿试"].map(
                          (v, i) => (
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
                          ),
                        )}
                      </div>
                    </>
                  ) : (
                    p.path === "martial" && (
                      <>
                        <p>{dispatch(p.camp, step)}</p>
                        <p>{mission?.guide}</p>
                        <small>
                          {roster(step).join("、")}　·　再胜 {3 - (step % 3)}{" "}
                          战升
                          {ranks[rankOf(step) + 1]}
                        </small>
                      </>
                    )
                  )}
                  <button
                    onClick={() =>
                      trip?.ok && building
                        ? go(building)
                        : trip?.travel && !pending
                          ? showMap(true)
                          : focus()
                    }
                  >
                    {trip?.ok
                      ? "前往" + building
                      : trip?.travel && !pending
                        ? "安排赴考行程"
                        : civil
                          ? "查阅考引"
                          : "入帐接令"}
                    <ChevronRight size={16} />
                  </button>
                </aside>
              )}

              {scene === "城镇" ? (
                <>
                  <div className="street-title">
                    <small>
                      {civil ? "大 晟　／　游 学" : lands[p.camp.post][5]}
                    </small>
                    <h1>{place}</h1>
                  </div>
                  {pin(!done("tale") ? "见闻" : "故人", () =>
                    go(!done("tale") ? "见闻" : "人物"),
                  )}
                  <button
                    className="hearsay"
                    onClick={() => go(!done("tale") ? "见闻" : "人物")}
                  >
                    <small>
                      <MessagesSquare size={16} />坊 间 见 闻
                    </small>
                    <strong>
                      {!done("tale")
                        ? tale[0]
                        : (encounter?.title ?? "故人有约")}
                    </strong>
                    <span>
                      {!done("tale")
                        ? tale[1]
                        : (encounter?.line ??
                          "路过茶楼，进来坐坐，给家里捎个平安。")}
                    </span>
                  </button>
                  <nav className="place-tiles" aria-label="常去之处">
                    <button
                      style={{
                        backgroundImage:
                          "url(" +
                          (civil ? backgrounds.office : backgrounds.camp) +
                          ")",
                      }}
                      onClick={focus}
                    >
                      {civil ? <CalendarDays /> : <Swords />}
                      <span>{civil ? "考历" : "军令"}</span>
                    </button>
                    <button
                      style={{
                        backgroundImage:
                          "url(" +
                          (civil ? backgrounds.home : backgrounds.camp) +
                          ")",
                      }}
                      onClick={() => enter(civil ? "books" : "practice")}
                    >
                      {civil ? <Feather /> : <Flag />}
                      <span>{civil ? "研习" : "习武"}</span>
                    </button>
                    <button
                      style={{
                        backgroundImage: "url(" + backgrounds.town + ")",
                      }}
                      onClick={() => go("人物")}
                    >
                      <Heart />
                      <span>相逢</span>
                    </button>
                    <button
                      style={{
                        backgroundImage: "url(" + backgrounds.river + ")",
                      }}
                      onClick={() => go("郊外")}
                    >
                      <Landmark />
                      <span>渡口</span>
                    </button>
                  </nav>
                </>
              ) : scene === "人物" || scene === "郊外" ? (
                <>
                  <div className="estate-ribbon">
                    <small>
                      {place}　／　{scene}
                    </small>
                    <h2>
                      {scene === "郊外"
                        ? landmarks[current.region]
                        : "城中故人"}
                    </h2>
                  </div>
                  {scene === "郊外" &&
                    !done("tale") &&
                    pin(tale[0], () => go("见闻"))}
                  <Neighbours
                    key={scene}
                    s={s}
                    people={guests}
                    commit={commit}
                    exit={exit}
                    outskirts={scene === "郊外"}
                  />
                </>
              ) : scene === "军营" ? (
                <>
                  <div className="estate-ribbon">
                    <small>行伍　／　{place}</small>
                    <h2>军营</h2>
                  </div>
                  {pin("军令已到", () => enter("camp"))}
                  <nav className="place-tiles">
                    <button onClick={() => enter("camp")}>
                      <Flag />
                      议事帐
                    </button>
                    <button onClick={() => enter("practice")}>
                      <Swords />
                      校场
                    </button>
                    <button onClick={() => go("人物")}>
                      <Users />
                      同袍
                    </button>
                  </nav>
                </>
              ) : (
                <section className={"street-room" + (hall ? " gatehouse" : "")}>
                  <header>
                    <small>
                      {place}　·　{displayMonth(worldMonth(s))}
                    </small>
                    <h2>
                      {rightHall
                        ? trip?.dest === 5
                          ? "礼部贡院 · 引礼处"
                          : site
                        : scene === "见闻"
                          ? tale[0]
                          : scene}
                    </h2>
                  </header>
                  {hall ? (
                    <>
                      {rightHall && trip ? (
                        <>
                          <h3>
                            {EXAMS[step][0]}　·　{examDate}
                          </h3>
                          {trip.ok ? (
                            <div className="exam-call">
                              <small>点名　／　{s.player.name}</small>
                              {calls[trip.examIndex]}
                            </div>
                          ) : (
                            <p>{hint}</p>
                          )}
                          <p>
                            {trip.needed === 3
                              ? "本期连考三卷，每卷各占一个时段。"
                              : "交卷占一个时段。"}
                          </p>
                          <div className="place-actions">
                            {trip.ok ? (
                              <button
                                className="admit-now"
                                onClick={() => enter("exam")}
                              >
                                验引入场
                              </button>
                            ) : (
                              <button onClick={focus}>查阅考历</button>
                            )}
                          </div>
                        </>
                      ) : (
                        <>
                          <p>
                            {scene === "衙门"
                              ? "县试、府试在本籍县署和府署开考。"
                              : scene === "提学试院"
                                ? "院试、科试开场时，提学官在此点名。"
                                : "秋闱在各省贡院举行，春闱与殿试引礼设在京师礼部贡院。"}
                          </p>
                          {trip ? (
                            <>
                              <p>
                                你的下一场在{site}，{examDate}。
                              </p>
                              <div className="place-actions">
                                <button
                                  onClick={
                                    trip.travel
                                      ? () => showMap(true)
                                      : () => go(building || "城镇")
                                  }
                                >
                                  {trip.travel
                                    ? "地图行程"
                                    : "前往" + building}{" "}
                                </button>
                              </div>
                            </>
                          ) : (
                            <p>营中军籍已登记，免赴文试。</p>
                          )}
                        </>
                      )}
                    </>
                  ) : scene === "皇城" ? (
                    <>
                      <h3>宫门禁行</h3>
                      <p>
                        正三品及以上文武实职方可入内。殿试贡士请至礼部贡院，由引礼官带领赴考。
                      </p>
                    </>
                  ) : scene === "见闻" ? (
                    <>
                      <p>{tale[1]}</p>
                      {!done("tale") && (
                        <div className="place-actions">
                          <button
                            onClick={() => act({ kind: "tale", choice: 0 })}
                          >
                            {tale[2]} · {civil ? "洞察" : "统率"} +2
                          </button>
                          <button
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

                      <small>每月初街市换新活，郊外有新事。</small>
                    </>
                  )}
                  <div className="day-note" role="status">
                    {reason || notice || "城中走动不耗时，办一件事占一个时段。"}
                  </div>
                  <button className="back-street" onClick={exit}>
                    返回城镇
                  </button>
                </section>
              )}
              {scene === "城镇" && (pending || notice) && (
                <div className="town-note" role="status">
                  {pending ? "下月清晨抵达" + pending.name : notice}
                </div>
              )}
            </>
          )}
        </div>
      </main>
      {map && (
        <RouteMap state={s} close={() => showMap(false)} apply={commit} />
      )}
    </>
  );
}
