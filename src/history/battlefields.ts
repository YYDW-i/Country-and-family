import type { HistoricalMap, Point, Terrain } from "../core/types";
const p = (x: number, y: number): Point => ({ x, y });
const points = (a: number[][]) => a.map(([x, y]) => p(x, y));
const line = (name: string, width: number, a: number[][]) => ({
  name,
  width,
  points: points(a),
});
const zone = (
  id: string,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
) => ({
  id,
  name,
  polygon: points([
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ]),
});
const land = (
  name: string,
  x: number,
  y: number,
  kind: "town" | "ridge" | "battle" | "note" = "town",
) => ({ name, position: p(x, y), kind });
const crossing = (
  id: string,
  name: string,
  kind: "bridge" | "ferry" | "ford",
  a: number[],
  b: number[],
) => ({
  id,
  name,
  kind,
  banks: [p(a[0], a[1]), p(b[0], b[1])] as [Point, Point],
});
const area = (terrain: Terrain, a: number[][]) => ({
  terrain,
  polygon: points(a),
});
export interface BattlefieldPlan {
  map: HistoricalMap;
  terrain: { terrain: Terrain; polygon: Point[] }[];
  targets?: string[];
  enemySites: {
    facilityId: string;
    role?: "main" | "guard" | "flank";
    position?: Point;
  }[];
  originEntries?: Record<string, Point>;
}
export const historicalSources = {
  yudu: "https://cpc.people.com.cn/n1/2026/0806/c443712-40774882.html",
  xiang: "https://www.mod.gov.cn/gfbw/gfjy_index/js_214151/4832563.html",
  chishui:
    "https://www.sdcs1935.com/html/yanjiu/sdcs/202007/681efd8eba6ad772.shtml",
  wujiang:
    "https://www3.xinhuanet.com/politics/20261016/6a46f9347cf346a58dcbbd1436f2e9b6/c.html",
  jinsha: "https://www.dswxyjy.org.cn/n1/2026/0723/c244516-40766567.html",
  dadu: "https://www.mod.gov.cn/gfbw/gfjy_index/16116500.html",
  snow: "https://wcm1.cnr.cn/preview/en_US/js2014/ycdj/20160919/t20160919_523145541.html",
  laz: "https://dangshi.people.com.cn/n1/2021/0428/c436975-32090668.html",
  wuqi: "https://www.81.mil.cn/yljnt_208627/lsda_208656/16499012.html",
};
function plan(
  title: string,
  explanation: string,
  source: keyof typeof historicalSources,
  entry: Point,
  arrival: Point,
  palette: HistoricalMap["palette"] = "southern",
): BattlefieldPlan {
  return {
    map: {
      revision: 2,
      northUp: true,
      palette,
      title,
      explanation,
      sources: [historicalSources[source]],
      entry,
      arrival,
      rivers: [],
      roads: [],
      crossings: [],
      landmarks: [],
      objectives: [
        zone("arrival", "主力接应区域", arrival.x - 35, arrival.y - 30, 70, 60),
      ],
      checkpoints: [],
    },
    terrain: [],
    enemySites: [],
  };
}

const yudu = plan(
  "于都南渡贡江",
  "于都县城在贡江北岸；东门、南门等渡点南渡，转向南岸小溪方向。外围警戒不是湘江式正面决战。",
  "yudu",
  p(210, 95),
  p(130, 325),
);
yudu.map.rivers = [
  line("贡江", 8, [
    [0, 205],
    [65, 190],
    [120, 210],
    [185, 195],
    [235, 220],
    [300, 200],
    [350, 180],
    [384, 185],
  ]),
  line("梅江方向", 4, [
    [384, 55],
    [335, 105],
    [320, 155],
    [300, 200],
  ]),
];
yudu.map.crossings = [
  crossing("east-gate", "东门渡口", "bridge", [193, 180], [193, 215]),
  crossing("south-gate", "南门渡口", "bridge", [155, 185], [155, 220]),
  crossing("west-gate", "西门渡口", "ferry", [95, 185], [95, 220]),
];
yudu.map.roads = [
  line("县城集结道", 5, [
    [210, 70],
    [195, 150],
    [193, 180],
  ]),
  line("南岸转移路", 6, [
    [193, 215],
    [170, 260],
    [130, 325],
  ]),
  line("西门接近道", 4, [
    [210, 95],
    [150, 140],
    [95, 185],
  ]),
];
yudu.map.landmarks = [
  land("于都县城", 195, 135),
  land("东门", 205, 175),
  land("小溪方向", 130, 325),
  land("罗坳方向", 45, 175),
  land("瑞金来路", 355, 80, "note"),
];
yudu.map.objectives = [zone("south-bank", "贡江南岸转移区", 20, 275, 315, 95)];
yudu.terrain = [
  area("hill", [
    [0, 0],
    [125, 0],
    [135, 90],
    [85, 150],
    [0, 145],
  ]),
  area("forest", [
    [0, 245],
    [80, 235],
    [110, 300],
    [50, 375],
    [0, 375],
  ]),
  area("hill", [
    [250, 250],
    [384, 230],
    [384, 384],
    [215, 384],
  ]),
  area("forest", [
    [275, 0],
    [384, 0],
    [384, 100],
    [330, 130],
    [275, 90],
  ]),
];
yudu.enemySites = [
  { facilityId: "pass", role: "main", position: p(65, 310) },
  { facilityId: "city", role: "flank", position: p(230, 330) },
];

