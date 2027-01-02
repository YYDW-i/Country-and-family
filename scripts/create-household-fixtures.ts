import { startPath } from "../src/career/origins";
import { familyAction, playEncounter } from "../src/career/life";
import { answer } from "../tests/studyPath";
import { admit, plan, journey, idle } from "../src/career/journey";
import { advanceFullMonth } from "../src/career/fullCareer";
import { fullFixture } from "./create-full-fixtures";
import { readFileSync, writeFileSync } from "node:fs";
import type { CareerState } from "../src/career/types";
const opts = {
  name: "陆青",
  gender: "male",
  background: "scholar",
  focus: "administration",
  seed: 8,
} as const;
function write(id: string, s: CareerState) {
  writeFileSync(".superpowers/free-full/ui/" + id + ".json", JSON.stringify(s));
}
write("shops", startPath(opts, "civil"));
write("month-two", advanceFullMonth(fullFixture(5), 1));
let advanced = fullFixture(5);
for (let i = 0; i < 12; i++)
  advanced = advanceFullMonth(advanced, advanced.month);
advanced.player.abilities.administration = 74;
advanced.player.trust = 92;
advanced.player.completedTasks = 70;
advanced.expansion!.government.reports.forEach((r) => {
  r.grade = "优";
  r.completed = 30;
  r.average = 90;
});
advanced.player.rankId = "rank-10";
write("ready-for-zhou", advanced);
let s = fullFixture(5);
const girl = s.people.find((x) => x.id === "person-6")!;
girl.trust = girl.affection = 90;
s = familyAction(playEncounter(s, girl.id, 0), "marry", girl.id);
s.rng = 42;
write("bride", s);
s = familyAction(s, "plan-child", "spouse-person-6");
s.expansion!.life.pregnancyDue = s.month + 1;
write("birth", s);
write(
  "camp-new",
  advanceFullMonth(
    JSON.parse(readFileSync(".superpowers/free-full/ui/command.json", "utf8")),
    JSON.parse(readFileSync(".superpowers/free-full/ui/command.json", "utf8"))
      .month,
  ),
);
s = startPath(opts, "civil");
for (let i = 0; i <= 10; i++) {
  if ([1, 3, 4, 7, 9, 10].includes(i)) {
    let exam = s;
    while (plan(exam).gap.some(Boolean))
      exam = answer(
        exam,
        0,
        plan(exam).gap.findIndex((x) => x > 0),
      );
    if (plan(exam).travel) exam = idle(journey(exam, "travel"), true);
    if (plan(exam).remaining) exam = journey(exam, "wait");
    write("exam" + i, admit(exam, plan(exam).dest));
  }
  s = answer(s);
}

import {
  field319,
  double319,
  office319,
  addForce,
} from "../tests/provinceFixture";
import { issueCampaign } from "../src/career/campaign";
write(
  "province-board",
  addForce(issueCampaign(office319(), { kind: "征召士兵", count: 6000 })),
);
write("province-live", field319("live"));
write("province-report", field319());
write("province-second", double319());
