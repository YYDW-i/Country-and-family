import { describe, it, expect, vi } from "vitest";
import {
  createAccountClient,
  normalizeName,
  validAvatar,
  validPassword,
  validNickname,
} from "../electron/cloud.mjs";
import { PlayerStore } from "../src/persistence/player";
import {
  encodeSaves,
  decodeSaves,
  legacyEntries,
} from "../src/persistence/cloudSave";
import { gzipSync } from "node:zlib";

const player = {
  id: "4dd61460-af7a-4269-a6ed-12263193cf5c",
  name: "guest",
  nickname: "归云",
  avatar: "",
};
const initial = { player, revision: 0, saves: "" };
const kingdom = "shanhe-three-kingdoms-262-v1",
  slot = "shanhe-save-slots-v1";
function journal() {
  let data;
  return {
    read: async () => data,
    write: async (value) => {
      data = structuredClone(value);
    },
  };
}
describe("玩家账号", () => {
  it("规范账号、限制密码字节长度和头像格式", () => {
    expect(normalizeName("  ＵSeＲ_1 ")).toBe("user_1");
    expect(normalizeName("../账号")).toBe("");
    expect(validNickname("将\u202e军")).toBe(false);
    expect(validPassword("家".repeat(24))).toBe(true);
    expect(validPassword("家".repeat(25))).toBe(false);
    expect(validAvatar("https://example.org")).toBe(false);
    expect(validAvatar("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
  });
  it("桌面请求隐藏会话，不允许指派归属或调用管理接口", async () => {
    const token = "a".repeat(64),
      requests = [];
    const client = createAccountClient(async (url, options) => {
      expect(options.redirect).toBe("error");
      expect(options.credentials).toBe("omit");
      const { input } = JSON.parse(options.body);
      requests.push(input);
      return Response.json(
        input.action === "login"
          ? { ...initial, token }
          : { revision: 1, ok: true },
      );
    });
    expect(await client("pull")).toEqual({ error: "expired" });
    const signed = await client("login", {
      name: "guest",
      password: "test-credentials",
      operation: "list",
    });
    expect(signed).toEqual(initial);
    expect(await client("admin", { operation: "list" })).toEqual({
      error: "invalid",
    });
    await client("sync", {
      revision: 0,
      saves: "",
      name: "other",
      token: "supplied",
    });
    expect(requests[1]).toEqual({
      action: "sync",
      revision: 0,
      saves: "",
      token,
    });
    await client("logout");
    expect(await client("pull")).toEqual({ error: "expired" });
    expect(requests.length).toBe(3);
  });
  it("无效服务响应不能放行", async () => {
    const client = createAccountClient(async () =>
      Response.json({ ...initial, token: "short" }),
    );
    expect(
      await client("register", { name: "guest", password: "test-credentials" }),
    ).toEqual({ error: "format" });
    expect(await client("pull")).toEqual({ error: "expired" });
  });
});
describe("玩家云存档", () => {
  it("只迁移战役、天下图、自由生涯和地图，保留备份", async () => {
    const entries = {
      [kingdom]: "蜀",
      [kingdom + ":manual:3"]: "吴",
      [slot]: "[]",
      "shanhe.maps.v1": "[]",
      "shanhe-free-career-v1:auto-2": "春",
      "shanhe-free-career-v1:manual-10.bak": "副本",
    };
    const old = {
      ...entries,
      "shanhe-bgm": "1",
      "shanhe-free-career-v1:manual-10.tmp": "草稿",
      extra: "secret",
    };
    const data = legacyEntries({
      length: Object.keys(old).length,
      key: (i) => Object.keys(old)[i],
      getItem: (k) => old[k],
    });
    expect(data).toEqual(entries);
    expect(await decodeSaves(await encodeSaves(data))).toEqual(entries);
    await expect(
      decodeSaves(gzipSync('{"__proto__":"bad"}').toString("base64")),
    ).rejects.toThrow();
    await expect(encodeSaves({ "shanhe-bgm": "1" })).rejects.toThrow();
  });
  it("离线更改保留在本机，同一玩家下次登录继续提交，成功后清除暂存", async () => {
    const local = journal();
    const offline = await PlayerStore.open(
      initial,
      async () => ({ error: "expired" }),
      local,
    );
    offline.setItem(kingdom, "汉");
    expect(await offline.flush()).toBe(false);
    expect((await local.read()).entries[kingdom]).toBe("汉");
    const request = vi.fn(async () => ({ revision: 1 }));
    const resume = await PlayerStore.open(initial, request, local);
    expect(resume.getItem(kingdom)).toBe("汉");
    expect(await resume.flush()).toBe(true);
    expect(await local.read()).toBeUndefined();
    expect(await decodeSaves(request.mock.calls[0][1].saves)).toEqual({
      [kingdom]: "汉",
    });
  });
  it("上传时连续写入不会漏掉后一次，临时键不进入云端", async () => {
    const calls = [];
    const store = await PlayerStore.open(
      initial,
      async (_, payload) => {
        calls.push(payload);
        if (calls.length === 1) store.setItem(kingdom, "汉");
        return { revision: payload.revision + 1 };
      },
      journal(),
    );
    store.setItem(kingdom, "魏");
    store.setItem("shanhe-free-career-v1:manual-1.tmp", "临时");
    await store.flush();
    expect(calls.map((c) => c.revision)).toEqual([0, 1]);
    expect(await decodeSaves(calls[1].saves)).toEqual({ [kingdom]: "汉" });
    expect(store.getSnapshot().revision).toBe(2);
  });
  it.each(["local", "cloud"])("两端冲突要由玩家选择版本 %s", async (choice) => {
    const local = journal();
    const remote = {
      revision: 3,
      saves: await encodeSaves({ [kingdom]: "魏" }),
    };
    await local.write({ revision: 2, entries: { [kingdom]: "吴" } });
    const request = vi.fn(async (action) =>
      action === "pull" ? remote : { revision: 4 },
    );
    const store = await PlayerStore.open(
      { ...initial, ...remote },
      request,
      local,
    );
    store.setItem(kingdom, "蜀");
    expect(await store.flush()).toBe(false);
    expect(store.getSnapshot().status).toBe("conflict");
    expect(request).not.toHaveBeenCalled();
    await store.reconcile(choice);
    expect(store.getItem(kingdom)).toBe(choice === "local" ? "蜀" : "魏");
    expect(store.getSnapshot().revision).toBe(choice === "local" ? 4 : 3);
    expect(await local.read()).toBeUndefined();
  });
  it("云端已收到但本机未确认时，重登不会误报冲突", async () => {
    const local = journal(),
      entries = { [kingdom]: "蜀" };
    await local.write({ entries, revision: 0 });
    const store = await PlayerStore.open(
      { ...initial, revision: 1, saves: await encodeSaves(entries) },
      vi.fn(),
      local,
    );
    expect(store.getSnapshot().status).toBe("saved");
    expect(await local.read()).toBeUndefined();
    expect(store.importLegacy()).toBe(false);
  });
});
