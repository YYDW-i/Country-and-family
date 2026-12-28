import type { CareerPerson, CareerState } from "./types";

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
  return (
    !p.historical && heroines.find((h) => h.id === p.id && h.name === p.name)
  );
}
export const encounterId = (id: string) => "encounter-" + id;
export const hasEncounter = (s: CareerState, id: string) =>
  s.history.some((h) => h.kind === "interaction" && h.id === encounterId(id));
