# FileView 代码审核报告（v0.2.3）

**结论**：本版两项用户反馈（新建文档误报 JSON 错、Markdown 半屏预览）以及 Markdown 链接跳转
已完成并通过验证；前端 80 项、后端 64 项测试全通过，`npm run build` 与 `npm run tauri:build`
成功，未发现阻塞发布的缺陷。剩余边界见第 6 节。

发布日期：2026-12-27 · 上一版本：v0.2.2

---

## 1. 审核范围

| 文件 | 变更 |
|---|---|
| `src/lib/types.ts` | 未命名 / 未知扩展名 → `text`；Markdown 视图显示名改为「阅读」 |
| `src/stores/jsonStore.ts` | 初始 `fileKind = "text"` / `view = "raw"`；Markdown 自动预览走主区域并收起面板；搜索结果定位 MD 时回源码 |
| `src/App.tsx` | 新增 `markdownReading` 主区域分支、`changeView`、`toggleViewerOrReading`；查找衔接；MD 隐藏半屏面板；菜单回调与提示更新 |
| `src/components/MenuBar.tsx` | Markdown 专属「阅读（整页）/ 源码编辑」菜单项；解析模式对非 JSON 禁用 |
| `src/features/MarkdownPreview.tsx` | 整页布局 + 阅读工具条；标题 id；同文档锚点；跨文档链接 / 锚点；更换文档复位滚动 |
| `src/lib/markdown.ts` | 导出 `slugifyHeading()`（GitHub 风格） |
| `src/lib/paths.ts` | 导出 `splitHref()`；`resolveRelativePath()` 只解析文件部分，非法 `%` 回退 |
| `src/styles/index.css` | 标题 `scroll-margin-top`、链接悬停、正文首尾边距 |
| `src/lib/types.test.ts`（新增） | 文本默认 / JSON 识别 4 项 |
| `src/lib/paths.test.ts`、`src/lib/markdown.test.ts` | 锚点 / 编码 / slug 用例 8 项 |
| 版本与文档 | `package.json`、`package-lock.json`、`Cargo.toml`、`Cargo.lock`、`tauri.conf.json`、`APP_VERSION`、设置页版本、README、`docs/*` v0.2.3 |

## 2. 审核方法

1. 通读全部改动与相邻调用链（视图切换、标签切换、查找、搜索结果定位、会话恢复、启动恢复）。
2. 运行 `npm test`、`cargo test`、`npm run build`、`npm run tauri:build`、
   `node scripts/check-ext-sync.mjs`、`node scripts/check-csp.mjs`。
3. 用本机 headless Edge + Chrome DevTools Protocol 对 dev 页面做 16 项界面冒烟检查
   （临时脚本，不在仓库内）：新建输入、打开 MD、标题 id、同文档锚点、跨文档链接 / 锚点、
   `Ctrl+B` 往返、编辑源码按钮。
4. 针对边界做代码走查：锚点编码、同文件链接、空 Markdown、查找从阅读态进入源码、
   搜索结果定位、切换标签 / 解析模式、外部协议安全。

## 3. 核心行为核对（输入 → 期望 → 实际）

| 输入 / 操作 | 期望 | 实测结果 |
|---|---|---|
| 新建标签，输入 `hello, this is plain text { not json` | 不出现 JSON 诊断，状态为文本 | 通过：状态栏 `✓ 文本`、`文本 · 1 行 · 36 B`；无 `个问题` |
| 未命名文档 / 未知扩展名 | `kindFromPath === "text"`、`langFromPath === "text"` | 通过：`types.test.ts` 4 项 |
| 打开 `config.json` | 仍为 JSON，树形 / 表格 / 原始视图可用 | 通过：`viewsFor("json")` 为 `tree/table/raw` |
| 用选择器打开 `指南.md` | 主区域整页阅读，无半屏侧栏 | 通过：`main` 宽 1416，滚动区宽 1416，无 `aside`，`.markdown-body` 在 `main` 内 |
| `## ✨ 功能` 出现两次 | id 为 `-功能`、`-功能-1` | 通过：DOM 查询一致 |
| 点击 `[跳到功能](#-功能)` | 滚到该标题 | 通过：`scrollTop` 0 → 417 |
| 点击 `[下一章](下一章.md#章节)` | 应用内打开目标 MD，h1 = 下一章，滚到 `h2#章节` | 通过：`h1`「下一章」、`scrollTop` 728 |
| 阅读态按 `Ctrl+B` 两次 | 源码编辑器 ↔ 整页阅读 | 通过：`textarea` ↔ `.markdown-body` 正确往返 |
| 点击阅读工具条「编辑源码」 | 切到源码编辑 | 通过：`textarea` 出现、`.markdown-body` 消失 |
| `splitHref("other.md#%E7%AB%A0%E8%8A%82")` | `{path:"other.md", anchor:"章节"}` | 通过：`paths.test.ts` |
| `resolveRelativePath(..., "sub/other.md#章节")` | `sub\other.md`（不含 `#章节`） | 通过：`paths.test.ts` |
| `resolveRelativePath(..., "a%23b.md")` | 解码为 `a#b.md`，不当锚点拆分 | 通过：`paths.test.ts` |
| `resolveRelativePath(..., "100%汇报.md")` | 非法 `%` 回退原样，不整体失败 | 通过：`paths.test.ts` |
| `javascript:` / `data:` 链接 | 不产生可执行 href | 通过：原有 Markdown 安全回归测试仍全通过 |

