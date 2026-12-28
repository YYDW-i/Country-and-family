import { mkdirSync, writeFileSync } from "node:fs";
import { createRealm, beginBattle } from "../src/kingdoms/realm";
import { serialize } from "../src/persistence/save";
import { issueGarrison, issueSiteAttack } from "../src/core/commands";
mkdirSync("test-results", { recursive: true });
const r = createRealm("shu");
r.threat = { from: "长安", to: "汉中" };
const w = beginBattle(r, "长安", "汉中", true);
w.phase = "battle";
const gate = w.map.facilities.find((f) => f.id === "pass")!;
const a = w.armies[0];
a.position = { x: gate.position.x - 1.5, y: gate.position.y };
if (!issueGarrison(w, "sheng", [a.id], gate.id).ok)
  throw Error("进驻演练未能下令");
writeFileSync("test-results/v310-gate.json", serialize(w));
const siege = beginBattle(createRealm("shu"), "汉中", "长安");
siege.phase = "battle";
const city = siege.map.facilities.find((f) => f.id === "city")!;
const army = siege.armies[0];
army.position = { ...city.position };
siege.economy!.bases.shuo.hp = 1;
if (!issueSiteAttack(siege, "sheng", [army.id], city.id).ok)
  throw Error("占城演练未能下令");
writeFileSync("test-results/v310-city.json", serialize(siege));
