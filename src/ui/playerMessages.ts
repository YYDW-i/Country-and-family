const messages: Record<string, string> = {
  invalid: "账号或密码有误，或账号已停用。",
  name: "账号限 2～24 个汉字、字母、数字、短横线或下划线。",
  taken: "该账号已有玩家使用，请换一个。",
  password: "密码至少 10 个字符，最多 72 个 UTF-8 字节。",
  same: "新密码不能与当前密码相同。",
  nickname: "昵称限 1～16 个可见字符。",
  avatar: "请上传有效的 JPG、PNG 或 WebP 照片。",
  offline: "网络连接失败，请稍后重试。",
  limited: "操作过于频繁，请稍后再试。",
  busy: "正在处理上一次请求，请稍候。",
  locked: "本机已有窗口登录了此账号，请先关闭该窗口。",
  expired: "登录已过期或账号已停用，请重新登录。",
  format: "存档或资料无法读取，请联系管理员。",
};
export const playerMessage = (code?: string) =>
  messages[code ?? ""] ?? "请求失败，请稍后重试。";