const xiang = plan(
  "湘江：三面阻击与纵队西渡",
  "北面全州/脚山铺阻湘军，南面兴安/光华铺阻桂军，东南新圩掩护通道。不能只沿一条安全横路穿过。",
  "xiang",
  p(305, 245),
  p(60, 155),
);
xiang.map.rivers = [
  line("湘江", 8, [
    [80, 384],
    [110, 320],
    [145, 275],
    [160, 235],
    [185, 200],
    [215, 155],
    [250, 100],
    [270, 45],
    [300, 0],
  ]),
  line("灌江方向", 3, [
    [384, 290],
    [305, 285],
    [250, 270],
    [145, 275],
  ]),
];
xiang.map.crossings = [
  crossing("jieshou", "界首渡", "bridge", [196, 195], [172, 180]),
  crossing("fenghuang", "凤凰嘴渡", "ford", [229, 135], [202, 126]),
  crossing("daping", "大坪渡", "ferry", [211, 165], [185, 150]),
];
xiang.map.roads = [
  line("纵队抢渡道", 6, [
    [305, 245],
    [275, 210],
    [225, 205],
    [196, 195],
    [172, 180],
    [120, 175],
    [60, 155],
  ]),
  line("新圩掩护道", 4, [
    [330, 315],
    [305, 245],
    [225, 205],
  ]),
  line("桂军北进道", 4, [
    [105, 350],
    [125, 275],
    [145, 230],
    [172, 180],
  ]),
  line("脚山铺阻击线", 4, [
    [290, 55],
    [250, 100],
    [225, 135],
    [202, 126],
    [130, 110],
  ]),
];
xiang.map.landmarks = [
  land("全州方向", 290, 35),
  land("脚山铺", 215, 105, "battle"),
  land("光华铺", 130, 230, "battle"),
  land("新圩", 330, 310, "battle"),
  land("兴安方向", 90, 340),
  land("越城岭", 60, 155, "ridge"),
  land("文市来路", 360, 230, "note"),
];
xiang.map.objectives = [zone("west-bank", "越城岭西岸接应区", 15, 70, 95, 170)];
xiang.terrain = [
  area("mountain", [
    [0, 0],
    [85, 0],
    [110, 90],
    [80, 145],
    [110, 210],
    [55, 280],
    [0, 305],
  ]),
  area("hill", [
    [280, 0],
    [384, 0],
    [384, 225],
    [325, 240],
    [295, 145],
  ]),
  area("forest", [
    [255, 250],
    [384, 250],
    [384, 384],
    [210, 384],
    [205, 315],
  ]),
  area("hill", [
    [110, 280],
    [185, 260],
    [220, 335],
    [180, 384],
    [85, 384],
  ]),
];
xiang.enemySites = [
  { facilityId: "north", role: "guard", position: p(175, 164) },
  { facilityId: "south", role: "guard", position: p(201, 112) },
  { facilityId: "pass", role: "main", position: p(326, 285) },
  { facilityId: "north", role: "flank", position: p(135, 245) },
  { facilityId: "city", role: "main", position: p(120, 95) },
  { facilityId: "pass", role: "main", position: p(350, 335) },
];

