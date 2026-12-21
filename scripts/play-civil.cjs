/** Complete all papers through the same controls in the browser and the desktop build. */
module.exports = async function playCivil(page, observe = async () => {}) {
  const click = async (name) =>
    page.getByRole("button", { name, exact: typeof name === "string" }).click();
  await click("赴县应试");
  const answers = [
    ["学而", "时习之", "不亦", "说乎"],
    [/在呈文中标明/],
    ["三人行", "必有我师焉", "择其善者而从之", "其不善者而改之"],
    [/说明分歧/],
    ["修身", "齐家", "治国", "平天下"],
    ["鸣锣示警", "疏散沿岸百姓", "清点安置人数", "按册发给口粮"],
    [/暂停非急/],
    ["天时", "不如地利", "地利", "不如人和"],
    ["勘察水源", "按流量拟草案", "两县会签定稿", "张榜施行"],
    [/核对军令/],
    [/先赈急户/],
  ];
  for (const [i, words] of answers.entries()) {
    await observe(i);
    for (const name of words) await click(name);
    await click("交卷");
  }
  await observe(11);
  await click("领旨赴任");
};
