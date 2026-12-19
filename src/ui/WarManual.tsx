import { version } from "../../package.json";
import { useRef, useState, useEffect } from "react";
import { BookOpen, Search, ChevronRight, Shield, Flag } from "lucide-react";
import units from "../../data/units.json";
import balance from "../../data/balance.json";
import {
  COST,
  CONVOY_INTERVAL,
  CONVOY_SPEED,
  INTERCEPT_RADIUS,
  FORT_BUILD_TICKS,
  FORT_HP,
  HQ_HP,
  FORT_DEFENSE,
} from "../systems/economy";
import { terrainSpeed } from "../systems/map";

const pct = (n: number) => `${Math.round((n - 1) * 100)}%`;
type Chapter = {
  id: string;
  title: string;
  subtitle: string;
  lead: string;
  rules: { title: string; text: string }[];
};
const multiplayer: Chapter = {
  id: "duel",
  title: "双人联机",
  subtitle: "ONLINE DUEL",
  lead: "一局两人。双方确认或 60 秒到时即开战，全程固定 2×。打开任何面板都不会暂停。",
  rules: [
    {
      title: "创建房间与加入",
      text: "战场训练营 → 联机模式。房主选剧本与地图，将六位房间码发给同版本的朋友。自绘地图自动随局传送。仅向信任的朋友分享房间码。退出或连接中断将结束本局，不能读档续战。",
    },
    {
      title: "东西分兵",
      text: "房主在西，客方在东。双方都以青色显示自己的部队、主营和粮车，朱色表示对方。地图保持北朝上。右键部署，确认后锁定本方位置，等待对方。标准图西军 x≤48，东军 x≥80，双方 y 为 12～116。大型图坐标加倍。",
    },
    {
      title: "对战胜负",
      text: "攻占比谁先拿下对方主营，限 14 日。死守由房主守住指定据点 10 日，客方须在期限内攻克。全歼限 30 日。攻占或全歼超时判和。任何剧本中一方兵力耗尽即败。",
    },
    {
      title: "战场时间",
      text: "现实 1 秒走 20 战场分钟。单机手册中按 1× 标明的时间在联机时减半。军令、粮道、招募和整编均实时结算，不启用对手 AI。",
    },
  ],
};
const chapters: Chapter[] = [
  {
    id: "start",
    title: "初入战场",
    subtitle: "FIRST STEPS",
    lead: "先暂停、观察，再下令。训练营允许自由试错，敌我遵循同一套战争规则。",
    rules: [
      {
        title: "完整训练流程",
        text: "战场训练营 → 单机模式。普通训练可独立选择地图、胜利方式、规模和难度，在军营切换我方与敌方，配置双方军队、初始金钱与每小时收入。每局独立结算。特殊剧本红军长征保留历史编制与连续剧情，可设双方军费。",
      },
      {
        title: "先整军，再部署",
        text: "普通训练可填写双方国号、我方军号和各军团番号。军旗与新募军团取国号末字。军营可设置六类兵种、1～100000整数人数、0～100%老兵比例和0～100训练度，不消耗资源和时间。老兵人数四舍五入；新配置常备兵经验18、老兵经验55，装备沿用原水平，番号/荣誉/战史保留。未修改的兵员档案不重建。战役中不能直接修改这些参数。",
      },
      {
        title: "新手四步",
        text: "暂停后用步兵防御掩护，弓弩保持距离，骑兵从侧后接近；观察军令栏确认每支军团的具体目标。保留一支能支援的部队，别等全军溃散才准备救援。",
      },
      {
        title: "时间尺度",
        text: "每步为 1 游戏分钟，1× 时每秒推进 10 分钟。单机速度可选0.5×、1×、2×、4×。暂停时不会行军、攻击、恢复、蓄力或触发支援，但可以布置军令。",
      },
    ],
  },
  {
    id: "orders",
    title: "操作与军令",
    subtitle: "COMMAND AND CONTROL",
    lead: "选择部队、指定对象、看清军令栏。每支军团独立记住自己的指令和目标。",
    rules: [
      {
        title: "合并与会合",
        text: "单选一军即可打开合并军团并选择同兵种对象。相距超过6格时可下令会合：前军原地防御，后军真实行军靠拢，单机战局保持暂停。到位后，再打开合并命名确认。会合只缩小这两军之间的预留间距，仍不能重叠、穿越山河或绕过其他友军。不可合并时面板显示具体原因。",
      },
      {
        title: "长征地图与敌情",
        text: "新版十三章各自按战史地理关系编绘，地图上北下南，桥、渡船与涉渡以不同符号表示，虚线框标记任务地域。点击定位目标查看下一处途经点或接应区域；作战简报提供地名、目标和资料链接。敌军只在实际视野中显示，暂未见敌并不表示地图无人。雪山草地可绕开东侧松潘封锁，吴起须守备并阻击尾追骑兵。旧卷宗保留原地形与原判定，转场采用新图。",
      },
      {
        title: "选择与编组",
        text: "左键选择我军；Shift点击叠加，Shift拖框多选；Ctrl+1～9保存编组，按对应数字选择。空地左拖、中键或右键拖动平移地图，滚轮缩放，F1～F4切换常用图层，单机空格暂停/继续，Esc打开/关闭面板。",
      },
      {
        title: "行军、攻击与目标",
        text: "新训练右键地面打开地图指令，再选行军至此或前往埋伏。行军时按 Shift 加右键直接追加路径。部署和旧战局仍可直接右键下令。点击可见敌军或右侧敌军列表下达进攻或冲锋令。进攻还可直接点营寨和关隘，军令栏会显示锁定目标。",
      },
      {
        title: "自动接敌与追击",
        text: `待命或自动进攻军团发现${balance.vision.radius}格观察范围内的可见敌军，会自动接近、进攻并追击。明确的行军令最高优先，不被自动接敌替换，行军、急行军每段生效后100步（1×约10秒）停止自动攻击，提前到达也保留停火，之后可还击。手动改令立即生效；撤退也可脱离。手动指定目标及追加的具名军令优先；自动目标失去视野后可改打附近新敌军，手动目标只搜索最后位置。`,
      },
      {
        title: "防御、休整、撤退",
        text: "防御原地还击，敌人离开射程不追击；休整与撤退优先于自动追击，受到近身攻击仍可还击。交战中不能直接休整，先撤退脱离；撤退行军速度为通常速度×0.70。冲锋完成后转为普通进攻、继续追击。",
      },
      {
        title: "读懂兵阵",
        text: "地面三角箭头表示朝向；头顶显示番号、人数与兵力条。我方青色，敌方朱色。左侧军团列表显示余粮、组织与士气，余粮不超过两成、组织低于 40 或士气低于 50 时对应数字标红。己方兵力条按军团初始人数显示。敌方仅按已观测到的兵力基准显示，不读取隐藏的初始人数；初次发现一支残军也可能显示满条，判断战损应结合人数与情报等级。兵力条并非每个士兵的生命值，灰色半透明敌军是旧情报。",
      },
    ],
  },
  {
    id: "units",
    title: "兵种与火力",
    subtitle: "KNOW YOUR SOLDIERS",
    lead: "下表是当前配置的基础值。实际表现还受训练、经验、装备、士气、组织、体力、粮食和地形影响。",
    rules: [
      {
        title: "选兵思路",
        text: "轻步兵较灵活；重步兵攻防强、移动慢；长枪兵防御较高，射程略长；弓弩兵可远射但防御低；轻骑兵机动最快，重骑兵攻击最高。骑兵可冲锋，步兵与长枪可结防御方阵。",
      },
      {
        title: "克制的实际含义",
        text: "当前没有额外隐藏的“枪克骑×若干倍”等兵种克制倍率。枪兵守正面、弓弩远程支援、骑兵迂回，是基于射程、防御、速度、方阵、冲锋和侧背方向形成的战术优势。",
      },
      {
        title: "兵员档案与人数",
        text: `每组兵员保留训练、实战经验、装备与人数；经验≥40视为老兵。单军团参与伤害计算的人数容量上限为${balance.combat.capacity}，更多兵员主要增加持续作战与承受战损的能力，伤害不会无限按总人数成倍增长。`,
      },
      {
        title: "射程与还击",
        text: "每支军团每步选择一个可攻击目标，优先已指定的敌军，否则选择可打到的近敌；双方按旧状态同时计算再统一结算战损。弓弩能在近战射程外造成损失，步兵需继续接近才能还击。近战不能隔着河道打击，弓弩在射程内可以隔河射击。",
      },
    ],
  },
  {
    id: "ambush",
    title: "地形埋伏",
    subtitle: "WAIT IN SILENCE · STRIKE THE FLANK",
    lead: "提前把军团藏进山地或丛林，让敌军经过，再由你决定何时突然现身。",
    rules: [
      {
        title: "设伏位置与准备",
        text: `选择军团点击“埋伏”：已在丘陵山地/森林时就地设伏，否则右键这两种地形前往。到位准备${balance.ambush.preparationTicks / 10}秒（1×），当前或目标${balance.ambush.safeDistance}格内有已见敌军、正在交战或已溃散不能设伏；准备时近敌或受击会打断。陡峭山峰仍不可通行，不算可设伏的山地。`,
      },
      {
        title: "隐蔽待命",
        text: "准备完成显示“潜伏”：敌军与AI看不到实时位置、不能普通攻击；你仍可见半透明兵阵和潜伏标识。已被敌军发现过的位置会留下旧报，旧报不是实时跟踪。潜伏部队不会自动接敌/射击，不占领、不提供控制区或支援集结，但仍消耗粮食、可以观察。",
      },
      {
        title: "主动伏击侧翼",
        text: `敌军进入${balance.ambush.triggerDistance}格后，点击“伏击”再点具体敌军或右侧目标。军团立即现身，正常沿合法路线向敌侧翼接近，不瞬移。首次接触指定目标后${balance.ambush.impactTicks / 10}秒内，突袭伤害×1.30，并至少按侧击×${balance.combat.flankBonus.toFixed(2)}结算；若实际从背后打中，背击×1.25仍生效。加成只给指定目标，不叠加骑兵冲锋。`,
      },
      {
        title: "时限、取消与存档",
        text: `现身后${balance.ambush.approachTicks / 10}秒内需接敌，否则突袭资格失效，转普通攻击。敌军消灭/重新隐蔽也会结束突袭。点击“取消埋伏”立即现身并原地防御，改其他军令也解除潜伏。设伏/潜伏时须先取消才能分合，突袭分离只有前队保留、合并清除加成。保存保留准备、潜伏和突袭状态；暂停不会推进计时，进入下一战会清理。`,
      },
    ],
  },
  {
    id: "tactics",
    title: "攻防与战术",
    subtitle: "THE SHAPE OF BATTLE",
    lead: "朝向、阵形与冲锋可以改变同兵种交战结果。加成适用于双方，没有敌方专属伤害优势。",
    rules: [
      {
        title: "正面、侧翼与后背",
        text: `攻击敌军侧翼伤害 +${pct(balance.combat.flankBonus)}，攻击后背 +${pct(balance.combat.rearBonus)}。按攻击者相对敌军朝向的夹角判定：正面约±60°，后背约±60°，其余为侧翼。以目标军团地面朝向箭头为准。`,
      },
      {
        title: "步兵防御方阵",
        text: `轻步兵、重步兵、长枪兵执行防御，防御×${balance.combat.formationDefense.toFixed(2)}，相同条件下所受伤害约减少33%；弓弩与骑兵防守×${balance.combat.guardDefense.toFixed(2)}。防御不自动追击，换成其他军令即不再享受方阵。`,
      },
      {
        title: "急行军与避让",
        text: "选择急行军后右键选点，速度×1.6。实际移动时每游戏分钟体力−0.06、组织−0.025，耗粮×2.5。抵达后停止额外消耗。友军中心至少间隔3.6格，两军接敌至少间隔2格，狭路需依次通过。",
      },
      {
        title: "方阵推进与万箭齐发",
        text: "选中同技能军团点击即可发动，保持原军令。步兵和长枪兵方阵推进12秒，攻击×1.30、防御×1.40、速度×0.75，冷却45秒。与原地防御取高值。弓弩兵普攻12格，万箭齐发4秒内射程16格、攻击×1.80，冷却36秒。齐射还会打击主目标5格内、射程内的另外两军，各承受45%基础齐射火力，分别结算防御。技能时间均按1倍速，冷却从发动时计。",
      },
      {
        title: "长征部队战技",
        text: "步枪兵交替掩护10秒，射程9格、攻防×1.25，冷却40秒。机枪兵火力压制6秒，射程14格、攻击×1.55、速度×0.55，额外压制一军，冷却42秒。工兵破障突击8秒，攻防×1.35、速度×1.15，冷却42秒。骑乘步枪兵在11格外发动骑射突击，射程7格，沿用骑兵冲锋的蓄力和冷却规则。",
      },
      {
        title: "骑兵蓄力冲锋",
        text: `仅骑兵，需体力≥45、组织≥35、未陷入交战且冷却结束；与目标至少7格。蓄势${balance.charge.preparationTicks / 10}秒，实际助跑${balance.charge.runupDistance}格，冲锋行军速度×${balance.charge.speedMultiplier.toFixed(2)}，接敌伤害×${balance.charge.impactMultiplier.toFixed(2)}持续${balance.charge.impactTicks / 10}秒，消耗${balance.charge.staminaCost}体力，冷却${balance.charge.cooldownTicks / 10}秒。均为1×现实时间，暂停不积攒。`,
      },
      {
        title: "冲锋受阻与转向",
        text: "大于约60°的急转弯会重置助跑累计；没跑够就接敌会转入普通攻击，冲锋被取消或目标阵亡也不会永久卡在蓄势。军令栏显示蓄势、助跑、冲击和冷却。合并会中止冲锋，保留冷却，不给新兵团免费冲击。",
      },
      {
        title: "士气与追击",
        text: "士气以 100 为基准，每高低 1 点，攻击增减 0.85%。参与最后一击歼灭敌军的未溃军团士气加 12。追击可见的撤退或溃散敌军，每前进并靠近 1 格加 0.8，最高 130。撤退每走 1 格减 0.4。6 格内敌军从相对方向夹击或合围时，每 10 分钟减 0.4。休整不会消除超过 100 的士气。",
      },
      {
        title: "战斗状态的影响",
        text: "训练、经验、士气、组织、体力、随军粮食和兵员装备都会影响战斗力；受击损耗士气与组织，攻击或受击损耗体力。战损在各兵员组间按人数比例分配并保持整数，老兵也会阵亡。",
      },
    ],
  },
  {
    id: "terrain",
    title: "地形与站位",
    subtitle: "READ THE LAND",
    lead: "道路、林地、山丘与桥渡决定你在哪里能打、如何赶到战场。",
    rules: [
      {
        title: "地形移动倍率",
        text: `平地×${terrainSpeed.plain.toFixed(2)}、道路×${terrainSpeed.road.toFixed(2)}、丘陵×${terrainSpeed.hill.toFixed(2)}、森林×${terrainSpeed.forest.toFixed(2)}、沼泽×${terrainSpeed.marsh.toFixed(2)}、桥梁×${terrainSpeed.bridge.toFixed(2)}。山峰和河道不可通行，必须绕行或经桥渡河。体力也会影响速度。`,
      },
      {
        title: "地形防御",
        text: "守在森林防御×1.12，丘陵×1.18；沼泽防御×0.85，反而更脆弱；其他地形×1.00。地形防御与方阵等防御相乘，侧背/冲锋伤害也参与乘算。军费战局中，3格内能通往己方营城或关隘且建筑仍有耐久时，防御再乘1.35或1.65。",
      },
      {
        title: "友军占位与分散",
        text: `同阵营存活军团保持至少${balance.movement.friendlySeparation}格占位间隔；同点行军分散落位，目标预留间距${balance.movement.destinationSpacing}格，拥堵时绕行或等待，桥上需要排队。敌我可近距离接战。密集头顶信息会错层，缩放可帮助调度。`,
      },
      {
        title: "部署区与控制区",
        text: "单机和联机西军在西侧可通行区域部署，东军在对侧。西侧标准图 x≤48、y 为 12～116，大型图坐标加倍。部署不消耗战役时间。非溃散军团在周围8格形成控制区；双方重叠则争夺。溃军不提供控制。新训练按实际粮车运送和拦截结算。",
      },
    ],
  },
  {
    id: "rally",
    title: "溃散与集结",
    subtitle: "HOLD THE LINE",
    lead: "人数仍在，不代表还能战斗。及时把另一支可靠部队调来支援，能让残军重新拿起旗帜。",
    rules: [
      {
        title: "何时溃散",
        text: `接战或受击时，任一条件成立就溃散：士气低于${balance.combat.routMorale}、组织低于${balance.combat.routOrganization}，或剩余人数低于军团初始人数的${balance.combat.routStrengthRatio * 100}%。例如初始4000人，低于480人触发；正好480人不触发人数条件。新训练的携粮耗尽会立即溃散。只有收到粮车或友军送粮才能解除断粮。`,
      },
      {
        title: "什么是军团初始人数",
        text: "建军或自由军营明确配置人数时记录；跨战役继承不因战损降低。分离按人数分配此基准、合并相加。单场战损另行统计，不把初始基准变成每战幸存人数。缺少新字段的旧档沿用原存档现有基准，之后保持。",
      },
      {
        title: "友军支援重整",
        text: `有粮的溃军可重新集结。将另一支同阵营、存活、未溃散军团移动至${balance.rally.supportRadius}格内，且短地面路线不超过${balance.rally.maxPathLength}格，即自动支援：组织恢复到 ${balance.rally.organization}、士气恢复到 ${balance.rally.morale}。双方同规则。无需合并军团，不补人数、体力、粮食或装备。下一模拟步可接受军令并正常自动接敌。隔河不连通、敌军、溃散援军与覆灭部队不能提供有效支援。`,
      },
      {
        title: "为什么不会无限刷新",
        text: "同批援军持续在旁只帮助一次，不会每帧把士气刷回100；援军离开6格或溃散后再有效靠近，可再次支援，新援军也可以帮助。同一次跌破12%人数线只触发一次，重整后残军可以继续战斗；回到线以上再跌破会重新触发。士气、组织过低仍随时可能再次溃散。新战役重置本场记录，存读档不会清空记录。",
      },
      {
        title: "自然集结与失败",
        text: `没有援军时，保留原自然恢复：士气高于${balance.rally.naturalMorale}且组织高于${balance.rally.naturalOrganization}后自动恢复指挥；不会直接变为100士气。溃散时军令清空，停止主动攻击，无法分合，但仍会受到敌军攻击。新训练中，断粮溃散的军团仍可等待在途或可派出的粮车。`,
      },
    ],
  },
  {
    id: "supply",
    title: "补给与休整",
    subtitle: "KEEP YOUR ARMY ALIVE",
    lead: "粮食和完整的补给路线比单纯堆人数更可靠。",
    rules: [
      {
        title: "军费和押粮车",
        text: `每游戏小时结算收入。每 ${CONVOY_INTERVAL / 60} 小时按余粮从少到多发车，能装下一车或余粮不超过上限三成时才派送。每军同时限一辆。缺钱或大本营失守会停发。单选军团后可在左下方提前发车。敌军会调兵回防或收复大本营。`,
      },
      {
        title: "规划粮道与劫粮",
        text: `打开补给视图查看粮道。点“规划粮道”进入编辑，单机自动暂停，左键设最多 8 个途经点，下次发车生效。自动寻路可清除途经点。右键菜单和粮道面板可对单军断粮或恢复供粮。停运保留粮道，已发车辆继续前行。粮车每游戏分钟走 ${CONVOY_SPEED} 格。${INTERCEPT_RADIUS} 格内可达、未溃散且未隐蔽的敌军可以截车。给 4000 人送半天粮共 2000 人日，2000 人截获可吃 1 天，8000 人截获则吃 0.25 天。接收量以携粮上限为限。`,
      },
      {
        title: "工事、招募和重整",
        text: `右键全图任意地点，花 ${COST.fort} 钱筑垒，左键拖动定向、松开施工。工期 ${FORT_BUILD_TICKS} 分钟，耐久 ${FORT_HP}。完工后沿线 1.8 格内友军防御 ×${FORT_DEFENSE}。2.5 格内敌军自动破坏，施工时也能被毁。普通训练自选兵种和人数，每 10 人 3 钱，费用向上取整。长征给大本营 8 格内原军团按人数补员。脱战且有粮时花 ${COST.reorganize} 钱重整。`,
      },
      {
        title: "携粮消耗与补充",
        text: `战前设携粮上限、每车补给天数和每千人每天粮价，默认 4 天、0.5 天、10 钱。每过 24 游戏小时消耗 1 天粮。发车时锁定人日数（目标人数 × 每车天数），车费为人日数 × 粮价 ÷ 1000，向上取整。送达或截获时用人日数除以收粮军团现员，得到能吃的天数。`,
      },
      {
        title: "缺粮与饥饿",
        text: `余粮不足上限两成时士气和组织下降，耗尽后立即溃散，每分钟士气减 0.16、组织减 0.2，每小时损失现员的 1%，两项归零后每小时流失编制的 10%。选中缺粮军团，打开大本营，让 6 格内可达的友军送粮。送粮军至少保留上限的一成，按双方人数折算。无军费的旧档沿用设施供粮。`,
      },
      {
        title: "休整恢复",
        text: `体力为 0 时军团无法移动，恢复后继续原军令。停下且既未出击也未受击时自动休整，包括防御和埋伏，仍保留阵形或隐蔽。每游戏分钟体力恢复 ${balance.logistics.restPerMinute}，组织按该值的 65%、士气按 30% 恢复，休整只能将士气恢复到 100。余粮不足上限六成时仅按 35% 恢复。溃军基础恢复率为 0.012，断粮后无法休整。`,
      },
    ],
  },
  {
    id: "intel",
    title: "情报与难度",
    subtitle: "KNOW WHAT YOU CAN SEE",
    lead: "当前可见与最后已知是两回事。你的军团共享观察，敌军AI同样只能读取其阵营情报。",
    rules: [
      {
        title: "可见等级",
        text: `通常${balance.vision.radius}格内可发现敌军：${balance.vision.detailRadius}格内详细情报，${balance.vision.basicRadius}格内基础情报，更远为模糊。详细显示精确兵力、兵种与战术状态；基础兵力按500人档估计；模糊不显示确切人数与兵种。森林中有效观察距离缩短至75%。`,
      },
      {
        title: "旧报与设施",
        text: "敌军离开视野后，灰色旧报仅保留最后观测位置和时刻，不实时跟踪。消灭目标也须获得观测才能确认；设施归属同样需要情报。只允许点击当前可见敌军锁定新目标，旧报不能当成实时坐标。",
      },
      {
        title: "难度的差异",
        text: "初阵、争锋、名将分别按240、120、60模拟步重新决策AI任务（1×约24、12、6秒）。大本营每 30 步检查一次紧急回防需求。没有给敌方增加专属攻击、减伤或兵员素质倍率；双方都遵循军令校验、地形和观察规则。",
      },
    ],
  },
  {
    id: "formations",
    title: "分离与合并",
    subtitle: "ORGANIZE UNDER FIRE",
    lead: "战中用分合创造战术空间，战前仍使用简单免费军营。分合不会凭空制造兵员或状态。",
    rules: [
      {
        title: "分离前后队",
        text: "选择一支存活、未溃散的我军点击分离。单机窗口暂停，逐组分配人数与五项状态、命名前后番号；两队都至少1人。训练、经验、装备随兵员保留；前队保留位置、状态和完整军令，后队在可达后方空位出现并撤向我方军营。没有空位或路线则整笔拒绝。",
      },
      {
        title: "近距同兵种合并",
        text: "Shift选两支同兵种、未溃散我军，距离≤6格且地面短途可达，命名后合并。人数和初始人数基准相加；士气、组织、体力、粮食、军械储备按人数加权平均。任一交战则保留交战来源（含无显式军令的自动交战），敌军指向旧ID的军令同步更新。",
      },
      {
        title: "容量与时间",
        text: "番号1～24字，不能与现存军团重名。每军最多255兵员组，总军团最多128支、我方新分离最多120支。单机确认后保持暂停便于调度，取消恢复打开前状态。分合保留战史、荣誉、溃散及支援记录，不重置冲锋冷却。满编继承优先保留幸存者，默认增援受容量限制。",
      },
    ],
  },
  {
    id: "victory",
    title: "胜负、成长与存档",
    subtitle: "THE CAMPAIGN CONTINUES",
    lead: "先清守军，再破城防，最后进驻据点所在格。中立关隘可直接抢占。",
    rules: [
      {
        title: "攻打营寨、城池和关隘",
        text: "选军后右键建筑选择攻打，或点进攻后左键点建筑。目标栏的“攻打敌营”可直取敌方主营。锁定后先打守军。守方在据点 3 格内有能通达的部队时，城防不受损，破城也不能占领。溃散或断粮的守军仍须清除，未现身的伏兵不参与守城。守军撤离或被歼灭后，5 格内的攻方继续破防。每千人每游戏分钟造成1点损伤，不足千人按千人计，单军上限5，合计上限10。普通训练中的敌营受攻时，AI每两小时尝试花150钱增募500名长枪兵，受兵力、军费和空位限制。",
      },
      {
        title: "占领设施与收复",
        text: `营寨和城池耐久 ${HQ_HP}，关隘 900。中立关隘满耐久无主，先到关隘格的有粮、未溃散且已现身的军团直接接管，保留全部耐久。已有归属的据点耐久归零后，须有己方军团进驻据点所在格才能易帜。接管时恢复四分之一耐久，停战后每游戏分钟修复1点。丢失据点后须再次攻打才能收复。关隘不产钱、不发粮、不募兵。桥渡等普通设施需连续独占${balance.campaign.captureMinutes}分钟。`,
      },
      {
        title: "多营与军费",
        text: "战前收入由初始各营分摊。攻下敌营时接收该营收入和敌方当前军费的一份，份额按敌方当时拥有的营数平分。收复本营只转回该营收入。粮车只从己方原属大本营发出。主营失守即停发，已在途的粮车继续前进。可在己方原属分营募兵，攻下的敌营不提供粮草或新兵。",
      },
      {
        title: "普通训练胜负",
        text: "攻占要在 14 日内夺下敌城。死守要控制目标满 10 日，苍岭守隘，其他地图守大本营。全歼要在 30 日内消灭敌军全部兵力，溃散仍算存活。请以右侧目标为准。",
      },
      {
        title: "自绘地图与战役报告",
        text: "普通训练选图页可绘制和保存地图。两主营之外可增设双方分营和中立关隘，所有据点需连通且相隔至少8格，河流用桥梁贯通。战后点击战役报告，拖动曲线或按军令跳转，比较前后战损与估算胜率。模型根据双方实际兵力、战力、据点、耐久、目标与时限估算，变化包含同期行动。最多保留1600条记录，优先压缩整点采样。旧档从载入后开始记录。",
      },
      {
        title: "成长与继承",
        text: "存活且参战/受击的兵员按交战记录获得经验，未参战者不白拿胜利经验；战损、训练、经验与荣誉写入档案，一场战役只结算一次。长征与旧连续战役胜利后可继承幸存军团进入下一战，覆灭部队不免费复活。初始人数基准保留，每战战损重新统计，临时冲锋和本场集结记录重置。",
      },
      {
        title: "保存、导入与退出",
        text: "三个本地卷宗保存阶段、军令、随机状态和全部兵员档案，可导入/导出JSON。旧存档默认训练营，读取失败不覆盖原卷宗。战中返回主菜单先暂停，可选择保存后返回、不保存返回或取消；保存失败留在战场，取消恢复原时间状态。训练营战绩不转入待开发模式。",
      },
    ],
  },
  {
    id: "maneuver",
    title: "大地图与敌军战术",
    subtitle: "MANEUVER AND OPPOSITION",
    lead: "真实扩展行军空间，镜头远近不改变地图逻辑。",
    rules: [
      {
        title: "地图规模与导航",
        text: "普通训练新开局默认256×256（面积4倍），可选128×128；长征384×384（面积9倍）。拖动平移、滚轮缩放，右下缩略图点选定位；返回军团恢复近景，重置镜头看全图。旧档按原尺寸读取。",
      },
      {
        title: "军令最高优先",
        text: "行军保持路线，前10秒（1×）停火，随后可沿途还击；指定攻击锁定你选的目标，不被旁敌截停。Shift队列按序恢复；自动攻击只在未被手动军令约束时自行接敌追击。",
      },
      {
        title: "敌军决策",
        text: "敌军只读自己可见情报，可集火、包抄、守渡、撤退补给、山林设伏及10格主动伏击。600步后主队≥3000且14格无已见敌人时，可分25%机动支队；每原主队一次，支队不再分，阵营最多16支、全场128支。人数和战损基准守恒。",
      },
      {
        title: "恢复与伏兵",
        text: "弱军撤退后达到恢复阈值才重新出击，避免命令抖动；伏兵等待1200步未接敌会恢复机动，补给点失去后也会尝试脱离。没有额外阵营伤害加成；隐蔽军团不向敌军AI提供实时坐标。",
      },
    ],
  },
  {
    id: "long-march",
    title: "长征作战须知",
    subtitle: "THE LONG MARCH",
    lead: "史实框架，战术自由；从瑞金于都到吴起镇的中央红军主线。",
    rules: [
      {
        title: "史实与模拟",
        text: "13章含四次独立赤水渡河、金沙江、安顺场与泸定桥；时间、路线与建制有资料依据。地图比例、各单位人数、攻防、目标阈值和战果均为战术模拟，不冒充逐军团史实实力。简报和路线页可查看来源。",
      },
      {
        title: "目标与失败",
        text: "护送需两种纵队来源均有人员存活过河且60%开局模拟人数通过；普通渡河与自然险境需70%通过；突击需控制指定通路。可战主力不足40%、关键纵队来源覆灭或章内43200步超时失败。",
      },
      {
        title: "连续行军",
        text: "胜利后确认继续，伤亡与经验保留，转场扣除携粮上限的8%、体力-6，不自动补兵；长征禁用免费军营。兵员来源标记随分合保存，红八并五不刷人，红五红九后续分路不算战亡。",
      },
      {
        title: "近代兵阵与地理抽象",
        text: "步枪兵射程7格、机枪支援10格、工兵与纵队5格，均为简化射程。不是弓弩骑兵换名。山地、河谷与多通路提供机动空间；摆渡通路不模拟船只吞吐，非等比例地理测绘。",
      },
    ],
  },
];

