import { test, expect } from "@playwright/test";
import { createFixture } from "./fixtures";

for (const economy of [false, true])
  test(
    (economy ? "军费战场" : "旧存档") +
      "点名后右击编排攻击路线，改点、撤销、清空、取消与改令",
    async ({ page }, info) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const button = (name: string) =>
        page.getByRole("button", { name, exact: true });
      const w = createFixture();
      if (economy) {
        await page.setViewportSize({ width: 1120, height: 720 });
        Object.assign(w, {
          training: { victory: "annihilate", target: "", limit: 43200 },
          economy: {
            accounts: {
              sheng: { money: 1000, income: 60 },
              shuo: { money: 1000, income: 60 },
            },
            convoys: [],
            forts: [],
            routes: {},
          },
        });
      }
      w.map.cells.fill("plain");
      const enemy = w.armies[1];
      enemy.position = { x: 42, y: 60 };
      w.intelligence.sheng = {
        [enemy.id]: {
          id: enemy.id,
          name: enemy.name,
          factionId: "shuo",
          position: enemy.position,
          facing: Math.PI,
          count: 2000,
          maxCount: 2000,
          type: "heavyInfantry",
          seenAt: 0,
          level: "detailed",
          current: true,
        },
      };
      await page.goto("/");
      await button("战场训练营").click();
      await button("读取存档").click();
      await page.locator("input[type=file]").setInputFiles({
        name: "攻击路线.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(w)),
      });
      const canvas = page.locator(".battle-canvas canvas");
      await expect(canvas).toBeVisible();
      const box = (await canvas.boundingBox())!;
      const zoom = Math.min(box.width / (128 * 0.9), box.height / (128 * 0.63));
      const point = (
        x: number,
        y: number,
        button: "left" | "right" = "right",
      ) =>
        canvas.click({
          button,
          position: {
            x: box.width / 2 + (x - 64) * zoom,
            y: box.height / 2 + (y - 62) * zoom,
          },
        });
      const current = page.locator(".army-order-readout");
      const editor = page.getByRole("group", { name: "编辑攻击路线" });
      await point(42, 60, "left");
      await expect(current).toContainText("进攻 → 铁浮屠");
      await point(29, 46);
      await expect(editor).toContainText("1/8");
      await expect(button("继续战役")).toBeDisabled();
      await point(50, 52);
      await point(50, 60, "left");
      await expect(editor).toContainText("3/8");
      const second = button("修改第 2 个途经点");
      const old = await second.getAttribute("title");
      await second.click();
      await point(49, 47);
      await expect(second).not.toHaveAttribute("title", old!);
      await button("撤销").click();
      await expect(second).toHaveAttribute("title", old!);
      await page.screenshot({ path: info.outputPath("攻击路线.png") });
      await button("确认路线").click();
      await expect(editor).toBeHidden();
      await expect(current).toContainText("途经 3 点");
      await button("攻击路线").click();
      await button("清空").click();
      await expect(editor).toContainText("0/8");
      await page.keyboard.press("Escape");
      await expect(current).toContainText("途经 3 点");
      await button("攻击路线").click();
      await button("清空").click();
      await button("确认路线").click();
      await expect(current).not.toContainText("途经 3 点");
      await expect(current).toContainText("进攻 → 铁浮屠");
      if (economy) {
        await point(27, 45);
        await button("地图指令").click();
        await button("粮道经此").click();
        await expect(button("保存粮道")).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(current).toContainText("进攻 → 铁浮屠");
      }
      await button("行军").click();
      await point(27, 45);
      if (economy) await button("行军至此").click();
      await expect(current).toContainText("停火");
      await expect(editor).toBeHidden();
      expect(errors).toEqual([]);
    },
  );
