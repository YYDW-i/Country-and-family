/** Complete all papers through the same controls in the browser and the desktop build. */
module.exports = async function playCivil(page, observe = async () => {}) {
  const click = async (name) =>
    page.getByRole("button", { name, exact: typeof name === "string" }).click();
  await click("入城游学");
  await click("考历");
  const tiles = [
    [
      7, 14, 15, 16, 23, 30, 29, 28, 35, 28, 29, 30, 23, 24, 25, 18, 11, 4, 5,
      6, 13, 20, 27, 34, 41,
    ],
    [
      7, 14, 15, 16, 23, 30, 29, 28, 29, 30, 23, 16, 9, 2, 3, 4, 11, 18, 19, 20,
      13, 6, 13, 20, 27, 34, 41,
    ],
    [
      7, 14, 15, 22, 29, 36, 35, 36, 37, 38, 31, 32, 33, 26, 19, 12, 5, 12, 19,
      26, 33, 40, 41,
    ],
  ];
  const enabled = async (name) =>
    page.getByRole("button", { name, exact: true }).isVisible();
  for (let i = 0; i < 11; i++) {
    while (await page.locator(".entry-stats [data-short=true]").count()) {
      const key = await page
        .locator(".entry-stats [data-short=true]")
        .first()
        .innerText();
      await click("前往书斋");
      if (key.includes("学识")) {
        await click(/校勘经书/);
        for (const name of ["学而", "时习之", "不亦", "说乎"])
          await click(name);
      } else {
        await click(/辨义明理/);
        await click(/在呈文中标明/);
      }
      await click("研习完毕");
    }
    if (![5, 6, 8, 9].includes(i)) {
      if (await enabled("地图行程")) {
        await click("地图行程");
        await click("添加行程");
        if (
          (await page.locator(".next-journey").innerText()).includes("已定行程")
        ) {
          await click("返回城镇");
          await click("进入下月");
          await click("考历");
        }
      }
      if (await enabled("候至考月")) await click("候至考月");
      await click("返回城镇");
      await click(i < 2 ? "衙门" : i < 4 ? "提学试院" : "贡院");
      await click("验引入场");
    }
    await click("入场应试");
    await observe(i);
    if ([1, 6, 8].includes(i)) {
      for (const n of tiles[[1, 6, 8].indexOf(i)]) await click("地砖" + n);
    } else if ([2, 5, 9].includes(i)) {
      for (const n of [
        [0, 2, 4],
        [1, 3, 6, 8],
        [0, 2, 3, 4, 7],
      ][[2, 5, 9].indexOf(i)])
        await click("印格" + n);
    } else if ([3, 7].includes(i)) {
      await click("逐波推演");
      for (let j = 0; j < (i === 3 ? 12 : 16); j++)
        await page.locator('[data-wave="gold"]').click();
    } else if (i === 10) await click(/先赈急户/);
    else
      for (const word of i === 0
        ? ["敏而", "好学", "不耻", "下问"]
        : ["老吾老", "以及人之老", "幼吾幼", "以及人之幼"])
        await click(word);
    await click("交卷");
  }
  await observe(11);
  await click("领旨赴任");
};
