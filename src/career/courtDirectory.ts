import { RANKS } from "./catalog";
import { storyWoman } from "./encounters";
import {
  allDistricts,
  districts,
  fullOfficeName,
  policies,
  officeHall,
} from "./mandate";
import { officeJobs } from "./officePosts";
import type { CareerPerson, CareerState } from "./types";

export const categories = ["文官", "武官", "内廷", "地方", "府属"] as const;
type Category = (typeof categories)[number];
type Office = {
  title: string;
  rank: number;
  category: Category;
  department: string;
  location: string;
  core: boolean;
};
export type Seat = Office & {
  person?: CareerPerson;
  player?: boolean;
  since: number;
};
type List = [string, number][];
const cabinet: List = [
  ["宰相", 17],
  ["内阁首辅", 16],
  ["内阁次辅", 15],
  ["文渊阁大学士", 15],
  ["武英殿大学士", 15],
  ["文华殿大学士", 15],
  ["东阁大学士", 15],
];
const generalStaff: List = [
  ["大都督", 16],
  ["左都督", 15],
  ["右都督", 15],
  ["都督同知", 14],
  ["都督佥事", 12],
];
export function officeCatalog(s: CareerState) {
  const list: Office[] = [];
  function add(
    category: Category,
    department: string,
    core: List,
    regular: List = [],
    location = "京城",
  ) {
    for (const rows of [core, regular])
      for (const [title, rank] of rows)
        list.push({
          category,
          department,
          title,
          rank,
          core: rows === core,
          location,
        });
  }
  add("文官", "内阁", cabinet, [
    ["翰林学士", 9],
    ["中书舍人", 5],
  ]);
  for (const [name] of policies)
    add(
      "文官",
      name,
      [
        [name + "尚书", 16],
        [name + "左侍郎", 12],
        [name + "右侍郎", 12],
      ],
      [
        [name + "郎中", 9],
        [name + "员外郎", 8],
        [name + "主事", 7],
        [name + "司务", 0],
      ],
    );
  add(
    "文官",
    "大理寺",
    [
      ["大理寺卿", 13],
      ["大理寺左少卿", 11],
      ["大理寺右少卿", 11],
    ],
    [
      ["大理寺丞", 9],
      ["大理寺评事", 5],
    ],
  );
  add(
    "文官",
    "都察院",
    [
      ["左都御史", 15],
      ["右都御史", 15],
    ],
    [
      ["左副都御史", 13],
      ["监察御史", 5],
    ],
  );
  add("文官", "九卿诸司", [
    ["太常寺卿", 13],
    ["太仆寺卿", 12],
    ["鸿胪寺卿", 11],
    ["通政使", 13],
  ]);
  add("武官", "大都督府", generalStaff, [
    ["都督府经历", 8],
    ["都督府都事", 4],
  ]);
  add(
    "武官",
    "锦衣卫",
    [
      ["锦衣卫指挥使", 13],
      ["锦衣卫指挥同知", 12],
    ],
    [
      ["锦衣卫千户", 9],
      ["锦衣卫百户", 7],
    ],
  );
  add(
    "武官",
    "皇城禁军",
    [
      ["禁军统领", 14],
      ["禁军副统领", 12],
    ],
    [["御前侍卫", 7]],
  );
  for (const name of [
    "司礼监",
    "御马监",
    "印绶监",
    "尚宝监",
    "尚膳监",
    "尚衣监",
  ])
    add(
      "内廷",
      name,
      [[name + "掌印", 11]],
      [
        [name + "监丞", 9],
        [name + "典簿", 7],
      ],
    );
  add(
    "内廷",
    "东厂",
    [["东厂提督", 11]],
    [
      ["掌刑千户", 9],
      ["理刑百户", 7],
      ["掌班", 5],
    ],
  );
  add("地方", "督署", [["江西福建总督", 15]], [], "江西、福建");
  const counties = allDistricts(s);
  for (const province of new Set(counties.map((c) => c.province))) {
    const local = counties.filter((c) => c.province === province);
    const states = new Set(local.map((c) => c.stateName));
    add(
      "地方",
      province,
      [
        [province + "巡抚", 13],
        ...Array.from(states, (name): [string, number] => [name + "知州", 11]),
      ],
      local.map((c) => [c.name.replace(/县$/, "") + "县令", 5]),
      province,
    );
    add(
      "武官",
      province + "都司",
      [
        [province + "都指挥使", 15],
        [province + "总兵", 13],
      ],
      [
        [province + "副总兵", 12],
        [province + "参将", 11],
        [province + "游击将军", 10],
      ],
      province,
    );
  }
  return list;
}

