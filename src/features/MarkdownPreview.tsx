// Markdown 阅读视图：基于 lib/markdown 的轻量渲染（标题/代码/列表/引用/表格/链接/HTML 直通）
//
// v0.2.3 起作为主区域的整页阅读视图（不再放在右侧半屏「查看工具」面板里）：
//   · 为标题生成 GitHub 风格锚点，并支持同文档 / 跨文档的 `#锚点` 跳转；
//   · 相对链接按当前文件所在目录解析后在应用内直接打开目标 Markdown；
//   · 外部链接交给系统浏览器，绝不让 webview 自己导航走。

import React, { useEffect, useMemo, useRef } from "react";
import { useJsonStore } from "../stores/jsonStore";
import { isTauri, readFileText } from "../lib/api";
import { renderMarkdown, slugifyHeading } from "../lib/markdown";
import { resolveRelativePath, splitHref } from "../lib/paths";
import { Icon } from "../components/ui";

/** 在渲染结果中按 id 查找锚点并滚动（找不到返回 false） */
function scrollToAnchor(root: HTMLElement, rawAnchor: string): boolean {
  // 调用方传入的锚点已经由 splitHref 解码过，这里不再二次解码（避免 %25 被多解一层）
  const anchor = rawAnchor.replace(/^#/, "");
  if (!anchor) return false;
  for (const el of root.querySelectorAll<HTMLElement>("[id]")) {
    if (el.id === anchor) {
      el.scrollIntoView({ block: "start" });
      return true;
    }
  }
  // 宽容匹配：部分文档会省略前导连字符（如 `#功能` 对应 GitHub 的 `-功能`）
  const norm = (s: string) => s.replace(/^-+/, "").toLowerCase();
  const wanted = norm(anchor);
  for (const el of root.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6")) {
    if (norm(el.id) === wanted) {
      el.scrollIntoView({ block: "start" });
      return true;
    }
  }
  return false;
}

export const MarkdownPreview: React.FC<{ onEdit?: () => void }> = ({ onEdit }) => {
  const tabs = useJsonStore((s) => s.tabs);
  const activeTabId = useJsonStore((s) => s.activeTabId);
  const loadFile = useJsonStore((s) => s.loadFile);
  const setStatus = useJsonStore((s) => s.setStatus);
  const tab = tabs.find((t) => t.id === activeTabId);
  const text = tab?.text ?? "";
  const html = useMemo(() => renderMarkdown(text), [text]);
  const docKey = tab?.path ?? tab?.id ?? "untitled";

  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  /** 跨文档链接携带的锚点：目标文档渲染完成后再滚动 */
  const pendingAnchor = useRef<string | null>(null);
  /** 上一次渲染的文档，用来在换文档时把阅读位置复位到顶部 */
  const lastDocRef = useRef<string | number | null>(null);

  /** 给渲染后的标题补上 GitHub 风格 id（重复标题追加 -1 / -2） */
  useEffect(() => {
    const docChanged = lastDocRef.current !== docKey;
    lastDocRef.current = docKey;
    const root = contentRef.current;
    if (!root) return;
    const used = new Map<string, number>();
    for (const h of root.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6")) {
      if (h.id) continue;
      const base = slugifyHeading(h.textContent ?? "") || "section";
      const count = used.get(base) ?? 0;
      used.set(base, count + 1);
      h.id = count === 0 ? base : `${base}-${count}`;
    }

    const anchor = pendingAnchor.current;
    pendingAnchor.current = null;
    if (anchor) {
      if (!scrollToAnchor(root, anchor)) setStatus(`未找到锚点：#${anchor}`);
    } else if (docChanged && scrollRef.current) {
      // 从链接进入另一篇文档：从头开始阅读
      scrollRef.current.scrollTop = 0;
    }
  }, [html, docKey, setStatus]);

  /**
   * 链接点击：
   *   · http(s) / mailto / tel / ftp → 交给系统浏览器（绝不让 webview 导航走）；
   *   · `#锚点` → 在当前文档内跳到对应标题；
   *   · 其他相对路径 → 相对当前文档所在目录解析后，在应用内打开目标文件；
   *     带 `#锚点` 时在目标文档渲染后滚到该标题。
   */
  const onClick = async (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest("a");
    if (!a) return;
    e.preventDefault();
    const url = a.getAttribute("href") ?? "";
    if (!url) return;

    if (/^(?:https?:|mailto:|tel:|ftp:)/i.test(url)) {
      if (isTauri()) {
        void import("@tauri-apps/plugin-opener")
          .then((m) => m.openUrl(url))
          .catch(() => {});
      } else {
        window.open(url, "_blank", "noopener");
      }
      return;
    }
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url)) return; // 不认识的协议：不做任何跳转

    const { path: hrefPath, anchor } = splitHref(url);
    if (!hrefPath) {
      // 同文档锚点
      if (anchor && contentRef.current && !scrollToAnchor(contentRef.current, anchor)) {
        setStatus(`未找到锚点：#${anchor}`);
      }
      return;
    }

    const base = tab?.path;
    if (!base) {
      setStatus("相对链接需要先保存当前文档，才能确定所在目录");
      return;
    }
    const target = resolveRelativePath(base, hrefPath);
    if (!target) {
      setStatus(`无法解析链接：${url}`);
      return;
    }
    const sameFile = target.toLowerCase() === base.toLowerCase();
    if (sameFile) {
      if (anchor && contentRef.current && !scrollToAnchor(contentRef.current, anchor)) {
        setStatus(`未找到锚点：#${anchor}`);
      }
      return;
    }

    if (anchor) pendingAnchor.current = anchor;
    try {
      const payload = await readFileText(target);
      loadFile(payload.path, payload.text);
      setStatus(`已打开：${payload.path}`);
    } catch (err) {
      pendingAnchor.current = null;
      setStatus(`无法打开链接目标 ${target}：${err}`);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-smoke-bg-layer">
      {/* 阅读模式工具条：整页阅读 + 一键回到源码编辑 */}
      <div className="flex items-center gap-2 h-9 px-4 shrink-0 border-b border-stroke/60 bg-smoke-bg-subtle/40 text-[12px]">
        <Icon name="file" size={13} className="text-accent-text shrink-0" />
        <span className="font-medium text-ink truncate">{tab?.name ?? "Markdown"}</span>
        <span className="text-ink-tertiary shrink-0">Markdown 阅读</span>
        <div className="flex-1" />
        {onEdit && (
          <button
            onClick={onEdit}
            title="编辑源码 (Ctrl+B)"
            className="flex items-center gap-1.5 h-7 px-2.5 rounded-sm text-[12px] text-ink-secondary hover:text-ink hover:bg-smoke-bg-card-hover"
          >
            <Icon name="code" size={13} />
            编辑源码
          </button>
        )}
      </div>

      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-auto selectable"
        style={{ fontSize: "var(--json-font-size)" }}
        onClick={(e) => void onClick(e)}
      >
        {text.trim() ? (
          <article
            ref={contentRef}
            className="markdown-body mx-auto w-full max-w-[1040px] px-8 py-6"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <div className="h-full flex items-center justify-center text-[13px] text-ink-tertiary px-4 text-center">
            这个 Markdown 文件还是空的。点击右上角「编辑源码」开始编写。
          </div>
        )}
      </div>
    </div>
  );
};
