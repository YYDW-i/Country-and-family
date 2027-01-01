import { spendStrength } from "./vitality";
import type { CareerState } from "./types";
import { clockIn } from "./workday";

type Statement = [person: string, object: string, testimony: string];
interface CaseFile {
  title: string;
  brief: string;
  statements: [Statement, Statement, Statement];
  findings: [string, string, string];
  proof: [number, number];
  answer: number;
  reason: string;
  after: string;
}
export const CASES: CaseFile[] = [
  {
    title: "渡口少了一箱茶",
    brief: "茶商在南渡口交了三箱春茶，到岸只剩两箱。船娘说从未收过第三箱。",
    statements: [
      [
        "茶商 · 孟九",
        "寄货单",
        "三箱的脚钱我都付了！看，寄货单上明明是三个朱圈。",
      ],
      [
        "船娘 · 阿芦",
        "船尾竹牌",
        "装船才烙船号。这张竹牌只烙了两记，第三格盖的是个『栈』字。",
      ],
      [
        "栈丁 · 小满",
        "留栈簿",
        "有只茶箱底板松了，今早还在栈中。箱上那只白鹤，正是孟家商记。",
      ],
    ],
    findings: [
      "责船家照价赔茶",
      "留栈待修，核记后补运",
      "三箱皆已交付，驳回诉状",
    ],
    proof: [1, 2],
    answer: 1,
    reason: "脚钱只证预付。竹牌与留栈簿相合，第三箱尚未离岸。",
    after: "孟九带着新钉好的茶箱来了，还捎了两包新茶请船娘吃。",
  },
  {
    title: "两家争一口老井",
    brief: "杜家砌墙把井围进自家后院，染坊掌柜坚持这口井是巷里公用的。",
    statements: [
      [
        "石匠 · 阿福",
        "井栏旧刻",
        "井沿下那排小字是『东巷七户共凿，永留汲道』。砌墙时我还问过。",
      ],
      [
        "杜家娘子",
        "宅地原契",
        "院子确实到了井边，但契尾另有小字，说临井须留三尺共道。",
      ],
      ["染坊掌柜", "水桶", "这桶在井旁放了十年，提梁让我磨得发亮了。"],
    ],
    findings: [
      "按契留出共道，七户照旧取水",
      "井在院内，归杜家独用",
      "责令染坊买下老井",
    ],
    proof: [0, 1],
    answer: 0,
    reason: "旧刻和原契都保留共用汲道。水桶的磨痕只能说明有人常来。",
    after: "巷口新开了一扇小门。清早第一担水，是杜家给邻家老人送去的。",
  },
  {
    title: "药铺的第二张欠条",
    brief:
      "寡居的沈婆婆拿出收据，药铺却又送来一张同额欠条。是旧账重讨，还是另赊一帖？",
    statements: [
      ["药铺学徒", "处方笺", "方子一样。掌柜说老病常犯，一个月抓两回也有。"],
      [
        "沈婆婆",
        "结清收据",
        "收据写着『结清辛字十六号』。左下角那片红印像半个葫芦。",
      ],
      [
        "药铺掌柜",
        "欠条存根",
        "欠条也是辛字十六号。贴上收据，两片红印恰能合成一只葫芦。",
      ],
    ],
    findings: ["按两次取药收款", "双方各让一半", "同一旧债，销去欠条"],
    proof: [1, 2],
    answer: 2,
    reason: "单号一致，骑缝印亦吻合，收据结清的正是这张欠条。",
    after: "学徒把结清的存根都穿上红线，柜上再没送出过重单。",
  },
  {
    title: "雪夜当铺的棉袄",
    brief:
      "一件蓝袄赎出后，顾客坚持里头的银扣被换成了木扣。当铺说入柜时就是木扣。",
    statements: [
      [
        "柜上朝奉",
        "入柜清单",
        "我记的是『木扣四枚，领破一处』。客人核过，在旁边按了手印。",
      ],
      [
        "赎衣人",
        "旧画像",
        "画像里爹穿着这件袄，领上银光闪闪，怎么会没有银扣？",
      ],
      [
        "裁缝 · 徐娘",
        "改衣簿",
        "典当前两日，我替他拆银扣、换木扣。拆下的银扣，他拿去换米了。",
      ],
    ],
    findings: [
      "银扣入柜前已拆，驳回索赔",
      "按画像赔付银扣",
      "扣下棉袄，待雪化再查",
    ],
    proof: [0, 2],
    answer: 0,
    reason: "改衣日期早于入柜，清单记载相符。画像只见旧貌。",
    after: "赎衣人从旧米袋里翻出当日的银扣收票，来柜上赔了礼。",
  },
  {
    title: "夜半谁敲了更鼓",
    brief: "街坊听见连敲三通，都说更夫误报时辰，害得磨坊提前开了门。",
    statements: [
      [
        "当值更夫",
        "更鼓旧例",
        "报更用梆子。三通急鼓，是河堤涨水、催人收船的信号。",
      ],
      [
        "磨坊东家",
        "开磨簿",
        "我听见三阵鼓才喊徒弟起身。谁知道那时还没到三更！",
      ],
      ["水驿驿卒", "水尺记", "二更末，水漫过红线，驿丞让我跑去鼓楼传讯。"],
    ],
    findings: [
      "更夫报错时辰，罚俸",
      "磨坊听错，今夜并无鼓声",
      "急鼓示汛，重贴汛期告示",
    ],
    proof: [0, 2],
    answer: 2,
    reason: "水尺记载的警情正合急鼓旧例。鼓声属实，却不是报更。",
    after: "新告示下画了三面小鼓。连河边玩耍的孩子也会背急鼓的意思了。",
  },
  {
    title: "谁家的花狸猫",
    brief: "两家都拿得出喂猫的碗。小猫却在堂上睡熟了，谁也不肯跟。",
    statements: [
      ["酒肆小二", "鱼骨碟", "每日打烊它便来讨鱼，在店里住得比我还熟。"],
      [
        "绣娘 · 巧儿",
        "幼猫小像",
        "它是我家花娘生的。你看，它左后爪有六趾，爪心一颗黑痣。",
      ],
      [
        "里正",
        "验看记录",
        "验过了，左后爪确是六趾有痣。去年春天我还见过巧儿抱着它去看郎中。",
      ],
    ],
    findings: [
      "判给每日喂鱼的酒肆",
      "凭独有爪印认领，交还绣娘",
      "两家轮流关养",
    ],
    proof: [1, 2],
    answer: 1,
    reason: "幼猫小像的罕见特征与验看记录吻合。讨鱼只能说明贪嘴。",
    after: "猫回了绣坊，却仍每日准时到酒肆。小二笑称这叫『走亲戚』。",
  },
  {
    title: "桥头摊位两块牌",
    brief:
      "卖梨的和卖伞的都领了桥头甲字牌。两人一早把摊车堵在桥上，谁也不让谁。",
    statements: [
      [
        "梨贩",
        "木牌背面",
        "正面都是甲字，背面我这块刻了朝阳，他那块刻了弯月。",
      ],
      [
        "市吏",
        "分时图册",
        "朝阳牌管早市，月牙牌管晚市。两市交接，听午鼓为准。",
      ],
      ["伞匠", "缴费票", "我的摊钱一文没少交，比梨贩还早三天。"],
    ],
    findings: ["先缴费者独占", "两人各占半条桥面", "照牌分时，午鼓换摊"],
    proof: [0, 1],
    answer: 2,
    reason: "图册解明了两牌的刻纹。缴费先后不改变时段。",
    after: "午鼓一响，伞匠帮梨贩推车下桥，换来一颗脆梨。",
  },
  {
    title: "祠堂里消失的戏银",
    brief: "戏班唱罢却没领到酬银。族老坚持已经交给了班主，拿出了一张收条。",
    statements: [
      [
        "族老",
        "收条原件",
        "上头明明写着『收戏银一封』。末尾落款是『代存人周三』。",
      ],
      [
        "班主",
        "戏班名册",
        "我姓周，行三，班里人也喊我周三。可我没写过这张条子。",
      ],
      [
        "祠堂司库",
        "寄存木匣",
        "司库也姓周排行第三。昨晚收的戏银还封在匣中，收条存根也在。",
      ],
    ],
    findings: [
      "银在祠堂代存，当面交割",
      "凭姓名认定班主已领",
      "令族老再付一份酬银",
    ],
    proof: [0, 2],
    answer: 0,
    reason: "收条明写代存，匣中原封和存根相互印证。两位周三并非一人。",
    after: "戏班加演一折《双周记》，两个周三坐在台下笑得最响。",
  },
];

