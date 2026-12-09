import { expect, it } from "vitest";
import { createWorld } from "../src/core/world";
import { serialize, deserialize } from "../src/persistence/save";

it("V1.2 无模式存档和 schema0 旧档均默认归入训练营且保留阶段", () => {
  for (const phase of ["camp", "deployment", "battle", "report"] as const) {
    const w = createWorld();
    w.phase = phase;
    const legacy = { ...w, schemaVersion: 0 };
    delete (legacy as { mode?: string }).mode;
    const n = deserialize(JSON.stringify(legacy));
    expect(n).toHaveProperty("mode", "training");
    expect(n.phase).toBe(phase);
    expect(n.armies).toEqual(w.armies);
    expect(n.rng).toBe(w.rng);
  }
});
it("新训练档显式写模式且不升级信封与 schema，往返不丢状态", () => {
  const w = createWorld();
  const text = serialize(w), envelope = JSON.parse(text);
  expect(envelope.version).toBe(1);
  expect(JSON.parse(envelope.payload)).toHaveProperty("mode", "training");
  expect(deserialize(text)).toEqual(w);
});
it("占位模式和非法模式均不能作为训练存档加载", () => {
  for (const mode of ["history", "free", "unexpected", null]) {
    const legacy = { ...createWorld(), schemaVersion: 0, mode };
    expect(() => deserialize(JSON.stringify(legacy))).toThrow("模式");
  }
});
