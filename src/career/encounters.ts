import type { CareerPerson, CareerState } from "./types";
import type { City } from "./journey";

// 固定角色身份随剧本走，旧卷宗无须补写性别，也不会按姓名猜测。
export const heroines = [
  {
    id: "person-6",
    name: "宋明仪",
    title: "灯下补书",
    line: "雨打湿了半箱旧书。你来扶一扶书架，还是陪我把孩子们的名字誊清？",
    choices: ["撑起书架", "一起誊名"],
  },
  {
    id: "person-1",
    name: "顾清和",
    title: "渡口失笛",
    line: "渡船要开了，一个孩子却在找娘留给他的笛子。你听，芦苇里是不是有声响？",
    choices: ["沿岸寻笛", "留船等候"],
  },
  {
    id: "person-8",
    name: "杨望舒",
    title: "月下试灯",
    line: "巷口那盏风灯总熄，晚归的人要摸黑过桥。可愿帮我试一次？",
    choices: ["重扎灯骨", "提灯过桥"],
  },
  {
    id: "person-15",
    name: "李昭宁",
    title: "京华残谱",
    line: "这是祖母留下的半卷戏谱。街东的老琴师，也许还记得那句唱腔。",
    choices: ["登门问谱", "击节相和"],
  },
  {
    id: "person-18",
    name: "孟知微",
    title: "雁门家书",
    line: "戍卒们的家书堆了一案。有人托我补画一枝家乡的梅花。",
    choices: ["替人磨墨", "共绘梅枝"],
  },
  {
    id: "person-21",
    name: "江如晦",
    title: "瓷窑初火",
    line: "第一窑不卖。我许了邻家的小姑娘一只蓝碗，得守到天明。",
    choices: ["帮忙添柴", "同描青花"],
  },
  {
    id: "person-23",
    name: "陶望山",
    title: "江上归舟",
    line: "爹的渔船还没回港，我想在堤头点一排灯，免得他错过水口。",
    choices: ["系稳灯绳", "隔江唤船"],
  },
] as const;
export function storyWoman(
  p: Pick<CareerPerson, "id"> & { name?: string; historical?: boolean },
) {
  if (p.historical) return;
  const known = heroines.find((h) => h.id === p.id && h.name === p.name);
  if (known) return known;
  const n = residentNumber(p.id);
  if (n === undefined || n % 2 || p.name !== residentName(n)) return;
  const [title, line, a, b] = meetings[Math.floor(n / 2) % meetings.length];
  return { id: p.id, name: p.name, title, line, choices: [a, b] };
}
export const encounterId = (id: string) => "encounter-" + id;
export const hasEncounter = (s: CareerState, id: string) =>
  s.history.some((h) => h.kind === "interaction" && h.id === encounterId(id));

// 城镇编号不取决于拜访顺序。同一名旅人离开再来仍沿用原有身份、交情与物品。
const perTown = 12;
export const localPopulation = (4 * 15 + 4) * perTown;
const surnames =
  "余陆叶卓罗白秦曲朱唐苏段柳文邵温徐杜陶夏张姜梅莫谢程黄顾严黎方林戴韩许曹季沈";
