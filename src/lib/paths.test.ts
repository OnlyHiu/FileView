// 相对链接解析测试（Node 内置 test runner，无额外依赖）
//
// 运行：node --experimental-strip-types --test src/lib/paths.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveRelativePath, splitHref } from "./paths.ts";

test("同目录的相对链接", () => {
  assert.equal(resolveRelativePath("C:\\docs\\note.md", "README.md"), "C:\\docs\\README.md");
});

test("上级目录的相对链接", () => {
  assert.equal(resolveRelativePath("C:\\docs\\sub\\note.md", "..\\README.md"), "C:\\docs\\README.md");
  assert.equal(resolveRelativePath("C:\\docs\\sub\\note.md", "../../README.md"), "C:\\README.md");
});

test("下级目录的相对链接", () => {
  assert.equal(
    resolveRelativePath("C:\\docs\\note.md", "docs/START-HERE.md"),
    "C:\\docs\\docs\\START-HERE.md"
  );
});

test("URL 编码的路径会被解码", () => {
  assert.equal(
    resolveRelativePath("C:\\docs\\note.md", "my%20file.md"),
    "C:\\docs\\my file.md"
  );
});

test("绝对路径原样返回", () => {
  assert.equal(resolveRelativePath("C:\\docs\\note.md", "D:\\other\\x.md"), "D:\\other\\x.md");
});

test("空链接返回 null", () => {
  assert.equal(resolveRelativePath("C:\\docs\\note.md", ""), null);
  assert.equal(resolveRelativePath("C:\\docs\\note.md", "   "), null);
});

test("没有目录的文件名按当前目录解析", () => {
  assert.equal(resolveRelativePath("note.md", "README.md"), "README.md");
});

// ============================================================
// Markdown 链接：文件 + 锚点（v0.2.3）
// ============================================================

test("拆分文件与锚点，锚点单独 URL 解码", () => {
  assert.deepEqual(splitHref("other.md#章节"), { path: "other.md", anchor: "章节" });
  assert.deepEqual(splitHref("other.md#%E7%AB%A0%E8%8A%82"), {
    path: "other.md",
    anchor: "章节",
  });
  assert.deepEqual(splitHref("#功能"), { path: "", anchor: "功能" });
  assert.deepEqual(splitHref("other.md"), { path: "other.md", anchor: null });
});

test("带锚点的相对链接只解析文件部分", () => {
  assert.equal(
    resolveRelativePath("C:\\docs\\note.md", "sub/other.md#章节"),
    "C:\\docs\\sub\\other.md"
  );
  assert.equal(
    resolveRelativePath("C:\\docs\\note.md", "../README.md#%E5%8A%9F%E8%83%BD"),
    "C:\\README.md"
  );
});

test("只有锚点的链接没有文件路径", () => {
  assert.equal(resolveRelativePath("C:\\docs\\note.md", "#功能"), null);
});

test("文件名中的 %23 不被当成锚点分隔符", () => {
  assert.equal(
    resolveRelativePath("C:\\docs\\note.md", "a%23b.md"),
    "C:\\docs\\a#b.md"
  );
});

test("非法百分号转义不会让整个链接失效", () => {
  assert.equal(resolveRelativePath("C:\\docs\\note.md", "100%汇报.md"), "C:\\docs\\100%汇报.md");
});
