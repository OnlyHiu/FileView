// JSON 文档状态：标签页、解析结果、视图、搜索/查询

import { create } from "zustand";
import * as api from "../lib/api";
import { useSettingsStore } from "./settingsStore";
import {
  kindFromPath,
  kindLabel,
  resolveView,
  type FileKind,
  type FlatNode,
  type ParseMode,
  type ParseResult,
  type Tab,
  type ViewMode,
} from "../lib/types";

/** 右侧工具面板：none = 全部收起，文档区独占 */
export type PanelKind = "none" | "viewer" | "query" | "settings";

interface JsonState {
  tabs: Tab[];
  /** 当前活动标签；tabs 为空时为 null（允许删到一个页面都不剩） */
  activeTabId: number | null;
  /** 右侧工具面板 */
  panel: PanelKind;
  view: ViewMode;
  parseMode: ParseMode;
  /** 当前文件大类（由活动标签页路径推导） */
  fileKind: FileKind;
  result: ParseResult | null;
  parsing: boolean;
  /**
   * 折叠状态：按**节点路径**（path）索引，而非节点 id。
   * 节点 id 是每次解析时按遍历顺序重新分配的，文档头部增删一个键就会整体错位；
   * 路径则在结构不变时保持稳定。
   */
  expanded: Record<string, boolean>;
  selectedId: number | null;
  searchQuery: string;
  searchInKeys: boolean;
  searchInValues: boolean;
  searchHits: number[];
  queryExpr: string;
  queryHits: string[];
  queryError: string | null;
  statusMessage: string;
  /** 文档内查找 */
  findQuery: string;
  findCaseSensitive: boolean;
  /** 命中位置（字符偏移），按出现顺序 */
  findMatches: number[];
  /** 当前命中的下标；-1 表示未选中 */
  findIndex: number;
  /** 查找栏是否展开 */
  findOpen: boolean;
  /**
   * 定位序号：仅在用户**显式**导航查找（下一个/上一个）时递增，
   * 用于触发编辑器重新选中命中位置。文档编辑导致的重算不会递增，
   * 否则会在用户打字时反复把光标抢走。
   */
  findNonce: number;
  /**
   * 是否已显式导航过查找结果（下一个/上一个）。
   * 未导航过时按回车应定位到第一处命中，而不是第二处。
   */
  findNavigated: boolean;
  /**
   * 关闭查找栏时的定位目标：把光标送回最后命中的位置并聚焦编辑区。
   * 查找栏打开期间定位不抢输入焦点，关闭时再交还焦点。
   */
  findFocus: { start: number; end: number; nonce: number } | null;
  /** 替换内容 */
  replaceQuery: string;
  /** 是否展开替换行 */
  replaceOpen: boolean;
  /** 外部定位请求（搜索结果面板点击命中）：按路径 + 偏移定位 */
  docReveal: { path: string; offset: number; length: number; nonce: number } | null;

  // actions
  setPanel: (p: PanelKind) => void;
  /** 切换面板：同面板再次点击则收起 */
  togglePanel: (p: PanelKind) => void;
  setView: (v: ViewMode) => void;
  setParseMode: (m: ParseMode) => void;
  newTab: () => void;
  closeTab: (id: number) => void;
  switchTab: (id: number) => void;
  loadFile: (path: string, text: string) => void;
  /** 从主窗口分离出来的标签：在新窗口建立独立文档（含未保存内容） */
  loadDetached: (name: string, path: string | null, text: string, dirty: boolean) => void;
  reloadFromDisk: (path: string, text: string) => void;
  setEditorText: (text: string) => void;
  undo: () => void;
  redo: () => void;
  reparse: () => Promise<void>;
  saveFile: () => Promise<void>;
  saveFileAs: () => Promise<void>;
  escapeString: () => void;
  unescapeString: () => void;
  toggleExpand: (path: string) => void;
  expandTo: (id: number) => void;
  select: (id: number | null) => void;
  setSearch: (q: string) => void;
  toggleSearchScope: (which: "keys" | "values") => void;
  runSearch: () => void;
  setQueryExpr: (e: string) => void;
  runQuery: () => Promise<void>;
  openFind: () => void;
  closeFind: () => void;
  setFindQuery: (q: string) => void;
  toggleFindCase: () => void;
  /** 文档内容或活动标签变化后重新计算查找命中（偏移量必须随文本变化） */
  syncFind: () => void;
  findNext: () => void;
  findPrev: () => void;
  setReplaceQuery: (q: string) => void;
  toggleReplace: () => void;
  /** 替换当前命中并定位到下一处 */
  replaceCurrent: () => void;
  /** 替换文档内全部命中 */
  replaceAll: () => void;
  revealAt: (path: string, offset: number, length: number) => void;
  applyFormat: () => Promise<void>;
  applyMinify: () => Promise<void>;
  applySort: () => Promise<void>;
  setStatus: (msg: string) => void;
}

let tabSeq = 1;

