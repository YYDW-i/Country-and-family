import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { edit, backup, restore } from "./roster.mjs";
import { normalizeName } from "../electron/cloud.mjs";
import { issuer, loadOwner, manageAccount } from "./cloud-admin.mjs";
import { dirname, join } from "node:path";
import {
  initialFile,
  ownerFile,
  readPrivate,
  savePrivate,
} from "./admin-store.mjs";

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
    await manageAccount(owner, "list");
    savePrivate(ownerFile, owner);
    console.log("管理密钥已恢复，并已验证云端名单。");
  } finally {
    rl.close();
  }
}

async function manage(listOnly) {
  const owner = loadOwner();

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    for (;;) {
      const { accounts } = await manageAccount(owner, "list");
      console.log("\n山河兵略　·　账号管理　　共 " + accounts.length + " 人\n");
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
        if (accounts.some((a) => a.name === first.name && a.initial))
          showLogin(first);
        else console.log("初始密码已失效。");
        await rl.question("按回车清屏 > ");
        console.clear();
        continue;
      }
      const action = actions[choice];
      if (!Object.hasOwn(actions, choice)) continue;
      const name = normalizeName(
        await rl.question(labels[action] + "，输入游戏账号 > "),
      );
      const id = accounts.find((a) => a.name === name)?.id;
      if (name === "主公" && action === "delete") {
        console.log("「主公」保留用于认领旧档，可停用。");
        continue;
      }
      if (!name) {
        console.log("请输入有效游戏账号。");
        continue;
      }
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
            (action === "delete"
              ? "将永久删除此账号的头像和全部云存档。"
              : "") +
              "确认" +
              labels[action] +
              "「" +
              name +
              "」？输入 Y 确认 > ",
          )
        )
          .trim()
          .toUpperCase() !== "Y"
      )
        continue;
      await manageAccount(owner, action, name, login?.password, id);
      console.log("Supabase 已更新。");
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
  if (process.argv[2] === "restore") await recover();
  else await manage(process.argv[2] === "list");
} catch (e) {
  console.error("账号管理未完成。" + e.message);
  process.exitCode = 1;
}
