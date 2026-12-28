import type { CareerState, CareerTask } from "./types";

type Benefit = "education" | "livelihood" | "waterworks" | "security";
type Decision = readonly [string, Benefit, string];
type Petition = readonly [
  string,
  "office" | "home" | "river" | "town",
  string,
  string,
  Decision,
  Decision,
];
export const benefits = {
  education: "教育",
  livelihood: "民生",
  waterworks: "河工",
  security: "治安",
};
// 保留正月、七月的核验，其余月份轮换听诉。卷宗存剧目编号，跨年、读档不重抽。
const stories: Petition[] = [
  [
    "春汛借舟",
    "river",
    "渡口船娘",
    "水漫到了石阶。只剩一条平底船，西岸有一群学童，北滩还有人等着把沙袋运到决口。",
    [
      "先接学童",
      "education",
      "上岸的学童把湿了半边的课本铺在廊下，先生照常开讲。",
    ],
    [
      "先运沙袋",
      "waterworks",
      "北滩堵住了决口，船娘把一截旧缆绳送到衙门作纪念。",
    ],
  ],
  [
    "梨园夜市",
    "town",
    "戏班班主",
    "我们愿白唱三晚。东街能让摊贩多挣几个钱，西巷空场却更容易疏散。",
    ["东街开市", "livelihood", "三夜灯火散去，连修伞摊也多接了几张订单。"],
    ["西巷搭台", "security", "散戏遇雨，宽巷让老幼都顺利回了家。"],
  ],
  [
    "空祠新用",
    "home",
    "里中长者",
    "旧祠堂修好了，磨坊失火的几家想借住，乡塾也一直在找新屋。",
    ["暂作民居", "livelihood", "几家人重开了磨坊，门前摆出一瓮免费的麦茶。"],
    ["办间义塾", "education", "学童亲手糊了窗纸，祠堂里又响起读书声。"],
  ],
  [
    "龙舟分水",
    "river",
    "船匠",
    "新造的龙舟试水，还差一段河道。走内河能顺手清淤，走外河能替巡船探路。",
    ["内河试桨", "waterworks", "困住水车的泥沙被清了出来，河畔恢复了舂米声。"],
    ["外河探路", "security", "船匠在暗礁边钉下木桩，巡船终于能趁夜出航。"],
  ],
  [
    "夏夜灯油",
    "office",
    "掌灯人",
    "天热，灯油只够点亮一处。夜读的学子在廊下等，巡更的伙计也来借灯。",
    ["书院留灯", "education", "书院把新抄的蒙学课本分给了附近人家。"],
    ["巡夜提灯", "security", "巡更人发现了一处松动的桥板，赶在天亮前换好。"],
  ],
  [
    "秋收晒场",
    "town",
    "粮行掌柜",
    "明天有雨。晒场还能挤下一队车，让灾户抢收，还是给疏渠的工匠晒干麻索？",
    ["收拢稻谷", "livelihood", "雨下了一整夜，清晨却闻得到新米香。"],
    ["晾好麻索", "waterworks", "新麻索绞起闸门，积水终于退了。"],
  ],
  [
    "旧驿的马",
    "office",
    "驿卒",
    "驿站退下来两匹老马，认得山路。给乡医拉车，还是驮书去山里？",
    ["送医上山", "livelihood", "乡医带回半篓山药，托人送给驿站的老伙计。"],
    ["驮书巡村", "education", "山里收到第一批书，孩子们给马编了草铃。"],
  ],
  [
    "芦花深处",
    "river",
    "采苇人",
    "我们愿领路走一趟芦荡。水工想找旧渠，巡丁要寻回失踪的船。",
    ["探明旧渠", "waterworks", "芦根下果然藏着引水的石槽，旱地有了盼头。"],
    ["寻回客船", "security", "迷航的客商上了岸，送来一张手绘的水路图。"],
  ],
  [
    "炉火初燃",
    "home",
    "窑主",
    "入冬前还能烧一窑。河埠缺防滑砖，避寒棚等着领火盆。",
    ["烧制河砖", "waterworks", "新铺的河埠结了薄霜，脚下依然稳当。"],
    ["先做火盆", "livelihood", "棚里飘出烤栗子的香味，老人捂热了手。"],
  ],
  [
    "岁末拓印",
    "office",
    "刻工",
    "年底能赶印一次。要印防骗告示，还是印孩子们画的认字图？",
    ["张贴告示", "security", "当铺认出了假票，追回几户人的年钱。"],
    ["分送字图", "education", "小巷里的春联第一次全由孩子们自己写成。"],
  ],
];
export function petitionFor(t?: CareerTask) {
  return t?.templateId.startsWith("petition-")
    ? stories.find((_, i) => t.templateId === "petition-" + i)
    : undefined;
}
export function preparePetition(s: CareerState, t: CareerTask) {
  const m = (s.month - 1) % 12;
  if (!s.expansion || m % 6 === 0) return;
  const index =
    (m - 1 - Math.floor(m / 6) + Math.floor((s.month - 1) / 12) * 3) %
    stories.length;
  const story = stories[index];
  t.templateId = "petition-" + index;
  t.title = story[0];
  t.description = story[3];
}
export function petitionChoice(t: CareerTask, index: number) {
  const story = petitionFor(t);
  if (!story || (index !== 0 && index !== 1)) throw Error("请选择一项处置");
  return story[index === 0 ? 4 : 5];
}
export function recommend(s: CareerState, t: CareerTask) {
  return s.county[petitionChoice(t, 0)[1]] <= s.county[petitionChoice(t, 1)[1]]
    ? 0
    : 1;
}
export function petitionEchoes(s: CareerState) {
  return s.tasks
    .filter(
      (t) =>
        t.resolvedMonth === s.month - 1 &&
        t.status === "completed" &&
        petitionFor(t),
    )
    .map((t) => t.title + " · " + petitionChoice(t, t.answer!)[2]);
}
