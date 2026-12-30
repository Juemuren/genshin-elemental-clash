import { expect, test, vi } from "vitest";
import type { TextModel } from "../../src/application/ai/model";
import { examples } from "../../src/application/ai/presets";
import { runProbe } from "../../src/application/ai/probe";

test.each([
  ['{"kind":"draw","count":0}', "passed"],
  ['{"kind":"draw","count":1}', "passed"],
  ['{"kind":"draw","count":2}', "passed"],
  ['{"kind":"end"}', "mismatch"],
  ['{"kind":"draw","count":1,"cards":[1]}', "mismatch"],
  ['{"kind":"draw","count":3}', "mismatch"],
  ["不是 JSON", "notJson"],
])("手动测试验证 Schema 并保留原始回复 %s", async (text, kind) => {
  const generate = vi.fn<TextModel["generate"]>().mockResolvedValue(text);
  expect(
    await runProbe(
      generate,
      examples.draw.prompt,
      JSON.stringify(examples.draw.schema),
      new AbortController().signal,
    ),
  ).toMatchObject({ kind, text });
  expect(generate.mock.calls[0]?.[0].schema).toMatchObject({
    properties: { kind: { const: "draw" }, count: { enum: [0, 1, 2] } },
  });
});

test("无约束测试保留纯文本，无效 Schema 不调用模型", async () => {
  const generate = vi.fn<TextModel["generate"]>().mockResolvedValue("你好");
  const { signal } = new AbortController();
  expect(await runProbe(generate, "测试", "{", signal)).toMatchObject({
    kind: "schemaError",
  });
  expect(generate).not.toHaveBeenCalled();
  expect(await runProbe(generate, "测试", "", signal)).toMatchObject({
    kind: "received",
    text: "你好",
  });
  expect(generate).toHaveBeenCalledWith({ prompt: "测试" }, signal);
});