function highlight(text: string, query: string) {
  const tokens =
    /(先打守军|中立关隘|城防不受损|只从己方原属大本营|立即溃散|自动休整|暂停|右键|左键|Shift|[×+−]?\d+(?:\.\d+)?(?:[～–]\d+)?\s*(?:%|×|格|步|秒|分钟|小时|天|日|钱|人)?)/g;
  const parts = query
    ? text.split(
        new RegExp(
          "(" + query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")",
          "gi",
        ),
      )
    : [text];
  return parts.map((part, i) =>
    i % 2 ? (
      <mark key={i}>{part}</mark>
    ) : (
      part
        .split(tokens)
        .map((t, j) => (j % 2 ? <strong key={j}>{t}</strong> : t))
    ),
  );
}

export function WarManual({
  onClose,
  online,
}: {
  online?: boolean;
  onClose: () => void;
}) {
  const pages = online
    ? [multiplayer, ...chapters]
    : [...chapters, multiplayer];
  const [chapter, setChapter] = useState(online ? "duel" : "start"),
    [query, setQuery] = useState("");
  const pane = useRef<HTMLDivElement>(null),
    needle = query.trim().toLowerCase();
  const shown = needle
    ? pages.filter((c) =>
        [
          c.title,
          c.lead,
          ...c.rules.flatMap((r) => [r.title, r.text]),
          ...(c.id === "units" ? Object.values(units).map((u) => u.name) : []),
        ]
          .join(" ")
          .toLowerCase()
          .includes(needle),
      )
    : pages.filter((c) => c.id === chapter);
  useEffect(() => {
    if (pane.current) pane.current.scrollTop = 0;
  }, [chapter, query]);
  return (
    <div className="war-manual">
      <span className="eyebrow">THE FIELD MANUAL · V{version}</span>
      <div className="manual-heading">
        <h2>
          <BookOpen size={28} />
          战争手册
        </h2>
        <span>
          <Flag size={14} />
          知兵，知势，知进退
        </span>
      </div>
      <p className="manual-intro">
        {online
          ? "双人联机 · 查阅时战局仍以 2× 运行，暂停与变速仅供单机使用。"
          : "查阅时战局暂停，关闭后恢复原来的时间状态。"}
      </p>
      <label className="manual-search">
        <Search size={17} />
        <input
          aria-label="搜索战争规则"
          placeholder="搜索规则，例如：骑兵、侧翼、补给、支援……"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button aria-label="清空规则搜索" onClick={() => setQuery("")}>
            ×
          </button>
        )}
      </label>
      <div className="manual-layout">
        <nav className="manual-navigation" aria-label="战争手册章节">
          {pages.map((c, i) => (
            <button
              key={c.id}
              aria-label={c.title}
              aria-pressed={!needle && c.id === chapter}
              onClick={() => {
                setQuery("");
                setChapter(c.id);
              }}
            >
              <small>{String(i + 1).padStart(2, "0")}</small>
              {c.title}
              <ChevronRight size={13} />
            </button>
          ))}
        </nav>
        <div
          className="manual-content"
          ref={pane}
          tabIndex={0}
          aria-label="战争规则正文"
        >
          {needle && (
            <div className="manual-result-count">
              搜索“{query.trim()}” · {shown.length}个相关章节
            </div>
          )}
          {!shown.length && (
            <div className="manual-empty">
              <Search size={32} />
              <h3>没有找到相关规则</h3>
              <p>试试“溃散”“防御”“弓弩”或“支援”。</p>
            </div>
          )}
          {shown.map((c) => (
            <article key={c.id}>
              <span className="eyebrow">{c.subtitle}</span>
              <h3>{highlight(c.title, needle)}</h3>
              <p className="manual-lead">{highlight(c.lead, needle)}</p>
              {c.id === "units" && (
                <div className="manual-table-wrap">
                  <table aria-label="兵种属性">
                    <thead>
                      <tr>
                        <th>兵种</th>
                        <th>攻击</th>
                        <th>防御</th>
                        <th>机动</th>
                        <th>射程/格</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.values(units).map((u) => (
                        <tr key={u.name}>
                          <td>{highlight(u.name, needle)}</td>
                          <td>{u.attack}</td>
                          <td>{u.defense}</td>
                          <td>{u.mobility}</td>
                          <td>{u.range}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {c.rules.map((r) => (
                <section key={r.title}>
                  <h4>
                    <Shield size={19} />
                    <span>{highlight(r.title, needle)}</span>
                  </h4>
                  <p>{highlight(r.text, needle)}</p>
                </section>
              ))}
              {c.id === "tactics" && (
                <details className="manual-formula">
                  <summary>展开进阶伤害与成长公式</summary>
                  <p>
                    基础战力 = min(人数,1400) × 兵种人数加权攻击 /100 ×
                    (0.55+训练×0.006) × (0.75+经验×0.005) ×
                    (1+(士气−100)×0.0085) × (0.30+组织×0.007) ×
                    (0.50+体力×0.005) × (0.50+携粮占比×0.50) ×
                    (0.70+兵员装备×0.003)。
                  </p>
                  <p>
                    每步伤害 = 基础战力 × 0.0012 ÷ (方阵/防守倍率 × 地形防御倍率
                    × 工事防御倍率 × 据点防御倍率) × 100/(50+目标兵种防御) ×
                    侧背倍率 × 战技攻击倍率 × 伏击倍率 ×
                    冲锋倍率。小数损伤累积后取整减员；每点计算伤害使目标士气-0.03、组织-0.045，交战体力每步-0.015。
                  </p>
                  <p>
                    参战经验增长 = min(12,√交战步数/8) ×
                    (1−原经验/100)，只对存活参战组结算。移动速度还受兵种机动、地形和体力共同影响。
                  </p>
                </details>
              )}
            </article>
          ))}
        </div>
      </div>
      <footer className="manual-footer">
        <span>红字为规则要点 · 金色为搜索结果</span>
        <button className="primary-button" onClick={onClose}>
          返回战场
          <ChevronRight size={16} />
        </button>
      </footer>
    </div>
  );
}
