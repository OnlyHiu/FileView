# FileView v0.2.3 需求计划

> 目标：新建文档不再被预设为 JSON（不再因为随手的文字而在底部报解析错误），
> 把 JSON 还原为「按扩展名识别的一种文本格式」；Markdown 查阅改为**整页阅读**，
> 并让文档内的链接可以点击跳转到其它 Markdown 文档（含标题锚点）。
> 最后提升版本号并重新打包。

发布日期：2026-12-27 · 上一版本：v0.2.2

---

## 1. 现状问题（用户反馈）

| # | 问题 | 现象 | 根因 |
|---|---|---|---|
| P1 | 新建文档被强制当成 JSON | 新建标签输入任意文字，底部状态显示 `✗ n 个问题`，编辑区出现错误行高亮 | `kindFromPath(null)` / `langFromPath(null)` 都返回 `"json"`；`jsonStore` 的初始 `fileKind` 也是 `"json"`，于是未命名文档也走 JSON 解析 |
| P2 | Markdown 预览只占界面一半 | 打开 Markdown 后，渲染结果挤在右侧「查看工具」面板，左半边仍是源码，阅读区很窄 | `autoPreviewFor()` 对 Markdown 返回 `{ view: "preview", panel: "viewer" }`，走的是半屏停靠面板 |
| P3 | Markdown 链接不能跳到其它文档的指定位置 | `[下一章](next.md#章节)` 点击失败；`#功能` 这类文档内锚点点击无反应 | 链接解析把 `#章节` 当成文件名的一部分去读磁盘；渲染出的标题没有任何 `id`，没有可滚动到的锚点 |
| P4 | 阅读与查找 / 搜索定位的衔接 | 若阅读视图直接铺满主区，原查找栏会盖在渲染结果上，打不出高亮；搜索结果点击的字符偏移定位也只存在于源码编辑器 | 原实现只有「源码 + 侧栏预览」并存时才能兼顾两者，缺少从阅读态返回源码的衔接 |

---

## 2. v0.2.3 目标形态

```
┌───────────────────────────────────────────────────────────────┐
│ 菜单栏 / 工具栏 / 标签栏                                        │
├───────────────────────────────────────────────────────────────┤
│ 指南.md  ·  Markdown 阅读                       [ 编辑源码 ]  │
├───────────────────────────────────────────────────────────────┤
│                                                               │
│   FileView 测试指南                                           │
│                                                               │
│   跳到功能   ← 点击→ 同文档锚点滚动                            │
│   下一章     ← 点击→ 在应用内打开 下一章.md#章节（滚到标题）     │
│                                                               │
│   …整页滚动的渲染正文（不再有半屏查看工具面板）…                 │
│                                                               │
├───────────────────────────────────────────────────────────────┤
│ 状态栏                                                         │
└───────────────────────────────────────────────────────────────┘
```

核心原则：

1. **纯文本是默认**：新建 / 未命名 / 未知扩展名都按文本处理；只有真正的 JSON 扩展名才解析 JSON、显示诊断。
2. **Markdown 整页阅读**：阅读视图占满主区域，`Ctrl+B` 或「编辑源码」随时回到源码。
3. **链接真的能走**：相对路径按当前文档所在目录解析；`#锚点`（同文档或跨文档）跳到对应标题。
4. **原有能力不回退**：查找、搜索定位、HTML/JSON 等其它格式的侧栏视图保持原有行为。

---

## 3. 功能需求

### 3.1 文档类型（对应 P1）

- **FR-1 默认纯文本**：`kindFromPath(null)` 与 `langFromPath(null)` 返回 `"text"`；
  新建标签（以及零标签状态输入自动创建的文档）按纯文本高亮，不再按 JSON 高亮。
- **FR-2 JSON 按扩展名识别**：`.json` / `.jsonc` / `.jsonl` 等 JSON 家族扩展名仍识别为 JSON，
  继续提供树形 / 表格 / 原始视图、JSON 诊断、格式化、JSONPath 查询。
- **FR-3 新建不报 JSON 错**：新建空白标签不解析、不显示诊断；输入任意文字后状态为纯文本
  （`✓ 文本` / `文本 · n 行 · …`），`result` 保持 `null`，没有 `✗ 个问题` 与错误行。
