import { useState } from "react";
import type { CareerState } from "../types";
import {
  Castle,
  BedDouble,
  Landmark,
  BookOpen,
  House,
  Waves,
  Coins,
  Flag,
  ShoppingBasket,
  ArrowLeft,
} from "lucide-react";
import { Scenery, Neighbours, Hosts } from "./Scenes";
import { Estate, Inn } from "./House";
import { BureauScene } from "./Bureau";
import { startDuty, inSession } from "../workday";
import { atHome, localEncounter } from "../life";
import { localGuests, guestSite } from "../streets";
import { here } from "../journey";
import { courtAccess } from "./PersonalScroll";
import { backgrounds } from "./assets";
import { streetStories } from "../visitors";
import { GuestPin, TrailPin } from "./Visitors";
import { PersonPortrait } from "./PersonPortrait";
import { HistoricalName } from "./HistoricalName";
import { bureau, officeHost } from "../departments";

export function OfficialTown({
  s,
  open,
  patch,
  commit,
  tell,
}: {
  s: CareerState;
  open: (k: string) => void;
  patch: (ui: Partial<CareerState["ui"]>) => void;
  commit: (s: CareerState) => void;
  tell: (v: string) => void;
}) {
  const [place, go] = useState("城镇"),
    [guest, invite] = useState("");
  const site = inSession(s)
    ? "署内"
    : s.ui.scene === "home" && atHome(s)
      ? "自宅"
      : s.ui.scene === "river"
        ? "郊外"
        : place;
  const e = s.expansion!,
    army = !!e.military.office && !s.player.positionId;
  const city = here(s),
    capital = city.id === "capital",
    home = atHome(s),
    meet = localEncounter(s);
  const locals = localGuests(s);
  const events = streetStories(s);
  const move = (to: string, id = "") => {
    invite(id);
    if (to === "衙门" || to === "军营") {
      if (s.ap !== 4) {
        tell("官吏们已经下班了，请下月清晨再来。");
        return;
      }
    }
    go(to === "自宅" || to === "郊外" ? "城镇" : to);
    patch({
      scene: to === "自宅" ? "home" : to === "郊外" ? "river" : "town",
      panel: "",
    });
  };
  const exit = () => move("城镇");
  const visit = (id: string) =>
    patch({ selectedPersonId: id, panel: "person-life" });
  const enter = () => {
    try {
      const n = startDuty(s);
      go("城镇");
      commit(n);
    } catch (err) {
      tell((err as Error).message);
    }
  };
  const deputy = bureau(s).staff.find((x) => x.job === officeHost(s));
  const away =
    !army && e.government.locationId !== e.government.officeLocationId;
  const bk =
    site === "客栈"
      ? backgrounds.inn
      : site === "郊外"
        ? backgrounds.river
        : site === "皇城"
          ? backgrounds.court
          : ["署内", "衙门", "军营"].includes(site)
            ? army
              ? backgrounds.camp
              : backgrounds.office
            : backgrounds.town;
  const key = site + city.id;
  return (
    <div
      className="career-stage scene-arrive"
      key={key}
      inert={!!s.ui.panel}
      style={{ backgroundImage: "url(" + bk + ")" }}
    >
      {capital && site === "城镇" && <Scenery area={3} />}
      {site === "贡院" && <Scenery area={2} />}
      <div className="career-scene-shade" />
      <div className="watch-sky" />
      {site === "署内" ? (
        <BureauScene s={s} open={open} commit={commit} patch={patch} />
      ) : site === "自宅" ? (
        <Estate s={s} open={open} exit={exit} commit={commit} />
      ) : site === "城镇" ? (
        <>
          <div className="street-title">
            <small>大 晟　／　{army ? "行伍" : "州县"}</small>
            <h1>{city.name}</h1>
          </div>
          <nav className="districts" aria-label="生涯导航">
            <button onClick={() => move(army ? "军营" : "衙门")}>
              {army ? <Flag /> : <Landmark />}
              {army ? "军营" : "衙门"}
            </button>
            {home && (
              <button onClick={() => move("自宅")}>
                <House />
                自宅
              </button>
            )}
            <button onClick={() => move("街市")}>
              <ShoppingBasket />
              街市
            </button>
            <button onClick={() => move("郊外")}>
              <Waves />
              郊外
            </button>
            <button onClick={() => move("客栈")}>
              <BedDouble />
              客栈
            </button>
            <button onClick={() => move("贡院")}>
              <BookOpen />
              贡院
            </button>
            {capital && (
              <button onClick={() => move("皇城")}>
                <Castle />
                皇城
              </button>
            )}

            <button onClick={() => open("ledger")}>
              <Coins />
              钱粮
            </button>
          </nav>
          <aside className="street-stories" aria-label="城中见闻">
            <TrailPin s={s} patch={patch} />
            {events.map((e) => (
              <GuestPin s={s} key={e.id} e={e} patch={patch} />
            ))}
            {meet && locals.some((p) => p.id === meet.id) && (
              <button
                className="story-pin"
                title={meet.line}
                onClick={() => move(guestSite(s, meet.id), meet.id)}
              >
                <PersonPortrait
                  person={s.people.find((x) => x.id === meet.id) ?? meet}
                />
                <b>
                  相逢 · <HistoricalName name={meet.name} />
                </b>
              </button>
            )}
          </aside>
        </>
      ) : site === "客栈" ? (
        <Inn
          s={s}
          initialGuest={guest}
          people={locals.filter((p) => guestSite(s, p.id) === site)}
          commit={commit}
          exit={exit}
          meet={visit}
        />
      ) : (
        <>
          <div className="estate-ribbon">
            <small>
              {city.name} · {s.player.name}
            </small>
            <h2>{site}</h2>
          </div>
          <nav className="districts">
            <button onClick={exit}>
              <ArrowLeft />
              回城
            </button>
          </nav>
          {site === "衙门" || site === "军营" ? (
            <Hosts
              s={s}
              site={site}
              hosts={
                away
                  ? [
                      {
                        name: "值房书吏",
                        line: "大人远道而来。此处并非您的任所，恕不能交付印信。",
                        action: "查阅驿图",
                        run: () => open("atlas"),
                      },
                      {
                        name: "衙役",
                        line: "此处是" + city.name + "衙门，本地长官正在议事。",
                      },
                    ]
                  : [
                      {
                        name: army ? "校尉" : officeHost(s),
                        officer:
                          !army && deputy
                            ? s.people.find((p) => p.id === deputy.id)
                            : undefined,
                        age: army ? 35 : 53,
                        line: army
                          ? "军报已齐，诸营候令。"
                          : ["县丞", "通判", "参议"].includes(officeHost(s))
                            ? "属下已将各房奏疏放在案头，请大人升堂。"
                            : "各房文册备齐，请入署当值。",
                        action: army ? "入帐议事" : "升堂理事",
                        run: enter,
                      },
                      {
                        name: army ? "亲兵" : "衙役",
                        line: "清晨开署，退堂便是晌午。公事请在退堂前一并办完。",
                        action: "听候点名",
                        run: enter,
                      },
                    ]
              }
            />
          ) : site === "贡院" ? (
            <Hosts
              s={s}
              site={site}
              hosts={[
                {
                  name: "主考官",
                  line: "故地重游，榜亭前又是一批新面孔。",
                  action: "翻阅纪年手卷",
                  run: () => open("record"),
                },
                { name: "衙役", line: "号舍已封，请从侧门回城。" },
              ]}
            />
          ) : site === "皇城" ? (
            <Hosts
              s={s}
              site={site}
              hosts={[
                {
                  name: "侍卫",
                  age: 32,
                  line: courtAccess(s)
                    ? "百官候朝。请循金水桥入殿。"
                    : "宫门禁行。正三品及以上实职方可入内。",
                  action: courtAccess(s) ? "入朝议事" : undefined,
                  run: () => open("court"),
                },
              ]}
            />
          ) : (
            <Neighbours
              initialGuest={guest}
              s={s}
              backdrop={bk}
              people={locals.filter((p) => guestSite(s, p.id) === site)}
              outskirts={site === "郊外"}
              commit={commit}
              exit={exit}
              meet={visit}
            />
          )}
        </>
      )}
    </div>
  );
}
