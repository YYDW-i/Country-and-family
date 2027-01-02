import { useEffect, useState } from "react";
import {
  BookOpen,
  BedDouble,
  CalendarDays,
  Castle,
  ChevronDown,
  ChevronRight,
  Feather,
  Flag,
  Heart,
  House,
  Landmark,
  MapPin,
  ScrollText,
  ShoppingBasket,
  Swords,
  Waves,
} from "lucide-react";
import { EXAMS } from "../origins";
import { FOCUSES } from "../catalog";
import { localEncounter, atHome } from "../life";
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
import { guestSite, street, takeDay, type Outing } from "../streets";
import { stamina } from "../vitality";
import { backgrounds, portraits } from "./assets";
import type { Props } from "./OriginView";
import { PersonPortrait } from "./PersonPortrait";
import { SceneHeader } from "./PersonalScroll";

import { RouteMap } from "./RouteMap";
import { Estate, Inn } from "./House";
import { Hosts, StreetTale, Neighbours, Scenery, taleSpeaker } from "./Scenes";
export type FocusRoom = "books" | "dates" | "exam" | "camp" | "practice";
type Place =
  | "城镇"
  | "自宅"
  | "郊外"
  | "客栈"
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
  const { place, step, home, trip, guests, done, tale } = street(s);
  const [show, guide] = useState(true),
    [map, showMap] = useState(false),
    [scene, move] = useState<Place>("城镇"),
    [guest, invite] = useState(""),
    [notice, tell] = useState("");
  const current = here(s),
    pending = atlas.find((a) => a.id === s.voyage?.to);
  const encounter = localEncounter(s),
    face = guests.find((g) => g.id === encounter?.id);
  const go = (where: Place, id = "") => {
    invite(id);
    move(where);
    tell("");
  };
  const exit = () => go("城镇");
  useEffect(() => {
    const escape = (ev: KeyboardEvent) => {
      if (
        !ev.defaultPrevented &&
        !s.ui.panel &&
        ev.key === "Escape" &&
        (map || scene !== "城镇")
      ) {
        ev.preventDefault();
        ev.stopPropagation();
        if (map) showMap(false);
        else exit();
      }
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  });
  const commit = (n: typeof s) => {
    if (worldMonth(n) !== worldMonth(s) || (scene === "自宅" && !atHome(n)))
      exit();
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
  const hall = ["衙门", "提学试院", "贡院"].includes(scene);
  const rightHall = scene === building && trip && !trip.travel;
  const portrait =
    scene === "客栈"
      ? backgrounds.inn
      : scene === "郊外" || scene === "见闻"
        ? backgrounds.river
        : scene === "军营"
          ? backgrounds.camp
          : scene === "皇城"
            ? backgrounds.court
            : hall
              ? backgrounds.office
              : backgrounds.town;
  const shop: [Place | "书斋", typeof Castle][] = [
    civil ? ["书斋", BookOpen] : ["军营", Flag],
    ["衙门", Landmark],
    ["提学试院", ScrollText],
    ["贡院", BookOpen],

    ["街市", ShoppingBasket],
    ["郊外", Waves],
    ["客栈", BedDouble],
  ];
  if (atHome(s)) shop.splice(4, 0, ["自宅", House]);
  if (current.id === capital) shop.splice(5, 0, ["皇城", Castle]);
  const pin = (label: string, action: () => void) => (
    <button className="story-pin" onClick={action}>
      {label === tale[0] ? (
        <PersonPortrait person={taleSpeaker(label)} />
      ) : face ? (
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
            体力 <b>{Math.round(stamina(s))}</b>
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
          key={scene + current.id}
          className="career-stage scene-arrive"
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
          ) : scene === "客栈" ? (
            <Inn
              s={s}
              initialGuest={guest}
              people={guests.filter((g) => guestSite(s, g.id) === scene)}
              commit={commit}
              exit={exit}
            />
          ) : (
            <>
              <nav className="districts" aria-label="城镇去处">
                {scene !== "城镇" ? (
                  <button onClick={exit}>
                    <Castle />
                    回城
                  </button>
                ) : (
                  shop.map(([label, Icon]) => (
                    <button
                      key={label}
                      onClick={() =>
                        label === "书斋" ? enter("books") : go(label)
                      }
                      data-open={trip?.ok && label === building}
                    >
                      <Icon size={18} />
                      {label}
                      <ChevronRight size={14} />
                    </button>
                  ))
                )}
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
                  {!done("tale")
                    ? pin(tale[0], () => go("见闻"))
                    : encounter &&
                      face &&
                      pin(encounter.title, () =>
                        go(guestSite(s, encounter.id), encounter.id),
                      )}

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
                      onClick={() => go("街市")}
                    >
                      <Heart />
                      <span>茶楼</span>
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
              ) : scene === "郊外" ? (
                <>
                  <div className="estate-ribbon">
                    <small>
                      {place}　／　{scene}
                    </small>
                    <h2>{landmarks[current.region]}</h2>
                  </div>
                  {scene === "郊外" &&
                    !done("tale") &&
                    pin(tale[0], () => go("见闻"))}
                  <Neighbours
                    initialGuest={guest}
                    key={scene}
                    s={s}
                    backdrop={portrait}
                    people={guests.filter((g) => guestSite(s, g.id) === scene)}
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
                  </nav>
                </>
              ) : (
                <>
                  {scene !== "见闻" && (
                    <div className="estate-ribbon">
                      <small>
                        {place}　／　{examDate}
                      </small>
                      <h2>{rightHall ? site : scene}</h2>
                    </div>
                  )}
                  {hall ? (
                    <Hosts
                      s={s}
                      site={rightHall ? site! : scene}
                      hosts={[
                        {
                          name:
                            scene === "衙门"
                              ? "典史"
                              : scene === "提学试院"
                                ? "提学官"
                                : trip?.dest === 5
                                  ? "引礼官"
                                  : "主考官",
                          line:
                            rightHall && trip?.ok
                              ? calls[trip.examIndex]
                              : rightHall
                                ? hint
                                : trip
                                  ? "今日不在此处开考。你的考引上写的是" +
                                    site +
                                    "，" +
                                    examDate +
                                    "。"
                                  : "军籍在册，毋须赴文试。",
                          reply:
                            rightHall && trip?.ok
                              ? EXAMS[step][0] +
                                "，" +
                                (trip.needed === 3
                                  ? "入闱后须连交三卷。"
                                  : "考引无误，准予入场。")
                              : "请看门前告示，非本场考生不得入内。",
                          action:
                            rightHall && trip?.ok
                              ? "验引入场"
                              : civil
                                ? "查阅考历"
                                : undefined,
                          run:
                            rightHall && trip?.ok ? () => enter("exam") : focus,
                        },
                        {
                          name: "衙役",
                          line:
                            rightHall && trip?.ok
                              ? "开门点名了！请把考引交给大人。"
                              : "今日不得擅入。若是问路，请看驿图。",
                          action: "地图行程",
                          run: () => showMap(true),
                        },
                      ]}
                    />
                  ) : scene === "皇城" ? (
                    <Hosts
                      site="午门"
                      s={s}
                      hosts={[
                        {
                          name: "侍卫",
                          age: 32,
                          line: "宫门禁行。正三品及以上文武实职方可入内。殿试贡士请先去礼部贡院验引。",
                        },
                      ]}
                    />
                  ) : scene === "见闻" ? (
                    <StreetTale
                      s={s}
                      entry={tale}
                      exit={exit}
                      resolve={(choice) => {
                        act({ kind: "tale", choice });
                        move("城镇");
                      }}
                    />
                  ) : (
                    <>
                      <Neighbours
                        s={s}
                        initialGuest={guest}
                        people={guests.filter(
                          (g) => guestSite(s, g.id) === "街市",
                        )}
                        commit={commit}
                        exit={exit}
                      />
                      <nav className="market-actions">
                        {!done("work") && (
                          <button onClick={() => act({ kind: "work" })}>
                            代写家书 · 家财 +4
                          </button>
                        )}
                        {!done("tea") && (
                          <button
                            disabled={s.treasury.household < 2}
                            onClick={() => act({ kind: "tea" })}
                          >
                            听书 · 2 两
                          </button>
                        )}
                        <span>{notice}</span>
                      </nav>
                    </>
                  )}
                </>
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
