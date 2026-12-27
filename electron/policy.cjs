const path = require("node:path");
const entry = "shanhe://game/index.html";
const maxBytes = 8_000_000;

function assetPath(url, unlocked) {
  if (url === entry) return "index.html";
  // Only flat, hashed build output. Never pass decoded or arbitrary URL paths
  // to the filesystem (including drives, streams, query strings or backslashes).
  const match =
    /^shanhe:\/\/game\/assets\/([a-zA-Z0-9_-]+-[\w-]{8}\.(?:js|css|png|ogg|svg))$/.exec(
      url,
    );
  if (!match) return null;
  if (
    !unlocked &&
    !/^(?:index|react|pixi|dawn|icon|shanhe-title)-[\w-]{8}\.(?:js|css|png)$/.test(
      match[1],
    )
  )
    return null;
  return path.join("assets", match[1]);
}

const sources = new Set([
  "www.81.mil.cn",
  "www.mod.gov.cn",
  "www.12371.cn",
  "dangshi.people.com.cn",
  "cpc.people.com.cn",
  "www.sdcs1935.com",
  "www3.xinhuanet.com",
  "www.dswxyjy.org.cn",
  "wcm1.cnr.cn",
]);
function historicalLink(url) {
  try {
    const u = new URL(url);
    if (
      u.protocol === "https:" &&
      sources.has(u.host) &&
      !u.username &&
      !u.password
    )
      return u.href;
  } catch {}
  return null;
}

function savePath(file) {
  if (
    typeof file !== "string" ||
    !path.isAbsolute(file) ||
    path.extname(file).toLowerCase() !== ".json" ||
    file.slice(path.parse(file).root.length).includes(":")
  )
    throw Error("请选择 JSON 存档文件");
  return file;
}
function validateExport(data) {
  if (typeof data !== "string" || Buffer.byteLength(data) > maxBytes)
    throw Error("存档大小无效");
  let parsed;
  try {
    parsed = JSON.parse(data);
  } catch {}
  if (
    parsed?.version !== 1 ||
    !["shanhe-save", "shanhe-realm"].includes(parsed.format)
  )
    throw Error("存档格式无效");
}
module.exports = {
  entry,
  assetPath,
  historicalLink,
  savePath,
  validateExport,
  maxBytes,
};
