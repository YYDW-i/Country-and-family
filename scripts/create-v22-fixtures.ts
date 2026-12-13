import fs from "node:fs";
import { createWorld } from "../src/core/world";
import { serialize, deserialize } from "../src/persistence/save";
import { historicalBattlefields } from "../src/history/battlefields";
fs.mkdirSync(".superpowers/v22-ui", { recursive: true });
for (const id of Object.keys(historicalBattlefields)) {
  const w = createWorld(`lm-${id}`),
    data = serialize(w);
  deserialize(data);
  fs.writeFileSync(`.superpowers/v22-ui/${id}.save.json`, data);
}
console.log("十三章新版历史战场存档夹具已验证");