/** reparse 竞态保护：单调递增序号，丢弃过期结果 */
let reparseSeq = 0;
/** runQuery 竞态保护：单调递增序号，丢弃过期结果 */
let querySeq = 0;
/** 编辑防抖定时器 */
let reparseTimer: ReturnType<typeof setTimeout> | null = null;

/** 各文件最近一次从磁盘读入的文本（用于判断本地是否有未保存修改） */
const diskBaselines = new Map<string, string>();

/** 每个标签的编辑历史（撤销 / 重做） */
interface TabHistory {
  undo: string[];
  redo: string[];
  /** 上次记录编辑的时间戳，用于合并连续输入 */
  lastEditAt: number;
}

const histories = new Map<number, TabHistory>();
/** 连续输入合并窗口（毫秒） */
const EDIT_COALESCE_MS = 600;
/** 历史栈上限 */
const HISTORY_LIMIT = 200;
/** 超过该长度时，查找命中计算改为防抖（大文档逐键扫描全文会卡顿） */
const FIND_DEBOUNCE_THRESHOLD = 200_000;
/** 查找扫描防抖时长（毫秒） */
const FIND_DEBOUNCE_MS = 200;

/** 查找扫描防抖定时器 */
let findScanTimer: ReturnType<typeof setTimeout> | null = null;

function historyOf(tabId: number): TabHistory {
  let h = histories.get(tabId);
  if (!h) {
    h = { undo: [], redo: [], lastEditAt: 0 };
    histories.set(tabId, h);
  }
  return h;
}

export function getDiskBaseline(path: string): string | undefined {
  return diskBaselines.get(path);
}

/**
 * 记录最近打开文件（最多 10 条，最近优先），持久化到设置。
 *
 * 用模块级累加器串行化：settings.recentFiles 只在 patch 的 IPC 回来后才更新，
 * 两次 loadFile 落在同一个 IPC 窗口内时若都基于旧值计算，后一次会覆盖前一次
 * （会话恢复时按路径逐个 loadFile 就会触发）。
 */
let recentAccumulator: string[] | null = null;

function recordRecent(path: string) {
  const st = useSettingsStore.getState();
  const base = recentAccumulator ?? st.settings.recentFiles ?? [];
  const recent = [path, ...base.filter((p) => p !== path)].slice(0, 10);
  recentAccumulator = recent;
  void st.patch({ recentFiles: recent });
}

const makeTab = (name = "未命名", text = ""): Tab => ({
  id: tabSeq++,
  name,
  path: null,
  text,
});

function countLines(text: string): number {
  if (!text) return 0;
  let n = 1;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) n += 1;
  return n;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

/** 活动标签页变化后：文件大类 + 与之匹配的视图（无效视图回落默认） */
function docStateFor(tab: Tab | undefined, currentView: ViewMode) {
  const kind = kindFromPath(tab?.path ?? null);
  return { fileKind: kind, view: resolveView(currentView, kind) } as const;
}

/**
 * 打开 Markdown / HTML 时的默认预览策略。
 *
 * - Markdown：阅读视图直接铺满主界面（不再占用右侧「查看工具」面板的一半宽度），
 *   因此 `view = "preview"` 由 App 在主区域渲染 MarkdownPreview，并顺手收起面板。
 *   空文件没有可读内容，回到源码编辑，避免一打开就被空预览挡住。
 * - HTML：仍然沿用右侧查看工具面板的沙箱预览。
 *
 * 其余文件类型保持原面板状态。
 */
function autoPreviewFor(tab: Tab | undefined): { view: ViewMode; panel: PanelKind } | null {
  const kind = kindFromPath(tab?.path ?? null);
  if (kind === "markdown") {
    return tab && tab.text.trim()
      ? { view: "preview", panel: "none" }
      : { view: "raw", panel: "none" };
  }
  if (kind === "html") {
    return { view: "preview", panel: "viewer" };
  }
  return null;
}

/**
 * 空白文档不挂查看工具面板。
 *
 * 典型场景：把已开启预览的文件「分离为独立窗口」后，主窗口只剩默认的空白页，
 * 此时不应继续挂着上一个文档的预览窗口。
 */
function panelForDoc(s: JsonState, tab: Tab | undefined): { panel?: PanelKind } {
  const empty = !tab || (!tab.path && tab.text.trim() === "");
  return empty && s.panel === "viewer" ? { panel: "none" } : {};
}

/** 标签页是否有未保存的更改 */
export function isTabDirty(t: Tab): boolean {
  if (t.path) return diskBaselines.get(t.path) !== t.text;
  return t.text.trim().length > 0;
}

/** 自动展开策略：根 + 前两层 */
function autoExpand(nodes: FlatNode[]): Record<string, boolean> {
  const expanded: Record<string, boolean> = {};
  for (const n of nodes) {
    if (n.depth <= 1 && n.has_children) expanded[n.path] = true;
  }
  return expanded;
}

