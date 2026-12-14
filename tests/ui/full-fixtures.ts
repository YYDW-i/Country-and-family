import { readFileSync } from "node:fs";
import type { CareerState } from "../../src/career/types";
import type { DocketKind } from "../../src/career/governmentTypes";
import type { MiniKind } from "../../src/career/lifeTypes";
import type { Page } from "@playwright/test";

export function fullFixture(level = 0): CareerState {
  return JSON.parse(
    readFileSync(`.superpowers/free-full/ui/full-${level}.json`, "utf8"),
  );
}
export function docketFixture(kind: DocketKind): CareerState {
  return JSON.parse(
    readFileSync(`.superpowers/free-full/ui/docket-${kind}.json`, "utf8"),
  );
}
export function gameFixture(kind: MiniKind): CareerState {
  return JSON.parse(
    readFileSync(`.superpowers/free-full/ui/game-${kind}.json`, "utf8"),
  );
}
export function battleFixture(stage = "battle"): CareerState {
  return JSON.parse(
    readFileSync(`.superpowers/free-full/ui/${stage}.json`, "utf8"),
  );
}
export async function loadFull(page: Page, s: CareerState) {
  await page.goto("/");
  await page.getByRole("button", { name: "自由模式", exact: true }).click();
  await page.getByRole("button", { name: "读取生涯卷宗", exact: true }).click();
  const serialized = await page.evaluate(async (value) => {
    const modulePath = "/src/career/persistence.ts";
    const { serializeCareer } = await import(/* @vite-ignore */ modulePath);
    return serializeCareer(value);
  }, s);
  await page.getByLabel("导入自由模式存档").setInputFiles({
    name: "全生涯测试卷宗.json",
    mimeType: "application/json",
    buffer: Buffer.from(serialized),
  });
}
