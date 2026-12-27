import { test, expect } from "@playwright/test";
import { randomBytes, randomUUID } from "node:crypto";
import { endpoint } from "../../electron/cloud.mjs";
import { loadOwner, manageAccount } from "../../scripts/cloud-admin.mjs";

const button = (page, name) => page.getByRole("button", { name, exact: true });
const field = (page, name) => page.getByLabel(name, { exact: true });
const menu = (page) => button(page, "战场训练营");
async function fill(page, name, password, register = false) {
  if (register) await button(page, "注册账号").click();
  await field(page, "账号").fill(name);
  await field(page, "密码").fill(password);
  if (register) await field(page, "确认密码").fill(password);
  await button(page, register ? "注册并进入" : "登录游戏").click();
}
async function world(page) {
  await menu(page).click();
  await button(page, "世界模式").click();
  await expect(button(page, "执掌蜀汉，开创新局")).toBeVisible();
}
async function back(page) {
  await button(page, "返回训练营").click();
  await button(page, "返回主菜单").click();
}
test("先登录后进游戏，拒绝错误凭据与离线，退出后需重验", async ({ page }) => {
  test.setTimeout(90000);
  const name = "试用将军",
    password = randomBytes(18).toString("hex");
  let offline = true,
    requests = 0;
  await page.route(endpoint, async (route) => {
    const req = route.request();
    requests++;
    expect(req.method()).toBe("POST");
    expect(req.url()).not.toContain(password);
    expect(JSON.stringify(req.headers())).not.toContain(password);
    if (offline) return route.abort();
    const { input } = req.postDataJSON();
    return route.fulfill({
      json:
        input.action === "logout"
          ? { ok: true }
          : {
              player: { id: randomUUID(), name, nickname: name, avatar: "" },
              revision: 0,
              saves: "",
              token: "b".repeat(64),
            },
    });
  });
  await page.goto("/?login");
  const user = field(page, "账号"),
    secret = field(page, "密码");
  const submit = button(page, "登录游戏");
  await expect(user).toBeFocused();
  await expect(menu(page)).toHaveCount(0);
  await page.screenshot({ path: "test-results/login-1440.png" });
  await page.setViewportSize({ width: 1120, height: 720 });
  await button(page, "注册账号").click();
  await page.screenshot({ path: "test-results/register-1120.png" });
  await fill(page, name, password, true);
  await expect(page.getByRole("alert")).toContainText("网络");
  await field(page, "确认密码").fill("不同");
  await button(page, "注册并进入").click();
  await expect(page.getByRole("alert")).toContainText("不一致");
  await button(page, "账号登录").click();
  await secret.fill("错误的密码");
  await button(page, "显示密码").click();
  await expect(secret).toHaveAttribute("type", "text");
  await submit.click();
  await expect(page.getByRole("alert")).toContainText("账号或密码");
  await expect(secret).toHaveValue("");
  await expect(secret).toHaveAttribute("type", "password");
  await secret.fill(password);
  await secret.press("Enter");
  await expect(page.getByRole("alert")).toContainText("网络");
  await expect(menu(page)).toHaveCount(0);
  offline = false;
  await submit.click();
  await expect(menu(page)).toBeVisible({ timeout: 15000 });
  expect(requests).toBe(3);
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
  ).not.toContain(password);
  await button(page, "退出登录").click();
  await expect(user).toBeVisible();
  await expect(secret).toHaveValue("");
  await expect(menu(page)).toHaveCount(0);
});