export const useJsonStore = create<JsonState>((set, get) => ({
  tabs: [makeTab()],
  activeTabId: 1,
  panel: "none",
  view: "raw",
  parseMode: "strict",
  fileKind: "text",
  result: null,
  parsing: false,
  expanded: {},
  selectedId: null,
  searchQuery: "",
  searchInKeys: true,
  searchInValues: true,
  searchHits: [],
  queryExpr: "$.",
  queryHits: [],
  queryError: null,
  statusMessage: "就绪",
  findQuery: "",
  findCaseSensitive: false,
  findMatches: [],
  findIndex: -1,
  findOpen: false,
  findNonce: 0,
  findNavigated: false,
  findFocus: null,
  replaceQuery: "",
  replaceOpen: false,
  docReveal: null,

  setPanel: (p) => set({ panel: p }),

  togglePanel: (p) => set((s) => ({ panel: s.panel === p ? "none" : p })),
  setView: (v) => set({ view: v }),
  setParseMode: (m) => {
    set({ parseMode: m });
    void get().reparse();
  },

  newTab: () => {
    const t = makeTab();
    set((s) => ({
      tabs: [...s.tabs, t],
      activeTabId: t.id,
      result: null,
      expanded: {},
      ...docStateFor(t, s.view),
      ...panelForDoc(s, t),
    }));
    void get().reparse();
  },

  closeTab: (id) => {
    set((s) => {
      const tabs = s.tabs.filter((t) => t.id !== id);
      // 允许删到零个页面（包括最后一个空白页）
      const activeTabId =
        s.activeTabId === id ? (tabs.length ? tabs[tabs.length - 1].id : null) : s.activeTabId;
      // 关闭的是当前标签：解析结果/折叠/选中/命中都属于被关闭的文档，必须一并清空，
      // 否则新标签会短暂显示旧文档的 JSON 错误行
      const closedActive = s.activeTabId === id;
      const nextActive = tabs.find((t) => t.id === activeTabId);
      return {
        tabs,
        activeTabId,
        result: closedActive ? null : s.result,
        expanded: closedActive ? {} : s.expanded,
        searchHits: closedActive ? [] : s.searchHits,
        selectedId: closedActive ? null : s.selectedId,
        ...docStateFor(nextActive, s.view),
        ...panelForDoc(s, nextActive),
      };
    });
    // 释放该标签的撤销历史，避免长期运行时无界增长
    histories.delete(id);
    get().syncFind();
    void get().reparse();
  },

  switchTab: (id) => {
    set((s) => ({
      activeTabId: id,
      // 切换标签：折叠/选中/命中均按文档维度，跨标签复用会导致展开错位与错误高亮
      expanded: {},
      selectedId: null,
      searchHits: [],
      result: null,
      // JSONPath 查询结果同样属于文档维度，跨标签复用会显示上一个文件的路径
      queryHits: [],
      queryError: null,
      // 外部定位请求同样按文档维度，切走即作废
      docReveal: null,
      ...docStateFor(s.tabs.find((t) => t.id === id), s.view),
      ...panelForDoc(s, s.tabs.find((t) => t.id === id)),
    }));
    // 命中偏移是相对文本的：换文档后必须重算
    get().syncFind();
    void get().reparse();
  },

  loadFile: (path, text) => {
    const name = path.split(/[\\/]/).pop() ?? path;
    recordRecent(path);
    const existing = get().tabs.find((t) => t.path === path);
    // 已有未保存修改的同一文件：**不能**用磁盘内容覆盖内存文本，
    // 否则用户未保存的编辑会被静默丢弃（且脏标记也会被抹掉）。
    if (existing && isTabDirty(existing)) {
      set((s) => ({
        activeTabId: existing.id,
        // 与切换标签一致：解析结果 / 折叠 / 命中都按文档维度重置
        expanded: {},
        selectedId: null,
        searchHits: [],
        result: null,
        queryHits: [],
        queryError: null,
        statusMessage: `「${name}」有未保存的修改，已保留当前内容（请先保存或另存为）`,
      }));
      get().syncFind();
      void get().reparse();
      return;
    }
    diskBaselines.set(path, text);
    set((s) => {
      const existingTab = s.tabs.find((t) => t.path === path);
      if (existingTab) {
        return {
          activeTabId: existingTab.id,
          tabs: s.tabs.map((t) => (t.id === existingTab.id ? { ...t, text } : t)),
          expanded: {},
          selectedId: null,
          ...docStateFor(existingTab, s.view),
          ...(autoPreviewFor(existingTab) ?? {}),
        };
      }
      const t: Tab = { id: tabSeq++, name, path, text };
      // 打开文件时清掉从未编辑过的空白「未命名」标签，避免残留空标签页
      const blank = s.tabs.find((x) => !x.path && !isTabDirty(x) && x.text.trim() === "");
      const rest = blank ? s.tabs.filter((x) => x.id !== blank.id) : s.tabs;
      return {
        tabs: [...rest, t],
        activeTabId: t.id,
        expanded: {},
        selectedId: null,
        ...docStateFor(t, s.view),
        ...(autoPreviewFor(t) ?? {}),
      };
    });
    // 文档换了：命中偏移必须按新文档重算，否则高亮会标到错误位置
    get().syncFind();
    void get().reparse();
  },

  loadDetached: (name, path, text, dirty) => {
    // 未保存的文件内容：没有磁盘基线，保证脏标记与主窗口一致
    if (path && !dirty) diskBaselines.set(path, text);
    else if (path) diskBaselines.delete(path);
    if (path) recordRecent(path);
    set((s) => {
      const t: Tab = { id: tabSeq++, name, path, text };
      const blank = s.tabs.find(
        (x) => x.id === s.activeTabId && !x.path && x.text.trim() === ""
      );
      const rest = blank ? s.tabs.filter((x) => x.id !== blank.id) : s.tabs;
      return {
        tabs: [...rest, t],
        activeTabId: t.id,
        expanded: {},
        selectedId: null,
        ...docStateFor(t, s.view),
        ...(autoPreviewFor(t) ?? {}),
      };
    });
    get().syncFind();
    void get().reparse();
  },

  // 磁盘文件变化后的自动重载：更新文本但保留展开/选中状态
  reloadFromDisk: (path, text) => {
    diskBaselines.set(path, text);
    set((s) => ({
      tabs: s.tabs.map((t) => (t.path === path ? { ...t, text } : t)),
    }));
    get().syncFind();
    void get().reparse();
  },

  setEditorText: (text) => {
    const before = get();
    const beforeTab = before.tabs.find((t) => t.id === before.activeTabId);
    const prevText = beforeTab?.text;
    set((s) => {
      // 零页面状态下直接输入：自动创建空白文档
      if (!s.tabs.some((t) => t.id === s.activeTabId)) {
        const t: Tab = { id: tabSeq++, name: "未命名", path: null, text };
        return { tabs: [...s.tabs, t], activeTabId: t.id, ...docStateFor(t, s.view) };
      }
      return {
        tabs: s.tabs.map((t) => (t.id === s.activeTabId ? { ...t, text } : t)),
      };
    });
    // 记录撤销历史：连续输入在 600ms 内合并为一步
    const s = get();
    const tab = s.tabs.find((t) => t.id === s.activeTabId);
    // 自动创建空白文档时没有「上一个文本」：无需记历史，
    // 但仍要重算命中并触发解析，否则新文档永远不会被解析。
    if (!tab) return;
    if (prevText !== undefined && prevText !== text) {
      const h = historyOf(tab.id);
      const now = Date.now();
      if (now - h.lastEditAt > EDIT_COALESCE_MS) {
        h.undo.push(prevText);
        if (h.undo.length > HISTORY_LIMIT) h.undo.shift();
      }
      // 任何新编辑都必须作废重做栈——否则「撤销 → 继续输入 → 重做」会用旧内容
      // 覆盖用户刚输入的字符，造成静默丢字。
      h.redo.length = 0;
      h.lastEditAt = now;
    }
    // 文本已变：查找命中偏移必须重算，否则会跳到错误位置
    get().syncFind();
    // 防抖解析：连续输入时不逐键触发
    if (reparseTimer) clearTimeout(reparseTimer);
    reparseTimer = setTimeout(() => {
      reparseTimer = null;
      void get().reparse();
    }, 250);
  },

  undo: () => {
    const s = get();
    const tab = s.tabs.find((t) => t.id === s.activeTabId);
    if (!tab) return;
    const h = historyOf(tab.id);
    const prev = h.undo.pop();
    if (prev === undefined) {
      set({ statusMessage: "没有可撤销的操作" });
      return;
    }
    h.redo.push(tab.text);
    h.lastEditAt = 0;
    set((st) => ({
      tabs: st.tabs.map((t) => (t.id === tab.id ? { ...t, text: prev } : t)),
      statusMessage: "已撤销",
    }));
    get().syncFind();
    void get().reparse();
  },

  redo: () => {
    const s = get();
    const tab = s.tabs.find((t) => t.id === s.activeTabId);
    if (!tab) return;
    const h = historyOf(tab.id);
    const next = h.redo.pop();
    if (next === undefined) {
      set({ statusMessage: "没有可重做的操作" });
      return;
    }
    h.undo.push(tab.text);
    h.lastEditAt = 0;
    set((st) => ({
      tabs: st.tabs.map((t) => (t.id === tab.id ? { ...t, text: next } : t)),
      statusMessage: "已重做",
    }));
    get().syncFind();
    void get().reparse();
  },

  reparse: async () => {
    const { activeTabId, tabs, parseMode } = get();
    const tab = tabs.find((t) => t.id === activeTabId);
    if (!tab) return;
    // 序号先于所有分支递增：否则「切到空白 / 非 JSON 文档」时，
    // 在途的旧解析仍会通过 seq 校验，把上一个文档的树写进当前文档。
    const seq = ++reparseSeq;
    // 空白文档：不解析、不报错，展示空状态
    if (!tab.text.trim()) {
      set({
        result: null,
        parsing: false,
        searchHits: [],
        selectedId: null,
        statusMessage: "空白文档 — 打开文件或粘贴内容",
      });
      return;
    }
    // 非 JSON 文本类文件：不做 JSON 解析（避免误报语法错误），只展示文本统计
    const kind = kindFromPath(tab.path);
    if (kind !== "json") {
      set({
        result: null,
        parsing: false,
        searchHits: [],
        selectedId: null,
        statusMessage: `${kindLabel(kind)} · ${countLines(tab.text).toLocaleString()} 行 · ${formatBytes(tab.text.length)}`,
      });
      return;
    }
    set({ parsing: true });
    try {
      const result = await api.parseJson(tab.text, parseMode);
      if (seq !== reparseSeq) return; // 已有更新的解析在途/完成，丢弃过期结果
      // 保留用户手动展开/折叠的状态；仅对新节点套用默认展开。
      // 按**路径**合并（而非节点 id）：id 会随文档头部增删整体错位。
      const prev = get().expanded;
      const merged = autoExpand(result.nodes);
      for (const n of result.nodes) {
        if (n.path in prev) merged[n.path] = prev[n.path];
      }
      // 搜索命中 / 选中项存的是节点 id，而 id 每次解析都会重排 →
      // 按**路径**重新映射，避免高亮与选中落到别的节点上。
      const prevHits = get().searchHits;
      const prevSelected = get().selectedId;
      const interesting = new Set<number>(prevHits);
      if (prevSelected !== null) interesting.add(prevSelected);
      const idByPath = new Map(result.nodes.map((n) => [n.path, n.id]));
      const prevPaths = new Map<number, string>();
      for (const n of get().result?.nodes ?? []) {
        if (interesting.has(n.id)) prevPaths.set(n.id, n.path);
      }
      const remap = (id: number): number | null => {
        const p = prevPaths.get(id);
        return p !== undefined ? (idByPath.get(p) ?? null) : null;
      };
      const hits = prevHits.map(remap).filter((v): v is number => v !== null);
      const selected = prevSelected !== null ? remap(prevSelected) : null;
      set({
        result,
        parsing: false,
        expanded: merged,
        searchHits: hits,
        selectedId: selected,
        statusMessage: result.diagnostics.length
          ? `发现 ${result.diagnostics.length} 个问题`
          : `解析完成：${result.stats.total_nodes} 个节点 · ${result.stats.elapsed_ms}ms`,
      });
    } catch (e) {
      if (seq === reparseSeq) set({ parsing: false, statusMessage: `解析失败: ${e}` });
    }
  },

  toggleExpand: (path) =>
    set((s) => ({ expanded: { ...s.expanded, [path]: !s.expanded[path] } })),

  saveFile: async () => {
    const { activeTabId, tabs } = get();
    const tab = tabs.find((t) => t.id === activeTabId);
    if (!tab) return;
    try {
      if (tab.path) {
        await api.writeFileText(tab.path, tab.text);
        diskBaselines.set(tab.path, tab.text);
        set({ statusMessage: `已保存: ${tab.path}` });
        return;
      }
      // 未命名文档 → 另存为
      const path = await api.saveFileDialog(tab.name);
      if (!path) return;
      await api.writeFileText(path, tab.text);
      const name = path.split(/[\\/]/).pop() ?? path;
      diskBaselines.set(path, tab.text);
      recordRecent(path);
      const next: Tab = { ...tab, path, name };
      set((s) => ({
        tabs: s.tabs.map((t) => (t.id === activeTabId ? next : t)),
        statusMessage: `已保存: ${path}`,
        ...docStateFor(next, s.view),
      }));
      void get().reparse();
    } catch (e) {
      set({ statusMessage: `保存失败: ${e}` });
    }
  },

  saveFileAs: async () => {
    const { activeTabId, tabs } = get();
    const tab = tabs.find((t) => t.id === activeTabId);
    if (!tab) return;
    try {
      const path = await api.saveFileDialog(tab.name);
      if (!path) return;
      await api.writeFileText(path, tab.text);
      const name = path.split(/[\\/]/).pop() ?? path;
      diskBaselines.set(path, tab.text);
      recordRecent(path);
      const next: Tab = { ...tab, path, name };
      set((s) => ({
        tabs: s.tabs.map((t) => (t.id === activeTabId ? next : t)),
        statusMessage: `已另存为: ${path}`,
        ...docStateFor(next, s.view),
      }));
      void get().reparse();
    } catch (e) {
      set({ statusMessage: `另存为失败: ${e}` });
    }
  },

  escapeString: () => {
    const { activeTabId, tabs } = get();
    const tab = tabs.find((t) => t.id === activeTabId);
    if (!tab) return;
    get().setEditorText(JSON.stringify(tab.text));
    set({ statusMessage: "已转义为字符串字面量" });
  },

  unescapeString: () => {
    const { activeTabId, tabs } = get();
    const tab = tabs.find((t) => t.id === activeTabId);
    if (!tab) return;
    try {
      const v = JSON.parse(tab.text);
      if (typeof v !== "string") {
        set({ statusMessage: "当前内容不是字符串字面量" });
        return;
      }
      get().setEditorText(v);
      set({ statusMessage: "已反转义" });
    } catch (e) {
      set({ statusMessage: `反转义失败: ${e}` });
    }
  },

  expandTo: (id) => {
    const { result } = get();
    if (!result) return;
    const byId = new Map(result.nodes.map((n) => [n.id, n]));
    const expanded = { ...get().expanded };
    let cur = byId.get(id);
    // 展开命中节点的所有祖先（按路径索引）
    while (cur && cur.parent !== null) {
      const parent = byId.get(cur.parent);
      if (!parent) break;
      expanded[parent.path] = true;
      cur = parent;
    }
    set({ expanded, selectedId: id, panel: "viewer", view: "tree" });
  },

  select: (id) => set({ selectedId: id }),

  setSearch: (q) => set({ searchQuery: q }),

  toggleSearchScope: (which) =>
    set((s) =>
      which === "keys"
        ? { searchInKeys: !s.searchInKeys }
        : { searchInValues: !s.searchInValues }
    ),

  runSearch: () => {
    const { result, searchQuery, searchInKeys, searchInValues } = get();
    if (!result || !searchQuery.trim()) {
      set({ searchHits: [] });
      return;
    }
    const needle = searchQuery.trim().toLowerCase();
    const hits = result.nodes
      .filter((n) => {
        const keyHit =
          searchInKeys && (n.key ?? "").toLowerCase().includes(needle);
        const valueHit =
          searchInValues &&
          ["string", "number", "boolean", "null"].includes(n.kind) &&
          n.value.toLowerCase().includes(needle);
        return keyHit || valueHit;
      })
      .map((n) => n.id);
    set({ searchHits: hits, statusMessage: `搜索命中 ${hits.length} 处` });
  },

  openFind: () => set({ findOpen: true, findNavigated: false }),

  // 关闭查找栏：记录最后命中的位置，关闭后把光标与焦点交还编辑区。
  // 查询词与命中保留：重新打开时沿用上次的搜索词，命中高亮也不消失。
  closeFind: () =>
    set((s) => {
      const start = s.findIndex >= 0 ? s.findMatches[s.findIndex] : undefined;
      const len = s.findQuery.length;
      return {
        findOpen: false,
        findNavigated: false,
        findFocus:
          start !== undefined && len > 0
            ? { start, end: start + len, nonce: s.findNonce + 1 }
            : null,
      };
    }),

  setFindQuery: (q) => {
    const s = get();
    const tab = s.tabs.find((t) => t.id === s.activeTabId);
    const text = tab?.text ?? "";
    // 大文档逐键扫描全文会明显卡顿：命中计算防抖，查询词本身立即生效
    if (text.length > FIND_DEBOUNCE_THRESHOLD) {
      // 命中是**旧查询词**的偏移，必须一并清空：
      // 否则「全部替换」会用新查询词的长度去改旧命中的位置 → 文档被写坏。
      set({ findQuery: q, findNavigated: false, findMatches: [], findIndex: -1 });
      scheduleFindScan(q, s.findCaseSensitive);
      return;
    }
    const matches = findAll(text, q, s.findCaseSensitive);
    set({
      findQuery: q,
      findMatches: matches,
      findIndex: matches.length ? 0 : -1,
      // 打字过程中**不能**触发定位：否则编辑器会抢走焦点，
      // 后续按键被插入到文档里（表现为输入的查找词跑进了正文）。
      findNavigated: false,
      statusMessage: q ? `查找命中 ${matches.length} 处` : "",
    });
  },

  // 文本或标签变化后重算命中：命中位置是字符偏移，
  // 文本一变旧偏移就指向错误位置（甚至越界）。
  // 注意：不递增 findNonce —— 用户正在打字时不能把光标抢到命中处。
  syncFind: () => {
    const s = get();
    // 查询词保留在状态里（关闭查找栏也不清空）：命中高亮因此持续可见，
    // 重新打开查找栏时还能沿用上次的搜索词。
    if (!s.findQuery) {
      if (s.findMatches.length || s.findIndex !== -1) {
        set({ findMatches: [], findIndex: -1 });
      }
      return;
    }
    const tab = s.tabs.find((t) => t.id === s.activeTabId);
    const text = tab?.text ?? "";
    if (text.length > FIND_DEBOUNCE_THRESHOLD) {
      // 命中尚未重算（旧查询词的偏移）→ 先清空，避免替换写坏文档
      set({ findMatches: [], findIndex: -1 });
      scheduleFindScan(s.findQuery, s.findCaseSensitive);
      return;
    }
    const matches = findAll(text, s.findQuery, s.findCaseSensitive);
    set({
      findMatches: matches,
      findIndex: matches.length ? Math.min(s.findIndex, matches.length - 1) : -1,
    });
  },

  toggleFindCase: () => {
    const s = get();
    const tab = s.tabs.find((t) => t.id === s.activeTabId);
    const text = tab?.text ?? "";
    const caseSensitive = !s.findCaseSensitive;
    if (text.length > FIND_DEBOUNCE_THRESHOLD) {
      // 命中尚未按新的大小写敏感度重算 → 先清空
      set({ findCaseSensitive: caseSensitive, findNavigated: false, findMatches: [], findIndex: -1 });
      scheduleFindScan(s.findQuery, caseSensitive);
      return;
    }
    const matches = findAll(text, s.findQuery, caseSensitive);
    set({
      findCaseSensitive: caseSensitive,
      findMatches: matches,
      findIndex: matches.length ? 0 : -1,
      // 切换大小写同样不抢焦点（用户可能正在输入框里继续打字）
      findNavigated: false,
    });
  },

  findNext: () => {
    const s = get();
    if (!s.findMatches.length) return;
    // 未显式导航过时回到第一处命中，避免跳过首个命中
    const idx = s.findNavigated ? (s.findIndex + 1) % s.findMatches.length : 0;
    set({
      findIndex: idx,
      findNonce: s.findNonce + 1,
      findNavigated: true,
      // 用户主动用查找导航：作废上一次「搜索结果点击」的定位请求，
      // 否则它会一直占着定位通道，F3 就动不了光标
      docReveal: null,
      statusMessage: `查找命中 ${s.findMatches.length} 处（第 ${idx + 1} 处）`,
    });
  },

  findPrev: () => {
    const s = get();
    if (!s.findMatches.length) return;
    const idx = s.findNavigated
      ? (s.findIndex - 1 + s.findMatches.length) % s.findMatches.length
      : s.findMatches.length - 1;
    set({
      findIndex: idx,
      findNonce: s.findNonce + 1,
      findNavigated: true,
      docReveal: null,
      statusMessage: `查找命中 ${s.findMatches.length} 处（第 ${idx + 1} 处）`,
    });
  },

  setReplaceQuery: (q) => set({ replaceQuery: q }),

  toggleReplace: () => set((s) => ({ replaceOpen: !s.replaceOpen })),

  /**
   * 替换当前命中并定位到下一处。
   * 替换后命中偏移会整体后移，因此替换完成后重新计算命中。
   */
  replaceCurrent: () => {
    const s = get();
    const query = s.findQuery;
    if (!query || !s.findMatches.length) {
      set({ statusMessage: "没有可替换的命中" });
      return;
    }
    const cur = s.findIndex >= 0 ? s.findIndex : 0;
    const start = s.findMatches[cur];
    if (start === undefined) return;
    const tab = s.tabs.find((t) => t.id === s.activeTabId);
    if (!tab) return;
    const end = start + query.length;
    const next = tab.text.slice(0, start) + s.replaceQuery + tab.text.slice(end);
    get().setEditorText(next);
    // 替换后命中整体后移：setEditorText 已重算命中，这里定位到下一处
    const fresh = get().findMatches;
    let nextIdx = fresh.findIndex((m) => m >= start + s.replaceQuery.length);
    if (nextIdx < 0) nextIdx = 0;
    set({
      findIndex: nextIdx,
      findNonce: get().findNonce + 1,
      findNavigated: true,
      statusMessage: `已替换 1 处（共 ${fresh.length} 处）`,
    });
  },

  /** 替换文档内全部命中 */
  replaceAll: () => {
    const s = get();
    const query = s.findQuery;
    if (!query) {
      set({ statusMessage: "请输入查找内容" });
      return;
    }
    const tab = s.tabs.find((t) => t.id === s.activeTabId);
    if (!tab) return;
    const count = s.findMatches.length;
    if (!count) {
      set({ statusMessage: "没有可替换的命中" });
      return;
    }
    // 用命中偏移从后往前替换，避免偏移随替换内容长度变化而错位
    const matches = [...s.findMatches].sort((a, b) => b - a);
    let text = tab.text;
    for (const start of matches) {
      text = text.slice(0, start) + s.replaceQuery + text.slice(start + query.length);
    }
    get().setEditorText(text);
    set({ statusMessage: `已替换 ${count} 处` });
  },

  /**
   * 外部定位请求：搜索结果面板点击命中后跳转到指定位置。
   *
   * Markdown 的阅读视图是渲染后的只读 HTML，无法按字符偏移定位命中；
   * 点击 Markdown 的搜索结果时切回源码视图，让原有「定位到命中」继续生效。
   */
  revealAt: (path, offset, length) =>
    set((s) => ({
      docReveal: { path, offset, length, nonce: (s.docReveal?.nonce ?? 0) + 1 },
      ...(kindFromPath(path) === "markdown" && s.view === "preview"
        ? { view: "raw" as ViewMode }
        : {}),
    })),

  setQueryExpr: (e) => set({ queryExpr: e }),

  runQuery: async () => {
    const { activeTabId, tabs, queryExpr, parseMode } = get();
    const tab = tabs.find((t) => t.id === activeTabId);
    if (!tab) return;
    const seq = ++querySeq;
    try {
      const hits = await api.queryJson(tab.text, queryExpr, parseMode);
      // 期间可能切换了标签或改了表达式：过期结果直接丢弃
      if (seq !== querySeq) return;
      if (get().activeTabId !== tab.id) return;
      set({ queryHits: hits, queryError: null, statusMessage: `查询命中 ${hits.length} 条路径` });
    } catch (e) {
      if (seq === querySeq) set({ queryHits: [], queryError: String(e) });
    }
  },

  applyFormat: async () => {
    const { activeTabId, tabs, parseMode } = get();
    const tab = tabs.find((t) => t.id === activeTabId);
    if (!tab) return;
    if (kindFromPath(tab.path) !== "json") {
      set({ statusMessage: "格式化仅支持 JSON 文件" });
      return;
    }
    try {
      const indent = await getIndent();
      const out = await api.formatJson(tab.text, indent, parseMode);
      // 期间可能切换了标签：写回必须回到原标签，否则会覆盖别的文档
      if (get().activeTabId !== tab.id) {
        set({ statusMessage: "已取消格式化：活动标签已切换" });
        return;
      }
      get().setEditorText(out);
      set({ statusMessage: "已格式化" });
    } catch (e) {
      set({ statusMessage: `格式化失败: ${e}` });
    }
  },

  applyMinify: async () => {
    const { activeTabId, tabs, parseMode } = get();
    const tab = tabs.find((t) => t.id === activeTabId);
    if (!tab) return;
    if (kindFromPath(tab.path) !== "json") {
      set({ statusMessage: "压缩仅支持 JSON 文件" });
      return;
    }
    try {
      const out = await api.minifyJson(tab.text, parseMode);
      if (get().activeTabId !== tab.id) {
        set({ statusMessage: "已取消压缩：活动标签已切换" });
        return;
      }
      get().setEditorText(out);
      set({ statusMessage: "已压缩" });
    } catch (e) {
      set({ statusMessage: `压缩失败: ${e}` });
    }
  },

  applySort: async () => {
    const { activeTabId, tabs, parseMode } = get();
    const tab = tabs.find((t) => t.id === activeTabId);
    if (!tab) return;
    if (kindFromPath(tab.path) !== "json") {
      set({ statusMessage: "键排序仅支持 JSON 文件" });
      return;
    }
    try {
      const indent = await getIndent();
      const out = await api.sortKeysJson(tab.text, indent, parseMode);
      if (get().activeTabId !== tab.id) {
        set({ statusMessage: "已取消排序：活动标签已切换" });
        return;
      }
      get().setEditorText(out);
      set({ statusMessage: "已按键排序" });
    } catch (e) {
      set({ statusMessage: `排序失败: ${e}` });
    }
  },

  setStatus: (msg) => set({ statusMessage: msg }),
}));