const zunyi = plan(
  "乌江三渡口与北进遵义",
  "沿乌江从西向东为茶山关、江界河、回龙场；南岸向北突破，再北进遵义。北岸火金山提供守备制高地。",
  "wujiang",
  p(265, 320),
  p(205, 100),
);
zunyi.map.rivers = [
  line("乌江", 10, [
    [0, 270],
    [65, 245],
    [115, 260],
    [175, 225],
    [235, 240],
    [285, 220],
    [330, 245],
    [384, 215],
  ]),
];
zunyi.map.crossings = [
  crossing("chashan", "茶山关", "ferry", [82, 270], [82, 235]),
  crossing("jiangjie", "江界河", "ferry", [205, 255], [205, 218]),
  crossing("huilong", "回龙场", "ferry", [322, 262], [322, 225]),
];
zunyi.map.roads = [
  line("江界河北进道", 6, [
    [265, 320],
    [205, 285],
    [205, 255],
    [205, 218],
    [195, 175],
    [205, 100],
  ]),
  line("回龙场迂回道", 4, [
    [265, 320],
    [322, 300],
    [322, 262],
    [322, 225],
    [280, 180],
    [205, 100],
  ]),
  line("茶山关支路", 4, [
    [150, 330],
    [82, 295],
    [82, 270],
    [82, 235],
    [100, 185],
    [205, 100],
  ]),
];
zunyi.map.landmarks = [
  land("遵义", 205, 100),
  land("火金山", 218, 195, "ridge"),
  land("猴场方向", 300, 340),
  land("娄山关方向", 200, 25, "note"),
];
zunyi.terrain = [
  area("mountain", [
    [0, 150],
    [65, 145],
    [130, 175],
    [155, 220],
    [100, 260],
    [0, 245],
  ]),
  area("hill", [
    [160, 145],
    [240, 135],
    [265, 190],
    [230, 220],
    [180, 195],
  ]),
  area("forest", [
    [265, 0],
    [384, 0],
    [384, 200],
    [320, 205],
    [275, 120],
  ]),
  area("hill", [
    [0, 300],
    [140, 280],
    [210, 384],
    [0, 384],
  ]),
];
zunyi.enemySites = [
  { facilityId: "south", role: "guard", position: p(200, 214) },
  { facilityId: "pass", role: "guard", position: p(320, 220) },
  { facilityId: "north", role: "guard", position: p(85, 225) },
  { facilityId: "city", role: "main", position: p(250, 100) },
];

const c1 = plan(
  "一渡赤水：撤出土城",
  "元厚在土城西北下游；红军撤出土城东侧战斗，经土城/元厚西渡，向川南机动。",
  "chishui",
  p(245, 155),
  p(75, 300),
);
c1.map.rivers = [
  line("赤水河", 7, [
    [250, 384],
    [210, 320],
    [200, 260],
    [170, 200],
    [155, 170],
    [125, 135],
    [110, 85],
    [70, 35],
    [40, 0],
  ]),
];
c1.map.crossings = [
  crossing("tucheng", "土城渡口", "bridge", [175, 171], [138, 171]),
  crossing("yuanhou", "元厚渡口", "ferry", [126, 85], [94, 85]),
];
c1.map.roads = [
  line("撤出土城", 6, [
    [245, 155],
    [205, 170],
    [175, 171],
    [138, 171],
    [100, 220],
    [75, 300],
  ]),
  line("元厚绕行", 4, [
    [245, 155],
    [215, 90],
    [126, 85],
    [94, 85],
    [65, 170],
    [75, 300],
  ]),
];
c1.map.landmarks = [
  land("土城", 175, 155),
  land("青杠坡", 240, 130, "battle"),
  land("元厚", 112, 67),
  land("古蔺方向", 75, 300),
  land("赤水下游", 45, 30, "note"),
];
c1.terrain = [
  area("mountain", [
    [250, 0],
    [384, 0],
    [384, 170],
    [295, 190],
    [240, 120],
  ]),
  area("hill", [
    [185, 150],
    [260, 155],
    [300, 255],
    [235, 310],
    [195, 245],
  ]),
  area("forest", [
    [0, 140],
    [75, 125],
    [110, 200],
    [65, 260],
    [0, 250],
  ]),
  area("hill", [
    [0, 310],
    [120, 300],
    [170, 384],
    [0, 384],
  ]),
];
c1.enemySites = [
  { facilityId: "pass", role: "main", position: p(265, 155) },
  { facilityId: "north", role: "guard", position: p(183, 190) },
  { facilityId: "south", role: "main", position: p(155, 70) },
  { facilityId: "pass", role: "flank", position: p(295, 220) },
];

