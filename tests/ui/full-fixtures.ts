export async function restUntilDawn(page: Page) {
  for (let k = 0; k < 4; k++) {
    await page.getByRole("button", { name: "休息", exact: true }).click();
    if (await page.locator(".career-film").count()) return;
  }
  throw Error("深夜后没有自动换月");
}
export async function readReport(page: Page, panel: string) {
  await page
    .locator('.callers button[data-panel="' + panel + '"]')
    .first()
    .click();
  if (["hearing", "government", "tasks"].includes(panel))
    await page.getByRole("button", { name: "直接阅卷" }).click();
}
// 固定本月接见名单，复现指定流程。随机抽取、重读不变另有测试。
export function schedule(s: CareerState, ...ids: string[]) {
  const g = s.expansion!.government;
  const b = (g.bureau ??= { districts: {}, staff: [], ledger: [] });
  b.audience = {
    month: s.month,
    ids: ids.map((id) =>
      id === "tasks"
        ? s.tasks.find((t) => t.month === s.month)!.id
        : (g.dockets.find(
            (d) =>
              d.kind === id &&
              d.officeId === s.player.positionId &&
              d.month === s.month,
          )?.id ?? id),
    ),
  };
  return s;
}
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
  await page
    .getByRole("button", { name: "自由模式", exact: true })
    .click({ timeout: 40000 });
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