export interface Hearing {
  month: number;
  questioned: number[];
  pins: number[];
  finding: number | null;
  filed: boolean;
}
export const caseFor = (month: number) => CASES[(month - 1) % CASES.length];
export function hearingFor(s: CareerState): Hearing {
  return (
    s.expansion!.government.hearings?.find((h) => h.month === s.month) ?? {
      month: s.month,
      questioned: [],
      pins: [],
      finding: null,
      filed: false,
    }
  );
}
const validIndex = (n: number) => Number.isInteger(n) && n >= 0 && n < 3;
export function validateHearings(all: Hearing[] | undefined, month: number) {
  if (all === undefined) return;
  const validList = (v: number[], limit: number) =>
    Array.isArray(v) &&
    v.length <= limit &&
    new Set(v).size === v.length &&
    v.every(validIndex);
  if (
    !Array.isArray(all) ||
    new Set(all.map((h) => h.month)).size !== all.length ||
    all.some(
      (h) =>
        !Number.isSafeInteger(h.month) ||
        h.month < 1 ||
        h.month > month ||
        !validList(h.questioned, 3) ||
        !validList(h.pins, 2) ||
        !h.pins.every((i) => h.questioned.includes(i)) ||
        !(h.finding === null || validIndex(h.finding)) ||
        typeof h.filed !== "boolean" ||
        (h.filed && (h.finding === null || h.pins.length !== 2)),
    )
  )
    throw Error("讼案问供记录无效");
}
export function ruling(h: Hearing) {
  const c = caseFor(h.month);
  return h.finding !== c.answer
    ? "退回复审"
    : c.proof.every((i) => h.pins.includes(i))
      ? "据实采纳"
      : "补证后采纳";
}
type Move = { type: "ask" | "pin" | "find"; index: number } | { type: "file" };
export function hearCase(state: CareerState, move: Move) {
  if (
    !state.player.positionId ||
    !state.expansion ||
    state.expansion.life.ending ||
    state.expansion.military.pending
  )
    throw Error("当前不能受理讼案");
  const govt = state.expansion.government;
  if (govt.locationId !== govt.officeLocationId)
    throw Error("请先返回任职地问案");
  if (hearingFor(state).filed) return state;
  const s = structuredClone(state),
    g = s.expansion!.government,
    h = hearingFor(s);
  const list = (g.hearings ??= []);
  if (!list.includes(h)) list.push(h);
  if (move.type !== "file") {
    const i = move.index;
    if (!validIndex(i)) throw Error("案中无此人");
    if (move.type === "ask" && !h.questioned.includes(i)) h.questioned.push(i);
    if (move.type === "pin") {
      if (!h.questioned.includes(i)) throw Error("须先询问");
      if (h.pins.includes(i)) h.pins = h.pins.filter((n) => n !== i);
      else if (h.pins.length < 2) h.pins.push(i);
      else throw Error("先撤下一条旁证");
    }
    if (move.type === "find") h.finding = i;
    return s;
  }
  if (h.pins.length !== 2 || h.finding === null)
    throw Error("请选两份证据与一项意见");
  clockIn(s);
  spendStrength(s, 4);
  h.filed = true;
  const result = ruling(h),
    good = result === "据实采纳",
    c = caseFor(s.month);
  if (good && g.bureau?.audience?.ids.includes("hearing")) {
    s.player.completedTasks++;
    s.history.push({
      id: "audience-case-" + s.month,
      kind: "task",
      month: s.month,
      text: "堂审办结 · " + c.title,
    });
  }
  s.player.trust = Math.max(
    0,
    Math.min(100, s.player.trust + (good ? 2 : result === "退回复审" ? -1 : 0)),
  );
  s.player.abilities.insight = Math.min(
    100,
    s.player.abilities.insight + (good ? 2 : 1),
  );
  s.history.push({
    id: "hearing-" + s.month,
    kind: "task",
    month: s.month,
    text: "听讼《" + c.title + "》 · " + result + "。" + c.reason,
  });
  return s;
}