- **FR-4 菜单随之收敛**：解析模式（严格 JSON / JSONC / JSONL）对非 JSON 文档禁用，
  不再暗示所有文档都要按 JSON 解析。
- **FR-5 其它类型不回退**：HTML 仍在右侧面板沙箱预览；CSV / XML / 配置 / 代码等视图不变。

### 3.2 Markdown 整页阅读（对应 P2、P4）

- **FR-6 整页显示**：打开 Markdown 后自动进入阅读视图，渲染结果在主区域铺满显示，
  不再打开占界面一半的查看工具面板；进入时收起旧的查看工具面板与查找栏。
- **FR-7 阅读 ↔ 源码**：`Ctrl+B`、工具栏「眼睛」按钮、「视图」菜单都可以在
  整页阅读与源码编辑之间切换；阅读工具条提供「编辑源码」按钮。
- **FR-8 视图菜单**：Markdown 的「视图」菜单显示「Markdown 阅读（整页）」与
  「Markdown 源码编辑」的勾选项；其它文件类型保持原查看工具 / 视图菜单。
- **FR-9 空文件**：空的 Markdown 打开时先回到源码编辑（避免一打开就被空预览挡住）；
  在阅读视图里也可以显示空状态提示。
- **FR-10 查找衔接**：在 Markdown 阅读视图按 `Ctrl+F` / `Ctrl+H` 时自动切回源码并打开查找栏；
  点击 Markdown 的搜索结果命中时也切回源码，让原有的字符偏移定位照常工作。
- **FR-11 切换文档复位阅读位置**：从链接进入另一篇 Markdown 时回到顶部；带锚点时滚到对应标题。

### 3.3 Markdown 链接与锚点（对应 P3）

- **FR-12 跨文档链接**：`[下一章](next.md)`、`[规范](./docs/规范.md)`、`../README.md`
  与 URL 编码路径都按当前文档所在目录解析，并在应用内打开目标文件。
- **FR-13 锚点**：标题渲染后自动生成 GitHub 风格 `id`（小写、去符号、空白转 `-`，
  如 `✨ 功能` → `-功能`）；重复标题依次追加 `-1`、`-2`。
- **FR-14 同文档锚点**：`[功能](#-功能)` 点击后滚到对应标题。
- **FR-15 跨文档锚点**：`next.md#章节` 打开目标文档后滚到 `章节` 标题；
  `#` 后的 URL 编码（`%E7%AB%A0%E8%8A%82`）会被正确解码。
- **FR-16 锚点不污染文件名**：`splitHref()` 单独拆分 `#…`，`resolveRelativePath()` 只解析文件部分；
  文件名里的 `%23` 不会被误当成锚点分隔符。
- **FR-17 安全不回退**：外部 `http(s)` / `mailto` / `tel` / `ftp` 交给系统打开；
  未知协议直接忽略；危险协议仍由 Markdown 白名单渲染拦截。

### 3.4 发版（对应发布）

- **FR-18 版本号**：`package.json` / `package-lock.json` / `Cargo.toml` / `Cargo.lock` /
  `tauri.conf.json` / `APP_VERSION` / 设置页版本 / README 下载链接统一升级到 `0.2.3`。
- **FR-19 文档**：新增 v0.2.3 的 PLAN / RELEASE / AUDIT 三件套，更新 `CHANGELOG.md`、
  `docs/README.md`、`docs/DESIGN-PLAN.md` 与主 README。
- **FR-20 打包**：`npm run tauri:build` 产出 `FileView_0.2.3_x64_zh-CN.msi` 与
  `FileView_0.2.3_x64_en-US.msi`，并保留未打包的 release 可执行文件。

---

## 4. 技术方案

