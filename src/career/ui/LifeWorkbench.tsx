import { HistoricalName } from "./HistoricalName";
import { SortableTable, useListSort } from "../../ui/SortableTable";
import { kinship } from "../household";
import { silver, stamina } from "../vitality";
import { PersonPortrait } from "./PersonPortrait";
import { visitorFace } from "../visitors";
import { officialStory, eventInOffice } from "../authority";
import { useState } from "react";
import type { Duty, LifeUIProps, MiniGame } from "../lifeTypes";
import { FOCUSES, POSITIONS } from "../catalog";
import { eventTemplate, HISTORICAL_PEOPLE } from "../eventCatalog";
import {
  assignDuty,
  canAssignDuty,
  chooseEnding,
  continueCareer,
  dismissPerson,
  endingOptions,
  familyAction,
  localEncounter,
  playEncounter,
  storySpouse,
  marriageCandidates,
  getLife,
  hireCapacity,
  hirePerson,
  interactLifePerson,
  lifeLocation,
  previewLifeChoice,
  relocateFamily,
  resolveLifeEvent,
} from "../life";
import {
  cargoCells,
  puzzleBoard,
  tapPuzzle,
  delegateMiniGame,
  finishMiniGame,
  pauseMiniGame,
  placeCargo,
  pipePorts,
  removeCargo,
  resetMiniGame,
  rotatePipe,
  setDocumentOrder,
  startMiniGame,
  toggleLedger,
  waterFlow,
} from "../minigames";
import * as art from "./assets";
const names: Record<Duty, string> = {
  finance: "财政顾问",
  supply: "军需管理",
  administration: "政务委托",
  livelihood: "民生项目",
  reform: "改革执行",
  supervision: "考成监督",
  justice: "证据复核",
  command: "授权统军",
  cavalry: "骑兵训练",
  readiness: "战前整备",
  recovery: "休整恢复",
  training: "新兵训练",
  morale: "战后士气",
};
const games = {
  ledger: "账册配对",
  water: "水路拼接",
  warehouse: "仓储整理",
  documents: "文书排序",
  lantern: "九宫点灯",
  pairs: "印花寻双",
};
export function LifeWorkbench(props: LifeUIProps) {
  const panel = props.state.ui.panel;
  if (panel === "person-life" || panel === "person")
    return <People {...props} />;
  if (panel === "events") return <Events {...props} />;
  if (panel === "minigames") return <MiniGames {...props} />;
  if (panel === "ending") return <Ending {...props} />;
  return <Family {...props} />;
}
function Family({ state: s, update, patchUI }: LifeUIProps) {
  const l = getLife(s),
    [partner, setPartner] = useState(""),
    candidates = marriageCandidates(s),
    encounter = localEncounter(s),
    [story, talk] = useState(0);
  const relatives = useListSort(
    l.family,
    {
      姓名: (r) => r.name,
      年龄: (r) => r.age,
      健康: (r) => (r.alive ? Math.round(r.health) : null),
      情谊: (r) => (r.alive ? Math.round(r.affection) : null),
      受教: (r) => (r.relation === "child" ? r.educationMonths : null),
    },
    "亲属",
    story,
  );
  const familyLedger = useListSort(
    l.familyLedger.slice(-6).reverse(),
    {
      月份: (r) => r.month,
      支出: (r) => r.cost,
      事由: (r) => r.description,
    },
    "家用记录",
    story,
  );
  if (encounter && story) {
    const person = s.people.find((p) => p.id === encounter.id)!;
    return (
      <section
        className="official-story family-story"
        style={{
          backgroundImage:
            "url(" +
            (/笛|渡|船|河/.test(encounter.title)
              ? art.backgrounds.river
              : /书|册|卷|名/.test(encounter.title)
                ? art.portraits.archives
                : art.backgrounds.town) +
            ")",
        }}
      >
        <article key={story}>
          <PersonPortrait person={person} />
          <div>
            <small>
              {encounter.title} · <HistoricalName name={encounter.name} /> ·{" "}
              {lifeLocation(s)}
            </small>
            <p>
              {story === 1
                ? "人群散去，" +
                  encounter.name +
                  "仍在原地张望，见你走近，轻轻唤了一声。"
                : encounter.line}
            </p>
            {story === 1 ? (
              <button onClick={() => talk(2)}>听下去</button>
            ) : (
              encounter.choices.map((v, i) => (
                <button
                  key={v}
                  onClick={() => {
                    update(
                      (w) => playEncounter(w, encounter.id, i === 0 ? 0 : 1),
                      v + " · 与" + encounter.name + "结缘",
                    );
                    talk(0);
                  }}
                >
                  {v} · {i === 0 ? "信任 +8　好感 +4" : "好感 +10　信任 +3"}
                </button>
              ))
            )}
            <button onClick={() => talk(0)}>返回家书</button>
          </div>
        </article>
      </section>
    );
  }

  const spouse = l.family.find((r) => r.relation === "spouse" && r.alive);
  return (
    <div>
      <div className="career-page-intro">
        <h3>一家灯火 · {l.familyHome}</h3>
        <p>
          年 {s.player.age} · 健康 {Math.round(s.player.health)} · 体力{" "}
          {stamina(s)} · 家财 {silver(s.treasury.household)} 两。亲属{" "}
          {l.family.length}
          /8，人生止于本代。
        </p>
      </div>
      {encounter && (
        <article className="ink-encounter">
          <PersonPortrait
            person={s.people.find((p) => p.id === encounter.id) ?? encounter}
          />
          <div>
            <small>本月相逢 · {lifeLocation(s)} · 一时段</small>
            <h3>
              {encounter.title} · <HistoricalName name={encounter.name} />
            </h3>
            <button onClick={() => talk(1)}>前往相逢</button>
          </div>
        </article>
      )}
      <div className="career-button-row">
        <button onClick={() => patchUI({ panel: "atlas" })}>地图搬家</button>

        <button onClick={() => patchUI({ panel: "ending" })}>
          查看生涯去向
        </button>
      </div>
      <p className="career-hint">
        每月亲属赡养每人1两；异地另加2两，子女教育另加3两。家财不足会影响健康与亲情。探亲、照料均用家财。
      </p>
      {relatives.controls}
      {relatives.rows.map((r) => (
        <article key={r.id} className="career-offer">
          <h4>
            <HistoricalName name={r.name} /> · {kinship(r)}
          </h4>
          <p>
            {r.age}岁 /{" "}
            {r.alive
              ? `健康 ${Math.round(r.health)} · 情谊 ${Math.round(r.affection)} · ${r.location}`
              : "已故，生平留存家卷"}
            {r.health < 35 && r.alive ? " · 病重，需要照料" : ""}
          </p>
          {r.alive && (
            <>
              <div className="career-button-row">
                <button
                  onClick={() =>
                    update(
                      (w) => familyAction(w, "visit", r.id),
                      "陪伴家人，近况已记入家卷",
                    )
                  }
                >
                  陪伴 · 一时段
                  {r.location !== lifeLocation(s) ? " / 路费4两" : ""}
                </button>
                <button
                  onClick={() =>
                    update((w) => familyAction(w, "care", r.id), "已请医照料")
                  }
                >
                  照料 · 一时段 / 5两
                </button>
                <button
                  onClick={() =>
                    update(
                      (w) => familyAction(w, "leave", r.id),
                      "请假探亲已登记，留意公务截止",
                    )
                  }
                >
                  请假探望 · 一时段 / 8两
                </button>
              </div>
              {r.relation === "child" && r.age < 18 && (
                <>
                  <p>
                    当前教养：
                    {r.education
                      ? {
                          literature: "文读",
                          military: "武艺",
                          commerce: "经商",
                        }[r.education]
                      : "尚未选择"}
                    ，累计{r.educationMonths}
                    月。成年后成为普通人物，官职仍须合法任用。
                  </p>
                  <div className="career-button-row">
                    {(["literature", "military", "commerce"] as const).map(
                      (k) => (
                        <button
                          key={k}
                          onClick={() =>
                            update(
                              (w) => familyAction(w, k, r.id),
                              "教养方向已商定",
                            )
                          }
                        >
                          {
                            {
                              literature: "文读",
                              military: "武艺",
                              commerce: "经商",
                            }[k]
                          }{" "}
                          · 一时段 / 3两
                        </button>
                      ),
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </article>
      ))}
      <article className="career-offer">
        <h4>婚姻与子女 · 自愿安排</h4>
        {!spouse ? (
          <>
            <p>
              当前选择：
              {l.marriagePreference === "unmarried" ? "不婚" : "愿意考虑婚姻"}
              。先在「本月相逢」剧情中结识女性，再在同城商议。需好感≥65、信任≥45，双方成年且愿意；与相识者探访、请教或共事可逐步增进关系。
            </p>
            <label>
              商议对象{" "}
              <select
                value={partner}
                onChange={(e) => setPartner(e.target.value)}
              >
                <option value="">选择剧情中结识的女性</option>
                {candidates.map((p) => (
                  <option
                    value={p.id}
                    key={p.id}
                    className={p.historical ? "historical-name" : undefined}
                  >
                    {p.name} · {p.age} 岁 · 好感{Math.round(p.affection)} / 信任
                    {Math.round(p.trust)}
                  </option>
                ))}
              </select>
            </label>
            <div className="career-button-row">
              <button
                disabled={
                  !candidates.some(
                    (p) =>
                      p.id === partner && p.trust >= 45 && p.affection >= 65,
                  ) || l.marriagePreference === "unmarried"
                }
                onClick={() =>
                  update(
                    (w) => familyAction(w, "marry", partner),
                    "双方同意成婚",
                  )
                }
              >
                商议成婚 · 一时段 / 8两
              </button>
              <button
                onClick={() =>
                  update(
                    (w) =>
                      familyAction(
                        w,
                        l.marriagePreference === "unmarried"
                          ? "open-marriage"
                          : "unmarried",
                      ),
                    "婚姻意愿已记录",
                  )
                }
              >
                {l.marriagePreference === "unmarried"
                  ? "愿意考虑婚姻"
                  : "选择不婚"}
              </button>
            </div>
          </>
        ) : !storySpouse(s) ? (
          <p>
            旧卷宗保留家人和亲情记录。若伴侣为剧情女性，请前往{spouse.location}
            补看「本月相逢」。此前的养育安排将保留至剧情完成，其他角色无法商议养育。
          </p>
        ) : (
          <>
            <p>
              养育须伴侣同住、健康≥50、情谊≥60，并有亲属名额；不会强制生育。
            </p>
            <p>
              前往自宅后院的卧房，可与伴侣花前月下、陪伴游玩或商议和离。孩子住在童安居。
            </p>
          </>
        )}
      </article>
      <h4>家用记录</h4>
      {familyLedger.controls}
      <ul>
        {familyLedger.rows.map((row) => (
          <li key={row.month}>
            第{row.month}月 · {row.cost}两 · {row.description}
          </li>
        ))}
      </ul>
    </div>
  );
}
function People({ state: s, update }: LifeUIProps) {
  const l = getLife(s),
    p = s.people.find((p) => p.id === s.ui.selectedPersonId) ?? s.people[0],
    hire = l.hires.find((h) => h.personId === p.id),
    available =
      p.availableMonth <= s.month &&
      p.location === lifeLocation(s) &&
      (!p.historical || l.activeHistoricalIds.includes(p.id));
  const choices = (
    HISTORICAL_PEOPLE.find((h) => h.id === p.id)?.duties.map((d) => d.duty) ??
    (["administration", "supervision"] as Duty[])
  ).filter((d) => hire && canAssignDuty(s, hire.role, d));
  const [primary, setPrimary] = useState<Duty | "">(hire?.primary ?? ""),
    [secondary, setSecondary] = useState<Duty | "">(hire?.secondary ?? "");
  if (!p) return <p>人物名录暂为空。</p>;
  if (p.historical && !available && !p.met)
    return (
      <article>
        <h3>尚未相识的名臣候选</h3>
        <p>
          此人的五维、行止与任职尚不可知。随地点、实际职务和生涯推进，一局将有6至8名名臣活跃；遇见后可请教或共事。
        </p>
      </article>
    );
  return (
    <div className="career-person-detail">
      <PersonPortrait person={p} />
      <article>
        <small>{p.historical ? "跨时代架空同世 · 历史原型" : "大晟人物"}</small>
        <h3>
          <HistoricalName name={p.name} />
        </h3>
        {p.met ? (
          <>
            <p>
              {p.age}岁 · {p.personality} · {p.stance} · {p.location}
            </p>
            <p>{p.prototype}</p>
            <div className="career-abilities">
              {FOCUSES.map((f) => (
                <div key={f.id}>
                  <span>{f.name}</span>
                  <meter min={0} max={100} value={p.abilities[f.id]} />
                  <b>{p.abilities[f.id]}</b>
                </div>
              ))}
            </div>
            <p>{p.specialty}</p>
            <p>
              信任{Math.round(p.trust)} · 好感{Math.round(p.affection)}
            </p>
          </>
        ) : (
          <p>此人刚到本地，五维与心事待相识后了解。</p>
        )}
        <blockquote className="career-meeting-line">
          {p.stance === "法度"
            ? "“每项决定都应有原始凭证；若你愿意，我们可把疑问一同查清。”"
            : p.stance === "军务"
              ? "“先看兵籍、军令与补给，才能谈如何使各队协同。”"
              : "“愿听你说地方近况。与民生相连的每件小事，都值得留下实据。”"}
        </blockquote>
        <div className="career-button-row">
          {(["learn", "work", "visit", "debate"] as const).map((k) => (
            <button
              key={k}
              disabled={!available}
              onClick={() =>
                update(
                  (w) => interactLifePerson(w, p.id, k),
                  "会面与意见已记录",
                )
              }
            >
              {
                {
                  learn: "请教",
                  work: "共事",
                  visit: "探访",
                  debate: "商议分歧",
                }[k]
              }{" "}
              · 一时段
            </button>
          ))}
        </div>
        <h4>正式聘任与有限职责</h4>
        <p>
          {s.player.positionId && (
            <>
              幕僚 {l.hires.filter((h) => h.role === "adviser").length}/
              {hireCapacity(s)}　
            </>
          )}
          {s.expansion?.military.office?.role === "command" && (
            <>
              将领 {l.hires.filter((h) => h.role === "general").length}/
              {hireCapacity(s, "general")}　
            </>
          )}
          须对方同意（信任≥55、好感≥40）、现职任期已满、预留三个月聘金，并具备任书授权。
        </p>
        {!hire ? (
          <div className="career-button-row">
            {s.player.positionId && (
              <button
                disabled={!available || !hireCapacity(s)}
                onClick={() =>
                  update(
                    (w) => hirePerson(w, p.id, "adviser", 12),
                    "聘任达成，待分派职责",
                  )
                }
              >
                聘为幕僚 · 一时段 / 月酬{p.historical ? 6 : 3}两
              </button>
            )}
            {s.expansion?.military.office?.role === "command" && (
              <button
                disabled={!available}
                onClick={() =>
                  update(
                    (w) => hirePerson(w, p.id, "general", 12),
                    "军职聘任达成，待分派职责",
                  )
                }
              >
                推荐任将 · 一时段 / 月酬{p.historical ? 6 : 3}两
              </button>
            )}
          </div>
        ) : (
          <>
            <p>
              聘期：第{hire.since}至{hire.until}月，月酬{hire.wage}
              两。意见持续冲突可拒绝或离职。
            </p>
            <label>
              主职责{" "}
              <select
                value={primary}
                onChange={(e) => setPrimary(e.target.value as Duty | "")}
              >
                <option value="">未定</option>
                {choices.map((d) => (
                  <option key={d} value={d}>
                    {names[d]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              副职责{" "}
              <select
                value={secondary}
                onChange={(e) => setSecondary(e.target.value as Duty | "")}
              >
                <option value="">无</option>
                {choices.map((d) => (
                  <option key={d} value={d}>
                    {names[d]}
                  </option>
                ))}
              </select>
            </label>
            <div className="career-button-row">
              <button
                onClick={() =>
                  update(
                    (w) =>
                      assignDuty(w, p.id, primary || null, secondary || null),
                    "职责已登记，同类效果只取最高",
                  )
                }
              >
                确认职责
              </button>
              <button
                onClick={() =>
                  update((w) => dismissPerson(w, p.id), "聘任已解除")
                }
              >
                解除聘任
              </button>
            </div>
            <p>
              副职责使用半额特长，同类只取最高，百分比上限20%。可分派职责由现职和聘书决定。
            </p>
          </>
        )}
      </article>
    </div>
  );
}
function Events({ state: s, update }: LifeUIProps) {
  const l = getLife(s),
    [reading, listen] = useState(""),
    selected = l.events.find(
      (e) => e.id === s.ui.draft.taskId && eventInOffice(s, e.templateId),
    ),
    t = selected && eventTemplate(selected.templateId);
  const text = t?.description ?? "",
    village = t?.id.startsWith("street-");
  const speaker = selected
    ? visitorFace(s, selected)
    : { id: "guest", name: "来人" };
  const scene =
    t && !village && !officialStory(t.id)
      ? art.backgrounds.home
      : /雨|水|桥|堤|渡/.test(text)
        ? art.backgrounds.river
        : /军|营/.test(text)
          ? art.backgrounds.camp
          : /账|印|卷|书/.test(text)
            ? art.portraits.archives
            : village
              ? art.backgrounds.town
              : art.backgrounds.office;
  return (
    <div
      className="encounter-sheet"
      style={{ "--encounter": "url(" + scene + ")" } as React.CSSProperties}
    >
      <article>
        {selected && t ? (
          <>
            <div className="career-document-heading">
              <small>
                {t.category} · {selected.location} · 第{selected.month}月
              </small>
              <h3>{t.title}</h3>
              <span className="career-stamp">截止第{selected.deadline}月</span>
            </div>
            <section
              key={selected.id}
              className="event-scene"
              style={{ backgroundImage: "url(" + scene + ")" }}
            >
              <div className="face-card">
                <PersonPortrait person={speaker} />
                <b>
                  <HistoricalName name={speaker.name} />
                </b>
              </div>
              <article>
                <small>
                  {reading === selected.id
                    ? s.player.name + "　「还有何处不妥？且细细道来。」"
                    : t.title}
                </small>
                <p>
                  {selected.status === "open"
                    ? reading === selected.id
                      ? t.dialogue
                      : t.description
                    : selected.result}
                </p>
                {selected.status === "open" && reading !== selected.id && (
                  <button onClick={() => listen(selected.id)}>细问原委</button>
                )}
              </article>
            </section>
            {selected.status === "open" ? (
              reading !== selected.id ? null : (
                <div className="reply-options">
                  {t.choices.map((c) => {
                    const p = previewLifeChoice(s, selected.id, c.id),
                      g = l.minigames.find(
                        (g) => g.eventInstanceId === selected.id,
                      );
                    return (
                      <section className="event-choice" key={c.id}>
                        <h4>{c.label}</h4>
                        <p>{c.description}</p>
                        <p className="career-consequence">
                          {p.duty ? "公务 · 清晨同办" : "1 时段"}{" "}
                          {c.household > 0 && " · 家财 " + c.household + " 两"}
                          {c.publicCost > 0 &&
                            " · 公款 " + c.publicCost + " 两"}
                          {c.minRank ? ` · 至少${c.minRank + 1}级实权` : ""}
                          {"　"}
                          {p.reason || p.risk}
                        </p>
                        <div className="answer-actions">
                          {c.game && (
                            <button
                              onClick={() =>
                                update(
                                  (w) => startMiniGame(w, selected.id, c.game!),
                                  "小游戏断点已打开",
                                )
                              }
                            >
                              {g
                                ? `${games[g.kind]} · ${g.status === "completed" || g.status === "delegated" ? `完成${g.score}%` : "继续断点"}`
                                : `可选：${games[c.game]}`}
                              （附加收益≤20%）
                            </button>
                          )}
                          <button
                            disabled={!p.canAfford}
                            onClick={() => {
                              update((w) => {
                                const next = resolveLifeEvent(
                                  w,
                                  selected.id,
                                  c.id,
                                );
                                next.ui.draft.taskId = selected.id;
                                return next;
                              }, "");
                            }}
                          >
                            采用此案
                          </button>
                        </div>
                      </section>
                    );
                  })}
                </div>
              )
            ) : (
              <p className="career-result">此事已记入履历。</p>
            )}
            <p className="career-hint">
              可亲自体验，也可直接选择处置方式。关窗后可再点人像续谈，公务须在退堂前办妥。
            </p>
          </>
        ) : (
          <p>暂无待议生涯事件。人物会面、家庭与正常公务仍可进行。</p>
        )}
      </article>
    </div>
  );
}
function FestivalPuzzle({
  g,
  update,
}: {
  g: MiniGame;
  update: LifeUIProps["update"];
}) {
  const { tiles, lights, open, matched, count, total } = puzzleBoard(g),
    lantern = g.kind === "lantern";
  const [pictures, setPictures] = useState(true);
  const tilesArt = [
    art.backgrounds.court,
    art.backgrounds.home,
    art.backgrounds.river,
    art.backgrounds.town,
    art.backgrounds.camp,
    art.portraits.archives,
  ];
  return (
    <section className="festival">
      <div className={"festival-board " + g.kind}>
        {Array.from({ length: total }, (_, i) => {
          const visible = lantern
            ? lights[i]
            : open.includes(i) || matched.has(i);
          const label = lantern
            ? visible
              ? "明"
              : "暗"
            : visible
              ? tiles[i]
              : "封";
          return (
            <button
              key={i}
              aria-label={
                i + 1 + "号" + (lantern ? "灯" : "印") + " · " + label
              }
              disabled={
                count === total ||
                g.moves >= g.maxMoves ||
                matched.has(i) ||
                (open.length === 1 && open[0] === i)
              }
              aria-pressed={visible}
              onClick={() => update((w) => tapPuzzle(w, g.id, i), "")}
            >
              {lantern ? (
                "福"
              ) : visible ? (
                pictures ? (
                  <img
                    src={tilesArt["梅兰竹菊松鹤".indexOf(tiles[i])]}
                    alt={tiles[i]}
                  />
                ) : (
                  tiles[i]
                )
              ) : (
                "◇"
              )}
            </button>
          );
        })}
      </div>
      <div>
        <h3>
          {count === total
            ? lantern
              ? "满堂灯火"
              : "六印齐全"
            : lantern
              ? "点亮九盏花灯"
              : "找出六对同印"}
        </h3>
        <p>
          {lantern
            ? "轻点一盏，连同上下左右四邻一起明暗互换。再点同一盏可撤回，无须按顺序。"
            : "每次翻开两枚。相同的留下，不同的在下一次翻牌时盖回。记住每朵花的位置。"}
        </p>
        {!lantern && (
          <button
            aria-pressed={pictures}
            onClick={() => setPictures(!pictures)}
          >
            {pictures ? "切换字牌" : "切换画牌"}
          </button>
        )}
        <strong>
          {lantern
            ? "已点亮 " + count + " / 9"
            : "已配对 " + count / 2 + " / 6"}
        </strong>
        <p>
          {count === total
            ? "已解开，点击「提交结果」记入事件。"
            : lantern
              ? "全亮计满分，未解开不加分。"
              : "可按已配对的枚数提交。"}
        </p>
      </div>
    </section>
  );
}
function MiniGames(props: LifeUIProps) {
  const { state: s, update, patchUI } = props,
    l = getLife(s),
    g = l.minigames.find(
      (g) =>
        g.id === s.ui.draft.taskId &&
        l.events.some(
          (e) => e.id === g.eventInstanceId && eventInOffice(s, e.templateId),
        ),
    );
  if (!g) return <p>请在城中或署内点选来人。</p>;
  const done = ["completed", "delegated"].includes(g.status),
    disabled = g.status !== "playing",
    event = l.events.find((e) => e.id === g.eventInstanceId),
    available = event?.status === "open" && event.deadline >= s.month;
  return (
    <div>
      <div className="career-page-intro">
        <h3>
          {games[g.kind]} ·{" "}
          {done
            ? `完成度${g.score}%`
            : g.status === "paused"
              ? "已暂停"
              : "办理中"}
        </h3>
        <p>
          步数 {g.moves}/{g.maxMoves}
          ，无倒计时。完成只为关联事件提供最多20%附加收益。
        </p>
      </div>
      <div className="career-button-row">
        <button
          disabled={done || !available}
          onClick={() =>
            update(
              (w) => pauseMiniGame(w, g.id, g.status !== "paused"),
              "小游戏暂停状态已保存",
            )
          }
        >
          {g.status === "paused" ? "继续" : "暂停"}
        </button>
        <button
          disabled={done || !available}
          onClick={() =>
            update(
              (w) => resetMiniGame(w, g.id),
              "恢复同一种子棋盘，不重抽事件",
            )
          }
        >
          重置棋盘
        </button>
        <button
          onClick={() => {
            if (!done)
              update((w) => pauseMiniGame(w, g.id, true), "已暂停并保留断点");
            patchUI({
              panel: "events",
              draft: { ...s.ui.draft, taskId: g.eventInstanceId },
            });
          }}
        >
          退出并保留断点
        </button>
      </div>
      <fieldset
        disabled={disabled || !available}
        style={{ border: 0, padding: 0 }}
      >
        {(g.kind === "pairs" || g.kind === "lantern") && (
          <FestivalPuzzle g={g} update={update} />
        )}
        {g.kind === "ledger" && (
          <>
            <p>对照原簿与凭证，标出3至5处差错，再提交。误标会扣准确度。</p>
            <SortableTable className="career-table">
              <thead>
                <tr>
                  <th>差错标记</th>
                  <th>项目</th>
                  <th>原簿</th>
                  <th>凭证</th>
                </tr>
              </thead>
              <tbody>
                {g.ledger.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`标记${r.label}差错`}
                        checked={g.marked.includes(r.id)}
                        onChange={() =>
                          update(
                            (w) => toggleLedger(w, g.id, r.id),
                            "差错标记已保留",
                          )
                        }
                      />
                    </td>
                    <td>{r.label}</td>
                    <td>{r.recorded}</td>
                    <td>{r.voucher}</td>
                  </tr>
                ))}
              </tbody>
            </SortableTable>
          </>
        )}
        {g.kind === "water" && <Water {...props} game={g} />}{" "}
        {g.kind === "warehouse" && <Warehouse {...props} game={g} />}{" "}
        {g.kind === "documents" && (
          <>
            <p>
              先按截止日从早到晚；同日急迫度高者先办；仍相同则权限层级低者先流转。点击上移/下移调整，也可用键盘聚焦按钮。
            </p>
            <ol>
              {g.order.map((id, i) => {
                const d = g.documents.find((d) => d.id === id)!;
                return (
                  <li key={id} className="career-offer">
                    <b>{d.title}</b>
                    <p>
                      本月{d.date}日截止 · 急迫度{d.urgency} · 权限级
                      {d.authority}
                    </p>
                    <button
                      disabled={!i}
                      onClick={() => {
                        const order = [...g.order];
                        [order[i], order[i - 1]] = [order[i - 1], order[i]];
                        update(
                          (w) => setDocumentOrder(w, g.id, order),
                          "排序已保存",
                        );
                      }}
                    >
                      上移 {d.title}
                    </button>
                    <button
                      disabled={i === g.order.length - 1}
                      onClick={() => {
                        const order = [...g.order];
                        [order[i], order[i + 1]] = [order[i + 1], order[i]];
                        update(
                          (w) => setDocumentOrder(w, g.id, order),
                          "排序已保存",
                        );
                      }}
                    >
                      下移 {d.title}
                    </button>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </fieldset>
      <div className="career-button-row">
        <button
          className="career-primary"
          disabled={disabled || !available}
          onClick={() =>
            update(
              (w) => finishMiniGame(w, g.id),
              "小游戏结果已保存，请回到对话采用方案",
            )
          }
        >
          提交结果
        </button>
        <button
          onClick={() =>
            patchUI({
              panel: "events",
              draft: { ...s.ui.draft, taskId: g.eventInstanceId },
            })
          }
        >
          回到对话
        </button>
      </div>
      {!done && available && (
        <label>
          委托本地同僚 · 家财2两{" "}
          <select
            aria-label="委托小游戏同僚"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value)
                update(
                  (w) => delegateMiniGame(w, g.id, e.target.value),
                  "同僚已完成小游戏复核，结果已保留",
                );
            }}
          >
            <option value="">选择相识同僚</option>
            {s.people
              .filter(
                (p) =>
                  p.met &&
                  p.availableMonth <= s.month &&
                  p.location === lifeLocation(s),
              )
              .map((p) => (
                <option
                  key={p.id}
                  value={p.id}
                  className={p.historical ? "historical-name" : undefined}
                >
                  {p.name} · 政务{p.abilities.administration}
                </option>
              ))}
          </select>
        </label>
      )}
      {!available && (
        <p className="career-notice">
          关联事件已截止或处置，棋盘作为记录保留，不能重复领奖。
        </p>
      )}
    </div>
  );
}
function Water({
  state: s,
  update,
  game: g,
}: LifeUIProps & { game: MiniGame }) {
  const flow = new Set(waterFlow(g)),
    symbols: Record<string, string> = {
      "0,2": "│",
      "1,3": "─",
      "0,1": "└",
      "1,2": "┌",
      "2,3": "┐",
      "0,3": "┘",
      "0,1,3": "┴",
      "0,1,2": "├",
      "1,2,3": "┬",
      "0,2,3": "┤",
    };
  return (
    <>
      <p>
        入口在左上格西侧，出口在右下格东侧。点击管道顺时针转90°，Tab选择后用Enter或空格旋转；蓝色表示已通水，48步内连通即可提交。
      </p>
      <div
        role="group"
        aria-label="4行5列水路棋盘"
        className="career-mini-board"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(5,minmax(42px,1fr))",
          maxWidth: 330,
          gap: 5,
        }}
      >
        {g.pipes.map((p, i) => (
          <button
            key={i}
            aria-label={`水路第${Math.floor(i / 5) + 1}行第${(i % 5) + 1}列，接向${pipePorts(
              p,
            )
              .map((n) => ["北", "东", "南", "西"][n])
              .join("、")}${flow.has(i) ? "，已通水" : ""}`}
            onClick={() =>
              update((w) => rotatePipe(w, g.id, i), "水路旋转已保留")
            }
            style={{
              fontSize: 36,
              height: 58,
              color: flow.has(i) ? "#92e8fb" : "#ebce93",
              background: flow.has(i) ? "#145674" : "#183638",
            }}
          >
            {symbols[[...pipePorts(p)].sort().join(",")]}
          </button>
        ))}
      </div>
      <p>入口 → 第1行第1列；第4行第5列 → 出口。已通水{flow.size}格。</p>
    </>
  );
}
function Warehouse({ update, game: g }: LifeUIProps & { game: MiniGame }) {
  const [selected, setSelected] = useState(g.selectedCargo),
    [rotation, setRotation] = useState(0),
    [x, setX] = useState(0),
    [y, setY] = useState(0);
  const piece = g.cargo.find((c) => c.id === selected) ?? g.cargo[0],
    positions = new Map<string, string>();
  for (const c of g.cargo)
    if (c.x !== null && c.y !== null)
      for (const [dx, dy] of cargoCells(c))
        positions.set(`${c.x + dx},${c.y + dy}`, c.id);
  const place = (px: number, py: number, id = piece.id) =>
    update((w) => placeCargo(w, g.id, id, px, py, rotation), "货物仓位已保存");
  return (
    <>
      <p>
        把5块四格货物拼入5×4仓位；不得重叠或越界。可拖货物到目标格，或选择货物后点击左上角定位格。键盘用下方坐标与放置按钮。
      </p>
      <div className="career-button-row">
        {g.cargo.map((c) => (
          <button
            draggable
            key={c.id}
            aria-pressed={piece.id === c.id}
            onDragStart={(e) => {
              setSelected(c.id);
              e.dataTransfer.setData("text/plain", c.id);
            }}
            onClick={() => {
              setSelected(c.id);
              setRotation(c.rotation);
            }}
          >
            <b>{c.label}</b>
            <pre style={{ fontSize: 16, margin: 3 }}>
              {Array.from({ length: 3 }, (_, y) =>
                Array.from({ length: 3 }, (_, x) =>
                  cargoCells(c, rotation).some((p) => p[0] === x && p[1] === y)
                    ? "■"
                    : "·",
                ).join(" "),
              ).join("\n")}
            </pre>
            {c.x !== null ? "已入仓" : "待入仓"}
          </button>
        ))}
      </div>
      <div
        role="group"
        aria-label="5列4行仓储棋盘"
        className="career-mini-board"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(5,minmax(42px,1fr))",
          gap: 4,
          maxWidth: 330,
          margin: "12px 0",
        }}
      >
        {Array.from({ length: 20 }, (_, i) => {
          const px = i % 5,
            py = Math.floor(i / 5),
            id = positions.get(`${px},${py}`),
            index = g.cargo.findIndex((c) => c.id === id);
          return (
            <button
              key={i}
              aria-label={`仓位${px + 1}列${py + 1}行，${id ? g.cargo[index].label : "空"}`}
              onClick={() => place(px, py)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                place(px, py, e.dataTransfer.getData("text/plain"));
              }}
              style={{
                height: 52,
                background: id
                  ? ["#854b1d", "#38614b", "#763825", "#2e4d65", "#5b3960"][
                      index
                    ]
                  : "#193a38",
                color: "#ffecbc",
              }}
            >
              {id ? g.cargo[index].label : "·"}
            </button>
          );
        })}
      </div>
      <label>
        旋转{" "}
        <select
          aria-label="货物旋转"
          value={rotation}
          onChange={(e) => setRotation(Number(e.target.value))}
        >
          {[0, 1, 2, 3].map((r) => (
            <option key={r} value={r}>
              {r * 90}°
            </option>
          ))}
        </select>
      </label>{" "}
      <label>
        列{" "}
        <input
          aria-label="货物放置列"
          type="number"
          min={1}
          max={5}
          value={x + 1}
          onChange={(e) => setX(Number(e.target.value) - 1)}
          style={{ width: 60 }}
        />
      </label>{" "}
      <label>
        行{" "}
        <input
          aria-label="货物放置行"
          type="number"
          min={1}
          max={4}
          value={y + 1}
          onChange={(e) => setY(Number(e.target.value) - 1)}
          style={{ width: 60 }}
        />
      </label>
      <div className="career-button-row">
        <button onClick={() => place(x, y)}>放置{piece.label}</button>
        <button
          onClick={() =>
            update((w) => removeCargo(w, g.id, piece.id), "货物已移回待入仓区")
          }
        >
          取回{piece.label}
        </button>
      </div>
    </>
  );
}
function Ending({ state: s, update, patchUI }: LifeUIProps) {
  const l = getLife(s),
    options = endingOptions(s),
    [dynasty, setDynasty] = useState("承明"),
    [era, setEra] = useState("元和");
  if (l.ending) {
    const e = l.ending;
    const painting = {
      retired: art.backgrounds.home,
      natural: art.backgrounds.town,
      fallen: art.portraits.archives,
      loyalist: art.portraits.watchfire,
      "new-dynasty": art.backgrounds.court,
    }[e.kind];
    return (
      <article
        className="last-page"
        style={{
          backgroundImage:
            "linear-gradient(90deg,#0c1c1efa,#112829c4 35%,#11282900 83%),url(" +
            painting +
            ")",
        }}
      >
        <section>
          <div className="proclaim">
            {e.dynasty}　·　{e.era}　/　第 {e.month} 月
          </div>
          <h2>{e.title}</h2>
          <p>{e.paragraphs[0]}</p>
          <div className="epilogue-stats">
            <span>
              <b>{s.player.completedTasks}</b>公务
            </span>
            <span>
              <b>{s.player.merit}</b>政绩
            </span>
            <span>
              <b>{s.player.militaryMerit}</b>军功
            </span>
          </div>
          <details>
            <summary>展开履历、家书与地方志</summary>
            {e.paragraphs.slice(1).map((v, i) => (
              <p key={i}>{v}</p>
            ))}
          </details>
          <button
            className="edict-go"
            onClick={() => patchUI({ panel: "save" })}
          >
            珍藏此卷
          </button>
        </section>
      </article>
    );
  }
  const turn = options.includes("new-dynasty");
  return (
    <article className="fate">
      <header
        style={{
          backgroundImage:
            "linear-gradient(90deg,#17251ff5,#19251e8a 70%,transparent),url(" +
            (turn ? art.backgrounds.court : art.backgrounds.home) +
            ")",
        }}
      >
        <div className="proclaim">
          {s.player.name}　·　
          {POSITIONS.find((p) => p.id === s.player.positionId)?.name ??
            s.expansion?.military.office?.title ??
            "在野"}
        </div>
        <h2>{turn ? "天下将变" : "一代人的生涯去向"}</h2>
        <span>
          政治支持 {Math.round(l.politicalSupport)}　·　王朝稳定{" "}
          {Math.round(l.dynastyStability)}　·　重要职务 {l.importantMonths} 个月
        </span>
      </header>
      <details>
        <summary>查看王朝转折条件</summary>
        正二品及以上实任重要职务，重要履历满十二月，政绩或军功至少六十，朝廷信任至少六十，政治支持至少六十五，处分少于三次，王朝稳定不高于四十五时可以开国或尽忠。健康、年龄和处分记录会影响月结时的自然终老与失势。
      </details>
      <div className="fate-routes">
        {turn && (
          <section className="career-offer">
            <h4>朝堂风雨</h4>
            <p>印玺已在案前。开国须定国号与年号，也可以旧臣之身守到最后。</p>
            <label>
              国号{" "}
              <input
                maxLength={8}
                value={dynasty}
                onChange={(e) => setDynasty(e.target.value)}
              />
            </label>
            <label>
              年号{" "}
              <input
                maxLength={8}
                value={era}
                onChange={(e) => setEra(e.target.value)}
              />
            </label>
            <div className="career-button-row">
              <button
                onClick={() =>
                  update(
                    (w) => chooseEnding(w, "new-dynasty", dynasty, era),
                    "新朝终章已写入生涯卷",
                  )
                }
              >
                开创新朝 · 进入终章
              </button>
              <button
                onClick={() =>
                  update(
                    (w) => chooseEnding(w, "loyalist"),
                    "尽忠终章已写入生涯卷",
                  )
                }
              >
                忠于旧朝 · 进入终章
              </button>
              <button
                onClick={() =>
                  update(continueCareer, "继续履职，稳定方案已登记")
                }
              >
                继续履职
              </button>
            </div>
          </section>
        )}
        <section className="career-offer">
          <h4>归田与回顾</h4>
          <p>
            退隐将交还印信并结束本代生涯。终章汇总实际官职履历、亲属、地方治理与军功，不开启子女继承。
          </p>
          <button
            onClick={() =>
              update((w) => chooseEnding(w, "retired"), "退隐终章已写入生涯卷")
            }
          >
            退隐归田 · 进入终章
          </button>
        </section>
      </div>
    </article>
  );
}
