// Real accounts only. The password is never an argument, output or fixture.
// Use the owner's local first-login record, or supply a dedicated test account.
module.exports = async function login(page) {
  const { readPrivate, initialFile } = await import("./admin-store.mjs");
  const { name, password } =
    process.env.SHANHE_TEST_ACCOUNT && process.env.SHANHE_TEST_PASSWORD
      ? {
          name: process.env.SHANHE_TEST_ACCOUNT,
          password: process.env.SHANHE_TEST_PASSWORD,
        }
      : readPrivate(initialFile);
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