## 4. 审核中发现并修正的问题

| # | 发现 | 处理 / 结果 |
|---|---|---|
| A1 | `toggleReplaceRow` 分支用了未从 store 取出的 `replaceOpen`，`tsc` 报 TS2304，第一次 `tauri:build` 在 beforeBuild 阶段失败 | 在 App 的 store selector 中补 `replaceOpen`；重跑 `npx tsc --noEmit` 与 `npm run build` 通过 |
| A2 | 自审发现 `splitHref()` 已解码锚点，`scrollToAnchor()` 又解码一次，`%25` 这类字面量会被多解一层 | 去掉第二次解码；锚点只在 `splitHref` 解码一次 |
| A3 | `MarkdownPreview` 的 effect 在 `contentRef` 为空（空文档分支）时提前返回，`lastDocRef` 不更新，重新有内容时可能不复位滚动 | 把 `docChanged` / `lastDocRef` 更新移到 `contentRef` 判断之前 |
| A4 | 阅读态下如果 `replaceOpen` 之前就是 `true`，`Ctrl+H` 的旧逻辑会把它 toggle 掉（反而收起替换行） | 阅读态分支改为仅在未打开时 `toggleReplace()`；同步补依赖 |
| A5 | 第一次 `cargo test` / `tauri:build` 读取 `target/*/build/tauri-<hash>/out/permissions/...` 时指向**旧工作区路径**（此前整个工程连同 `target` 一起移动过），报「系统找不到指定的路径」 | 这是构建缓存问题，不是源码缺陷：删除对应 `target/debug|release/build/tauri-<hash>` 缓存让 Tauri 重新生成权限清单，随后 cargo test 与 tauri build 均成功 |

> 说明：A1 是本次改动引入、在构建前被 `tsc` 拦下并已修复的问题，未进入最终产物；
> A5 只动生成缓存，不动源码或用户数据。最终验证以修复后的重跑结果为准。

## 5. 最终验证记录

| 项目 | 结果 |
|---|---|
| `npm test` | 80 / 80 通过（v0.2.2 为 68） |
| `cargo test` | 64 / 64 通过 |
| `npm run build` | 通过（tsc + vite，87 modules） |
| `npm run tauri:build` | 退出码 0，产出下列 MSI |
| `node scripts/check-ext-sync.mjs` | rust 73 = ts 73，无缺失 / 重复 |
| `node scripts/check-csp.mjs` | 在 release exe 中找到最小化 CSP |
| headless Edge UI 冒烟 | 16 / 16 通过（新建文本、整页阅读、锚点、链接、Ctrl+B、编辑源码） |

## 6. 遗留 / 未覆盖边界

- **Markdown 相对图片**（`![](img.png)`）仍按原有策略由 webview 解析，未做本地磁盘路径转写；
  本次需求只要求链接跳转，未扩大范围修改图片管线。
- 轻量 Markdown 渲染器不支持带标题的链接（`[x](a.md "title")`）或目标路径含裸空格；
  这是既有渲染器能力边界。本次覆盖 `README.md` 风格的普通相对链接与 `#锚点`。
- Markdown 阅读态的查找选择「切回源码」而不是高亮渲染 HTML：搜索偏移 / 替换只存在于源码层，
  这一取舍已写入发行说明。
- 未做安装向导交互测试（MSI 安装 / 升级）；已完成构建、产物与可执行文件版本信息检查。
- 界面冒烟使用 headless Edge + mock 的 Tauri 文件读取，不是完整 Tauri WebView 的端到端测试；
  真实文件读取命令（`read_file_text`）本身沿用既有实现，未改动。

## 7. 构建产物

生成时间：2026-12-27（本地时区 Etc/GMT-8） · 工具链：Tauri 2.11.6 / cargo 1.98.1 / Node 24.19.0

| 产物（相对 `src-tauri/target/release/`） | 字节数 | SHA-256 |
|---|---:|---|
| `fileview.exe` | 3,849,728 | `a7ea3880828385ef485f8582885d2f6ff9e71402618e33acacfc01475a1e95e3` |
| `bundle/msi/FileView_0.2.3_x64_zh-CN.msi` | 1,818,624 | `1ed07e9edd152f15bc76cde96fa7b91d3fd889f2f8803757992cc9393dfe104f` |
| `bundle/msi/FileView_0.2.3_x64_en-US.msi` | 1,822,720 | `f5117b04907983f409089f0c2de59cbc72c98059a956dfee960696ac125513eb` |

`fileview.exe` 的文件版本 / 产品版本均为 `0.2.3`（读取 Windows FileVersionInfo 实测）。
