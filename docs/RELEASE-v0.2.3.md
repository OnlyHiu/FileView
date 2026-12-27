# FileView v0.2.3

**新建文档回归纯文本，不再被预设为 JSON；Markdown 改为整页阅读，并支持点击链接跳转到其它 Markdown 与标题锚点。**

发布日期：2026-12-27 · 上一版本：v0.2.2

---

## ✨ 重点变化（用户反馈）

### 1. 新建文档默认是纯文本，JSON 只是按扩展名识别的一种文本格式

**现象**：以前每次新建标签，输入任意文字，底部状态都会出现 `✗ n 个问题`，
编辑区还冒出 JSON 错误行；明明只是写点普通文本，却像打开了一个坏掉的 JSON 编辑器。

**根因**：`kindFromPath(null)` 与 `langFromPath(null)` 都返回 `"json"`，
`jsonStore` 的初始 `fileKind` 也是 `"json"`——未命名文档因此被默认当作 JSON 解析。

**修复**：

- 未命名文档、未知扩展名统一按 **`text`** 处理：不高亮成 JSON、不解析 JSON、没有诊断与红线；
  状态栏显示 `✓ 文本` / `文本 · n 行 · …`。
- JSON 家族文件（`.json` / `.jsonc` / `.jsonl` 等）仍识别为 JSON：树形 / 表格 / 原始视图、
  JSON 诊断、格式化、JSONPath 查询全部保留。
- 「格式化 → 解析模式」菜单对非 JSON 文档禁用，不再误导用户；
  「视图」菜单对纯文本文档只提供文本视图。
- 零标签状态直接输入时自动创建的文档同样是纯文本。

> 注意：未命名的粘贴内容不再自动按 JSON 解析。需要 JSON 功能时，请保存为 `.json`（或直接打开 JSON 文件）。

### 2. Markdown 整页阅读，不再占用半屏侧栏

**现象**：打开 `.md` 后，渲染结果挤在右侧「查看工具」面板里（默认占窗口一半），
左侧还是源码，阅读区窄且两边视线来回切换。

**修复**：

- 打开 Markdown 直接进入**整页阅读视图**：渲染结果在主区域铺满显示，右侧查看工具面板自动收起。
- 阅读视图顶部有文件名与「编辑源码」按钮；`Ctrl+B` 或工具栏「眼睛」按钮在
  **整页阅读 ↔ 源码编辑**之间往返。
- 「视图」菜单为 Markdown 提供「Markdown 阅读（整页）」「Markdown 源码编辑」两个勾选项；
  其它文件类型（HTML / JSON / CSV / XML / 配置 / 代码）的查看工具面板与快捷键不变。
- 空 Markdown 打开时先落在源码编辑，避免被空预览挡住；在阅读视图里也为空文件显示提示。
- 从一篇 Markdown 点击链接进入另一篇时，阅读位置自动回到顶部（带锚点则滚到该标题）。
- Markdown 阅读态按 `Ctrl+F` / `Ctrl+H` 会自动切回源码再打开查找 / 替换；
  点击 Markdown 的搜索结果命中时也会切回源码，原有字符偏移定位继续可用。

### 3. Markdown 链接可以点击跳到其它 Markdown（含锚点）

- 继续支持 `[下一章](下一章.md)`、`./docs/规范.md`、`../README.md` 与 URL 编码路径：
  按当前文档所在目录解析，在应用内直接打开目标文件，不是丢给浏览器。
- **新增标题锚点**：渲染后按 GitHub 风格为标题生成 `id`
  （小写、去符号、空白转 `-`；`✨ 功能` → `-功能`，重复标题依次 `-1` / `-2`）。
- **同文档锚点**：`[跳到功能](#-功能)` 点击后滚到对应标题。
- **跨文档锚点**：`[下一章](下一章.md#章节)` 打开目标文件后滚到 `章节` 标题；
  `%E7%AB%A0%E8%8A%82` 这样的编码锚点会被正确解码。
- 锚点不再混入文件名：`splitHref()` 拆开 `#…` 后只解析文件部分；
  文件名里的 `%23` 不会被误当锚点分隔符，非法百分号转义也不会让整个链接失效。
- 安全不回退：`http(s)` / `mailto` / `tel` / `ftp` 仍交给系统打开，未知协议直接忽略，
  `javascript:` / `data:` 等危险协议仍由 Markdown 白名单渲染拦截。

---

## 🛠️ 其它

- Markdown 标题加了 `scroll-margin-top`，锚点跳转不贴顶；链接悬停有底色，
  正文首尾边距收紧，阅读排版更自然。
- 新增纯逻辑测试：
  - `src/lib/types.test.ts`：未命名 / 未知扩展名按文本，JSON 仍按扩展名识别（4 项）；
  - `src/lib/paths.test.ts`：`splitHref`、带锚点路径、`%23` 文件名、非法 `%`（5 项）；
  - `src/lib/markdown.test.ts`：GitHub 风格 slug、带锚点的跨文档链接 href（3 项）。
- 版本号统一升级至 **0.2.3**：`package.json` / `package-lock.json`（同时修正了旧名
  `json-viewer` / 旧版本 `0.1.0`）/ `Cargo.toml` / `Cargo.lock` / `tauri.conf.json` /
  `APP_VERSION` / 设置页 / README 下载链接。
- 补 `docs/PLAN-v0.2.3.md`、`docs/RELEASE-v0.2.3.md`、`docs/AUDIT-v0.2.3.md` 三件套，
  并更新 `CHANGELOG.md`、`docs/README.md`、`docs/DESIGN-PLAN.md` 与主 README。

---

## 📦 下载与构建产物

| 文件 | 说明 |
|---|---|
| [**FileView_0.2.3_x64_zh-CN.msi**](https://github.com/OnlyHiu/FileView/releases/latest/download/FileView_0.2.3_x64_zh-CN.msi) | MSI 安装包（简体中文，推荐）|
| [**FileView_0.2.3_x64_en-US.msi**](https://github.com/OnlyHiu/FileView/releases/latest/download/FileView_0.2.3_x64_en-US.msi) | MSI 安装包（英文）|

本地打包产物位于 `src-tauri/target/release/bundle/msi/`；
可执行文件为 `src-tauri/target/release/fileview.exe`。实测文件大小与校验值见本版
[`AUDIT-v0.2.3.md`](./AUDIT-v0.2.3.md) 的「构建产物」一节。

---

## ✅ 验证

- `npm test`：**80 / 80 通过**（v0.2.2 为 68，新增 12 项）。
- `cargo test`：**64 / 64 通过**（后端未改，不回退）。
- `npm run build`：类型检查与 Vite 构建通过。
- `npm run tauri:build`：产物见上。
- 另用本机 headless Edge + CDP 做了 16 项界面冒烟检查（新建纯文本无报错、Markdown 整页、
  标题锚点、同文档滚动、跨文档链接与锚点滚动、Ctrl+B 往返、编辑源码按钮），全部通过。
  该脚本为临时验证用，不进入仓库。

详见 [`AUDIT-v0.2.3.md`](./AUDIT-v0.2.3.md)。
