import { z } from "zod";
import { missions, rankOf } from "./frontier";
import { area, lands, finishPhase } from "./journey";
import type { CareerState } from "./types";

export const enlistment = z.strictObject({
  home: area,
  post: area,
  day: z.int().positive().max(100000),
  bond: z.int().min(0).max(12),
  kit: z.tuple([z.boolean(), z.boolean(), z.boolean()]),
  tales: z.array(z.int().min(0).max(1)).max(12),
});
export type CampLife = z.infer<typeof enlistment>;
export function enlist(home = 3, post = 3): CampLife {
  return { home, post, day: 1, bond: 0, kit: [false, false, false], tales: [] };
}
export const regiments = [
  ["铁衣", "甲胄合身，体力 +12"],
  ["长弓", "水路轻装，箭矢 +3"],
  ["游骑", "善走山路，移速 +8%"],
] as const;
export function unit(post: number) {
  return [0, 1, 1, 2, 0, 2, 2, 1, 1, 1, 1, 1, 0, 2, 0][post];
}
export function roster(stage: number) {
  return [
    stage >= 6 && stage <= 8 ? "秦川" : "陆青",
    "石小满",
    "柳成",
    "韩七",
  ].slice(0, rankOf(stage) + 1);
}
export const orders = [
  "昨夜两处狼烟齐灭，关里还当四野无事。抢在敌骑入谷前重燃烽火。",
  "驿卒携来的腰牌能查出谁放了敌骑。渡口大雾，救人比追敌要紧。",
  "钟楼上有人用倒旗引敌。接管钟楼，等巡检带证人来。",
  "北堡只剩三日口粮，守军在等你的车。粮到，堡才守得住。",
  "车辙泄了行踪，芦花下面藏着弓手。循河拔哨，别让车夫再挨箭。",
  "伏兵都在松烟寨领粮。趁夜毁囤，带回能认人的密账。",
  "陆青认得账上的花押。秦川替他随队出发。雪会盖住路标，天黑前把人带回来。",
  "有人要在午点前烧账灭口。直取仓门，拿下带红缨的两个。",
  "证人和密账等船过河。撑到鸡鸣，渡船不能丢。",
  "关道封死，军报得靠烽火往回传。翻过寒鸦岭，三处都得亮。",
  "有人冒用军印调走了守卒。今夜夺印，明早关门才有人守。",
  "敌将趁换防直逼关门。截断他的前锋，把决战留在城外。",
];
export function dispatch(c: CampLife, stage: number) {
  const commander = ["哨长韩朔", "百户秦烈", "千户沈谦", "参将卢远"][
    rankOf(stage)
  ];
  return (
    lands[c.post][4] +
    "征调营 · 奉" +
    commander +
    "令，赴" +
    missions[stage].place.split(" · ")[0]
  );
}
// Each choice rewards either the whole patrol or an immediate improvement to the next sortie.
export const stories = [
  [
    "破靴",
    "同伍把最后一块牛皮让给你。营门外，新卒还裹着草鞋。",
    "缝两双鞋底",
    "给自己补甲",
    "巡夜时，他把干燥的袜子放在你的铺头。",
  ],
  [
    "河灯",
    "老艄公想替失踪的孙儿放盏灯，夜哨却不许见光。",
    "用斗笠遮灯陪他走",
    "买下灯油保养甲带",
    "灯影下，他画出了浅滩的走法。",
  ],
  [
    "钟声",
    "掌钟的小卒一到夜里就发抖。",
    "顶他半夜的班",
    "借皮鼓练招架",
    "半夜换岗，他头一回喊准了口令。",
  ],
  [
    "春饼",
    "炉边还剩一团面，车夫错过了饭时。",
    "留两个热饼",
    "烙成行军干粮",
    "次日车辕上挂着一壶热茶。",
  ],
  [
    "寄雁",
    "同伍托你替他写报平安的家书。",
    "逐字念给他听",
    "换他教你扎护腕",
    "读到平安两字，他一直搓眼角。",
  ],
  [
    "断弦",
    "有个弓手练到断弦，怕被逐出营。",
    "分他一根备用弦",
    "拿去缠紧护心镜",
    "天亮时他已站在靶场。",
  ],
  [
    "寒衣",
    "夜雪进了伤兵帐，棉衣不够。",
    "拆自己的被面",
    "取棉絮塞进甲里",
    "几个人把床挪到一起，围住了风口。",
  ],
  [
    "半斗米",
    "洒在仓前的米混了沙，没人肯领。",
    "陪伙夫筛到天黑",
    "煮成一碗厚粥",
    "第二天早饭，谁的碗里都没沙。",
  ],
  [
    "归舟",
    "一个船工在等失散的弟弟。",
    "轮班去渡口找人",
    "跟船工练闭气",
    "岸边多了一根替夜哨系船的长索。",
  ],
  [
    "积雪",
    "积雪压垮了驿棚的一角。",
    "合力抬起大梁",
    "捡毡布垫甲",
    "驿卒留了匹好马，专等急报。",
  ],
  [
    "旧旗",
    "营旗上有一道旧刀口，明晨就要出征。",
    "绣上全伍的姓氏",
    "裁旧旗做披肩",
    "风一吹，大家都认得那面旗。",
  ],
  [
    "灯火",
    "关里百姓送来一笼灯烛。",
    "替远行的袍泽点灯",
    "借烛火烘暖甲衣",
    "登上关楼，营地像一条小银河。",
  ],
] as const;
export const chores = [
  ["校场试弓", "下战箭矢 +4"],
  ["伙房帮厨", "下战体力 +18"],
  ["结阵操练", "同袍下战体力 +16"],
] as const;
export function campDay(state: CareerState, index: number) {
  const s = structuredClone(state),
    p = s.prologue;
  if (
    p?.path !== "martial" ||
    p.battle ||
    p.stage >= missions.length ||
    !Number.isInteger(index) ||
    index < 0 ||
    index > 5
  )
    throw Error("此刻不能离队");
  const c = p.camp;
  if (index === 5) {
    p.feedback = [
      "马厩换了新草料。马夫说马认脚步，如今已不怕你了。",
      "替伙夫挑水，路过校场时，听到新兵在学你昨日的口令。",
      "抄了一回舆图，才知道家乡在这张纸上只占一粒墨。",
      "替同袍守夜到天明，炊烟渐起。",
    ][c.day % 4];
  } else if (index < 3) {
    if (c.kit[index]) throw Error("已为下战备妥");
    c.kit[index] = true;
    p.feedback =
      chores[index].join(" · ") +
      "。" +
      [
        "羽箭入囊，弓弦也换了新。",
        "豆汤出锅，灶边的歌声传出老远。",
        "听鼓换位，误踩袍角的事总算少了。",
      ][index];
  } else {
    const story = stories[c.tales.length];
    if (c.tales.length > p.stage || !story) throw Error("军中旧事已结");
    const choice = index - 3;
    if (choice && c.kit[1]) throw Error("体力补给已备");
    c.tales.push(choice);
    if (choice) c.kit[1] = true;
    else c.bond++;
    p.feedback =
      story[2 + choice] +
      " · " +
      (choice ? "下一场体力 +18。" : story[4] + " 同袍情谊 +1。");
  }
  if (c.day >= 99980) throw Error("军旅时日已满");
  finishPhase(s);
  return s;
}
