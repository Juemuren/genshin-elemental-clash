import { expect, test, vi } from "vitest";
import template from "../../../application/ai/prompt.md?raw";

test.each([
  ["## 输出格式", "提示词缺少章节 输出格式"],
  ["<!-- endif:chat -->", "聊天风格应包含一对有序的聊天条件标记"],
  ["<!-- if:chat -->\n\n### 聊天消息", "聊天消息应包含一对有序的聊天条件标记"],
])("模板缺少 %s 时在加载阶段报错", async (missing, message) => {
  vi.resetModules();
  vi.doMock("../../../application/ai/prompt.md?raw", () => ({
    default: template.replace(missing, ""),
  }));
  try {
    await expect(import("../../../application/ai/prompt")).rejects.toThrow(
      message,
    );
  } finally {
    vi.doUnmock("../../../application/ai/prompt.md?raw");
  }
});
