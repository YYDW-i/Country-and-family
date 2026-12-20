import { test, expect, type Page, type WebSocketRoute } from "@playwright/test";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const live = process.env.SHANHE_LIVE === "1";
async function lobby(page: Page, peers: Map<string, WebSocketRoute>) {
  // Route signaling only. Both RTC peers, ICE, the data channel and game are real.
  if (!live)
    await page.routeWebSocket("wss://0.peerjs.com/**", (ws) => {
      const id = new URL(ws.url()).searchParams.get("id")!;
      if (peers.has(id)) {
        ws.send(JSON.stringify({ type: "ID-TAKEN" }));
        return;
      }
      peers.set(id, ws);
      ws.onClose(() => {
        peers.delete(id);
      });
      ws.onMessage((data) => {
        const m = JSON.parse(String(data));
        if (!m.dst) return;
        const dst = peers.get(m.dst);
        if (dst) dst.send(JSON.stringify({ ...m, src: id }));
        else ws.send(JSON.stringify({ type: "EXPIRE", src: m.dst }));
      });
      ws.send(JSON.stringify({ type: "OPEN" }));
    });
  page.on("pageerror", (e) => console.error("UI ERROR", e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 180));
  });
  await page.goto("/");
  await button(page, "战场训练营").click();
  await button(page, "联机模式").click();
}
test("两台客户端六位码匹配、双向军令、视野与不可暂停的战局", async ({
  browser,
  page,
}) => {
  test.setTimeout(110000);
  const peers = new Map<string, WebSocketRoute>();
  const guest = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  try {
    await lobby(page, peers);
    await page.screenshot({ path: "test-results/V3-lobby.png" });
    await button(page, "创建房间").click();
    await page.getByLabel("战场规模").selectOption("128");
    await page.getByLabel("战役时限").fill("22");
    await button(page, "临川会战").click();
    const code = page.getByLabel("房间码", { exact: true });
    await expect(code).toHaveText(/^\d{6}$/, { timeout: 26000 });
    await page.screenshot({ path: "test-results/V3-room.png" });
    await lobby(guest, peers);
    const pass = (await code.textContent())!;
    await guest.getByLabel("六位房间码").fill(pass);
    if (!live) expect(peers.size).toBe(1);
    await button(guest, "加入房间").click();
    await expect(guest.locator(".duel-side")).toContainText("东军", {
      timeout: 31000,
    });
    await expect(page.locator(".duel-side")).toContainText("西军");
    for (const p of [page, guest])
      await expect(p.locator(".mission-title")).toContainText("22 日");
    await expect(page.locator(".army-card").first()).toContainText("玄甲军");
    await expect(guest.locator(".army-card").first()).toContainText("铁浮屠");
    await expect(
      guest.locator(".army-card").filter({ hasText: "玄甲军" }),
    ).toHaveCount(0);
    await expect(guest.locator(".live-status")).toContainText("部署");
    await expect(guest.locator(".battle-canvas canvas")).toBeVisible();
    await page.waitForTimeout(650);
    await guest.screenshot({ path: "test-results/V3-east.png" });
    await button(guest, "开始战役").click();
    await expect(page.locator(".duel-clock")).toContainText("对方已就绪");
    await expect(page.locator(".live-status")).toContainText("部署");
    await button(page, "开始战役").click();
    for (const p of [page, guest]) {
      await expect(p.locator(".live-status")).toContainText("联机中");
      await expect(p.locator(".time-controls")).toHaveCount(0);
      await expect(p.locator(".duel-clock")).toHaveText("固定 2×");
      await expect(button(p, "暂停战役")).toHaveCount(0);
      await p.keyboard.press("Space");
    }
    if (!live) {
      const third = await browser.newPage();
      try {
        await lobby(third, peers);
        await third.getByLabel("六位房间码").fill(pass);
        await button(third, "加入房间").click();
        await expect(third.getByRole("alert")).toContainText("房间已满", {
          timeout: 15000,
        });
      } finally {
        await third.close();
      }
    }
    await button(guest, "防御").click();
    await expect(guest.locator(".army-order-readout")).toContainText("防御");
    await button(page, "攻打敌营").click();
    await expect(page.locator(".army-order-readout")).toContainText("临川城");
    await button(guest, "规划粮道").click();
    await button(guest, "断粮").click();
    await expect(guest.locator(".army-order-readout")).toContainText(
      "已断粮停运",
    );
    await expect(page.locator(".army-order-readout")).not.toContainText(
      "已断粮停运",
    );
    await button(page, "战争手册").click();
    const time = await page.locator(".live-status").innerText();
    await expect(page.locator(".live-status")).not.toHaveText(time);
    await page.keyboard.press("Escape");
    await button(guest, "大本营").click();
    await guest.getByLabel("招募人数").fill("500");
    await guest.getByRole("button", { name: /招募 500 人/ }).click();
    await expect(guest.locator(".army-card")).toHaveCount(7);
    await expect(page.locator(".army-card")).toHaveCount(6);
    await guest.screenshot({ path: "test-results/V3-playing.png" });
    await button(page, "退出对战").click();
    await button(page, "确认退出").click();
    await expect(guest.getByRole("alert")).toContainText(/断开|退出/, {
      timeout: 18000,
    });
  } catch (e) {
    for (const p of [page, guest])
      console.error((await p.locator("body").innerText()).slice(0, 290));
    throw e;
  } finally {
    await guest.close();
  }
});

test("房间码保留前导零，错误房间码可重试", async ({ page }) => {
  test.skip(live, "只向本地信令夹具发送不存在的房号");
  await lobby(page, new Map());
  const field = page.getByLabel("六位房间码");
  await field.fill("0abc009");
  await expect(button(page, "加入房间")).toBeDisabled();
  await field.fill("001002");
  await expect(field).toHaveValue("001002");
  await button(page, "加入房间").click();
  await expect(page.getByRole("alert")).toContainText("房间不存在");
  await expect(button(page, "创建房间")).toBeEnabled();
});
