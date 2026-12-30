/** Complete all papers through the same controls in the browser and the desktop build. */
module.exports = async function playCivil(page, observe = async () => {}) {
  const dismiss = async () => {
    const films = page.locator(".career-film:not(.exam-intro) button");
    while (await films.count()) {
      if (await page.locator(".career-film.triple").count())
        await observe("triple");
      await films.first().click();
    }
  };
  const click = async (name) => {
    await dismiss();
    await page
      .getByRole("button", { name, exact: typeof name === "string" })
      .click();
    if (
      ["研习完毕", "添加行程", "交卷", "休息", "候至考月", "领旨赴任"].includes(
        name,
      )
    )
      await dismiss();
  };
  await click("入城游学");
  await click("考历");
  const tiles = [
    [
      11, 22, 23, 34, 45, 44, 55, 66, 67, 68, 69, 58, 47, 48, 49, 50, 51, 40,
      29, 30, 31, 20, 9, 10, 9, 20, 31, 42, 43, 54, 65, 76, 87,
    ],
    [
      11, 22, 23, 24, 35, 46, 45, 44, 45, 46, 57, 68, 79, 80, 81, 70, 59, 48,
      49, 50, 61, 72, 73, 74, 75, 76, 65, 54, 53, 52, 41, 30, 31, 20, 9, 10, 9,
      20, 31, 30, 41, 52, 53, 54, 65, 76, 87,
    ],
    [
      11, 22, 23, 34, 45, 44, 55, 56, 57, 58, 47, 48, 49, 38, 27, 16, 5, 6, 7,
      8, 9, 20, 21, 32, 43, 42, 41, 40, 29, 40, 41, 42, 43, 54, 65, 64, 75, 86,
      87,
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
          for (let k = 0; k < 4; k++) {
            await click("休息");
            if (
              (await page.getByTestId("career-date").innerText()).includes(
                "清晨",
              ) ||
              (await page.locator('.first-town[data-hour="4"]').count())
            )
              break;
          }
          await click("考历");
        }
      }
      if (await enabled("候至考月")) await click("候至考月");
      await click("返回城镇");
      await click(i < 2 ? "衙门" : i < 4 ? "提学试院" : "贡院");
      await page.locator(".face-row button").first().click();
      await click("对话");
      await click("验引入场");
    }
    await click(
      [5, 8].includes(i)
        ? "直接进入第二场"
        : [6, 9].includes(i)
          ? "直接进入第三场"
          : "入场应试",
    );
    if ([4, 7, 10].includes(i))
      await page.locator(".exam-intro button").last().click();
    await observe(i);
    if ([1, 6, 8].includes(i)) {
      for (const n of tiles[[1, 6, 8].indexOf(i)])
        await page.locator("[aria-label=地砖" + n + "]").click();
    } else if ([2, 5].includes(i)) {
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
      while (await page.locator(".ink-step button").count())
        await page.locator(".ink-step button").first().click();
    } else if (i === 9) {
      for (const n of [
        0, 3, 4, 5, 7, 8, 9, 17, 18, 27, 28, 38, 47, 48, 49, 57, 58, 60,
      ])
        await click("堤段" + n);
    } else if (i === 10) {
      for (const turn of ["421", "032", "113", "410", "141", "114"]) {
        for (const [j, region] of [
          "上游村落",
          "中游粮仓",
          "下游城郭",
        ].entries())
          for (let k = 0; k < Number(turn[j]); k++)
            await click(region + "派工");
        await click("开闸验堤");
      }
    } else
      for (const word of i === 0
        ? ["敏而", "好学", "不耻", "下问"]
        : ["老吾老", "以及人之老", "幼吾幼", "以及人之幼"])
        await click(word);
    await click("交卷");
  }
  await observe(11);
  await click("领旨赴任");
};
