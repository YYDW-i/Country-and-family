// Shared by the desktop main process, browser and the separate owner's tool.
// The only network request from a player is an anonymous GET to this fixed path.
export const repo = "YYDW-i/Country-and-family";
export const branch = "game-access";
export const resource = "repos/" + repo + "/contents/access.json";
export const endpoint = "https://api.github.com/" + resource + "?ref=" + branch;
const utf8 = new TextEncoder();
export const limit = 512 * 1024;

export function accountName(input) {
  if (typeof input !== "string" || input.length > 64) return "";
  const value = input.normalize("NFKC").trim().toLowerCase();
  return /^[\p{Script=Han}a-z0-9_-]{2,24}$/u.test(value) ? value : "";
}

// Only machine-issued secrets (18 random bytes) are supported. Never accept a
// human-selected password here: the public grants allow offline comparisons.
export async function grantFor(name, secret) {
  if (
    !accountName(name) ||
    typeof secret !== "string" ||
    !/^[\w-]{24}$/.test(secret)
  )
    return null;
  const bytes = utf8.encode(
    "shanhe/grant/1\0" + accountName(name) + "\0" + secret,
  );
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

const decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export async function verifyRegistry(text, publicKey) {
  if (typeof text !== "string" || text.length > limit)
    throw Error("授权文件过大");
  const { payload, signature } = JSON.parse(text);
  if (
    typeof payload !== "string" ||
    typeof signature !== "string" ||
    signature.length !== 88
  )
    throw Error("签名格式无效");
  const key = await crypto.subtle.importKey(
    "spki",
    decode(publicKey),
    "Ed25519",
    false,
    ["verify"],
  );
  if (
    !(await crypto.subtle.verify(
      "Ed25519",
      key,
      decode(signature),
      utf8.encode(payload),
    ))
  )
    throw Error("授权签名无效");
  const data = JSON.parse(payload);
  if (
    data.version !== 1 ||
    !Number.isSafeInteger(data.revision) ||
    data.revision < 1 ||
    !Array.isArray(data.grants) ||
    !data.grants.every((s) => typeof s === "string" && /^[a-f0-9]{64}$/.test(s))
  )
    throw Error("授权数据无效");
  return data;
}

async function readLimited(response) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let length = 0,
    text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return text + decoder.decode();
      length += value.byteLength;
      if (length > limit) throw Error("授权文件过大");
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

export function createLogin(publicKey, request, revisions) {
  let pending = false,
    failures = 0,
    next = 0;
  return async (name, password) => {
    if (pending || performance.now() < next) return "slow";
    pending = true;
    try {
      const grant = await grantFor(name, password);
      if (!grant) return "invalid";
      const response = await request(endpoint, {
        headers: { Accept: "application/vnd.github.raw+json" },
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(12000),
      });
      if ([403, 429].includes(response.status)) return "limited";
      if (!response.ok || response.redirected) return "offline";
      try {
        const data = await verifyRegistry(
          await readLimited(response),
          publicKey,
        );
        if (!(await revisions(data.revision))) return "untrusted";
        if (!data.grants.includes(grant)) {
          next = performance.now() + Math.min(30000, 1000 * 2 ** failures++);
          return "invalid";
        }
        failures = next = 0;
        return "ok";
      } catch {
        return "untrusted";
      }
    } catch {
      return "offline";
    } finally {
      pending = false;
    }
  };
}