const c2 = plan(
  "二渡赤水：回师黔北",
  "太平在二郎以西；东渡后沿北线夺娄山关，再向南进遵义。任务是渡河加关城纵深，不是左右对穿。",
  "chishui",
  p(28, 180),
  p(315, 285),
);
c2.map.rivers = [
  line("赤水河", 7, [
    [185, 384],
    [160, 290],
    [135, 240],
    [135, 180],
    [110, 130],
    [100, 115],
    [65, 105],
    [42, 45],
    [28, 0],
  ]),
];
c2.map.crossings = [
  crossing("taiping", "太平渡", "bridge", [50, 105], [82, 105]),
  crossing("erlang", "二郎滩", "bridge", [84, 115], [117, 115]),
];
c2.map.roads = [
  line("太平东进", 6, [
    [28, 180],
    [35, 135],
    [50, 105],
    [82, 105],
    [170, 90],
    [295, 85],
    [315, 165],
    [315, 285],
  ]),
  line("二郎东进", 4, [
    [28, 180],
    [70, 155],
    [84, 115],
    [117, 115],
    [210, 110],
    [295, 85],
  ]),
];
c2.map.landmarks = [
  land("太平", 55, 83),
  land("二郎", 108, 94),
  land("娄山关", 295, 85, "battle"),
  land("桐梓", 270, 35),
  land("遵义", 315, 285),
  land("娄山山脉", 235, 160, "ridge"),
];
c2.map.checkpoints = [zone("loushan", "夺取娄山关通路", 270, 60, 55, 60)];
c2.terrain = [
  area("mountain", [
    [170, 0],
    [235, 0],
    [235, 130],
    [280, 180],
    [260, 220],
    [210, 185],
    [160, 110],
  ]),
  area("mountain", [
    [330, 15],
    [384, 0],
    [384, 210],
    [340, 220],
    [320, 155],
  ]),
  area("forest", [
    [60, 240],
    [140, 215],
    [195, 285],
    [180, 384],
    [45, 384],
  ]),
  area("hill", [
    [190, 230],
    [270, 215],
    [300, 305],
    [270, 365],
    [210, 350],
  ]),
];
c2.enemySites = [
  { facilityId: "north", role: "guard", position: p(88, 99) },
  { facilityId: "south", role: "guard", position: p(120, 105) },
  { facilityId: "pass", role: "guard", position: p(296, 103) },
  { facilityId: "city", role: "main", position: p(315, 305) },
];

const c3 = plan(
  "三渡赤水：茅台西渡佯动",
  "茅台位于太平/二郎东南上游。由黔北向茅台河谷西渡，利用上游曲流和山间通路向川南佯动。",
  "chishui",
  p(325, 245),
  p(65, 115),
);
c3.map.rivers = [
  line("赤水河", 8, [
    [195, 384],
    [175, 315],
    [135, 270],
    [110, 220],
    [125, 170],
    [90, 115],
    [100, 50],
    [65, 0],
  ]),
];
c3.map.crossings = [
  crossing("maotai", "茅台渡口", "bridge", [143, 175], [107, 175]),
  crossing("maotai-up", "茅台上游渡区", "ferry", [150, 268], [116, 268]),
];
c3.map.roads = [
  line("遵义至茅台", 6, [
    [325, 245],
    [260, 220],
    [210, 190],
    [143, 175],
    [107, 175],
    [65, 115],
  ]),
  line("上游迂回道", 4, [
    [325, 245],
    [240, 280],
    [150, 268],
    [116, 268],
    [70, 230],
    [65, 115],
  ]),
];
c3.map.landmarks = [
  land("茅台", 140, 155),
  land("仁怀", 205, 165),
  land("鸭溪方向", 310, 310),
  land("遵义来路", 340, 240, "note"),
  land("川南佯动方向", 65, 95, "note"),
];
c3.terrain = [
  area("mountain", [
    [165, 0],
    [300, 0],
    [285, 100],
    [200, 150],
    [145, 110],
  ]),
  area("hill", [
    [210, 220],
    [275, 210],
    [330, 280],
    [300, 384],
    [225, 384],
  ]),
  area("forest", [
    [0, 175],
    [65, 155],
    [95, 230],
    [70, 330],
    [0, 350],
  ]),
  area("mountain", [
    [0, 0],
    [45, 0],
    [55, 60],
    [25, 110],
    [0, 100],
  ]),
];
c3.enemySites = [
  { facilityId: "pass", role: "main", position: p(350, 270) },
  { facilityId: "north", role: "guard", position: p(150, 190) },
  { facilityId: "city", role: "flank", position: p(85, 150) },
  { facilityId: "south", role: "main", position: p(185, 300) },
];

