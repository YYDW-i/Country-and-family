// Only the public project key is distributed. This endpoint is fixed, even for IPC.
export const endpoint =
  "https://eifqvqkhftwmikloulov.supabase.co/rest/v1/rpc/shanhe";
const key = "sb_publishable_w2nvL5rGdi6_A2OoY-CzEA_cqFKqFHA";
export const maxSave = 4_000_000;
export const validAvatar = (value) =>
  typeof value === "string" &&
  (value === "" ||
    (value.length <= 96000 &&
      /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/u.test(value)));
export const validNickname = (value) =>
  typeof value === "string" &&
  value.trim() !== "" &&
  [...value].length <= 16 &&
  !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);
export const validPassword = (text) =>
  typeof text === "string" &&
  text.trim().length > 0 &&
  [...text].length >= 10 &&
  !text.includes("\0") &&
  new TextEncoder().encode(text).length <= 72;
export function normalizeName(input) {
  if (typeof input !== "string" || input.length > 64) return "";
  const value = input.normalize("NFKC").trim().toLowerCase();
  return /^[\u3400-\u4dbf\u4e00-\u9fffa-z0-9_-]{2,24}$/u.test(value)
    ? value
    : "";
}

export async function requestCloud(input, request = fetch) {
  try {
    const response = await request(endpoint, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(18000),
      body: JSON.stringify({ input }),
    });
    if (response.status === 429) return { error: "limited" };
    if (!response.ok) return { error: "offline" };
    const reply = await response.json();
    if (reply && typeof reply === "object" && !Array.isArray(reply))
      return reply;
  } catch {}
  return { error: "offline" };
}
function player(data) {
  if (
    !data ||
    typeof data.id !== "string" ||
    !/^[0-9a-f-]{36}$/.test(data.id) ||
    !normalizeName(data.name) ||
    normalizeName(data.name) !== data.name ||
    !validNickname(data.nickname) ||
    !validAvatar(data.avatar)
  )
    return null;
  return {
    id: data.id,
    name: data.name,
    nickname: data.nickname,
    avatar: data.avatar,
  };
}

// Construct each request from an allowlist. The renderer cannot pass an arbitrary
// RPC, supply a different user id or read the server-issued session credential.
export function createAccountClient(request = fetch) {
  let token,
    signingIn = false;
  const send = (input) => requestCloud(input, request);
  return async function account(action, fields = {}) {
    if (!fields || typeof fields !== "object") return { error: "invalid" };
    if (action === "register" || action === "login") {
      if (token || signingIn) return { error: "busy" };
      const name = normalizeName(fields.name),
        password = fields.password;
      if (!name) return { error: action === "login" ? "invalid" : "name" };
      if (!validPassword(password))
        return { error: action === "login" ? "invalid" : "password" };
      signingIn = true;
      try {
        const data = await send({ action, name, password });
        if (data.error) return { error: data.error };
        const profile = player(data.player);
        if (
          !profile ||
          profile.name !== name ||
          !/^[0-9a-f]{64}$/.test(data.token) ||
          !Number.isSafeInteger(data.revision) ||
          data.revision < 0 ||
          typeof data.saves !== "string" ||
          data.saves.length > maxSave
        )
          return { error: "format" };
        token = data.token;
        return { player: profile, revision: data.revision, saves: data.saves };
      } finally {
        signingIn = false;
      }
    }
    if (!token) return { error: "expired" };
    let reply;
    switch (action) {
      case "logout": {
        const previous = token;
        token = undefined;
        return send({ action, token: previous });
      }
      case "profile": {
        const nickname =
          typeof fields.nickname === "string" ? fields.nickname.trim() : "";
        if (!validNickname(nickname)) return { error: "nickname" };
        if (!validAvatar(fields.avatar)) return { error: "avatar" };
        reply = await send({ action, token, nickname, avatar: fields.avatar });
        if (!reply.error) {
          const profile = player(reply.player);
          return profile ? { player: profile } : { error: "format" };
        }
        break;
      }
      case "password":
        if (!validPassword(fields.password)) return { error: "password" };
        if (!validPassword(fields.current)) return { error: "invalid" };
        reply = await send({
          action,
          token,
          current: fields.current,
          password: fields.password,
        });
        break;
      case "sync":
        if (
          typeof fields.saves !== "string" ||
          fields.saves.length > maxSave ||
          !Number.isSafeInteger(fields.revision) ||
          fields.revision < 0
        )
          return { error: "size" };
        reply = await send({
          action,
          token,
          saves: fields.saves,
          revision: fields.revision,
        });
        break;
      case "pull":
        reply = await send({ action, token });
        break;
      default:
        return { error: "invalid" };
    }
    if (reply.error) return { error: reply.error };
    if (action === "password")
      return reply.ok === true ? { ok: true } : { error: "format" };
    if (!Number.isSafeInteger(reply.revision) || reply.revision < 0)
      return { error: "format" };
    if (action === "sync") return { revision: reply.revision };
    if (typeof reply.saves !== "string" || reply.saves.length > maxSave)
      return { error: "format" };
    return { revision: reply.revision, saves: reply.saves };
  };
}