| 领域 | 方案 |
|---|---|
| 类型判定 | `src/lib/types.ts`：`kindFromPath(null)` / `langFromPath(null)` → `"text"`；JSON 分支不动 |
| 初始状态 | `src/stores/jsonStore.ts`：初始 `fileKind = "text"`、`view = "raw"`；`autoPreviewFor(markdown)` 改为 `{ view: "preview", panel: "none" }`（空文件回 `raw`） |
| 整页渲染 | `src/App.tsx`：`markdownReading = isMarkdown && activeTab && view === "preview"`；主区域渲染 `<MarkdownPreview onEdit>` 代替 `SourceEditor`；不渲染半屏 viewer 面板 |
| 阅读切换 | `App.changeView()` / `toggleViewerOrReading()` / `togglePreview()`；`Ctrl+B` 对 Markdown 直接在 `preview ↔ raw` 切换；菜单条目同步 |
| 链接解析 | `src/lib/paths.ts` 新增并导出 `splitHref()`；`resolveRelativePath()` 只解析 `#` 之前的文件部分，非法 `%` 转义回退原文 |
| 标题锚点 | `src/lib/markdown.ts` 导出 `slugifyHeading()`；`MarkdownPreview` 在 `dangerouslySetInnerHTML` 渲染后为标题补 `id`，重复标题加 `-1` / `-2` |
| 链接点击 | `MarkdownPreview`：同文档锚点直接 `scrollIntoView`；跨文档链接先 `readFileText(target)` → `loadFile`；携带锚点时记入 `pendingAnchor`，新 HTML 渲染完成后滚动；换文档时 `scrollTop = 0` |
| 查找衔接 | `App.toggleFind()` / `toggleReplaceRow()` 在阅读态先切 `raw`；`revealAt()` 对 Markdown 的搜索结果请求切 `raw`；阅读态下不显示 `FindBar` |
| 样式 | `src/styles/index.css`：标题 `scroll-margin-top`，链接悬停底色，正文首尾边距收紧 |

---

## 5. 验收标准与实测结果

| # | 验收标准 | 实测 |
|---|---|---|
| 1 | 新建标签输入 `hello, this is plain text { not json` 不再出现 JSON 报错 | 通过：状态栏为 `✓ 文本` / `文本 · 1 行 · 36 B`，无「个问题」；`新文档 not shown as JSON type` |
| 2 | JSON 文件仍按 JSON 解析，结构与诊断能力不回退 | 通过：`kindFromPath("config.json") === "json"`、`viewsFor("json")` 为 tree / table / raw |
| 3 | 打开 Markdown 在完整主区域显示（不出现半屏侧栏） | 通过：1440 宽窗口下 `main` 宽 1416、滚动区宽 1416，`aside` 不存在，`.markdown-body` 位于 `main` 内 |
| 4 | 标题锚点与重复标题后缀正确 | 通过：`✨ 功能` → `-功能`，重复第二个 → `-功能-1` |
| 5 | 点击同文档锚点滚到标题 | 通过：`scrollTop` 0 → 417 |
| 6 | 点击 `下一章.md#章节` 在应用内打开目标 MD 并滚到 `章节` | 通过：`h1` 变为「下一章」，`h2#章节` 存在，`scrollTop` 728 |
| 7 | `Ctrl+B` /「编辑源码」在整页阅读与源码之间切换 | 通过：两次 `Ctrl+B` 往返，`textarea` ↔ `.markdown-body` 切换正确 |
| 8 | 新文档 / 锚点 / 编码路径 / slug 的纯逻辑回归测试 | 通过：`npm test` 80 / 80（新增 12 项：paths 5、markdown 3、types 4） |
| 9 | Rust 后端测试不回退 | 通过：`cargo test` 64 / 64 |
| 10 | 类型检查与前端构建 | 通过：`npm run build` 无报错 |
| 11 | Tauri release 打包 | 见 `RELEASE-v0.2.3.md` 的产物一节（实测文件路径、大小） |
| 12 | 版本号统一为 0.2.3；三件套齐备 | 通过（本版文档 + 对应版本号改动） |

> 第 3–7 项另外用本机 headless Edge + Chrome DevTools Protocol 做了 16 项界面冒烟检查，
> 全部通过（脚本为临时验证用，不进入仓库）。

---

## 6. 实施结果

见 [`RELEASE-v0.2.3.md`](./RELEASE-v0.2.3.md)（发行说明）与
[`AUDIT-v0.2.3.md`](./AUDIT-v0.2.3.md)（代码审核报告）。
