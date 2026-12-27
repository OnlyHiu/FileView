<div align="center">

# FileView

**Windows 11 Fluent 风格的多格式文件查看与编辑器**
**A Fluent-design multi-format file viewer & editor for Windows**

![platform](https://img.shields.io/badge/platform-Windows%2010%2F11-0078D4)
![tauri](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)
![react](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![rust](https://img.shields.io/badge/Rust-stable-orange?logo=rust)
![license](https://img.shields.io/badge/license-MIT-green)

[功能](#-功能) · [界面](#-界面预览) · [格式](#-支持格式) · [下载](#-下载) · [更新日志](docs/CHANGELOG.md) · [开发](#-开发) · [许可证](#-许可证)

</div>

---

## 简介

FileView 是一款 Windows 桌面应用。**新建文档默认按纯文本编辑**，JSON 只是按扩展名识别的一种文本格式，不再把新文档预设为 JSON 并报语法错误；打开 Markdown 直接进入**整页阅读**，可点击相对链接跳到其它 Markdown 文档与标题锚点，`Ctrl+B` 一键回到源码编辑。树形 / 表格 / 预览等其余查看能力仍收进右侧可关闭的「查看工具」面板，格式化等 JSON 专用操作集中在「格式化」菜单。
支持 JSON、Markdown、YAML、TOML、CSV、XML、HTML、INI、代码文件与日志的查看与编辑，
内置文档内查找、撤销 / 重做、JSONPath 查询，并可深度集成 Windows 资源管理器（右键菜单 / 文件关联 / 开机自启）。

> Windows 11 Fluent / WinUI 3 风格界面 · Tauri 2 (Rust) + React 18 + Vite + Tailwind CSS

## 🖼️ 界面预览

<p align="center">
  <img src="docs/screenshot.png" alt="FileView 界面预览" width="90%">
</p>

## ✨ 功能

| 模块 | 说明 |
|---|---|
| **多格式查看** | JSON：树形（虚拟滚动）/ 表格（对象数组转表）/ 原始；Markdown：整页阅读（标题 / 列表 / 引用 / 表格 / 硬换行，结构保真；标题锚点、可点击的跨文件链接）/ 源码；YAML·TOML：键结构 / 源码；CSV·TSV：表格（自动识别分隔符）；XML：标签树；HTML：沙箱预览；代码文件：符号大纲 / 源码；日志：级别与时间戳着色 |
| **整页阅读 + 面板化布局** | Markdown 阅读直接铺满主区域，点击文档内链接可跳到另一篇 Markdown（支持 `#锚点`），`Ctrl+B` 或「编辑源码」切回编辑器；其它查看工具 / JSONPath 查询 / 设置仍为右侧可拖拽停靠面板，互不遮挡，Esc 一键关闭 |
| **查找与替换** | Notepad++ 式查找：命中在文档中高亮、查找 / 替换词历史下拉回选、区分大小写、替换 / 全部替换（`Ctrl+F` / `Ctrl+H`）、`Enter` 逐处跳转、`F3` 下一处 |
| **文件夹搜索** | `Ctrl+Alt+F` 在文件夹中递归搜索：底部「搜索结果」窗口列出全部命中（文件 + 行列 + 原文），点击即跳转定位，并可对全部命中批量替换 |
| **历史** | 撤销 / 重做（Ctrl+Z / Ctrl+Y，600ms 合并连续输入）|
| **语法高亮** | JSON / Markdown / YAML / TOML / CSV / XML / HTML / 日志 + 20+ 代码家族（JS·TS·Python·Rust·Go·Java·C#·C++…）关键字、类型、函数与内置常量着色 |
| **解析诊断** | 仅对 JSON 扩展名文件生效（新建 / 未命名文档按纯文本，不再误报）；行列级错误定位、错误行高亮；严格 JSON / JSONC（注释、尾逗号）/ JSONL（逐行）|
| **查询** | JSONPath（`$.a.b[0]`、`[*]`、`..key`、`['key']`）+ 全文搜索（键/值，点击跳转树节点）|
| **编辑保存** | 文档区直接编辑；**Ctrl+S 保存**、Ctrl+Shift+S 另存为、格式化（2/4 空格/Tab）、压缩、键排序、字符串转义 / 反转义（均在「格式化」菜单）|
| **标签页** | 多标签编辑、脏标记（未保存 •）、空白页可删除、拖拽打开、文件变更自动重载 |
| **大文件** | 文档区虚拟滚动：只渲染可见行、只对可见区域做语法高亮，数十 MB 的文件也能流畅打开与滚动 |
| **系统集成** | 右键菜单「用 FileView 打开」、文件关联与默认应用注册、开机自启、一键清理（注册表无残留）|

## 📄 支持格式

| 类型 | 扩展名 | 视图 |
|---|---|---|
| JSON 家族 | `.json` `.jsonc` `.json5` `.jsonl` `.ndjson` `.har` `.geojson` `.webmanifest` | 树形 / 表格 / 原始 |
| Markdown | `.md` `.markdown` `.mdown` | 整页阅读 / 源码 |
| 配置 | `.ini` `.cfg` `.conf` `.config` `.properties` `.env` `.yaml` `.yml` `.toml` | 结构 / 源码 |
| 数据 | `.csv` `.tsv` | 表格 |
| 标记语言 | `.xml` `.svg` `.html` `.htm` `.vue` `.svelte` | 结构 / 预览 |
| 代码 | `.js` `.ts` `.jsx` `.tsx` `.py` `.rs` `.go` `.java` `.cs` `.cpp` `.c` `.h` `.php` `.rb` `.sh` `.ps1` `.sql` `.css` 等 60+ 扩展名 | 大纲 / 源码 |
| 日志 / 文本 | `.log` `.txt` `.text` | 高亮文本 |

## 🖥️ 界面区域

| 区域 | 说明 |
|---|---|
| 文档区 | 源码编辑：行号、语法高亮、当前行高亮、错误行标注，可直接编辑保存；新建文档默认是纯文本 |
| Markdown 阅读区 | 打开 `.md` 后直接铺满主区显示渲染结果，正文可全宽滚动；顶部工具条可「编辑源码」，标题自带锚点；点击 `[链接](other.md)` 在应用内打开目标文件，支持 `#锚点` |
| 查看工具面板 | 右侧停靠，按文件类型提供树形 / 表格 / 预览 / 结构 / 大纲 / 原始视图，可拖拽调宽（Markdown 阅读不使用该面板）|
| 查询面板 | JSONPath 查询与全文搜索，点击结果定位到树节点 |
| 设置面板 | 外观、编辑器偏好、Windows 右键菜单 / 文件关联 / 开机自启 |
| 查找栏 | 文档区顶部：`Ctrl+F` 打开，`Ctrl+H` 展开替换行，命中在正文中高亮 |
| 搜索结果 | 底部面板：列出当前文档与文件夹搜索的全部命中，点击跳转，高度可拖拽 |

> 非 Markdown 文档仍为「文档区 + 面板」并存；Markdown 阅读时主区域整页显示，不再半屏预览。

## 📥 下载

前往 **[Releases](https://github.com/OnlyHiu/FileView/releases)** 获取全部版本，最新版：

| 文件 | 说明 |
|---|---|
| [**FileView_0.2.3_x64_zh-CN.msi**](https://github.com/OnlyHiu/FileView/releases/latest/download/FileView_0.2.3_x64_zh-CN.msi) | MSI 安装包（简体中文，推荐）|
| [**FileView_0.2.3_x64_en-US.msi**](https://github.com/OnlyHiu/FileView/releases/latest/download/FileView_0.2.3_x64_en-US.msi) | MSI 安装包（英文）|
| [**fileview.exe**](https://github.com/OnlyHiu/FileView/releases/latest/download/fileview.exe) | 免安装单文件，双击即用 |

> 安装包使用 **Microsoft WiX Toolset** 官方工具链生成（MSI 格式）。
> 逐用户安装，**无需管理员权限**，默认安装到 `%LOCALAPPDATA%\Programs\FileView`。

> 安装后在设置页勾选扩展名即可注册右键菜单与文件关联。

## 🛠️ 开发

```bash
npm install          # 安装前端依赖
npm run tauri:dev    # 开发模式（Vite + Tauri 窗口）
npm run dev          # 仅浏览器预览（JS 降级解析）
```

测试与打包：

```bash
npm test                      # 前端纯逻辑测试（Node 内置 test runner）
cd src-tauri && cargo test    # Rust 单元测试（解析/格式化/JSONPath/注册表）
npm run tauri:build           # 打包 exe + MSI 安装包（WiX 官方工具链）
```

辅助脚本：

```bash
node scripts/check-ext-sync.mjs   # 前后端扩展名清单一致性校验
node scripts/check-csp.mjs        # 确认 CSP 已嵌入编译产物
node scripts/bench-highlight.mjs  # 大文件分词性能基准
```

> 依赖：Node 18+、Rust stable-msvc、VS Build Tools 2022（C++ 工作负载）、WebView2 运行时（Win11 自带）。
> Rust 测试中的注册表操作被重定向到 `HKCU\Software\FileViewTests` 沙箱，**不会影响系统设置**。

## 📁 项目结构

```
├── src/                    # 前端（React + Tailwind）
│   ├── components/ui.tsx   # WinUI 3 风格组件库
│   ├── features/           # 查看器视图、编辑器、查询、设置页
│   ├── stores/             # zustand 状态
│   └── lib/                # Tauri invoke 封装、类型、高亮（窗口化）
├── src-tauri/              # Rust 后端
│   ├── src/json_core/      # 解析 / 格式化 / JSONPath
│   ├── src/sys/            # 注册表、右键菜单、文件关联、自启
│   └── src/main.rs         # Tauri 命令层
├── scripts/                # 辅助脚本（图标生成、一致性校验、性能基准）
├── push.bat                # 一键推送到仓库
└── docs/                   # 版本控制文档（索引见 docs/README.md）
    ├── README.md           # 文档索引与写作规范
    ├── CHANGELOG.md        # 全部版本的变更汇总
    ├── DESIGN-PLAN.md      # 设计计划（v1.0 愿景，仅作演进背景）
    ├── PLAN-v0.2.0.md      # v0.2.0 需求计划
    ├── RELEASE-v0.2.0.md   # v0.2.0 发行说明
    ├── AUDIT-v0.2.0.md     # v0.2.0 代码审核报告
    ├── RELEASE-v0.2.1.md   # v0.2.1 发行说明
    ├── PLAN-v0.2.3.md      # v0.2.3 需求计划
    ├── RELEASE-v0.2.3.md   # v0.2.3 发行说明
    ├── AUDIT-v0.2.3.md     # v0.2.3 代码审核报告
    ├── PLAN-v0.2.2.md      # v0.2.2 需求计划
    ├── RELEASE-v0.2.2.md   # v0.2.2 发行说明
    └── AUDIT-v0.2.2.md     # v0.2.2 代码审核报告

## 🔗 系统集成实现说明

- 全部注册表写入走 **HKCU**（无需管理员）；写入清单记录于 `HKCU\Software\FileView\managed_keys`，
  卸载 /「一键清理」按清单精准回滚，保证无残留。
- 右键菜单：`HKCU\Software\Classes\*\shell\FileView` 等（位于 Windows 11「显示更多选项」经典菜单）。
- 文件关联：注册 ProgID（`HKCU\Software\Classes\FileView.json` 等）+ `OpenWithProgids` +
  Capabilities/RegisteredApplications；**不伪造 UserChoice**（Windows 哈希保护），
  通过 `ms-settings:defaultapps` 引导用户确认默认应用。
- **文件关联需用户显式勾选后注册**（首次启动不会自动抢占任何扩展名的默认处理程序）。
- 启动时按设置幂等注入系统集成，并自动迁移/清理旧品牌注册表痕迹（仅清理确属本应用旧版本的键）。
- 所有变更后调用 `SHChangeNotify(SHCNE_ASSOCCHANGED)` 即时刷新资源管理器；
  批量注册时只广播一次，避免 Explorer 反复重读。

## 🔒 安全

- 应用配置了**最小化 CSP**（`src-tauri/tauri.conf.json`）：脚本仅允许同源，
  `object-src` / `base-uri` / `form-action` 一律 `none`，
  唯一放行的额外来源是 Tauri 的 IPC 通道 `http://ipc.localhost`。
- Markdown 预览的 HTML 直通走**白名单**：仅保留明确允许的标签与属性，
  `script` / `iframe` / `object` / `meta` 等危险元素连同内容一并移除，
  URL 属性只允许 `http(s)` / `mailto` 等安全协议。
- HTML 预览在 `sandbox=""` 的 iframe 中渲染（无脚本、无表单、独立的 opaque origin）。

## ⚡ 性能

- **大文件虚拟滚动**：文档区只渲染可见行、只对可见区域做语法高亮，
  数十 MB 的文件也能流畅打开与滚动（此前会为每一行生成 DOM 节点并对全文分词）。
- **启动零 Shell 广播**：注册表写入操作全部幂等化，只有真正发生变更时才通知
  资源管理器，避免每次启动都让桌面图标闪烁。

## 📜 许可证

[MIT](LICENSE) © 2025 FileView Team
