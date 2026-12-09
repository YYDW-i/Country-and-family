import { afterEach, expect, it, vi } from "vitest";
import { listSlots, loadSlot, saveSlot } from "../src/persistence/slots";
import { createWorld } from "../src/core/world";
const key = "shanhe-save-slots-v1";
afterEach(() => vi.unstubAllGlobals());
function storage(initial: string) {
  const values = new Map([[key, initial]]);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
  });
  return values;
}
it("目录损坏不得静默清空或覆盖既有数据", () => {
  for (const index of [
    "{invalid",
    "{}",
    "null",
    '[{"id":1}]',
    '[{"id":4,"name":"linchuan","date":"today","data":"broken"}]',
  ]) {
    const values = storage(index);
    expect(() => listSlots()).toThrow("目录");
    expect(() => saveSlot(1, createWorld())).toThrow("目录");
    expect(values.get(key)).toBe(index);
  }
});
it("坏存档读取失败仍保留原槽与其他卷宗，旧槽名无需模式迁移", () => {
  const index = JSON.stringify([
      { id: 1, name: "linchuan", date: "old", data: "broken" },
    ]),
    values = storage(index);
  expect(listSlots()[0].name).toBe("linchuan");
  expect(() => loadSlot(1)).toThrow("无法读取存档");
  expect(values.get(key)).toBe(index);
  saveSlot(2, createWorld());
  expect(listSlots().find((s) => s.id === 1)?.data).toBe("broken");
  expect(loadSlot(2)).toHaveProperty("mode", "training");
});
