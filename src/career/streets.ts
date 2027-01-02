import type { CareerState } from "./types";
import {
  getLife,
  interactLifePerson,
  lifeLocation,
  familyAction,
  playEncounter,
} from "./life";
import {
  lands,
  plan,
  finishPhase,
  here,
  seasonDate,
  worldMonth,
} from "./journey";
import { missions } from "./frontier";
import { visibleVisitor } from "./encounters";
import { stamina } from "./vitality";

export function localGuests(s: CareerState) {
  const town = lifeLocation(s),
    l = getLife(s);
  return s.people.filter(
    (p) =>
      visibleVisitor(s, p, town) &&
      !l.family.some((r) => r.adultPersonId === p.id),
  );
}
export function guestSite(
  s: CareerState,
  id: string,
): "街市" | "郊外" | "客栈" {
  const index = Number(id.split("-").at(-1));
  const parity = Number.isFinite(index)
    ? index
    : [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  // 每城六对居民，轮休相邻两对后，余下四对仍能覆盖三处。
  // 只按编号和月份分配，结识或招募不会改变其他人的去处。
  if (id.startsWith("resident-"))
    return (["街市", "郊外", "客栈"] as const)[
      (Math.floor(parity / 2) + worldMonth(s)) % 3
    ];
  return (parity + worldMonth(s) + (s.prologue ? 1 : 0)) % 2 ? "郊外" : "街市";
}

// Track each monthly activity in the same journal as the later career.
const tales = [
  [
    "漏雨的书摊",
    "雨从檐角浇下来。摊主两手捧着孤本，腾不出手去扶倒下的棚子。",
    "帮忙抢救书页",
    "替邻摊搭棚",
    "晒干的书里夹着一页前人批注。",
    "邻摊凑了工钱，约你改日再来。",
  ],
  [
    "迟归的渡船",
    "天快黑了，还有人等着过河。船上只够再坐两人。",
    "抄下候船名册",
    "撑篙再渡一趟",
    "次日渡口照着名册发了竹筹。",
    "老人上岸时，悄悄把船钱塞给了你。",
  ],
  [
    "石阶上的灯",
    "桥堍接连有人踩空，铺户愿意出钱买灯。",
    "画一张布灯图",
    "爬梯悬灯",
    "三盏灯便照亮了街口。",
    "点灯人把今日工钱分了一半给你。",
  ],
  [
    "无主的家信",
    "茶摊捡到一封信，水渍模糊了落款，只剩半枚铺印。",
    "循印问路",
    "替驿卒跑一趟",
    "半枚葫芦印，原来是药铺掌柜的家书。",
    "驿卒给了盘缠，信也顺利送到。",
  ],
  [
    "巷口量米",
    "米铺门外排起长队。仓门一开，伙计才发现两只斗不一样大。",
    "借官斗校准",
    "帮着分袋",
    "一升一合都有准，街坊这才散去。",
    "搬空两车粮，掌柜按袋结清短工钱。",
  ],
  [
    "旧桥新痕",
    "桥栏裂了一道缝，石匠绕着桥墩走了三回。",
    "下到桥底找根由",
    "替匠人运石",
    "藏在水下的冲沟终于找到了。",
    "桥栏修好了，石匠也付了工钱。",
  ],
  [
    "灯市散场",
    "几个孩子记不得回去的路，远处又响起锣声。",
    "按口音问街坊",
    "送他们回村",
    "认出了邻巷的卖花婆婆，众人松了口气。",
    "家长坚持补了你一笔路费。",
  ],
  [
    "新刻的碑",
    "碑文最后一行写着两个不同的年份，刻工迟迟不敢落刀。",
    "翻查旧拓片",
    "替他送样",
    "原来一个是开工年，一个是落成年。",
    "主家收下碑样，给了你一份谢钱。",
  ],
  [
    "清晨涨水",
    "河面不断上涨，卖菜的船还低低拴在渡头。",
    "研读水尺",
    "帮船户解缆",
    "比过旧刻痕，才知哪一处码头最安全。",
    "把船挪到高埠，船户分了你今日的利钱。",
  ],
  [
    "茶楼新曲",
    "说书人丢了后半部唱本，台下正催着开场。",
    "试续一段",
    "帮他招呼客人",
    "台下有人听出了典故，散场后与你谈了半晌。",
    "忙过晚场，掌柜把赏钱交到你手上。",
  ],
  [
    "纸鸢落瓦",
    "一只纸鸢缠上檐兽，线下还系着个写满字的小布囊。",
    "辨认布囊上的字",
    "请梯取下",
    "是街尾染坊的花纹样本，掌柜赶来道谢。",
    "染坊将赏钱送到了茶棚。",
  ],
  [
    "风雪关邮",
    "官道积雪，驿站里堆起了往关外送的冬衣。",
    "按关隘重排路线",
    "赶车送衣",
    "少走两趟回头路，驿卒终于能歇口气了。",
    "衣裳赶在大雪封山前送到了。",
  ],
] as const;
export function street(s: CareerState) {
  const p = s.prologue!;
  const civil = p.path === "civil";
  const step = civil ? p.marks.length : p.stage;
  const day = civil ? p.calendar.day : p.camp.day;
  const home = lands[civil ? p.calendar.home : p.camp.home];
  const city = here(s);
  const place = city.name;
  const date = seasonDate(s);
  const trip = civil && step < 11 ? plan(s) : null;
  const locked = civil
    ? !trip || trip.locked
    : !!p.battle || p.stage === missions.length;
  const reason = locked
    ? "本场尚未结束"
    : day >= (civil ? 71999 : 99979)
      ? "游历时日已满"
      : "";
  const key = "streets-" + worldMonth(s);
  const eventIndex =
    (((s.seed >>> 0) % tales.length) + 5 * (worldMonth(s) - 1) + city.region) %
    tales.length;
  const done = (name: string) =>
    s.history.some((h) => h.id === key + "-" + name);
  const guests = localGuests(s);
  return {
    date,
    place,
    day,
    step,
    home,
    reason,
    trip,
    locked,
    key,
    done,
    guests,
    tale: tales[eventIndex],
  };
}
export type Outing =
  | { kind: "visit" | "care" | "marry" | "greet" | "learn"; id: string }
  | { kind: "encounter"; id: string; choice: 0 | 1 }
  | { kind: "tale"; choice: 0 | 1 }
  | { kind: "work" | "tea" };
export function takeDay(state: CareerState, action: Outing) {
  if (!state.prologue) throw Error("已入仕，请按本月行动安排");
  const { reason, day, key, done, tale, date, place, guests } = street(state);
  if (reason) throw Error(reason);
  const id = action.kind;
  let s = structuredClone(state);
  const bonus = (k: keyof typeof s.player.abilities, n: number) =>
    (s.player.abilities[k] = Math.min(100, s.player.abilities[k] + n));
  const log = (text: string) =>
    s.history.push({
      id: key + "-" + id,
      month: s.month,
      kind: "interaction",
      text: date + " · " + place + "　" + text,
    });
  if ((id === "tale" || id === "work" || id === "tea") && done(id))
    throw Error("此事已毕，下月再来");
  switch (action.kind) {
    case "visit":
    case "care":
    case "marry":
      s = familyAction(s, action.kind, action.id);
      break;
    case "encounter":
      s = playEncounter(s, action.id, action.choice);
      break;
    case "greet":
    case "learn":
      if (!guests.some((g) => g.id === action.id)) throw Error("此人不在城中");
      if (action.kind === "learn" && done("learn-" + action.id))
        throw Error("本月已向此人请教过");
      s = interactLifePerson(
        s,
        action.id,
        action.kind === "learn" ? "learn" : "visit",
      );
      if (action.kind === "learn")
        s.history.at(-1)!.id = key + "-learn-" + action.id;
      break;
    case "tale": {
      const k = s.prologue!.path === "civil" ? "insight" : "leadership";
      if (action.choice === 1) s.treasury.household += 5;
      else bonus(k, 2);
      log(
        "【" +
          tale[0] +
          "】" +
          tale[4 + action.choice] +
          (action.choice
            ? " 家财 +5 两。"
            : k === "insight"
              ? " 洞察 +2。"
              : " 统率 +2。"),
      );
      break;
    }
    case "work":
      s.treasury.household += 4;
      bonus("social", 1);
      log("替街坊代写家书，得润笔 4 两，交际 +1。");
      break;
    case "tea":
      if (s.treasury.household < 2) throw Error("茶钱不足");
      s.treasury.household -= 2;
      bonus("learning", 1);
      s.player.stress = Math.max(0, s.player.stress - 4);
      log(
        "花 2 两在茶楼听了一折旧事，学识 +1，体力恢复至 " + stamina(s) + "。",
      );
      break;
  }
  s.prologue!.feedback = s.history.at(-1)!.text;
  finishPhase(s, s.ap < state.ap);
  return s;
}
