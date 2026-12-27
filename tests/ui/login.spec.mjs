import { test, expect } from "@playwright/test";
import { edit, newOwner, publicKey, seal } from "../../scripts/roster.mjs";
import { endpoint } from "../../electron/access.mjs";

test("先登录后进游戏，拒绝错误凭据与离线，退出后需重验", async ({ page }) => {
  test.setTimeout(90000);
  page.on("pageerror", (error) => console.error(error.message));
  const owner = newOwner(),
    accounts = [];
  const { name, password } = await edit(accounts, "add", "试用将军");
  const signed = seal(owner, accounts, 1);
  let offline = true,
    requests = 0;
  await page.route("**/electron/issuer.json*", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: "export const publicKey=" + JSON.stringify(publicKey(owner)),
    }),
  );
  await page.route(endpoint, async (route) => {
    const req = route.request();
    requests++;
    expect(req.method()).toBe("GET");
    expect(req.postData()).toBeNull();
    expect(JSON.stringify(req.headers())).not.toContain(password);
    if (offline) return route.abort();
    return route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      body: signed,
    });
  });
  await page.goto("/?login", { waitUntil: "domcontentloaded" });
  const user = page.getByLabel("账号", { exact: true });
  const secret = page.getByLabel("密码", { exact: true });
  const menu = page.getByRole("button", { name: "战场训练营", exact: true });
  const submit = page.getByRole("button", { name: "登录游戏" });
  await expect(user).toBeFocused();
  await expect(menu).toHaveCount(0);
  await page.screenshot({ path: "test-results/login-1440.png" });
  await page.setViewportSize({ width: 1120, height: 720 });
  await page.screenshot({ path: "test-results/login-1120.png" });
  await user.fill(name);
  await secret.fill("错误的密码");
  await page.getByRole("button", { name: "显示密码" }).click();
  await expect(secret).toHaveAttribute("type", "text");
  await submit.click();
  await expect(page.getByRole("alert")).toContainText("账号或密码");
  await expect(secret).toHaveValue("");
  await expect(secret).toHaveAttribute("type", "password");
  await secret.fill(password);
  await secret.press("Enter");
  await expect(page.getByRole("alert")).toContainText("网络");
  await expect(menu).toHaveCount(0);
  offline = false;
  await submit.click();
  await expect(menu).toBeVisible({ timeout: 15000 });
  expect(requests).toBe(2);
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
  ).not.toContain(password);
  await page.getByRole("button", { name: "退出登录" }).click();
  await expect(user).toBeVisible();
  await expect(secret).toHaveValue("");
  await expect(menu).toHaveCount(0);
});
