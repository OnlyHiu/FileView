// 路径工具：相对链接解析等纯逻辑（可单元测试）

function decodePart(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    // 非法百分号转义（例如文件名里本来就有 %）：按原样使用，避免链接完全失效
    return s;
  }
}

/**
 * 拆分 Markdown 链接：`other.md#章节` → 文件部分 `other.md` + 锚点 `章节`。
 *
 * 锚点单独解码（`%E7%AB%A0%E8%8A%82` → `章节`），文件部分由
 * `resolveRelativePath` 再解码——否则锚点里的 `#` / `%23` 会混进文件名。
 * 不含 `#` 时 anchor 为 null；`#` 后为空串时返回空串（同样不指向文件）。
 */
export function splitHref(href: string): { path: string; anchor: string | null } {
  const trimmed = href.trim();
  const hashIndex = trimmed.indexOf("#");
  if (hashIndex < 0) return { path: trimmed, anchor: null };
  return {
    path: trimmed.slice(0, hashIndex),
    anchor: decodePart(trimmed.slice(hashIndex + 1)),
  };
}

/**
 * 解析相对链接：相对当前文档所在目录，返回规范化后的路径。
 *
 * 支持 `./` `../` 与正斜杠分隔；结果为 Windows 路径（`C:\docs\README.md`）。
 * 解析失败或链接为空返回 null。
 *
 * 例：
 * - `resolveRelativePath("C:\\a\\b.md", "README.md")` → `C:\a\README.md`
 * - `resolveRelativePath("C:\\a\\b.md", "../README.md")` → `C:\README.md`
 * - `resolveRelativePath("C:\\a\\b.md", "docs/x.md")` → `C:\a\docs\x.md`
 */
export function resolveRelativePath(baseFile: string, href: string): string | null {
  try {
    // 只解析文件部分：`other.md#章节` / `other.md#%E7%AB%A0%E8%8A%82`
    // 的 `#...` 是锚点，不属于文件名（否则 readFileText 会收到带 # 的假路径）。
    const { path: hrefPath } = splitHref(href);
    const decoded = decodePart(hrefPath).trim();
    if (!decoded) return null;
    // 绝对路径原样返回
    if (/^[a-zA-Z]:[\\/]/.test(decoded) || decoded.startsWith("\\\\")) return decoded;
    // 取所在目录（含末尾分隔符）；没有目录时为空（相对当前工作目录）
    const dirMatch = baseFile.match(/^(.*[\\/])/);
    const dir = dirMatch ? dirMatch[1] : "";
    const raw = dir ? `${dir}${decoded}` : decoded;
    const out: string[] = [];
    for (const seg of raw.split(/[\\/]/)) {
      if (!seg || seg === ".") continue;
      if (seg === "..") {
        out.pop();
        continue;
      }
      out.push(seg);
    }
    return out.join("\\");
  } catch {
    return null;
  }
}
