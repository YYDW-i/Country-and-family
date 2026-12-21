/** Chapter boundaries are the number of completed operations. */
export const ranks = ["兵卒", "伍长", "什长", "亲兵", "队官"];
export const chapters = ["风起雁门", "一车春粮", "朔水疑云", "万家灯火"];
export const rankOf = (stage: number) => Math.min(4, Math.floor(stage / 3));
export const meritAt = (stage: number) => [0, 2, 5, 7, 9][rankOf(stage)];
export const drills = [
  { name: "破锋", line: "刀法", desc: "每重攻击范围 +7，满重刀伤 +1。" },
  { name: "磐石", line: "甲胄", desc: "每重体力 +18，延长格挡。" },
  { name: "穿杨", line: "弓术", desc: "每重多带两箭，缩短张弓间隔。" },
  { name: "踏雪", line: "身法", desc: "每重加快脚步，闪避冷却缩短。" },
];
export type Point = { x: number; y: number };
export const WIDTH = 2080,
  HEIGHT = 1160;
export type Block = Point & {
  w: number;
  h: number;
  kind: "rock" | "water" | "wall" | "tent";
};
type Ground = "steppe" | "ford" | "camp" | "snow";
const wall = (
  x: number,
  y: number,
  w: number,
  h: number,
  kind: Block["kind"] = "rock",
): Block => ({ x, y, w, h, kind });
export const terrain: Record<Ground, Block[]> = {
  steppe: [
    wall(340, 325, 185, 98),
    wall(590, 751, 160, 100),
    wall(848, 142, 127, 239),
    wall(944, 633, 210, 105),
    wall(1285, 389, 140, 177),
    wall(1430, 892, 247, 100),
    wall(1660, 160, 121, 137),
  ],
  ford: [
    wall(658, 0, 115, 218, "water"),
    wall(658, 390, 115, 381, "water"),
    wall(658, 943, 115, 217, "water"),
    wall(1250, 0, 115, 451, "water"),
    wall(1250, 640, 115, 520, "water"),
    wall(365, 451, 130, 120),
    wall(929, 699, 145, 80),
    wall(1592, 325, 185, 110),
    wall(1620, 800, 124, 111),
  ],
  camp: [
    wall(462, 220, 69, 520, "wall"),
    wall(782, 75, 141, 137, "tent"),
    wall(705, 709, 185, 119, "tent"),
    wall(985, 422, 183, 121, "tent"),
    wall(1360, 0, 63, 247, "wall"),
    wall(1360, 463, 63, 437, "wall"),
    wall(1610, 210, 148, 119, "tent"),
    wall(1710, 782, 148, 119, "tent"),
  ],
  snow: [
    wall(370, 100, 120, 450),
    wall(534, 762, 249, 135),
    wall(900, 298, 256, 145),
    wall(1000, 718, 85, 338),
    wall(1313, 222, 126, 346),
    wall(1494, 755, 206, 126),
    wall(1722, 178, 132, 113),
  ],
};
export type Goal =
  "beacon" | "rescue" | "patrol" | "escort" | "defend" | "raid" | "duel";
