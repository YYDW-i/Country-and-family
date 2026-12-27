import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// Never pass secret material on a command line or write an unprotected key.
const folder = join(homedir(), ".shanhe-binglue");
function protect(bytes, decrypt) {
  const script = [
    "$ErrorActionPreference='Stop'",
    "Add-Type -AssemblyName System.Security",
    "$data=[Convert]::FromBase64String([Console]::In.ReadToEnd())",
    "$result=[Security.Cryptography.ProtectedData]::" +
      (decrypt ? "Unprotect" : "Protect") +
      "($data,$null,'CurrentUser')",
    "[Console]::Out.Write([Convert]::ToBase64String($result))",
  ].join(";");
  try {
    const result = execFileSync(
      join(
        process.env.SystemRoot,
        "System32/WindowsPowerShell/v1.0/powershell.exe",
      ),
      ["-NoProfile", "-NonInteractive", "-Command", script],
      {
        input: bytes.toString("base64"),
        encoding: "ascii",
        windowsHide: true,
        stdio: ["pipe", "pipe", "ignore"],
      },
    );
    return Buffer.from(result, "base64");
  } catch {
    throw Error(
      "无法使用 Windows 的当前用户密钥，请在原管理员的 Windows 账户运行。",
    );
  }
}
export const ownerFile = join(folder, "owner.dpapi");
export const initialFile = join(folder, "first-login.dpapi");

export function savePrivate(file, value) {
  mkdirSync(folder, { recursive: true });
  writeFileSync(file, protect(Buffer.from(JSON.stringify(value)), false), {
    flag: "wx",
  });
}
export function readPrivate(file) {
  if (!existsSync(file))
    throw Error("未找到本机管理员资料，请使用初始化时的 Windows 账户。");
  return JSON.parse(protect(readFileSync(file), true).toString("utf8"));
}