const given = [
  "采苓 汀兰 玉衡 听雨 南枝 溪月 佩兰 初晴 竹音 锦书 青萝 栖霞 映荷 宛央 晚棠 含章 燕回 素心 瑶琴 素问 知夏",
  "元晖 天泽 长川 伯庸 仲言 怀山 敬之 广平 子修 彦真 远帆 攸宁 山海 东阳 如松 望岳 飞白 和光 德昭 子昂 正则",
].map((line) => line.split(" "));
const meetings = [
  [
    "药圃春泥",
    "昨夜下了雨，这几株幼苗倒在了泥里。帮我扶直它们，或是疏通园边的水沟？",
    "扶苗培土",
    "开渠排水",
  ],
  [
    "一方残印",
    "父亲托我找这方旧印的主人，磨损的地方只认得一个木字。你瞧呢？",
    "取纸拓印",
    "同访旧铺",
  ],
  [
    "檐下新燕",
    "檐下的小燕子掉了下来。燕窝还在梁上，帮我想想办法吧。",
    "搭梯送还",
    "编个草窝",
  ],
  [
    "溪上染坊",
    "这是今年第一缸青色。日头足，你可愿帮我舒开这卷绸？",
    "架竿晾晒",
    "牵绸看色",
  ],
  [
    "纸窗花影",
    "学堂的窗纸破了，先生说孩子们都冻得执不住笔。你可有空？",
    "补好窗纸",
    "剪朵窗花",
  ],
  [
    "新茶初焙",
    "第一笼茶方出锅。你若不赶路，替我尝尝今年的火候？",
    "挑拣茶梗",
    "烹泉试茶",
  ],
  [
    "桥头失雁",
    "小弟把风筝放到了树上，我正愁如何把它取下来。",
    "寻来长竿",
    "重糊纸鸢",
  ],
  [
    "薄暮归羊",
    "日头都快落了，那只系红绳的小羊还没回圈。能陪我找找吗？",
    "沿坡寻迹",
    "吹哨唤羊",
  ],
  [
    "草笺乡音",
    "这位婆婆说的是乡音，我听不真切，得把她的家信写明白才好。",
    "细听口音",
    "代写平安信",
  ],
  [
    "一担青梅",
    "挑担的扁担折了，青梅滚了一地。可别让过路人滑倒了！",
    "拾回青梅",
    "修好扁担",
  ],
  [
    "灯谜未解",
    "义塾的孩子们约我出谜，写了半日，总觉得还少点趣味。",
    "同猜灯谜",
    "画个谜面",
  ],
  [
    "旧画重裱",
    "这幅故园图的画芯破了，糨糊还没干，劳你帮我压一压画角。",
    "摊开画卷",
    "裁纸补画",
  ],
  [
    "野渡听潮",
    "水涨了三寸，我正想立个水尺，让渡船知道几时该停。",
    "刻下水线",
    "帮扶尺桩",
  ],
] as const;
const trades = [
  [
    "草药辨识",
    "随长辈遍访山间，每逢春雨便在药圃分苗。遇上囊中羞涩的乡亲，常拿自己晒好的药草相赠。",
  ],
  [
    "印章篆刻",
    "在刻铺长大，留下了替乡人刻过的每一方印样。得闲便抱着拓本访求残碑，想编一本乡里的印谱。",
  ],
  [
    "木作营造",
    "跟师傅修过城中旧宅，单凭敲击就能听出梁木哪里中空。如今正为邻里的学堂画一张新图。",
  ],
  [
    "草木染织",
    "熟知四季花叶煮出的颜色。铺里的每一匹布都留下一块小样，装订起来便是一本岁时记。",
  ],
  [
    "乡塾授业",
    "在乡塾照料年幼的学生。常把账本上的事改成算题，让孩子们回家就能帮忙盘账。",
  ],
  [
    "制茶评香",
    "在茶行跟商旅学会了几种方言。每逢新茶开焙，最爱请途经的客人评一评香气。",
  ],
  [
    "纸扎彩绘",
    "靠一手纸扎手艺养家。新糊的纸鸢总要到城外试放过，才肯交给等在门口的孩子。",
  ],
  [
    "牧马驯畜",
    "自小替人放牧，能从蹄印辨出牲口是否受伤。几家商队出远门前都请来挑选脚力。",
  ],
  [
    "书信代笔",
    "在街角摆了张小桌替人代笔。常替远行的游子誊家信，连递信的驿卒都认得这笔小楷。",
  ],
  [
    "商路筹算",
    "从挑担走街做起，熟记沿途货价。每遇荒年便设法从邻县平价运粮，和船家颇有交情。",
  ],
  [
    "诗文音律",
    "自小熟读诗书，逢节便到灯市出谜。最得意的一回，一道谜题让满堂举人猜到了三更。",
  ],
  [
    "书画装裱",
    "能将碎作数片的旧画拼合如初。铺中最珍惜的一轴山水，是年幼时从旧书箱里翻出的故园图。",
  ],
  [
    "水利勘测",
    "与船家相熟，每月在埠头记下水位。遇到大雨，堤上的巡守总会来借那本标满朱点的水册。",
  ],
] as const;
function residentNumber(id: string) {
  if (!/^resident-(0|[1-9]\d{0,2})$/.test(id)) return;
  const n = Number(id.slice(9));
  if (n < localPopulation) return n;
}
function residentName(n: number) {
  const i = Math.floor(n / 2);
  return (
    surnames[(i * 7 + (n % 2) * 17) % surnames.length] +
    given[n % 2][(i + Math.floor(i / surnames.length) * 2) % given[0].length]
  );
}
export function validResident(p: CareerPerson) {
  const n = residentNumber(p.id);
  return n !== undefined && p.name === residentName(n) && !p.historical;
}
export function registerTown(s: CareerState, city: City) {
  const code = ["capital", "linjiang", "yongan", "frontier"].indexOf(city.id);
  const town =
    code >= 0
      ? 60 + code
      : city.id === "linchuan"
        ? 8 * 4
        : city.region * 4 +
          ["county", "pref", "seat", "post"].indexOf(city.id.split("-")[0]);
  const location = city.id === "capital" ? "京城" : city.name;
  const ids = new Set(s.people.map((p) => p.id));
  const names = new Set([
    ...s.people.map((p) => p.name),
    ...s.expansion!.life.family.map((r) => r.name),
  ]);
  for (let j = 0; j < perTown; j++) {
    const n = town * perTown + j,
      id = "resident-" + n,
      name = residentName(n);
    if (ids.has(id) || names.has(name)) continue;
    const [specialty, prototype] =
      trades[(Math.floor(n / 2) + (n % 2) * 7) % trades.length];
    const roll = (shift: number) =>
      ((Math.imul(n + 1, 2654435761) ^ s.seed) >>> shift) % 43;
    s.people.push({
      id,
      name,
      historical: false,
      age: 19 + (roll(0) % (j % 2 ? 34 : 8)),
      prototype,
      specialty,
      location,
      availableMonth: 1,
      met: false,
      personality: ["爽朗", "细致", "寡言", "沉着", "热忱", "温和"][
        roll(9) % 6
      ],
      stance: ["民生", "法度", "工务", "文教"][roll(3) % 4],
      abilities: {
        learning: 35 + roll(1),
        administration: 35 + roll(6),
        leadership: 35 + roll(11),
        social: 35 + roll(16),
        insight: 35 + roll(21),
      },
      trust: 30,
      affection: 20,
      positionId: null,
    });
  }
}

// 当月轮休一组陌生面孔。熟人一直能在当地回访，地点分配只取月份和身份，
// 结识、买卖或招募其他人均不会使其在街市、郊外与客栈之间跳转。
export function outThisMonth(s: CareerState, id: string) {
  const n = residentNumber(id);
  if (n === undefined) return true;
  return (
    Math.floor((n % perTown) / 4) !==
    ((s.voyage?.elapsed ?? 0) + s.month + s.seed) % 3
  );
}
export function isStaff(s: CareerState, id: string) {
  return (
    !!s.expansion?.government?.bureau?.staff.some((x) => x.id === id) ||
    Object.values(s.expansion?.government?.parties?.appointments ?? {}).some(
      (x) => x.id === id,
    )
  );
}
export function visibleVisitor(s: CareerState, p: CareerPerson, town: string) {
  const l = s.expansion!.life;
  return (
    p.location === town &&
    p.age >= 18 &&
    p.availableMonth <= s.month &&
    (!p.historical || l.activeHistoricalIds.includes(p.id)) &&
    !l.hires.some((x) => x.personId === p.id) &&
    !isStaff(s, p.id) &&
    (p.met || outThisMonth(s, p.id))
  );
}
