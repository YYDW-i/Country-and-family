// Explicit opt-in: connects two packaged clients through the real PeerJS Cloud.
const { _electron: electron } = require("playwright");
const { expect } = require("@playwright/test");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const apps = [],
  errors = [];
const button = (p, name) => p.getByRole("button", { name, exact: true });
let signals = 0;
async function launch(side) {
  const app = await electron.launch({
    args: [
      path.join(root, "release/win-unpacked/resources/app.asar"),
      "--user-data-dir=" +
        path.join(root, "test-results/online-" + side + "-" + process.pid),
    ],
    timeout: 60000,
  });
  apps.push(app);
  const p = await app.firstWindow();
  await require("./smoke-login.cjs")(p);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("websocket", (ws) => {
    if (new URL(ws.url()).hostname === "0.peerjs.com") signals++;
  });
  await button(p, "战场训练营").click();
  await button(p, "联机模式").click();
  return p;
}
(async () => {
  try {
    const host = await launch("host"),
      guest = await launch("guest");
    await button(host, "创建房间").click();
    await host.getByLabel("胜利方式").selectOption("defend");
    await host.getByLabel("战役时限").fill("19");
    await expect(host.getByLabel("战场规模")).toHaveValue("256");
    await button(host, "苍岭之役").click();
    const code = host.getByLabel("房间码", { exact: true });
    await expect(code).toHaveText(/^\d{6}$/, { timeout: 30000 });
    await host.screenshot({ path: "test-results/V3-win-room.png" });
    await guest.getByLabel("六位房间码").fill(await code.innerText());
    await button(guest, "加入房间").click();
    await expect(guest.locator(".duel-side")).toContainText("东军", {
      timeout: 35000,
    });
    const joined = Date.now();
    await expect(host.locator(".duel-side")).toContainText("西军");
    await expect(host.locator(".mission-title")).toContainText("守住");
    await expect(guest.locator(".mission-title")).toContainText("攻克");
    for (const p of [host, guest]) {
      await expect(p.locator(".mission-title")).toContainText("19 日");
    }
    expect(signals).toBeGreaterThanOrEqual(2);
    console.log(
      "两端已通过云端信令连接，256 × 256 地图，双方 19 日攻守目标正确",
    );
    await button(guest, "开始战役").click();
    await expect(host.locator(".duel-clock")).toContainText("对方已就绪");
    await expect(host.locator(".live-status")).toContainText("部署");
    await expect(host.locator(".live-status")).toContainText("联机中", {
      timeout: 68000,
    });
    await expect(guest.locator(".live-status")).toContainText("联机中");
    expect(Date.now() - joined).toBeGreaterThan(54000);
    for (const p of [host, guest]) {
      await expect(p.locator(".time-controls")).toHaveCount(0);
      await expect(p.locator(".duel-clock")).toHaveText("固定 2×");
    }
    await button(guest, "防御").click();
    await expect(guest.locator(".army-order-readout")).toContainText("防御");
    await button(host, "战争手册").click();
    const time = await host.locator(".live-status").innerText();
    await expect(host.locator(".live-status")).not.toHaveText(time);
    expect(errors).toEqual([]);
    console.log(
      "一分钟倒计时自动开战，固定 2×、客方防御令、打开手册继续推进均已通过",
    );
  } catch (e) {
    for (const app of apps) {
      for (const page of app.windows())
        console.error(await page.getByRole("alert").allInnerTexts());
    }
    console.error(errors);
    throw e;
  } finally {
    await Promise.allSettled(apps.map((a) => a.close()));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