type Mission = {
  name: string;
  place: string;
  ground: Ground;
  goal: Goal;
  guide: string;
  voice: string;
  line: string;
  end: string;
  // Each point marks a contact, not a spawn at the player's feet.
  points: [number, number, string][];
};
export const missions: Mission[] = [
  {
    name: "雪前一烽",
    place: "雁门外 · 晨",
    ground: "steppe",
    goal: "beacon",
    voice: "老卒 · 陆青",
    line: "昨夜断了两处烽烟。听说你刀快？我只想让关里的人，能早些看见这把火。",
    guide: "清掉两处哨兵，靠近烽台点火。",
    end: "火光越过了岭。第二座烽台下，留着半截系红绳的断箭。",
    points: [
      [587, 510, "刀刀"],
      [1390, 727, "枪刀"],
    ],
  },
  {
    name: "旧渡寻人",
    place: "白苇渡 · 雾",
    ground: "ford",
    goal: "rescue",
    voice: "驿卒 · 阿蘅",
    line: "守渡的两个兄弟还活着。听见雁叫就循声找，水急，走木桥。",
    guide: "过桥，解救两名驿卒，护送信使到东岸。",
    end: "驿卒捏着一纸粮单。上头写的，是明夜才该启程的车队。",
    points: [
      [516, 841, "枪刀"],
      [1103, 332, "弓刀"],
      [1840, 625, "枪弓"],
    ],
  },
  {
    name: "倒插的旗",
    place: "破庙坡 · 夕",
    ground: "steppe",
    goal: "defend",
    voice: "哨长 · 韩朔",
    line: "有人换了营旗，把援军引去了南坡。替我守住这口钟，我去追回他们。",
    guide: "在钟楼击退三拨敌兵，守住钟楼。",
    end: "援骑循钟声赶回。韩朔把伍长的木牌放进你手里，还沾着一层薄霜。",
    points: [
      [544, 580, "刀刀"],
      [544, 580, "枪弓"],
      [544, 580, "卫刀弓"],
    ],
  },
  {
    name: "押粮出关",
    place: "碎石道 · 晴",
    ground: "steppe",
    goal: "escort",
    voice: "车夫 · 石伯",
    line: "北营剩的粟，只够熬最后两顿粥。别只顾追人，车轴再挨两下就得散。",
    guide: "沿山道护粮车，贴近车队才会前进。",
    end: "卸车时你发现麻袋底沾着青泥。只有白苇渡，才有这种泥。",
    points: [
      [676, 519, "刀枪"],
      [1184, 520, "枪弓刀"],
      [1785, 605, "卫弓刀"],
    ],
  },
  {
    name: "苇间伏弦",
    place: "白苇渡 · 雨",
    ground: "ford",
    goal: "patrol",
    voice: "驿卒 · 阿蘅",
    line: "我看见红绳绑在对岸树梢。那是弓手量好的射界。别沿直线追他们。",
    guide: "沿三处哨点搜敌，优先处理桥头弓手。",
    end: "搜出的箭簇带着军器监的印。陆青沉默许久，说他认得刻印的人。",
    points: [
      [518, 303, "刀弓"],
      [1000, 845, "弓枪刀"],
      [1685, 540, "卫弓弓"],
    ],
  },
  {
    name: "踏破北寨",
    place: "松烟寨 · 夜",
    ground: "camp",
    goal: "raid",
    voice: "老卒 · 陆青",
    line: "账册藏在帅帐后。毁了他们的粮囤，再去东门接我。若听见三声梆子，立刻走。",
    guide: "烧毁两处粮囤，取回密账后从东门撤出。",
    end: "梆子只响了两声。你带着密账回来，陆青却没回营。",
    points: [
      [670, 887, "弓刀卫"],
      [1185, 293, "枪刀卫"],
      [1888, 588, "弓刀枪"],
    ],
  },
  {
    name: "冰河索迹",
    place: "寒鸦岭 · 雪",
    ground: "snow",
    goal: "rescue",
    voice: "哨长 · 韩朔",
    line: "敌军正往雪线退。昨夜有人看见个白头老兵，故意把布条挂在了松枝上。",
    guide: "沿布条找出俘虏，冲出雪谷。",
    end: "担架上的老兵握住你。陆青用血在雪里写了个「仓」字。",
    points: [
      [687, 311, "刀枪弓"],
      [1220, 855, "卫弓刀"],
      [1820, 483, "弓枪卫"],
    ],
  },
  {
    name: "粮簿之争",
    place: "西仓 · 午",
    ground: "camp",
    goal: "duel",
    voice: "驿卒 · 阿蘅",
    line: "仓正把欠下的粮记成了战损。带红缨的护卫正要把副本送出去。",
    guide: "绕过栅栏，击败红缨卫与他的副手。",
    end: "护卫交出副本。两份粮簿的落款竟是同一方印，去向却差了整整三百石。",
    points: [
      [813, 526, "卫枪弓"],
      [1232, 347, "刀卫弓"],
      [1740, 541, "将弓"],
    ],
  },
  {
    name: "守桥至晓",
    place: "白苇渡 · 子时",
    ground: "ford",
    goal: "defend",
    voice: "车夫 · 石伯",
    line: "证人都上船了。再替我守一回渡口，这次车上没粮，只有想回家的人。",
    guide: "护住西岸渡船，挡住四拨追兵。",
    end: "最后一条船靠岸时天已亮了。你奉命随中军出征，亲手送这份证词入关。",
    points: [
      [505, 303, "弓刀"],
      [505, 303, "卫枪弓"],
      [505, 303, "刀弓枪"],
      [505, 303, "卫弓卫"],
    ],
  },
  {
    name: "风雪递书",
    place: "寒鸦岭 · 暮",
    ground: "snow",
    goal: "beacon",
    voice: "老卒 · 陆青",
    line: "山口的号火一亮，关里就知道信使还活着。这回我去守最后一座，你去点前头三座。",
    guide: "穿过雪岭，依次点亮三处烽台。",
    end: "三团火亮起，第四座却迟迟未动。东边传来厮杀声。",
    points: [
      [614, 580, "卫刀弓"],
      [1191, 615, "枪弓弓"],
      [1820, 484, "卫弓枪刀"],
    ],
  },
  {
    name: "劫营夺印",
    place: "松烟寨 · 深夜",
    ground: "camp",
    goal: "raid",
    voice: "哨长 · 韩朔",
    line: "有人拿军印下了撤防令。趁夜色闯进寨子，烧掉伪令，取印东返。",
    guide: "攻下三处营帐，携军印抵达撤离点。",
    end: "拿到军印，你看见了最初那种绑红绳的箭。领兵截杀信使的人已经上了山。",
    points: [
      [643, 829, "枪弓刀"],
      [1072, 308, "弓卫枪"],
      [1612, 551, "卫弓卫枪"],
      [1953, 963, "刀枪卫弓"],
    ],
  },
  {
    name: "雁门最后一烽",
    place: "北关 · 日出",
    ground: "snow",
    goal: "duel",
    voice: "老卒 · 陆青",
    line: "火折子还干着。你拦住他们，我去点火。等这仗完了，别忘了替咱们营讨回那三百石。",
    guide: "橙圈须闪避，利用主将连击间隙还手。",
    end: "最后一烽升起。关内开仓，三百石粟一袋不少。陆青把一碗热粥放在你的新军印旁。",
    points: [
      [624, 267, "卫弓刀"],
      [1200, 695, "弓枪卫弓"],
      [1795, 548, "将卫弓枪弓"],
    ],
  },
];
export const letters = [
  {
    prompt: "陆青摊开两件旧物。行囊还空着一角，你想带上哪一件？",
    options: ["带上父亲的护心镜", "接过老兵的角弓"],
    effect: ["体力上限 +20", "每场多带四箭"],
    echo: [
      "第一刀落在铜镜上，边缘凹进一小块。",
      "弓背上新添了一道记号。陆青说，那是还乡的路。",
    ],
  },
  {
    prompt: "车队要出北门。阿蘅想先传一封急信，石伯要你留下来加固车轴。",
    options: ["替石伯钉牢车轴", "让驿卒先探敌情"],
    effect: ["粮车和守护目标耐久 +70", "敌人蓄力多约 0.13 秒"],
    echo: [
      "断箭挂在铁箍外，石伯笑着拍了拍车辕。",
      "芦苇间亮起铜镜的反光。那是阿蘅许下的暗号。",
    ],
  },
  {
    prompt: "陆青尚未归营。药材和弩箭，只能带一箱进山。",
    options: ["把药留给伤兵", "取走穿甲箭"],
    effect: ["每过一处额外恢复 12 体力", "箭伤 +1"],
    echo: [
      "药箱空了，担架上的老兵睁开双眼。",
      "扎透盔甲的箭尖，在雪地里映着黄昏。",
    ],
  },
  {
    prompt: "关口传来伪令。天亮前还有一夜，韩朔问你打算怎样破局。",
    options: ["同他练一夜反击", "熟记雪路，轻装上山"],
    effect: ["反击伤害 +2", "闪避冷却缩短约 0.33 秒"],
    echo: [
      "红缨卫压下枪尖。你记得昨夜，韩朔也是这样起手。",
      "雪还在下。你认得出风口的那行旧脚印。",
    ],
  },
];
export const campName = (stage: number) => missions[stage]?.name ?? "拜将受印";
/** Optional side trips tell the story of the missing stores. */
export const traces: [number, number, string, string][] = [
  [860, 924, "巡夜签", "昨夜值哨的两人同在粮册上按过手印。"],
  [983, 573, "湿透的路引", "驿卒本该走官道。有人临时让他们改走芦苇渡。"],
  [267, 253, "反缝的旗角", "缝旗线里夹着截红绳。老兵说，那是仓中捆粮用的。"],
  [1022, 313, "车轴刻痕", "木匠在这里刻了六十道口子，一道代表五石。"],
  [1059, 210, "空箭袋", "一小片封泥掉进了箭袋，依稀认得西仓两个字。"],
  [1012, 925, "半封家书", "陆青给女儿的信上还缺一个归期。"],
  [807, 563, "一块腰牌", "陆青把自己的腰牌留在雪里，背面刻着一条暗道。"],
  [1586, 943, "双份领据", "签字的手笔虽不相同，两张凭据上的印泥却分毫不差。"],
  [335, 752, "渡船名册", "随船的第三位证人，正是西仓掌印的吏员。"],
  [834, 195, "截下的飞书", "信上只写着四个字，天亮封关。"],
  [1162, 817, "撤防副令", "假令所盖的旧印，边缘缺了一小角。"],
  [
    1468,
    950,
    "结绳书",
    "十二处物证指向同一人。陆青说，连哨兵们的清白也能还了。",
  ],
];
export function traceAt(stage: number) {
  const [x, y, name, text] = traces[stage];
  return { x, y, name, text };
}