const c4 = plan(
  "四渡赤水与南渡乌江",
  "回返太平、二郎东渡，隐蔽折向东南；随后经江口/梯子岩等处南渡乌江。两条水系分列西北与南部。",
  "chishui",
  p(30, 105),
  p(290, 350),
);
c4.map.rivers = [
  line("赤水河", 7, [
    [0, 15],
    [55, 55],
    [90, 75],
    [100, 110],
    [75, 145],
    [30, 170],
    [0, 185],
  ]),
  line("乌江", 10, [
    [0, 310],
    [70, 300],
    [135, 315],
    [205, 295],
    [270, 300],
    [325, 282],
    [384, 292],
  ]),
];
c4.map.crossings = [
  crossing("taiping4", "太平渡", "bridge", [48, 74], [77, 54]),
  crossing("erlang4", "二郎滩", "bridge", [85, 120], [116, 101]),
  crossing("tiziyan", "梯子岩渡口", "ferry", [288, 274], [301, 313]),
  crossing("jiangkou", "江口渡区", "ferry", [220, 276], [230, 317]),
];
c4.map.roads = [
  line("秘密折返东进", 6, [
    [30, 105],
    [48, 74],
    [77, 54],
    [150, 90],
    [225, 160],
    [270, 225],
    [288, 274],
    [301, 313],
    [290, 350],
  ]),
  line("乌江江口支路", 4, [
    [225, 160],
    [210, 230],
    [220, 276],
    [230, 317],
    [290, 350],
  ]),
];
c4.map.landmarks = [
  land("太平", 45, 42),
  land("二郎", 115, 83),
  land("遵义方向", 285, 145),
  land("鸭溪", 230, 225),
  land("贵阳方向", 290, 367, "note"),
  land("追兵集中川南", 25, 30, "note"),
];
c4.map.checkpoints = [
  zone("chishui-east", "东渡赤水后折向黔北", 130, 65, 100, 100),
];
c4.map.objectives = [
  zone("wujiang-south", "乌江南岸脱围区", 180, 332, 180, 43),
];
c4.terrain = [
  area("forest", [
    [135, 0],
    [250, 0],
    [240, 125],
    [180, 140],
    [125, 80],
  ]),
  area("mountain", [
    [0, 200],
    [90, 190],
    [140, 245],
    [100, 285],
    [0, 280],
  ]),
  area("hill", [
    [270, 155],
    [384, 135],
    [384, 260],
    [310, 265],
    [265, 215],
  ]),
  area("forest", [
    [0, 330],
    [150, 330],
    [170, 384],
    [0, 384],
  ]),
];
c4.enemySites = [
  { facilityId: "north", role: "guard", position: p(88, 60) },
  { facilityId: "south", role: "guard", position: p(124, 104) },
  { facilityId: "pass", role: "main", position: p(260, 270) },
  { facilityId: "city", role: "flank", position: p(320, 340) },
];

const jinsha = plan(
  "金沙江：抢渡与外线牵制",
  "金沙江峡谷横亘滇川之间；主力集中皎平渡北渡，红九军团从东侧树桔另渡。龙街/洪门作为未成功渡点，不生成通行桥。",
  "jinsha",
  p(170, 315),
  p(170, 105),
);
jinsha.map.rivers = [
  line("金沙江", 12, [
    [0, 245],
    [65, 255],
    [120, 220],
    [170, 195],
    [225, 210],
    [280, 175],
    [335, 165],
    [384, 140],
  ]),
];
jinsha.map.crossings = [
  crossing("jiaoping", "皎平渡", "ferry", [174, 218], [165, 174]),
  crossing("shuju", "树桔渡", "ferry", [331, 190], [326, 143]),
];
jinsha.map.roads = [
  line("皎平渡北进通安州", 6, [
    [170, 315],
    [180, 260],
    [174, 218],
    [165, 174],
    [170, 105],
  ]),
  line("红九独立渡江线", 4, [
    [335, 295],
    [335, 235],
    [331, 190],
    [326, 143],
    [285, 105],
    [170, 105],
  ]),
];
jinsha.map.landmarks = [
  land("皎平渡", 185, 185),
  land("通安州方向", 170, 105),
  land("龙街渡（未成）", 60, 245, "note"),
  land("洪门渡（未成）", 240, 198, "note"),
  land("树桔", 340, 150),
  land("会泽方向", 345, 315, "note"),
  land("禄劝来路", 170, 350, "note"),
];
jinsha.map.objectives = [
  zone("jinsha-north", "金沙江北岸接应区", 95, 45, 250, 95),
];
jinsha.terrain = [
  area("mountain", [
    [0, 80],
    [100, 70],
    [150, 145],
    [135, 205],
    [75, 230],
    [0, 210],
  ]),
  area("mountain", [
    [220, 235],
    [290, 225],
    [310, 300],
    [265, 384],
    [210, 384],
  ]),
  area("hill", [
    [0, 275],
    [100, 275],
    [135, 335],
    [100, 384],
    [0, 384],
  ]),
  area("hill", [
    [255, 20],
    [384, 0],
    [384, 110],
    [285, 130],
    [240, 90],
  ]),
];
jinsha.originEntries = { red9: p(335, 295) };
jinsha.enemySites = [
  { facilityId: "north", role: "guard", position: p(165, 161) },
  { facilityId: "west", role: "main", position: p(170, 350) },
  { facilityId: "south", role: "guard", position: p(325, 132) },
  { facilityId: "west", role: "flank", position: p(202, 330) },
];

