import { useEffect, useState } from "react";
import {
  ChevronRight,
  MapPin,
  ScrollText,
  Navigation,
  X,
  House,
} from "lucide-react";
import type { CareerState } from "../types";
import { MingAtlas } from "./MingAtlas";
import {
  atlas,
  bookTrip,
  cancelTrip,
  cities,
  displayMonth,
  here,
  landmarks,
  lands,
  officeCities,
  travelCities,
  plan,
  seasonDate,
  worldMonth,
} from "../journey";
import { travelStop, travelGovernment } from "../government";
import { moveHome, moveCost, residence } from "../life";
import { EXAMS } from "../origins";

export function RouteMap({
  state: s,
  close,
  apply,
}: {
  state: CareerState;
  close: () => void;
  apply: (n: CareerState) => void;
}) {
  const early = !!s.prologue,
    current = here(s),
    home = residence(s),
    pool = early ? atlas : travelCities;
  const t =
    s.prologue?.path === "civil" && s.prologue.marks.length < 11
      ? plan(s)
      : null;
  const target = pool.find((a) => a.id === t?.city),
    pending = pool.find((a) => a.id === s.voyage?.to);
  const start = pending ?? target ?? current;
  const [region, choose] = useState(start.region),
    [dest, set] = useState(start.id),
    [error, explain] = useState("");
  const pick = (r: number) => {
    choose(r);
    set(
      (target?.region === r
        ? target.id
        : pool.find((a) => a.region === r)?.id) ?? "",
    );
    explain("");
  };
  useEffect(() => {
    function esc(k: KeyboardEvent) {
      if (k.key === "Escape") {
        k.preventDefault();
        k.stopPropagation();
        close();
      }
    }
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [close]);
  const options = early
      ? cities(region)
      : pool.filter(
          (c) =>
            officeCities.includes(c) ||
            c.region === region ||
            c.id === home.id ||
            c.id === dest,
        ),
    chosen = options.find((a) => a.id === dest);
  const fee = travelStop(dest)?.fare ?? 0;
  const handle = () => {
    try {
      if (pending) {
        apply(cancelTrip(s));
        return;
      }
      apply(early ? bookTrip(s, dest) : travelGovernment(s, dest));
    } catch (e) {
      explain((e as Error).message);
    }
  };
  return (
    <section role="dialog" aria-label="地图行程" className="coach-map">
      <MingAtlas
        index={region}
        pick={pick}
        military={false}
        home={current.region}
        residence={home.region}
        travel
        target={target?.region}
      />
      <article>
        <header>
          <small>{seasonDate(s)}</small>
          <button aria-label="关闭地图" onClick={close}>
            <X size={19} />
          </button>
        </header>
        <h2>{early ? lands[region][0] : "任内行旅 · " + lands[region][0]}</h2>
        <p>
          <MapPin size={15} /> 当前在{current.name}　·　
          {early ? landmarks[region] : "任所及县库随任书"}
        </p>
        {t && target && (
          <button className="route-aim" onClick={() => pick(target.region)}>
            <ScrollText size={19} />
            <span>
              {EXAMS[t.i][0]} · {t.route[t.dest][0]}
              <small>
                {displayMonth(Math.floor(t.date / 30) + 1)}　
                {t.travel ? "请提前一个月动身" : "已在当地"}
              </small>
            </span>
            <ChevronRight />
          </button>
        )}
        <div className="route-cities">
          {options.map((a) => (
            <button
              key={a.id}
              aria-pressed={a.id === dest}
              onClick={() => {
                choose(a.region);
                set(a.id);
                explain("");
              }}
            >
              {a.id === home.id && <House aria-label="自宅" size={15} />}
              {a.name}
              <small>
                {a.id === current.id
                  ? "所在"
                  : a.id === target?.id
                    ? "考地"
                    : a.id === pending?.id
                      ? "已定"
                      : a.id === "capital"
                        ? "皇城"
                        : early
                          ? "驿站"
                          : travelStop(a.id)?.fare + " 两"}
              </small>
            </button>
          ))}
        </div>
        {early && (
          <div className="route-fast">
            {[
              pool.find(
                (a) =>
                  a.id ===
                  (s.prologue?.path === "civil"
                    ? "county-" + s.prologue.calendar.home
                    : "post-" + (s.prologue?.camp.post ?? 0)),
              )!,
              pool.find((a) => a.id === "capital")!,
            ].map((a, i) => (
              <button
                key={a.id}
                onClick={() => {
                  explain("");
                  choose(a.region);
                  set(a.id);
                }}
              >
                {i
                  ? "直达京师"
                  : s.prologue?.path === "civil"
                    ? "返回原籍"
                    : "返回驻营"}
              </button>
            ))}
          </div>
        )}
        <footer>
          <div className="move-home">
            <span>
              <House size={15} /> 自宅 · {home.name}
            </span>
            <button
              disabled={!chosen || !s.ap || home.id === dest}
              onClick={() => {
                if (
                  !window.confirm(
                    "花 " +
                      moveCost(s) +
                      " 两将家眷迁往" +
                      chosen!.name +
                      "？占一个时段，本人行程另排。",
                  )
                )
                  return;
                try {
                  apply(moveHome(s, dest));
                } catch (e) {
                  explain((e as Error).message);
                }
              }}
            >
              搬家至{chosen?.name} · {moveCost(s)} 两
            </button>
          </div>
          <b>
            {pending ? "已排定" : "预计"} · {displayMonth(worldMonth(s) + 1)}{" "}
            清晨
          </b>
          <h3>
            {current.name}　→　{pending?.name ?? chosen?.name ?? "择地"}
          </h3>
          <p role="status">
            {error ||
              (pending
                ? "撤销不返还已经使用的时段和路费。"
                : t?.travel && !t.remaining
                  ? "本期已赶不上，抵达后请查下科考期。"
                  : "安排一次占一个时段" +
                    (early ? "" : "，路费 " + fee + " 两") +
                    "。月内仍可在本地行动。")}
          </p>
          <button
            className="itinerary-add"
            disabled={!pending && (!chosen || !s.ap || current.id === dest)}
            onClick={handle}
          >
            <Navigation size={17} />
            {pending ? "撤销行程" : "添加行程"}
          </button>
        </footer>
      </article>
    </section>
  );
}