// Stable identities for the national directory. Reading it must not draw from
// the story RNG or enlarge a legacy save's local encounter pool.
function official(s: CareerState, post: Office, i: number): CareerPerson {
  const surnames =
    "韩许林程柳郑何陈夏孙颜任薛陆邵沈罗叶贺范宋傅钱唐陶殷冯杨高谢梁向崔周尹邓吴方";
  const given = [
    "明远",
    "敬之",
    "之恒",
    "怀古",
    "仲文",
    "子和",
    "如松",
    "行舟",
    "思源",
    "文举",
    "士元",
    "廷玉",
  ];
  const n = Math.imul(s.seed + i + 1, 2654435761) >>> 0;
  const k = (s.seed + i * 71) % (surnames.length * given.length);
  const score = (offset: number) => 35 + ((n >>> offset) % 56);
  return {
    id: "court-" + post.title,
    name:
      surnames[k % surnames.length] + given[Math.floor(k / surnames.length)],
    historical: false,
    age: 25 + (n % 34) + Math.floor((s.month - 1) / 12),
    prototype: "",
    abilities: {
      learning: score(1),
      administration: score(5),
      leadership: score(9),
      social: score(13),
      insight: score(17),
    },
    trust: 30,
    affection: 20,
    personality: ["审慎", "直率", "温和", "果决"][n % 4],
    stance: ["民生", "军备", "文教"][n % 3],
    positionId: post.title,
    location: post.location,
    availableMonth: 1,
    met: false,
    specialty: post.department,
  };
}
export const isCourtAppointee = (s: CareerState, id: string) =>
  Object.values(s.expansion?.government?.parties?.appointments ?? {}).some(
    (x) => x.id === id,
  );

export function courtDirectory(s: CareerState): Seat[] {
  const { life, government: g } = s.expansion!;
  const staff = g.bureau?.staff ?? [];
  const jobs = officeJobs(s);
  const posts = officeCatalog(s);
  const appointments = g.parties?.appointments ?? {};
  const playerPost = fullOfficeName(s);
  const people = new Map(s.people.map((p) => [p.id, p]));
  const used = new Set([
    ...staff.map((r) => r.id),
    ...life.hires.map((r) => r.personId),
    ...Object.values(appointments).map((r) => r.id),
  ]);
  const attached = new Map(
    staff.filter((r) => r.job).map((r) => [r.job, r.id]),
  );
  const regulars = s.people.filter(
    (p) => p.id.startsWith("person-") && !storyWoman(p),
  );
  const incumbents = posts.map((post, i) => {
    const p = regulars[i] ?? official(s, post, i);
    people.set(p.id, p);
    return p;
  });
  const seen = new Set<string>();
  const result = posts.map((post, i): Seat => {
    const player = post.title === playerPost;
    const appointed = appointments[post.title];
    const member = attached.get(post.title);
    const original = incumbents[i];
    const person = player
      ? undefined
      : member
        ? people.get(member)
        : appointed
          ? people.get(appointed.id)
          : used.has(original.id) ||
              (i >= regulars.length && i % 4 === 2) ||
              original.availableMonth > s.month ||
              original.age < 18 ||
              life.family.some((r) => r.adultPersonId === original.id)
            ? undefined
            : original;
    if (person) seen.add(person.id);
    return {
      ...post,
      person,
      player,
      since: player
        ? g.termStartMonth
        : member
          ? (g.bureau?.appointed?.[member] ?? g.termStartMonth)
          : (appointed?.since ?? 1),
    };
  });
  // Keep existing named officials, heirs and advisers visible when a successor
  // is appointed or the player changes jurisdictions.
  const home = districts(s)[0].name;
  for (const p of people.values()) {
    if (seen.has(p.id) || p.availableMonth > s.month || p.age < 18) continue;
    const entry = staff.find((r) => r.id === p.id);
    const hire = life.hires.find((r) => r.personId === p.id);
    const retained = g.parties?.loyal.includes(p.id);
    if (
      !entry &&
      !hire &&
      !retained &&
      (!p.positionId ||
        p.id.startsWith("court-") ||
        storyWoman(p) ||
        life.family.some((r) => r.adultPersonId === p.id))
    )
      continue;
    const role = jobs.find((j) => j.name === entry?.job);
    const title =
      role?.name ||
      (hire
        ? hire.role === "general"
          ? "帐下将领"
          : "幕府参议"
        : entry
          ? "候调属员"
          : p.abilities.leadership >= 85
            ? "军府参赞"
            : "翰林待诏");
    result.push({
      category: "府属",
      department: entry ? officeHall(s) : hire ? "幕府" : "候补",
      title,
      rank: role?.rank ?? (entry ? -1 : 7),
      person: p,
      core: !!role,
      since: g.bureau?.appointed?.[p.id] ?? hire?.since ?? p.availableMonth,
      location: entry ? home : p.location,
    });
  }
  return result;
}
export const rankedPost = (seat: Seat) =>
  seat.title + (seat.rank < 0 ? "" : " · " + RANKS[seat.rank].name);
export const militarySeat = (seat: Seat) =>
  seat.category === "武官" ||
  seat.department === "兵部" ||
  /军府|将领|兵房|监军|粮官|副将/.test(seat.title);