const dadu = plan(
  "安顺场：弯河强渡",
  "大渡河由西北上游转向东；红军在安顺场南侧集结，从南岸摆渡至北岸。山谷与火力掩护均围绕唯一渡口。",
  "dadu",
  p(250, 315),
  p(215, 170),
);
dadu.map.rivers = [
  line("大渡河", 12, [
    [65, 0],
    [75, 70],
    [120, 130],
    [175, 175],
    [200, 230],
    [250, 240],
    [315, 215],
    [384, 220],
  ]),
];
dadu.map.crossings = [
  crossing("anshun", "安顺场渡口", "ferry", [222, 254], [224, 216]),
];
dadu.map.roads = [
  line("抢占安顺场", 6, [
    [250, 315],
    [245, 280],
    [222, 254],
    [224, 216],
    [215, 170],
  ]),
  line("南岸掩护阵地", 4, [
    [250, 315],
    [190, 300],
    [175, 245],
  ]),
  line("东岸北进方向", 4, [
    [215, 170],
    [165, 130],
    [140, 60],
  ]),
];
dadu.map.landmarks = [
  land("安顺场", 238, 265),
  land("北岸桥头", 215, 170, "battle"),
  land("大树堡佯动方向", 350, 295, "note"),
  land("通往泸定上游", 110, 35, "note"),
  land("南岸掩护高地", 170, 285, "ridge"),
];
dadu.terrain = [
  area("mountain", [
    [130, 0],
    [384, 0],
    [384, 120],
    [280, 175],
    [195, 155],
  ]),
  area("mountain", [
    [0, 135],
    [65, 155],
    [140, 215],
    [145, 300],
    [90, 384],
    [0, 384],
  ]),
  area("hill", [
    [285, 275],
    [384, 255],
    [384, 384],
    [280, 384],
  ]),
  area("forest", [
    [235, 110],
    [325, 90],
    [365, 145],
    [290, 190],
    [245, 175],
  ]),
];
dadu.enemySites = [
  { facilityId: "city", role: "guard", position: p(220, 198) },
  { facilityId: "north", role: "guard", position: p(239, 208) },
  { facilityId: "pass", role: "main", position: p(340, 270) },
  { facilityId: "city", role: "flank", position: p(270, 165) },
];

const luding = plan(
  "泸定：西岸疾进、东向夺桥",
  "大渡河河谷为南北主轴；红四团沿西岸北进抵西桥头，越铁索桥向东夺取县城；东岸协同部队另线北上。",
  "dadu",
  p(105, 320),
  p(275, 145),
);
luding.map.rivers = [
  line("大渡河", 12, [
    [205, 0],
    [195, 70],
    [205, 135],
    [195, 195],
    [205, 260],
    [190, 320],
    [198, 384],
  ]),
];
luding.map.crossings = [
  crossing("luding-bridge", "泸定桥", "bridge", [174, 195], [217, 195]),
];
luding.map.roads = [
  line("西岸急行军", 6, [
    [105, 320],
    [145, 280],
    [145, 230],
    [174, 195],
    [217, 195],
    [275, 145],
  ]),
  line("东岸协同线", 5, [
    [275, 330],
    [255, 280],
    [245, 230],
    [217, 195],
    [275, 145],
  ]),
];
luding.map.landmarks = [
  land("西桥头", 155, 185, "battle"),
  land("泸定县城", 275, 145),
  land("东桥头", 228, 185, "battle"),
  land("西岸来路", 105, 350, "note"),
  land("东岸红一师/干部团", 285, 335, "note"),
];
luding.terrain = [
  area("mountain", [
    [0, 0],
    [135, 0],
    [140, 125],
    [115, 185],
    [100, 250],
    [65, 384],
    [0, 384],
  ]),
  area("mountain", [
    [310, 0],
    [384, 0],
    [384, 384],
    [310, 384],
    [285, 270],
    [300, 205],
  ]),
  area("forest", [
    [115, 15],
    [170, 10],
    [175, 115],
    [145, 160],
    [115, 115],
  ]),
  area("hill", [
    [235, 20],
    [300, 35],
    [295, 110],
    [245, 145],
    [230, 95],
  ]),
];
luding.originEntries = { column1: p(275, 330), column2: p(275, 345) };
luding.enemySites = [
  { facilityId: "north", role: "guard", position: p(225, 192) },
  { facilityId: "city", role: "guard", position: p(265, 155) },
  { facilityId: "city", role: "main", position: p(290, 105) },
  { facilityId: "pass", role: "main", position: p(280, 285) },
];