async function getIndent(): Promise<string> {
  try {
    const s = await api.getSettings();
    return s.indent;
  } catch {
    return "2";
  }
}

/**
 * 防抖执行查找扫描（大文档用）。
 *
 * 查询词立即写入状态（输入框即时回显），命中位置稍后补算，
 * 避免每敲一个字符就扫描整篇文档。
 */
function scheduleFindScan(query: string, caseSensitive: boolean): void {
  if (findScanTimer) clearTimeout(findScanTimer);
  findScanTimer = setTimeout(() => {
    findScanTimer = null;
    const s = useJsonStore.getState();
    // 查询词已变则丢弃本次结果
    if (s.findQuery !== query || s.findCaseSensitive !== caseSensitive) return;
    const tab = s.tabs.find((t) => t.id === s.activeTabId);
    const text = tab?.text ?? "";
    const matches = findAll(text, query, caseSensitive);
    useJsonStore.setState({
      findMatches: matches,
      findIndex: matches.length ? 0 : -1,
      // 防抖扫描同样不触发定位：否则用户还在输入时编辑器会抢走焦点
      findNavigated: false,
      statusMessage: query ? `查找命中 ${matches.length} 处` : "",
    });
  }, FIND_DEBOUNCE_MS);
}

/**
 * 长度保持不变的小写化。
 *
 * 个别字符小写后长度会变（如 'İ' U+0130 → 'i̇' 两个码元），
 * 直接用 toLowerCase() 会让命中偏移相对原文发生位移。
 * 常规文本走快速路径（一次 toLowerCase）；只有真的变了长度才逐字符回退。
 */
function foldLower(s: string): string {
  const lower = s.toLowerCase();
  if (lower.length === s.length) return lower;
  let out = "";
  for (const ch of s) {
    const l = ch.toLowerCase();
    out += l.length === ch.length ? l : ch;
  }
  return out;
}

/** 找出所有匹配位置（字符偏移，相对**原文**） */
function findAll(text: string, query: string, caseSensitive: boolean): number[] {
  if (!query) return [];
  const hay = caseSensitive ? text : foldLower(text);
  const needle = caseSensitive ? query : foldLower(query);
  if (!needle) return [];
  const out: number[] = [];
  let from = 0;
  while (out.length < 5000) {
    const idx = hay.indexOf(needle, from);
    if (idx === -1) break;
    out.push(idx);
    from = idx + Math.max(1, needle.length);
  }
  return out;
}
