// 文件大类判定回归测试（Node 内置 test runner，无额外依赖）
//
// v0.2.3：新建 / 未命名文档不再默认当作 JSON。JSON 只是众多文本格式之一，
// 只有真正的 JSON 文件（按扩展名识别）才解析；空白文档不报 JSON 语法错误。

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defaultViewFor,
  kindFromPath,
  langFromPath,
  resolveView,
  viewsFor,
} from "./types.ts";

test("未命名文档按纯文本处理，不默认当作 JSON", () => {
  assert.equal(kindFromPath(null), "text");
  assert.equal(langFromPath(null), "text");
});

test("JSON 仍按扩展名识别，并保留结构化视图", () => {
  assert.equal(kindFromPath("C:\\data\\config.json"), "json");
  assert.equal(kindFromPath("C:\\data\\config.JSONC"), "json");
  assert.equal(langFromPath("C:\\data\\config.json"), "json");
  assert.deepEqual(
    viewsFor("json").map((v) => v.value),
    ["tree", "table", "raw"]
  );
});

test("未知扩展名按纯文本处理，不出现 JSON 诊断", () => {
  assert.equal(kindFromPath("C:\\data\\notes.unknown"), "text");
  assert.equal(langFromPath("C:\\data\\notes.unknown"), "text");
});

test("纯文本只有「文本」视图，默认回落到源码视图", () => {
  assert.equal(defaultViewFor("text"), "raw");
  assert.deepEqual(
    viewsFor("text").map((v) => v.value),
    ["raw"]
  );
  assert.equal(resolveView("tree", "text"), "raw");
  assert.equal(resolveView("preview", "markdown"), "preview");
});