const snow = plan(
  "雪山—草地：绕开松潘封锁",
  "南段越夹金山至达维会合；北段从毛儿盖穿草地到班佑/巴西。松潘封锁位于东侧，东北包座通路由友军打通。",
  "snow",
  p(165, 345),
  p(175, 55),
  "highland",
);
snow.map.rivers = [
  line("岷江上游方向", 3, [
    [335, 0],
    [315, 100],
    [340, 175],
    [315, 240],
    [345, 320],
    [330, 384],
  ]),
  line("草地水系", 2, [
    [0, 135],
    [90, 125],
    [160, 145],
    [245, 110],
    [315, 100],
  ]),
];
snow.map.crossings = [
  crossing("grass-ford", "草地浅渡", "ford", [162, 160], [160, 126]),
];
snow.map.roads = [
  line("雪山会师与北上路线", 5, [
    [165, 345],
    [135, 290],
    [165, 245],
    [150, 205],
    [125, 175],
    [162, 160],
    [160, 126],
    [175, 55],
  ]),
  line("东侧山间绕路", 3, [
    [165, 245],
    [220, 215],
    [235, 165],
    [245, 110],
    [210, 75],
    [175, 55],
  ]),
];
snow.map.landmarks = [
  land("夹金山", 130, 300, "ridge"),
  land("达维会合地", 165, 245),
  land("毛儿盖", 125, 175),
  land("松潘封锁方向", 320, 180, "battle"),
  land("班佑/巴西", 175, 55),
  land("包座友军战线", 270, 55, "note"),
  land("草地湿地", 85, 105, "ridge"),
];
snow.map.checkpoints = [
  zone("dawai", "达维会合地域", 135, 225, 65, 55),
  zone("maoergai", "毛儿盖草地入口", 90, 150, 75, 55),
];
snow.map.objectives = [zone("grass-exit", "班佑/巴西接应区", 130, 20, 110, 65)];
snow.terrain = [
  area("hill", [
    [0, 0],
    [384, 0],
    [384, 384],
    [0, 384],
  ]),
  area("mountain", [
    [0, 230],
    [75, 210],
    [135, 270],
    [125, 325],
    [85, 384],
    [0, 384],
  ]),
  area("mountain", [
    [210, 265],
    [270, 225],
    [330, 290],
    [384, 384],
    [215, 384],
  ]),
  area("marsh", [
    [0, 30],
    [115, 25],
    [145, 80],
    [225, 65],
    [280, 110],
    [245, 170],
    [155, 185],
    [70, 165],
    [0, 195],
  ]),
  area("forest", [
    [245, 165],
    [310, 130],
    [350, 210],
    [310, 270],
    [250, 235],
  ]),
];
snow.enemySites = [
  { facilityId: "pass", role: "guard", position: p(315, 190) },
  { facilityId: "pass", role: "guard", position: p(300, 220) },
];

