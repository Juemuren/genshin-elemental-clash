import { expect, test, vi } from "vitest";
import template from "../../src/application/ai/prompt.md?raw";

test.each([
  ["<!-- endif:memory -->", "提示词条件标记未闭合"],
  ["## 输出格式", "提示词缺少章节 输出格式"],
  ["<!-- endif:chat -->", "提示词条件标记不能嵌套"],
  ["<!-- if:chat -->\n\n### 聊天消息", "提示词条件标记不匹配"],
])("模板缺少 %s 时在加载阶段报错", async (missing, message) => {
  vi.resetModules();
  vi.doMock("../../src/application/ai/prompt.md?raw", () => ({
    default: template.replace(missing, ""),
  }));
  try {
    await expect(import("../../src/application/ai/prompt")).rejects.toThrow(
      message,
    );
  } finally {
    vi.doUnmock("../../src/application/ai/prompt.md?raw");
  }
});
