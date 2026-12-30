import { startPath, prepare, concludePatrol } from "../src/career/origins";
import { play } from "../tests/frontierPlay";
import fs from "node:fs";
import { createFullCareer, advanceFullMonth } from "../src/career/fullCareer";
import { POSITIONS } from "../src/career/catalog";
import { onGovernmentAppointment } from "../src/career/government";
import { startMiniGame } from "../src/career/minigames";
import {
  applyMilitaryOffice,
  beginCareerBattle,
  startCareerBattle,
  stepCareerBattle,
  checkpointCareerBattle,
} from "../src/career/military";
import { serializeCareer } from "../src/career/persistence";
import type { CareerState } from "../src/career/types";
import type { DocketKind } from "../src/career/governmentTypes";
import type { MiniKind } from "../src/career/lifeTypes";
import type { Page } from "@playwright/test";

export function fullFixture(level = 0): CareerState {
  let s = createFullCareer({
    name: "沈观澜",
    gender: "female",
    background: "scholar",
    focus: "administration",
    seed: 73,
  });
  if (level) {
    s.player.positionId = POSITIONS[level].id;
    s.player.rankId = POSITIONS[level].rankId;
    s = onGovernmentAppointment(s);
  }
  return s;
}
export function docketFixture(kind: DocketKind): CareerState {
  let s = fullFixture(17);
  for (let i = 0; i < 6; i++) {
    const d = s.expansion!.government.dockets.find(
      (d) => d.month === s.month && d.kind === kind,
    );
    if (d) {
      s.ui.panel = "government";
      s.ui.draft.taskId = d.id;
      return s;
    }
    s = advanceFullMonth(s, s.month);
  }
  throw new Error(`未生成${kind}`);
}
export function gameFixture(kind: MiniKind): CareerState {
  let s = fullFixture();
  s = startMiniGame(s, s.expansion!.life.events[0].id, kind);
  s.ui.panel = "minigames";
  s.ui.draft.taskId = s.expansion!.life.minigames[0].id;
  return s;
}
export function battleFixture(): CareerState {
  let s = fullFixture(2);
  // 已满任期的合法测试履历；真实出征、权限及快照均走生产接口。
  for (let i = 0; i < 6; i++) s = advanceFullMonth(s, s.month);
  s.player.abilities.leadership = 50;
  s.player.trust = 60;
  s.player.discipline = 0;
  s = onGovernmentAppointment(applyMilitaryOffice(s, "command"));
  write("command", s);
  return beginCareerBattle(s);
}
const dir = ".superpowers/free-full/ui";
fs.mkdirSync(dir, { recursive: true });
const write = (name: string, s: CareerState) => {
  const save = serializeCareer(s);
  fs.writeFileSync(`${dir}/${name}.json`, JSON.stringify(s));
  fs.writeFileSync(`${dir}/${name}.save.json`, save);
};
for (const level of [0, 2, 5, 11, 13, 15, 16, 17])
  write(`full-${level}`, fullFixture(level));
for (const kind of [
  "priority",
  "evidence",
  "patrol",
  "engineering",
  "grain",
  "evaluation",
  "policy",
  "coordination",
  "council",
] as const)
  write(`docket-${kind}`, docketFixture(kind));
for (const kind of [
  "ledger",
  "water",
  "warehouse",
  "documents",
  "lantern",
  "pairs",
] as const)
  write(`game-${kind}`, gameFixture(kind));
write("battle", battleFixture());
{
  let s = startPath(
    {
      name: "沈知行",
      gender: "male",
      background: "soldier",
      focus: "leadership",
    },
    "martial",
  );
  s = prepare(s, "choice", 0);
  for (let j = 0; j < 3; j++) {
    s = prepare(s, "start");
    if (s.prologue?.path !== "martial" || !s.prologue.battle) throw Error();
    play(s.prologue.battle);
    s = concludePatrol(s);
  }
  write("patrol", prepare(prepare(s, "choice", 1), "start"));
}
write(
  "report",
  checkpointCareerBattle(
    stepCareerBattle(startCareerBattle(battleFixture()), 1800),
  ),
);
console.log("完整生涯UI夹具已校验并生成");
