import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import {
  branch,
  repo,
  resource,
  grantFor,
  accountName,
} from "../electron/access.mjs";
import {
  edit,
  newOwner,
  openRoster,
  publicKey,
  seal,
  backup,
  restore,
} from "./roster.mjs";
import { dirname, join } from "node:path";
import {
  initialFile,
  ownerFile,
  readPrivate,
  savePrivate,
} from "./admin-store.mjs";

const issuer = new URL("../electron/issuer.json", import.meta.url);
const root = "repos/" + repo;
const firstName = "主公";
const actions = {
  1: "add",
  2: "reset",
  3: "disable",
  4: "enable",
  5: "delete",
};
const labels = {
  add: "新建账号",
  reset: "重置密码",
  disable: "停用账号",
  enable: "恢复账号",
  delete: "删除账号",
};

function github(path, data, method = "POST") {
  const args = ["api", "--hostname", "github.com", path];
  if (data) args.push("--method", method, "--input", "-");
  try {
    return JSON.parse(
      execFileSync("gh", args, {
        encoding: "utf8",
        input: data ? JSON.stringify(data) : undefined,
        windowsHide: true,
        timeout: 30000,
        maxBuffer: 2 * 1024 * 1024,
        stdio: ["pipe", "pipe", "ignore"],
      }),
    );
  } catch (error) {
    let status;
    try {
      status = JSON.parse(error.stdout).status;
    } catch {}
    throw Error(
      status === "409" || status === "422"
        ? "云端已有变更。请刷新名单后再操作。"
        : "GitHub 请求未完成。请检查网络和 gh auth status，重新查看名单再操作。",
    );
  }
}
function checkOwner() {
  if (github("user").login !== repo.split("/")[0])
    throw Error("请用仓库所有者的 GitHub 账户登录 gh。");
}

// Create a separate, history-independent registry branch. Creating a ref is
// atomic and cannot replace an existing registry, even on a repeated init.
async function init() {
  if (existsSync(issuer) && !existsSync(initialFile))
    throw Error("发行公钥已经存在。请在原机管理或从备份恢复。");
  checkOwner();
  if (!existsSync(ownerFile)) {
    if (existsSync(issuer))
      throw Error("已有发行公钥，拒绝覆盖。请使用原管理员电脑。");
    savePrivate(ownerFile, newOwner());
  }
  const owner = loadOwner();
  if (!existsSync(issuer))
    writeFileSync(
      issuer,
      JSON.stringify({ publicKey: publicKey(owner) }, null, 2) + "\n",
      { flag: "wx" },
    );
  const accounts = [];
  if (!existsSync(initialFile))
    savePrivate(initialFile, await edit(accounts, "add", firstName));
  else {
    const { name, password } = readPrivate(initialFile);
    accounts.push({
      name,
      grant: await grantFor(name, password),
      enabled: true,
    });
  }
  const content = seal(owner, accounts, 1);
  await openRoster(owner, content);
  const tree = github(root + "/git/trees", {
    tree: [{ path: "access.json", mode: "100644", type: "blob", content }],
  });
  const commit = github(root + "/git/commits", {
    message: "初始化山河兵略签名授权名单",
    tree: tree.sha,
    parents: [],
  });
  github(root + "/git/refs", { ref: "refs/heads/" + branch, sha: commit.sha });
  console.log("授权分支已建立。请用账号管理工具查看本机初始密码。");
}
function loadOwner() {
  const owner = readPrivate(ownerFile);
  if (
    existsSync(issuer) &&
    publicKey(owner) !== JSON.parse(readFileSync(issuer, "utf8")).publicKey
  )
    throw Error("本机密钥与发行公钥不匹配。");
  return owner;
}
async function readCloud(owner) {
  const file = github(resource + "?ref=" + branch);
  const state = await openRoster(
    owner,
    Buffer.from(file.content, "base64").toString("utf8"),
  );
  return { ...state, sha: file.sha };
}
function showLogin({ name, password }) {
  console.log(
    "\n游戏账号　" +
      name +
      "\n游戏密码　" +
      password +
      "\n请私下交付，勿发到 GitHub。",
  );
}