const laz = plan(
  "腊子口：狭口木桥与侧翼攀登",
  "腊子河从狭口穿出，两侧山崖压住木桥；东侧山腰守备高点可由狭窄迂回路接近，正面与侧翼相互配合。",
  "laz",
  p(165, 330),
  p(210, 85),
  "highland",
);
laz.map.rivers = [
  line("腊子河", 4, [
    [235, 0],
    [225, 70],
    [210, 130],
    [195, 180],
    [190, 240],
    [155, 300],
    [145, 384],
  ]),
];
laz.map.crossings = [
  crossing("lazi-bridge", "腊子口木桥", "bridge", [176, 180], [212, 180]),
  crossing("lazi-upper", "上游攀越浅渡", "ford", [210, 95], [243, 95]),
];
laz.map.roads = [
  line("正面狭口", 5, [
    [165, 330],
    [210, 270],
    [212, 180],
    [176, 180],
    [185, 150],
    [210, 85],
  ]),
  line("东侧攀登小路", 2, [
    [165, 330],
    [250, 295],
    [295, 245],
    [280, 190],
    [265, 145],
    [243, 95],
    [210, 95],
    [210, 85],
  ]),
];
laz.map.landmarks = [
  land("腊子口", 193, 175, "battle"),
  land("东侧碉堡高地", 254, 152, "battle"),
  land("侧翼攀登路线", 292, 245, "note"),
  land("北上通道", 210, 65),
  land("岷山山崖", 65, 180, "ridge"),
];
laz.terrain = [
  area("mountain", [
    [0, 0],
    [175, 0],
    [185, 135],
    [160, 190],
    [160, 260],
    [100, 384],
    [0, 384],
  ]),
  area("mountain", [
    [245, 0],
    [384, 0],
    [384, 384],
    [275, 384],
    [235, 285],
    [225, 225],
    [250, 155],
  ]),
  area("hill", [
    [180, 65],
    [265, 60],
    [280, 150],
    [240, 215],
    [195, 150],
  ]),
  area("forest", [
    [260, 245],
    [340, 220],
    [360, 335],
    [300, 360],
  ]),
];
laz.enemySites = [
  { facilityId: "north", role: "guard", position: p(222, 174) },
  { facilityId: "city", role: "guard", position: p(218, 108) },
  { facilityId: "pass", role: "guard", position: p(251, 151) },
  { facilityId: "city", role: "main", position: p(255, 70) },
];

const wuqi = plan(
  "吴起：河谷设防与切尾巴",
  "到达吴起后，利用头道川、二道川等川道和山梁阻击尾追骑兵。这里是黄土河谷，不是再渡一条大江。",
  "wuqi",
  p(95, 295),
  p(225, 160),
  "loess",
);
wuqi.map.rivers = [
  line("洛河", 2, [
    [140, 0],
    [170, 70],
    [225, 160],
    [265, 215],
    [320, 280],
    [384, 325],
  ]),
  line("二道川沟道", 1, [
    [0, 310],
    [95, 295],
    [160, 225],
    [225, 160],
  ]),
  line("头道川沟道", 1, [
    [0, 200],
    [70, 190],
    [140, 175],
    [225, 160],
  ]),
];
wuqi.map.crossings = [
  crossing("wuqi-ford", "吴起浅渡", "ford", [205, 166], [235, 140]),
];
wuqi.map.roads = [
  line("到达吴起", 6, [
    [95, 295],
    [145, 245],
    [185, 205],
    [205, 166],
    [235, 140],
    [225, 160],
  ]),
  line("二道川阻击路", 5, [
    [0, 310],
    [95, 295],
    [160, 225],
    [185, 205],
  ]),
  line("头道川尾追路", 5, [
    [0, 200],
    [70, 190],
    [140, 175],
    [185, 175],
    [205, 166],
  ]),
];
wuqi.map.landmarks = [
  land("吴起镇", 225, 160),
  land("二道川", 115, 270),
  land("头道川", 85, 183),
  land("平台山/胜利山", 145, 130, "ridge"),
  land("三道川方向", 285, 100, "note"),
  land("尾追来路", 30, 330, "note"),
];
wuqi.map.objectives = [zone("wuqi-town", "吴起镇守备地域", 185, 125, 85, 75)];
wuqi.terrain = [
  area("hill", [
    [0, 0],
    [384, 0],
    [384, 384],
    [0, 384],
  ]),
  area("mountain", [
    [20, 15],
    [145, 0],
    [150, 110],
    [125, 145],
    [45, 130],
  ]),
  area("mountain", [
    [15, 230],
    [70, 225],
    [115, 255],
    [65, 300],
    [10, 285],
  ]),
  area("hill", [
    [225, 225],
    [315, 195],
    [384, 225],
    [384, 384],
    [255, 350],
  ]),
];
wuqi.enemySites = [
  { facilityId: "city", role: "main", position: p(65, 310) },
  { facilityId: "city", role: "main", position: p(70, 190) },
  { facilityId: "city", role: "flank", position: p(125, 305) },
  { facilityId: "city", role: "main", position: p(145, 185) },
];

export const historicalBattlefields: Record<string, BattlefieldPlan> = {
  ruijin: yudu,
  xiangjiang: xiang,
  zunyi,
  chishui1: c1,
  chishui2: c2,
  chishui3: c3,
  chishui4: c4,
  jinsha,
  dadu,
  luding,
  snow,
  lazikou: laz,
  wuqi,
};
