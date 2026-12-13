import fs from "node:fs";
import { createWorld } from "../src/core/world";
import { serialize, deserialize } from "../src/persistence/save";
const w = createWorld("lm-ruijin");
let i = 0;
for (const a of w.armies.filter((a) => a.factionId === "sheng")) {
  a.position =
    a.id === "lm-column1" ? { x: 130, y: 273 } : { x: 100 + i++ * 8, y: 315 };
}
const data = serialize(w);
deserialize(data);
fs.mkdirSync(".superpowers/v21-ui", { recursive: true });
fs.writeFileSync(".superpowers/v21-ui/march-near.save.json", data);
console.log("长征接近完成的真实战争卷宗夹具已验证");