async function recover() {
  if (existsSync(ownerFile)) throw Error("本机已有管理密钥，拒绝覆盖。");
  checkOwner();
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const file = (await rl.question("请输入 .recovery 备份文件的完整路径 > "))
      .trim()
      .replace(/^"|"$/g, "");
    if (!file.endsWith(".recovery")) throw Error("请选择 .recovery 文件。");
    const code = (await rl.question("请输入恢复码 > ")).trim();
    console.clear();
    const owner = restore(
      readFileSync(file, "utf8"),
      code,
      JSON.parse(readFileSync(issuer, "utf8")).publicKey,
    );
    await readCloud(owner);
    savePrivate(ownerFile, owner);
    console.log("管理密钥已恢复，并已验证云端名单。");
  } finally {
    rl.close();
  }
}

async function manage(listOnly) {
  const owner = loadOwner();
  checkOwner();
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    for (;;) {
      const { accounts, revision, sha } = await readCloud(owner);
      console.log("\n山河兵略　·　账号管理　　第 " + revision + " 版\n");
      for (const a of accounts)
        console.log(a.enabled ? "　可用　" : "　停用　", a.name);
      if (listOnly) return;
      console.log(
        "\n1 新建　2 重置密码　3 停用　4 恢复　5 删除　6 刷新　0 退出",
      );
      if (existsSync(initialFile)) console.log("7 查看本机「主公」初始密码");
      console.log("8 备份管理员密钥");
      const choice = (await rl.question("请选择 > ")).trim();
      if (choice === "0") return;
      if (choice === "6") continue;
      if (choice === "8") {
        const { file, code } = backup(owner);
        const target = join(
          dirname(ownerFile),
          "shanhe-" + Date.now() + ".recovery",
        );
        writeFileSync(target, file, { flag: "wx" });
        console.log("加密备份已写入 " + target + "\n恢复码　" + code);
        await rl.question(
          "请将备份文件与恢复码分开保管，记录完毕后按回车清屏 > ",
        );
        console.clear();
        continue;
      }
      if (choice === "7" && existsSync(initialFile)) {
        const first = readPrivate(initialFile);
        const grant = await grantFor(first.name, first.password);
        if (accounts.some((a) => a.grant === grant)) showLogin(first);
        else console.log("初始密码已失效。");
        await rl.question("按回车清屏 > ");
        console.clear();
        continue;
      }
      const action = actions[choice];
      if (!Object.hasOwn(actions, choice)) continue;
      const name = accountName(
        await rl.question(labels[action] + "，输入游戏账号 > "),
      );
      let login;
      try {
        login = await edit(accounts, action, name);
      } catch (e) {
        console.log(e.message);
        continue;
      }
      if (
        action !== "add" &&
        (
          await rl.question(
            "确认" + labels[action] + "「" + name + "」？输入 Y 确认 > ",
          )
        )
          .trim()
          .toUpperCase() !== "Y"
      )
        continue;
      const text = seal(owner, accounts, revision + 1);
      await openRoster(owner, text);
      github(
        resource,
        {
          branch,
          sha,
          message: "管理山河兵略授权名单 · " + labels[action],
          content: Buffer.from(text).toString("base64"),
        },
        "PUT",
      );
      console.log("已发布到 GitHub。下一次登录时生效。");
      if (
        name === firstName &&
        ["reset", "delete"].includes(action) &&
        existsSync(initialFile)
      )
        unlinkSync(initialFile);
      if (login) {
        showLogin(login);
        await rl.question("密码仅显示这一次，妥善保存后按回车清屏 > ");
        console.clear();
      }
    }
  } finally {
    rl.close();
  }
}

try {
  if (process.argv[2] === "init") await init();
  else if (process.argv[2] === "restore") await recover();
  else await manage(process.argv[2] === "list");
} catch (e) {
  console.error("账号管理未完成。" + e.message);
  process.exitCode = 1;
}
