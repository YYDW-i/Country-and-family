import { expect, it, vi } from "vitest";
import {
  newOwner,
  edit,
  publicKey,
  seal,
  openRoster,
  backup,
  restore,
} from "../scripts/roster.mjs";
import {
  createLogin,
  verifyRegistry,
  accountName,
  endpoint,
  limit,
} from "../electron/access.mjs";
import policy from "../electron/policy.cjs";

it("备份需配套恢复码和发行公钥，换机后可读原名单", async () => {
  const owner = newOwner(),
    { file, code } = backup(owner),
    key = publicKey(owner);
  const text = seal(owner, [], 8);
  expect(file).not.toContain(owner.signing);
  expect(() => restore(file, backup(owner).code, key)).toThrow();
  expect(() => restore(file, code, publicKey(newOwner()))).toThrow();
  expect(await openRoster(restore(file, code, key), text)).toEqual({
    accounts: [],
    revision: 8,
  });
});

it("签发、重置、停用、恢复、删除，名单内不包含账号和明文密码", async () => {
  const owner = newOwner(),
    rows = [];
  const user = await edit(rows, "add", "云中客");
  expect(user.password).toMatch(/^[\w-]{24}$/);
  await expect(edit(rows, "add", "云中客")).rejects.toThrow();
  const first = seal(owner, rows, 1);
  expect(first).not.toContain(user.name);
  expect(first).not.toContain(user.password);
  const { accounts } = await openRoster(owner, first);
  expect(accounts).toEqual(rows);
  let revision = 1;
  const check = async (credentials, expected) => {
    const body = seal(owner, accounts, ++revision);
    const request = vi.fn(async () => new Response(body));
    const login = createLogin(publicKey(owner), request, () => true);
    expect(await login(credentials.name, credentials.password)).toBe(expected);
    expect(request).toHaveBeenCalledWith(
      endpoint,
      expect.objectContaining({
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
      }),
    );
    expect(JSON.stringify(request.mock.calls)).not.toContain(credentials.name);
    expect(JSON.stringify(request.mock.calls)).not.toContain(
      credentials.password,
    );
  };
  await check(user, "ok");
  await check({ ...user, name: "另一位" }, "invalid");
  await edit(accounts, "disable", user.name);
  await check(user, "invalid");
  const next = await edit(accounts, "reset", user.name);
  await check(next, "invalid");
  await edit(accounts, "enable", user.name);
  await check(user, "invalid");
  await check(next, "ok");
  await edit(accounts, "delete", user.name);
  await check(next, "invalid");
});

it("无效输入、网络中断、限流、签名损坏、旧名单和超大响应均不放行", async () => {
  const owner = newOwner(),
    rows = [];
  const { name, password } = await edit(rows, "add", "Cloud01");
  const key = publicKey(owner),
    text = seal(owner, rows, 3);
  expect(accountName(" Ｃloud01 ")).toBe(name);
  expect(accountName("<账号>")).toBe("");
  await expect(verifyRegistry(text, publicKey(newOwner()))).rejects.toThrow();
  const bad = text.replace("revision", "revision_");
  const request = vi
    .fn()
    .mockRejectedValueOnce(Error("offline"))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(new Response(bad))
    .mockResolvedValueOnce(new Response("x".repeat(limit + 1)))
    .mockResolvedValueOnce(new Response(text));
  const login = createLogin(key, request, (r) => r > 3);
  expect(await login([], password)).toBe("invalid");
  expect(await login(name, "  ")).toBe("invalid");
  expect(request).not.toHaveBeenCalled();
  for (const code of [
    "offline",
    "limited",
    "offline",
    "untrusted",
    "untrusted",
    "untrusted",
  ])
    expect(await login(name, password)).toBe(code);
});
it("一次仅能验证一个请求，错密后短暂限速", async () => {
  const owner = newOwner(),
    rows = [];
  const c = await edit(rows, "add", "行军将军");
  const request = vi.fn(async () => new Response(seal(owner, [], 1)));
  const login = createLogin(publicKey(owner), request, () => true);
  const attempt = login(c.name, c.password);
  expect(await login(c.name, c.password)).toBe("slow");
  expect(await attempt).toBe("invalid");
  expect(await login(c.name, c.password)).toBe("slow");
  expect(request).toHaveBeenCalledTimes(1);
});
it("仅解锁后可请求战局资源，协议路径和史料链接受限", () => {
  const { assetPath, entry, historicalLink } = policy;
  expect(assetPath(entry, false)).toBe("index.html");
  const prefix = "shanhe://game/assets/";
  expect(assetPath(prefix + "index-a_1234-s.js", false)).toBeTruthy();
  expect(assetPath(prefix + "game-a_1234-s.js", false)).toBeNull();
  expect(assetPath(prefix + "game-a_1234-s.js", true)).toBeTruthy();
  for (const path of [
    "other.json",
    "%",
    "nested/image-12345678.png",
    "icon-00000000.png:stream",
    "game-12345678.js?x",
  ])
    expect(assetPath(prefix + path, true)).toBeNull();
  expect(historicalLink("https://www.mod.gov.cn/")).toBeTruthy();
  for (const url of [
    "file:///local",
    "https://www.mod.gov.cn:9999/",
    "https://user@www.mod.gov.cn/",
    "https://example.org/",
  ])
    expect(historicalLink(url)).toBeNull();
});
it("桌面存档只接收限定格式、大小和 JSON 后缀", () => {
  for (const format of ["shanhe-save", "shanhe-realm"])
    expect(() =>
      policy.validateExport(JSON.stringify({ format, version: 1 })),
    ).not.toThrow();
  for (const data of ["{}", 0, "invalid", "a".repeat(8_000_001)])
    expect(() => policy.validateExport(data)).toThrow();
  for (const path of [
    "note.txt",
    "foo.json",
    "/a/file.json.exe",
    "/file:abc.json",
  ])
    expect(() => policy.savePath(path)).toThrow();
});
