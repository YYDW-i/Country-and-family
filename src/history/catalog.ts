import ancient from "../../data/scenarios.json";
export interface MarchStage {
  id: string;
  name: string;
  date: string;
  region: string;
  brief: string;
  lesson: string;
  goal: "escort" | "cross" | "assault" | "endure" | "defend";
  river: string;
  crossings: string[];
  westward: boolean;
  source: string;
  units: string;
  lon: number;
  lat: number;
}
const sources = {
  start: "https://www.81.mil.cn/yljnt_208627/lsda_208656/16376529.html",
  xiang: "https://www.mod.gov.cn/gfbw/gfjy_index/js_214151/4832563.html",
  chishui: "https://www.12371.cn/2021/10/21/ARTI1634810104798403.shtml",
  jinsha: "https://www.81.mil.cn/wh_208594/16336471.html",
  dadu: "https://www.mod.gov.cn/gfbw/gfjy_index/js_214151/4850116.html",
  route: "https://dangshi.people.com.cn/n1/2016/0901/c85037-28683887.html",
};
export const longMarchStages: MarchStage[] = [
  {
    id: "ruijin",
    name: "瑞金—于都出发",
    date: "1934.10.10—10.21",
    region: "中央苏区 · 赣南",
    brief:
      "主力从瑞金等地转移，在于都集结渡过贡江。五个军团掩护两个纵队，开始战略转移。史实出发总规模8.6万余人，地图人数为战术模拟。",
    lesson: "纵队缓行，前卫开路、后卫掩护；主力保存比歼敌更重要。",
    goal: "escort",
    river: "贡江",
    crossings: ["于都渡口", "贡江浮桥", "南侧渡口"],
    westward: false,
    source: sources.start,
    units: "红一、三、五、八、九军团；军委第一、第二野战纵队",
    lon: 115.4,
    lat: 25.95,
  },
  {
    id: "xiangjiang",
    name: "湘江战役",
    date: "1934.11.27—12.01",
    region: "桂北 · 湘江",
    brief:
      "在脚山铺、新圩、光华铺等地阻击，掩护中央机关和后续部队渡过第四道封锁线。史实付出惨重损失；本局不强制扣除固定人数。",
    lesson: "抢渡与阻击同时进行，避免把后卫和纵队一起拖入决战。",
    goal: "escort",
    river: "湘江",
    crossings: ["界首", "凤凰嘴", "光华铺通路"],
    westward: true,
    source: sources.xiang,
    units: "五个军团与军委纵队；湘军、桂军及中央军追堵部队",
    lon: 110.8,
    lat: 25.8,
  },
  {
    id: "zunyi",
    name: "突破乌江 · 遵义",
    date: "1935.01.01—01.17",
    region: "黔北 · 乌江",
    brief:
      "突破乌江，进占遵义；1月15日至17日召开遵义会议。此前红八军团番号撤销，余部并入红五军团。",
    lesson: "选择防御薄弱处突破，避免与强敌硬拼。",
    goal: "assault",
    river: "乌江",
    crossings: ["江界河渡口", "迂回渡口", "北侧通路"],
    westward: false,
    source: sources.route,
    units: "红一、三、五、九军团与中央纵队",
    lon: 106.9,
    lat: 27.7,
  },
  {
    id: "chishui1",
    name: "一渡赤水",
    date: "1935.01.29",
    region: "川黔边 · 土城",
    brief: "土城战斗后主动摆脱不利战局，从土城、元厚一带西渡赤水，进入川南。",
    lesson: "撤离交战、保存主力；行军令始终优先。",
    goal: "cross",
    river: "赤水河",
    crossings: ["土城", "元厚", "侧翼山路"],
    westward: true,
    source: sources.chishui,
    units: "红一、三、五、九军团与中央纵队",
    lon: 106.0,
    lat: 28.3,
  },
  {
    id: "chishui2",
    name: "二渡赤水 · 再战遵义",
    date: "1935.02.18—02.28",
    region: "黔北 · 太平渡",
    brief: "由太平渡、二郎滩等地东渡，回师黔北，夺娄山关、再占遵义。",
    lesson: "改变进军方向，集中优势突破局部。",
    goal: "assault",
    river: "赤水河",
    crossings: ["太平渡", "二郎滩", "黔北山路"],
    westward: false,
    source: sources.chishui,
    units: "红一、三、五、九军团与中央纵队",
    lon: 106.2,
    lat: 28.1,
  },
  {
    id: "chishui3",
    name: "三渡赤水",
    date: "1935.03.16—03.17",
    region: "黔北 · 茅台",
    brief: "由茅台及附近渡口西渡，佯向川南，调动敌军。",
    lesson: "利用敌方旧情报与追击方向，佯动牵敌。",
    goal: "cross",
    river: "赤水河",
    crossings: ["茅台渡口", "西侧渡口", "山间通路"],
    westward: true,
    source: sources.chishui,
    units: "红一、三、五、九军团与中央纵队",
    lon: 106.37,
    lat: 27.85,
  },
  {
    id: "chishui4",
    name: "四渡赤水",
    date: "1935.03.21—03.31",
    region: "川黔边 · 太平渡",
    brief:
      "由太平渡、二郎滩等地再次东渡，随即南渡乌江，向贵阳方向机动，跳出包围。",
    lesson: "快速转向与迂回，不恋战。此章完成第四次实际渡河任务。",
    goal: "cross",
    river: "赤水河",
    crossings: ["太平渡", "二郎滩", "九溪口方向"],
    westward: false,
    source: sources.chishui,
    units: "红一、三、五、九军团与中央纵队",
    lon: 106.3,
    lat: 28.15,
  },
  {
    id: "jinsha",
    name: "巧渡金沙江",
    date: "1935.05.03—05.09",
    region: "滇川边 · 皎平渡",
    brief:
      "主力集中皎平渡渡江，红五军团掩护；红九军团在外线牵制后另从树桔等处渡江，不把所有部队摆在同一渡口。",
    lesson: "控制渡口、掩护纵队，避免与追兵决战。渡口通路为摆渡的游戏抽象。",
    goal: "escort",
    river: "金沙江",
    crossings: ["皎平渡（摆渡）", "树桔方向（另渡）", "龙街方向"],
    westward: false,
    source: sources.jinsha,
    units: "红一、三、五军团、中央纵队；红九军团独立行动",
    lon: 102.4,
    lat: 26.3,
  },
  {
    id: "dadu",
    name: "强渡大渡河",
    date: "1935.05.24—05.25",
    region: "川西 · 安顺场",
    brief:
      "先遣红一军团第一师第一团袭占安顺场，在火力掩护和船工帮助下强渡。这里与随后泸定桥夺桥分别表现。",
    lesson: "火力掩护、突击队渡河夺取桥头，工兵渡口是抽象通路而非史实桥梁。",
    goal: "assault",
    river: "大渡河",
    crossings: ["安顺场（摆渡）", "北侧接近路", "南侧接近路"],
    westward: false,
    source: sources.dadu,
    units: "红一军团一师一团（先遣），后续主力；川军守备部队",
    lon: 102.3,
    lat: 29.25,
  },
  {
    id: "luding",
    name: "飞夺泸定桥",
    date: "1935.05.29",
    region: "川西 · 泸定",
    brief:
      "红一军团第二师第四团沿西岸急进，夺取泸定桥；东岸部队协同。以有限突击通路表现夺桥，不把全军直接瞬移过江。",
    lesson: "争取时间、掩护突击，夺桥后组织主力通过。",
    goal: "assault",
    river: "大渡河",
    crossings: ["泸定桥", "西岸山路", "东岸山路"],
    westward: false,
    source: sources.dadu,
    units: "红一军团二师四团（突击），红一师和干部团等协同",
    lon: 102.23,
    lat: 29.92,
  },
  {
    id: "snow",
    name: "雪山草地",
    date: "1935.06—08",
    region: "川西北 · 夹金山至草地",
    brief:
      "翻越雪山，与红四方面军会合，随后穿越草地。此章以中央红军主线模拟自然险阻，不编造双方必须交战的故事。",
    lesson: "分段行军、集中有限补给；深山与草地增加疲劳和粮食压力。",
    goal: "endure",
    river: "草地水系",
    crossings: ["山口", "草地通路", "补给接应点"],
    westward: false,
    source: sources.route,
    units: "中央红军主线；一、四方面军会合与后续分路另作史实说明",
    lon: 102.7,
    lat: 32.4,
  },
  {
    id: "lazikou",
    name: "突破腊子口",
    date: "1935.09.16—09.17",
    region: "甘南 · 腊子口",
    brief:
      "陕甘支队先遣红四团进攻腊子口，迂回攀登配合正面进攻，于17日拂晓突破。红五、红九军团未随同此次单独北上。",
    lesson: "正面牵制、侧翼迂回，突破山隘而非全歼追兵。",
    goal: "assault",
    river: "腊子河",
    crossings: ["腊子口通路", "侧翼攀登通路", "山间小路"],
    westward: false,
    source: sources.route,
    units: "陕甘支队及红四团先遣；地方守军",
    lon: 103.9,
    lat: 34.15,
  },
  {
    id: "wuqi",
    name: "吴起镇 · 到达与切尾巴",
    date: "1935.10.19—10.21",
    region: "陕北 · 吴起镇",
    brief:
      "10月19日中央红军到达吴起镇，21日阻击尾追骑兵。抵达与切尾巴分别叙述，1936年三大主力会师属于后续历史。",
    lesson: "保存骨干，完成最后行军；允许以自己的战损和补给结果抵达。",
    goal: "defend",
    river: "陕北河谷",
    crossings: ["北上通路", "吴起接应路", "后卫路线"],
    westward: false,
    source: sources.route,
    units: "陕甘支队第一、第二、第三纵队",
    lon: 108.17,
    lat: 36.93,
  },
];
export const marchScenarioId = (s: MarchStage) => `lm-${s.id}`;
export const marchStage = (id: string) =>
  longMarchStages.find((s) => marchScenarioId(s) === id);
export const allScenarios = [
  ...ancient,
  ...longMarchStages.map((s, i) => ({
    id: marchScenarioId(s),
    name: s.name,
    chapter: `长征${i + 1}`,
    region: s.region,
    subtitle: s.date,
    brief: s.brief,
    objective:
      s.goal === "defend"
        ? "控制吴起守备地域，阻击尾追骑兵并持续守备60秒（1×）"
        : s.goal === "escort"
          ? "护送纵队，保存主力"
          : s.goal === "assault"
            ? "夺取通路，打开前路"
            : s.goal === "endure"
              ? "走出险境，保存骨干"
              : "摆脱追堵，主力过河",
    kind: "capture",
    target: "city",
    limit: 43200,
    armyCount: i < 2 ? 7 : i < 11 ? 6 : 3,
  })),
];
