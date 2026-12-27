// Real accounts only. The password is never an argument, output or fixture.
// Never upload test saves to the owner's account.
module.exports = async function login(page) {
  const name = process.env.SHANHE_TEST_ACCOUNT,
    password = process.env.SHANHE_TEST_PASSWORD;
  if (!name || !password || name === "主公")
    throw Error(
      "请使用 scripts/smoke-cloud.mjs 运行桌面测试，或提供专用测试账号。",
    );
  if (page.url() !== "shanhe://game/index.html")
    await page.waitForURL("shanhe://game/index.html");
  const form = page.getByRole("form", { name: "账号登录" });
  await form.waitFor();
  await page.getByLabel("账号", { exact: true }).fill(name);
  try {
    await page.getByLabel("密码", { exact: true }).fill(password);
  } catch {
    throw Error("无法填写密码");
  }
  await page.getByRole("button", { name: "登录游戏", exact: true }).click();
  await page
    .getByRole("button", { name: "战场训练营", exact: true })
    .or(form.getByRole("alert"))
    .waitFor();
  if (await form.isVisible())
    throw Error("登录失败。" + (await form.getByRole("alert").innerText()));
};