test("注册、头像昵称、改密与跨设备续档，同机另一账号没有旧档", async ({
  page,
  browser,
}) => {
  test.setTimeout(130000);
  const live = process.env.SHANHE_TEST_CLOUD === "1";
  const owner = live ? loadOwner() : null;
  const first = live ? "烟雨" + randomBytes(6).toString("hex") : "烟雨长安";
  const second = live ? "松风" + randomBytes(6).toString("hex") : "松风";
  const pw = randomBytes(16).toString("hex"),
    newPw = randomBytes(16).toString("hex");
  const players = new Map(),
    sessions = new Map();
  const device = await browser.newPage();
  const isolated = async (route) => {
    const { input } = route.request().postDataJSON();
    const { action, name, password, token } = input;
    const respond = (json) => route.fulfill({ json });
    if (action === "register") {
      players.set(name, {
        player: { id: randomUUID(), name, nickname: name, avatar: "" },
        password,
        revision: 0,
        saves: "",
      });
    }
    if (action === "register" || action === "login") {
      const record = players.get(name);
      if (record?.password !== password) return respond({ error: "invalid" });
      const next = randomBytes(32).toString("hex");
      sessions.set(next, record);
      return respond({
        token: next,
        player: record.player,
        saves: record.saves,
        revision: record.revision,
      });
    }
    const record = sessions.get(token);
    if (!record) return respond({ error: "expired" });
    if (action === "profile") {
      Object.assign(record.player, {
        nickname: input.nickname,
        avatar: input.avatar,
      });
      return respond({ player: record.player });
    }
    if (action === "password") {
      if (input.current !== record.password)
        return respond({ error: "invalid" });
      record.password = password;
    }
    if (action === "sync") {
      if (record.revision !== input.revision)
        return respond({ error: "conflict" });
      record.saves = input.saves;
      return respond({ revision: ++record.revision });
    }
    if (action === "logout") sessions.delete(token);
    return respond({ ok: true });
  };
  if (!live)
    for (const tab of [page, device]) await tab.route(endpoint, isolated);
  try {
    await page.goto("/?login");
    await button(page, "注册账号").click();
    if (!live) await page.screenshot({ path: "test-results/v38-register.png" });
    await fill(page, first, pw, true);
    const badge = page.locator(".player-badge");
    await expect(badge).toContainText(first, { timeout: 24000 });
    await badge.click();
    await field(page, "昵称").fill("云中客");
    await field(page, "头像照片").setInputFiles("electron/icon.png");
    await expect(page.locator(".player-photo img")).toBeVisible();
    await button(page, "保存资料").click();
    await expect(page.getByText("个人资料已更新。")).toBeVisible({
      timeout: 20000,
    });
    if (!live) await page.screenshot({ path: "test-results/v38-center.png" });
    await button(page, "重置密码").click();
    await field(page, "当前密码").fill(pw);
    await field(page, "新密码").fill(newPw);
    await field(page, "确认新密码").fill(newPw);
    await button(page, "确认重置").click();
    await expect(page.getByText(/密码已更新/)).toBeVisible({ timeout: 20000 });
    await button(page, "关闭个人中心").click();
    await expect(badge).toContainText("云中客");
    await expect(badge.locator("img")).toHaveAttribute(
      "src",
      /^data:image\/jpeg;base64,/,
    );
    if (!live) await page.screenshot({ path: "test-results/v38-menu.png" });
    await world(page);
    await button(page, "执掌蜀汉，开创新局").click();
    await back(page);
    await expect(badge).toContainText("已同步", { timeout: 25000 });
    await button(page, "退出登录").click();
    await fill(page, second, pw, true);
    await expect(badge).toContainText(second, { timeout: 24000 });
    await world(page);
    await expect(page.getByRole("button", { name: /继续蜀汉/ })).toHaveCount(0);
    await device.goto("/?login");
    await fill(device, first, pw);
    await expect(device.getByRole("alert")).toContainText("账号或密码", {
      timeout: 20000,
    });
    await fill(device, first, newPw);
    await expect(device.locator(".player-badge")).toContainText("云中客", {
      timeout: 24000,
    });
    await expect(device.locator(".player-badge img")).toBeVisible();
    await world(device);
    await device.getByRole("button", { name: /继续蜀汉/ }).click();
    await expect(device.locator(".treasury")).toBeVisible();
    await back(device);
    await button(device, "退出登录").click();
    await expect(field(device, "账号")).toBeVisible({ timeout: 20000 });
  } finally {
    await device.close();
    if (live) {
      const { accounts } = await manageAccount(owner, "list");
      for (const a of accounts.filter((a) => [first, second].includes(a.name)))
        await manageAccount(owner, "delete", a.name, undefined, a.id);
    }
  }
});
test("仅原账号能主动认领旧档，断网时保留暂存并在重登后续传", async ({
  page,
}) => {
  test.setTimeout(60000);
  let connected = false,
    revision = 0,
    saves = "";
  const record = {
    id: randomUUID(),
    name: "主公",
    nickname: "主公",
    avatar: "",
  };
  const password = randomBytes(16).toString("hex");
  await page.route(endpoint, async (route) => {
    const { input } = route.request().postDataJSON();
    if (input.action === "login")
      return route.fulfill({
        json: { token: "a".repeat(64), player: record, revision, saves },
      });
    if (input.action === "sync") {
      if (!connected) return route.abort();
      expect(input.revision).toBe(0);
      saves = input.saves;
      return route.fulfill({ json: { revision: ++revision } });
    }
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/?login");
  await page.evaluate(() => {
    localStorage.setItem("shanhe.maps.v1", "[]");
    localStorage.setItem("shanhe-volume", "25");
  });
  await fill(page, record.name, password);
  await page.locator(".player-badge").click();
  await button(page, "云存档").click();
  await button(page, "认领本机旧版存档").click();
  await expect(page.locator(".player-cloud")).toContainText("等待联网");
  await button(page, "关闭个人中心").click();
  page.once("dialog", (d) => d.accept());
  await button(page, "退出登录").click();
  await expect(field(page, "账号")).toBeVisible();
  connected = true;
  await fill(page, record.name, password);
  await expect(page.locator(".player-badge")).toContainText("已同步", {
    timeout: 12000,
  });
  expect(revision).toBe(1);
  const { gunzipSync } = await import("node:zlib");
  expect(
    JSON.parse(gunzipSync(Buffer.from(saves, "base64")).toString()),
  ).toEqual({ "shanhe.maps.v1": "[]" });
  await page.locator(".player-badge").click();
  await button(page, "云存档").click();
  await expect(button(page, "认领本机旧版存档")).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem("shanhe.maps.v1")),
  ).toBe("[]");
});
