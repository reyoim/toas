# ToAS工具箱

面向 Windows 的本地效率工具集（Electron 桌面应用），仓库内同时包含官网前端 `toas-site/`。

## 技术栈

- **桌面端**：Electron 22.3.27（Chromium 108）· Vue 3（选项式 API）· vue-router（hash 模式）· Vite 5
- **运行时能力**：Node.js（`ssh2` SSH 会话、`nodemailer` 邮件、`worker_threads` 独立线程）
- **打包**：electron-builder（NSIS，Windows x64）

## 环境要求

- 目标平台：Windows 7 / 10 / 11
- 开发环境：Node.js ≥ 18

## 目录结构

```
RuoyuServer/
├─ electron/            # 主进程
│  ├─ main.js           # 入口：窗口、IPC、数据存储、事件调度、SSH、本地 API
│  ├─ preload.js        # contextBridge 暴露 electronAPI 到渲染层
│  └─ cpu-worker.js     # CPU 压测 worker（打包时 asarUnpack）
├─ src/                 # 渲染层（Vue 3）
│  ├─ views/            # 页面路由
│  ├─ components/       # 组件
│  ├─ utils/            # 公共工具（格式化、事件、会话）
│  ├─ router/index.js   # hash 路由
│  └─ style.css         # 全局样式与主题变量
├─ build/               # 打包资源（icon.svg/icon.png、installer.nsh）
├─ toas-site/           # 官网（独立 Vue3 + Vite 项目）
└─ package.json
```

## 快速开始

```bash
npm install
npm run dev
```

`dev` 通过 concurrently 同时启动 Vite（127.0.0.1:5173）与 Electron，并 wait-on 等待 Vite 就绪后再拉起窗口。

## 构建打包

```bash
npm run build       # vite build + electron-builder，输出 release/toas-1.0.1-x64.exe
npm run build:dir   # 仅打包目录，不生成安装包
```

## 开发注意事项

- **无边框窗口**：自定义标题栏，默认关闭硬件加速（为兼容 i3-3240 等老平台核显）。
- **主进程 / preload 改动不会热更新**：修改 `electron/main.js`、`electron/preload.js` 后必须完全退出并重启客户端，否则接口缺失或静默失效。
- **数据存储**：业务数据使用自定义 `.ryiod` 格式（形如 `[section;{...},{...}]`），主进程统一读写；`settings.json` 固定位于 `%APPDATA%\toas`。
- **本地 HTTP API**：仅监听 `127.0.0.1:18790`，不对外网开放。
- **CPU 压测**：在独立 worker 线程运行，避免阻塞 UI。
- **前端风格**：统一选项式 API，组件按功能拆分；全局滚动条默认隐藏、滚动时显示。

## 开发约定

### 代码组织
- 前端按功能拆分独立 `.vue` 文件，避免逻辑集中在单个 `App.vue`；统一选项式 API + vue-router。
- 可复用状态在 Electron 主进程统一收集，经 preload 的 `contextBridge` 以 IPC 暴露给渲染层，渲染层不直接访问系统能力。

### 数据与存储
- 业务数据使用 `.ryiod` 自定义格式，按节存储：`[section;{...},{...}]`。
- 写入采用「先写临时文件再 rename」的原子方式；定时每 10 秒落盘，退出时额外补写一次。
- 解析 `.ryiod` 必须跟踪 JSON 嵌套深度（数组括号），否则含数组字段（如事件动作）会被截断、导致数据丢失。

### UI / 交互规范
- 全局滚动条默认隐藏、滚动时显示为 4px 半透明圆角样式，停止滚动 800ms 后自动隐藏。
- 全局自定义 `Dialog` 组件替代原生 `confirm` / `alert` / `prompt`，参数统一。
- 交互元素统一平滑过渡 + 按压下沉反馈；输入框聚焦显示蓝色描边与外环；卡片悬停抬升并显示泛蓝边框。
- 页面切换使用外层统一的淡入上浮过渡，以完整路由路径作为 `key`，覆盖 IOnly 与普通页面的分支切换。

### 平台兼容
- 固定 Electron 22（适配 i3-3240 等老平台），默认关闭硬件加速。
- worker 线程文件需在 electron-builder 配置 `asarUnpack`，否则打包后无法加载。
- 项目无全局 button reset，自定义外观按钮（如 `.switch`、`.mini-btn`）须在自身样式中显式声明 `border: none; padding: 0`。

## 官网（toas-site）

独立 Vue 3 + Vite 项目，依赖与脚本彼此独立：

```bash
cd toas-site
npm install
npm run dev     # 默认 127.0.0.1:5175
```
