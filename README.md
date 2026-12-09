# 山河兵略

架空古代军团战争游戏。可暂停筹谋，统领军团争夺桥渡、关隘与城池。当前版本 **V1.0.0**，Windows 单机离线运行。

## 直接游玩

双击 `release/Shanhe-Binglue-1.0.0-Windows.exe`。便携版无需安装或启动开发服务器。

也可运行 `release/win-unpacked/山河兵略.exe`，此目录必须整体保留。建议分辨率1440×900及以上；最低窗口1120×760。地图使用 WebGL，需要显卡或系统软件渲染支持。

流程：选择战役 → 军营训练/补员/改编 → 部署 → 开始战役 → 完成目标 → 报告 → 继承下一战。菜单也可直接进入临川战场。

## 内容与操作

- 三场战役：临川会战（渡河占城）、苍岭之役（山地守关十日）、东安决战（双方各八军团）。可独立重开，也可继承幸存者与档案。
- 六类兵种：轻/重步兵、长枪、弓弩、轻/重骑兵。原创二维甲胄、盾矛、弓手、战马与军旗兵阵，配青绿舆图、山林、城池和桥渡。
- 持续交战、有限交战容量、方向地形修正、士气/组织/体力、撤退溃散、控制区、有限补给与四级情报。
- 军营支持训练、补员、改编兵种、分拆、合编、老兵调拨；预览素质与资源变化后确认，战中禁止整编。
- 三个本地存档槽，JSON文件导入导出；桌面使用受控文件对话框，读取时校验版本和数据。

| 输入 | 功能 |
|---|---|
| 左键 / Shift+左键 / 拖框 | 单选 / 叠加选择 / 多选我军 |
| 右键 / Shift+右键 | 当前军令目标 / 追加路径 |
| 滚轮 / 中键拖动 | 缩放 / 平移 |
| 空格 / 速度按钮 | 暂停继续 / 0.5、1、2、4倍速 |
| Ctrl+数字 / 数字 | 保存 / 选取编组 |
| F1–F4 / Esc | 常用图层 / 菜单 |

靠近敌军自动交战；交战中须用撤退脱离。弓弩远程支援，骑兵在平原机动更快。临水仅桥渡可通。目标需连续控制三小时，中断或争夺会清除进度。未参战者不获得胜利经验。

## 开发与验证

已实际使用 Node.js 22.18 与 npm 验证，依赖由 `package-lock.json` 锁定。

```powershell
npm ci
npm run dev
```

访问 `http://127.0.0.1:5173`。安装依赖需要联网；构建后游玩不需要网络、账号、服务端或运行时 API。

```powershell
npm test              # 规则、守恒、存档、重放、AI完整战役
npm run typecheck     # TypeScript严格检查
npm run build         # 生产网页到dist
npm run test:ui       # Chrome真实浏览器玩家流程
npm run desktop       # 先build，再运行Electron
npm run package:win   # Windows x64便携EXE到release
npm run test:desktop  # 打包后桌面启动/存档/隔离检查
```

Playwright 默认使用本机 Chrome，路径见 `playwright.config.ts`；其他机器可调整 `executablePath` 或使用 Playwright Chromium。

国内网络若 Electron 下载超时，可在安装或打包前设置：

```powershell
$env:ELECTRON_MIRROR='https://npmmirror.com/mirrors/electron/'
$env:ELECTRON_BUILDER_BINARIES_MIRROR='https://npmmirror.com/mirrors/electron-builder-binaries/'
npm ci
npm run package:win
```

## 工程与版本

`src/core` 为独立固定步长模拟；`src/systems` 为规则；`src/rendering` 为 PixiJS 舆图兵阵；`src/ui` 为 React 界面；`src/store` 为 UI 状态；`src/persistence` 为存档；`data` 为显式128×128地图、兵种、剧本和平衡 JSON；`electron` 为隔离桌面壳。

固定10Hz，每步一分钟游戏时间，现实1秒对应游戏10分钟。同种子、同命令和同游戏时长结果一致。AI 读取阵营观察并走统一军令接口，隐藏位置不进入玩家快照。

本地分支 `codex/war-v1`；标签 `v0.1.0`、`v0.2.0`、`v0.3.0`、`v0.4.0`、`v0.5.0`、`v0.6.0`、`v1.0.0`；每个里程碑中文提交，未推送 GitHub。原始需求书、开发记录及验收矩阵位于 `docs`。

## 已知边界

战斗系数、AI和20–40分钟节奏为首轮试玩参数，尚未经过大规模玩家平衡验证。按需求采用二维俯视军阵，不含三维单兵模拟；音效为本地合成军令鼓音。未开发王朝经营、外交、多人、伤员归队、地图编辑器或移动端。

EXE为本地未签名便携构建，尚无发行证书与自动更新。生成物和测试截图不进入Git，源代码与依赖锁文件可重复构建。原创程序化美术无远程素材或字体；图标来自ISC许可的Lucide；原始Apache-2.0 LICENSE保持不变。
