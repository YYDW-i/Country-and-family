import fs from "node:fs";
import { createTraining } from "../src/systems/training";
import { serialize, deserialize } from "../src/persistence/save";
import { step } from "../src/core/engine";
import { issueOrder, issueAttack, issueSiteAttack } from "../src/core/commands";
import { activateSkill } from "../src/systems/tactics";
import { updateIntelligence } from "../src/systems/intelligence";
// Real siege with a delayed relief column. Save before the final capture so the UI finishes the battle.
const w = createTraining("dongan", "capture", 128, "easy");
w.phase = "battle";
w.economy!.bases.shuo.hp = 850;
w.armies = w.armies.filter((a) =>
  ["s0", "s1", "s2", "s3", "n0", "n1", "n2"].includes(a.id),
);
const slots = [
  [109, 55],
  [104, 52],
  [98, 55],
  [95, 48],
  [104, 40],
  [125, 55],
  [121, 44],
];
w.armies.forEach((a, i) => {
  a.position = { x: slots[i][0], y: slots[i][1] };
  issueOrder(w, a.factionId, [a.id], "defend");
});
updateIntelligence(w);
issueSiteAttack(w, "sheng", ["s0"], "city");
issueAttack(w, "sheng", ["s2"], "n0");
for (let t = 0; t < 140; t++) {
  if (t === 40) activateSkill(w, "sheng", ["s2"]);
  if (t === 80) issueAttack(w, "sheng", ["s3"], "n0", false, "charge");
  if (t === 130)
    issueOrder(w, "sheng", ["s1"], "forcedMarch", { x: 105, y: 62 });
  step(w);
}
const save = serialize(w);
deserialize(save);
for (let t = 0; t < 150 && !w.result; t++) step(w);
if (w.result?.winner !== "sheng") throw Error("攻城未完成");
fs.mkdirSync(".superpowers/v27-ui", { recursive: true });
fs.writeFileSync(".superpowers/v27-ui/siege.json", save);
