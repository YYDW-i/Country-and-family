import { useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Castle,
  ScrollText,
  Swords,
  Landmark,
  BookOpen,
  Save,
  Map as MapIcon,
  X,
} from "lucide-react";
import type { World } from "../core/types";
import { AtlasMap } from "./AtlasMap";
import { states, codes, isCapital, type State } from "./atlas";
import {
  active,
  ally,
  attackOptions,
  autoDefend,
  beginBattle,
  createRealm,
  dissolve,
  ended,
  endSeason,
  fortify,
  goodwill,
  holdings,
  income,
  offerGift,
  propose,
  seasonName,
  terms,
  type Realm,
} from "./realm";
import "./world.css";
import { loadRealm, storeRealm } from "./archives";
import { RealmArchives } from "./RealmArchives";
import { MusterDesk } from "./MusterDesk";
import { SeatPreview } from "./SeatPreview";
import { headcount, fieldSize, national, output } from "./register";
import { terrainBook } from "./seatMap";

const label = (k: State) => states[k].title;
type Tab = "army" | "talk" | "history" | "about" | "rolls";
export function WorldLobby({
  back,
  enter,
  initial,
  saveFailed,
}: {
  back: () => void;
  enter: (w: World) => void;
  initial: Realm | null;
  saveFailed: boolean;
}) {
  const [saved, setSaved] = useState(loadRealm);
  const [archives, showArchives] = useState(false);
  const [preview, showPreview] = useState("");
  const [r, setRealm] = useState<Realm | null>(initial);
  const [pick, setPick] = useState<State>("shu");
  const [town, select] = useState(initial?.threat?.to ?? "长安");
  const [source, setFrom] = useState("");
  const [tab, switchTo] = useState<Tab>("army");
  const [message, status] = useState("");
  const [confirm, setConfirm] = useState<"new" | "break" | null>(null);
  const [failed, fail] = useState(saveFailed);
  const g = r ?? createRealm(pick);
  const side = states[g.player],
    nation = g.owner[town],
    threat = g.threat;
  const enemy = codes.filter((k) => k !== g.player && active(g, k));
  const pact = g.pact;
  const options = attackOptions(g);
  const routes = options.filter((f) => f.to === town);
  const from = routes.find((f) => f.from === source)?.from ?? routes[0]?.from;
  const choose = (name: string) => {
    select(name);
    setFrom("");
    switchTo(
      tab === "rolls" && r && r.owner[name] === r.player && !r.threat
        ? "rolls"
        : "army",
    );
    status("");
    setConfirm(null);
    if (!r) setPick(g.owner[name]);
  };
  function commit(n: Realm) {
    const stored = storeRealm(n);
    if (stored) setSaved(n);
    fail(!stored);
    setRealm(n);
    if (n.threat) {
      choose(n.threat.to);
    }
    status("");
    setConfirm(null);
  }
  function update(fn: (n: Realm) => unknown) {
    const n = structuredClone(g);
    if (fn(n) === false) return status("当前条件不足，未执行。");
    commit(n);
  }
  function open(n: Realm) {
    commit(n);
    choose(n.threat?.to ?? attackOptions(n)[0]?.to ?? states[n.player].capital);
    switchTo("army");
  }
  const capital = states[nation].capital;
  const end = ended(g);
  const start = () => {
    if (confirm !== "new" && saved) {
      setConfirm("new");
      return;
    }
    open(createRealm(pick));
  };
  return (
    <main className="world-hall">
      <header>
        <button onClick={back}>
          <ArrowLeft size={17} /> 返回训练营
        </button>
        <h1>三国争霸</h1>
        <span>{seasonName(g.season)}</span>
        {r && (
          <button onClick={() => showPreview(threat?.to ?? town)}>
            <MapIcon size={17} />
            地形预览
          </button>
        )}
        <button onClick={() => showArchives(true)}>
          <Save size={17} /> 存档管理
        </button>
        <button aria-label="玩法与史据" onClick={() => switchTo("about")}>
          <BookOpen size={17} /> 图志
        </button>
      </header>
      {r && preview && (
        <SeatPreview
          r={r}
          town={preview}
          select={showPreview}
          onClose={() => showPreview("")}
        />
      )}
      {archives && (
        <RealmArchives
          current={r}
          enter={enter}
          onLoad={(n) => {
            open(n);
            showArchives(false);
          }}
          onClose={() => showArchives(false)}
        />
      )}
      <div className="world-desk">
        <AtlasMap
          realm={g}
          selected={r ? town : states[pick].capital}
          from={threat?.from ?? from}
          choose={choose}
        />
        <aside className="world-edict">
          <div className="kingdom-counts">
            {codes.map((k) => (
              <button
                key={k}
                disabled={!active(g, k)}
                onClick={() => choose(states[k].capital)}
                title={label(k) + " · " + states[k].capital}
              >
                <i style={{ background: states[k].ink }}>{states[k].name}</i>{" "}
                {holdings(g, k).length} 城
              </button>
            ))}
          </div>
          {tab === "about" ? (
            <section className="world-notes">
              <button onClick={() => switchTo("army")} className="world-back">
                <X size={16} /> 收起图志
              </button>
              <h2>景元三年</h2>
              <p>
                魏景元三年，蜀景耀五年，吴永安五年。舆图参照《世界历史地图集》三国鼎立图与三国历史地理资料绘制。汉中、武都归蜀，襄阳、合肥归魏，江陵、西陵归吴。
              </p>
              <p>
                北上南下，城镇依治所大致经纬定位。色块表示三国主要控制区，边地与古海岸概略，西域属国未逐一绘出。虚线是游戏中的进军通道。开局后推演的战果、城界、盟约均可改写。
              </p>
              <h3>天下归一</h3>
              <p>
                点击敌城，从相邻己城发兵。战后支用 200
                金并推进一季。攻下国都，该国余城归附。若本国失都则败。各城按现代高程采样，古河道、关口及道路为示意。关隘开局归守方，每关限驻一军。
              </p>
              <p>
                各城按民口和产出征税。兵籍中可征兵、调防，进攻使用机动军，守城使用当地驻军，战损从兵籍扣除。城防每级增加守军开局
                200
                钱。世界金库和战场军费分开结算。守城可亲征或按兵力、资历与城防推演。两种兵源都可在战场点击「筑垒」，每处花费
                120 钱。
              </p>
              <p>
                户口参考《通典》卷七的魏蜀与平吴图籍，年代不同。曹魏总兵力和各地分配为推演值。地形资料来自
                Mapzen Terrain Tiles、USGS 与 NOAA。
              </p>
              <p>
                天下图自动保留最近进度。点「存档管理」可另存三卷天下图、导入或导出文件。出征中请在战场另存，回到这里切换「战场卷宗」即可续战。
              </p>
              <p>
                使节赠礼提高意愿，声望每五点加一点意愿。三国中只可有一对盟国。合兵双方进攻第三国时得援金。只余两国时旧盟失效。
              </p>
            </section>
          ) : !r ? (
            <section className="world-entry">
              <small>魏景元三年　·　公元 262 年</small>
              <h2>择国执印</h2>
              <p>北出秦岭，或沿江东下。夺取敌国都城，收其余郡，直至一统。</p>
              {codes.map((k) => (
                <button
                  key={k}
                  aria-label={"选择" + label(k)}
                  aria-pressed={pick === k}
                  className="nation-row"
                  onClick={() => {
                    setPick(k);
                    setConfirm(null);
                  }}
                >
                  <strong style={{ color: states[k].ink }}>{label(k)}</strong>
                  <span>
                    {states[k].capital} · 兵{" "}
                    {national(g, k).total.toLocaleString()} · {g.gold[k]} 金
                    <small>{states[k].brief}</small>
                  </span>
                  <ChevronRight size={19} />
                </button>
              ))}
              {saved === "error" && (
                <p role="alert">旧天下图无法读取，新开局将覆盖旧进度。</p>
              )}
              {saved && saved !== "error" && (
                <button className="world-primary" onClick={() => open(saved)}>
                  继续{label(saved.player)} · {seasonName(saved.season)}
                </button>
              )}
              {confirm === "new" ? (
                <div className="world-line">
                  <button onClick={start}>确认覆盖旧天下图</button>
                  <button onClick={() => setConfirm(null)}>取消</button>
                </div>
              ) : (
                <button
                  className={saved ? "world-normal" : "world-primary"}
                  onClick={start}
                >
                  执掌{label(pick)}，开创新局
                </button>
              )}
            </section>
          ) : (
            <>
              <div className="treasury">
                <h2>{side.title}</h2>
                <span>
                  府库 <b>{g.gold[g.player]}</b> 金
                  <small>
                    每季 +{income(g, g.player)}　声望 {g.prestige}
                  </small>
                </span>
              </div>
              <nav>
                {(
                  [
                    ["army", "军略", Swords],
                    ["rolls", "兵籍", Castle],
                    ["talk", "会盟", ScrollText],
                    ["history", "纪事", Landmark],
                  ] as const
                ).map(([id, name, Icon]) => (
                  <button
                    key={id}
                    aria-pressed={tab === id}
                    onClick={() => {
                      if (id === "rolls" && nation !== g.player)
                        choose(side.capital);
                      switchTo(id);
                      status("");
                      setConfirm(null);
                    }}
                  >
                    <Icon size={17} />
                    {name}
                  </button>
                ))}
              </nav>
              <section className="world-content">
                {tab === "history" ? (
                  <div className="chronicle">
                    {g.news.map((n, i) => (
                      <p key={i}>{n}</p>
                    ))}
                  </div>
                ) : end ? (
                  <>
                    <h2>{active(g, g.player) ? "天下归一" : "国都失守"}</h2>
                    <p>{g.news[0]}</p>
                    <button
                      className="world-normal"
                      onClick={() => {
                        setRealm(null);
                        setConfirm(null);
                      }}
                    >
                      另择一国
                    </button>
                  </>
                ) : tab === "rolls" ? (
                  <MusterDesk
                    r={g}
                    town={nation === g.player ? town : side.capital}
                    choose={choose}
                    update={update}
                  />
                ) : tab === "talk" ? (
                  <>
                    {pact ? (
                      <>
                        <h3>
                          {label(pact.a)}、{label(pact.b)} ·{" "}
                          {terms[pact.kind].label}
                        </h3>
                        <p>
                          余 {pact.expires - g.season} 季，双方互不侵犯。
                          {pact.kind === "joint"
                            ? "对第三国作战时，盟军支援 400 钱军费。"
                            : ""}
                        </p>
                        {ally(g, g.player) && !threat && (
                          <>
                            {confirm === "break" ? (
                              <div className="world-line">
                                <button onClick={() => update(dissolve)}>
                                  确认毁盟
                                </button>
                                <button onClick={() => setConfirm(null)}>
                                  取消
                                </button>
                              </div>
                            ) : (
                              <button
                                className="world-normal"
                                onClick={() => setConfirm("break")}
                              >
                                毁盟 · 声望 −25
                              </button>
                            )}
                            <p>毁盟降低 40 点邦交，两季内不得再盟。</p>
                          </>
                        )}
                      </>
                    ) : enemy.length < 2 ? (
                      <p>只余两国，决战定天下。</p>
                    ) : threat ? (
                      <p>敌军已至，先处置{threat.to}战事。</p>
                    ) : g.cooldown > g.season ? (
                      <p>使节尚未回国，再等 {g.cooldown - g.season} 季。</p>
                    ) : (
                      <>
                        {enemy.map((k) => (
                          <div key={k} className="treaty">
                            <h3>
                              {label(k)}{" "}
                              <small>会盟意愿 {goodwill(g, k)} / 100</small>
                            </h3>
                            <div className="world-line">
                              {(["truce", "joint"] as const).map((kind) => (
                                <button
                                  key={kind}
                                  title={
                                    terms[kind].label +
                                    " · 需 " +
                                    terms[kind].need +
                                    " 意愿"
                                  }
                                  disabled={
                                    g.gold[g.player] < terms[kind].cost ||
                                    goodwill(g, k) < terms[kind].need
                                  }
                                  onClick={() =>
                                    update((n) => propose(n, k, kind))
                                  }
                                >
                                  {terms[kind].label} · {terms[kind].cost} 金
                                </button>
                              ))}
                            </div>
                            <button
                              className="gift"
                              disabled={
                                goodwill(g, k) >= 100 || g.gold[g.player] < 120
                              }
                              onClick={() => update((n) => offerGift(n, k))}
                            >
                              赠礼 120 金　意愿 +20
                            </button>
                          </div>
                        ))}
                        <p>
                          互不侵犯需 40 意愿，共伐需 65。盟期四季，共伐可得盟军
                          400 钱战场援助。
                        </p>
                      </>
                    )}
                  </>
                ) : threat ? (
                  <>
                    <small>边关急报</small>
                    <h2>{threat.to}告急</h2>
                    <small>
                      守军{" "}
                      {headcount(
                        g.rolls.towns[threat.to].guard,
                      ).toLocaleString()}
                      　来敌{" "}
                      {fieldSize(g, threat.from, threat.to).toLocaleString()}　
                      {terrainBook[threat.to][0]}
                    </small>
                    <p>
                      {label(g.owner[threat.from])}自{threat.from}
                      来攻。守住三日，或全歼来敌。守城不消耗出兵名额。
                    </p>
                    <button
                      className="world-primary"
                      onClick={() =>
                        enter(beginBattle(g, threat.from, threat.to, true))
                      }
                    >
                      亲自守城
                    </button>
                    <button
                      className="world-normal"
                      onClick={() => update(autoDefend)}
                    >
                      交由守将迎敌
                    </button>
                  </>
                ) : (
                  <>
                    <div className="town-title">
                      <Castle size={24} />
                      <h2>{town}</h2>
                      <span>
                        {label(nation)} ·{" "}
                        {capital === town
                          ? "都城"
                          : isCapital(town)
                            ? "故都"
                            : "城镇"}
                      </span>
                    </div>
                    <p>
                      {terrainBook[town][0]}　城防 {g.walls[town]} 级<br />
                      守军{" "}
                      {headcount(g.rolls.towns[town].guard).toLocaleString()}　
                      {nation === g.player
                        ? "季入 " + output(g, town) + " 金"
                        : "我方机动 " +
                          national(g, g.player).field.toLocaleString()}
                    </p>
                    {nation === g.player ? (
                      <button
                        className="world-normal"
                        disabled={g.walls[town] >= 5 || g.gold[g.player] < 160}
                        onClick={() => update((n) => fortify(n, town))}
                      >
                        加固城防 · 160 金
                      </button>
                    ) : from ? (
                      <>
                        <label>
                          发兵地
                          <select
                            aria-label="发兵地"
                            value={from}
                            onChange={(e) => setFrom(e.target.value)}
                          >
                            {routes.map((f) => (
                              <option key={f.from}>{f.from}</option>
                            ))}
                          </select>
                        </label>
                        <button
                          className="world-primary"
                          onClick={() => enter(beginBattle(g, from, town))}
                          disabled={
                            g.gold[g.player] < 200 ||
                            !headcount(g.rolls.field[g.player])
                          }
                        >
                          出兵{town} · 200 金
                        </button>
                      </>
                    ) : (
                      <p>
                        {ally(g, g.player) === nation
                          ? "两国有约，不可攻入盟境。"
                          : "此处没有相邻的我方城镇。"}
                      </p>
                    )}
                    <div className="fronts">
                      <small>可进军的城镇</small>
                      <div>
                        {[...new Set(options.map((o) => o.to))].map((n) => (
                          <button
                            key={n}
                            aria-pressed={n === town}
                            onClick={() => choose(n)}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </section>
              {!end && !threat && (
                <button
                  className="world-normal"
                  onClick={() => update((n) => endSeason(n))}
                >
                  休整一季　收取 {income(g, g.player)} 金
                </button>
              )}
              {threat && tab !== "army" && (
                <button
                  className="world-primary"
                  onClick={() => choose(threat.to)}
                >
                  处置{threat.to}军情
                </button>
              )}
              {tab !== "history" && <p className="latest">{g.news[0]}</p>}
              <small className="saved">
                {failed
                  ? "天下图保存失败，请检查本地空间"
                  : "天下图自动保存 · 存档管理可另存三卷"}
              </small>
            </>
          )}
          {message && <p role="alert">{message}</p>}
        </aside>
      </div>
    </main>
  );
}
