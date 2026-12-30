import { expect, test } from "@playwright/test";
import { openApp, reloadApp } from "./app";

import { chooseProvider } from "./llm-setup";

test("工作台保存对战风格和采样参数，支持自定义测试、取消和重跑", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, "LanguageModel", {
      value: {
        availability: async () => "available",
        create: async ({ samplingMode }: { samplingMode?: string }) => {
          sessionStorage.setItem("mode", samplingMode ?? "default");
          return {
            samplingMode: samplingMode ?? "balanced",
            destroy() {},
            clone: async () => ({
              destroy() {},
              prompt: async (
                text: string,
                options: { signal: AbortSignal; responseConstraint?: object },
              ) => {
                if (text === "wait")
                  return new Promise((_, reject) =>
                    options.signal.addEventListener("abort", () =>
                      reject(options.signal.reason),
                    ),
                  );
                if (!options.responseConstraint) return text;
                return JSON.stringify({ value: text });
              },
            }),
          };
        },
      },
    });
  });
  await openApp(page);
  await chooseProvider(page);
  async function choose(name: string, option: string) {
    await page.getByRole("combobox", { name }).click();
    await page.getByRole("option", { name: option, exact: true }).click();
  }
  const memory = page.getByRole("checkbox", { name: "对局记忆" });
  await expect(memory).toBeChecked();
  await memory.uncheck();
  const context = page.getByRole("combobox", { name: "上下文档位" });
  const help = page.getByRole("button", { name: "上下文档位说明" });
  const hint = page.locator(
    `[id="${await help.getAttribute("aria-describedby")}"]`,
  );
  await expect(hint).toBeHidden();
  await help.click();
  await expect(hint).toBeVisible();
  await help.click();
  await expect(hint).toBeHidden();
  await expect(context).toContainText("自动");
  await choose("上下文档位", "核心规则");
  await choose("采样", "创意");
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("mode")))
    .toBe("creative");
  await choose("风格预设", "自定义");
  await page.getByRole("textbox", { name: "对战提示词" }).fill("稳健反击");
  await page.getByRole("button", { name: "模型测试" }).click();
  await choose("测试用例", "自定义");
  const input = page.getByRole("textbox", { name: "Prompt", exact: true });
  const schema = page.getByRole("textbox", { name: "JSON Schema" });
  const run = page.getByRole("button", { name: "运行测试" });
  await input.fill("wait");
  await run.click();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await input.fill("hello");
  await run.click();
  await expect(page.getByText(/已收到回复/)).toBeVisible();
  await schema.fill("{");
  await page.getByRole("button", { name: "放大查看 JSON Schema" }).click();
  const enlarged = page.getByRole("dialog", { name: "JSON Schema" });
  await expect(enlarged.locator("p")).toHaveText("{");
  await enlarged.getByRole("button", { name: "关闭" }).click();
  await run.click();
  await expect(page.getByText("Schema 无效")).toBeVisible();
  const spec =
    '{"type":"object","required":["value"],"properties":{"value":{"const":"hello"}}}';
  await schema.fill(spec);
  await run.click();
  await expect(page.getByText(/Schema 校验通过/)).toBeVisible();
  const elapsed = page.getByText(/^耗时 \d+ ms$/);
  await expect(elapsed).toBeVisible();
  await expect(
    page.getByText('{"value":"hello"}', { exact: true }),
  ).toBeVisible();
  await reloadApp(page);
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await page.getByRole("tab", { name: "人机" }).click();
  await page.getByRole("button", { name: "配置 LLM", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "对战提示词" })).toHaveValue(
    "稳健反击",
  );
  await expect(context).toContainText("核心规则");
  await expect(memory).not.toBeChecked();
  await expect(page.getByRole("combobox", { name: "采样" })).toContainText(
    "创意",
  );
  await page.getByRole("button", { name: "模型测试" }).click();
  await choose("测试用例", "自定义");
  await expect(schema).toHaveValue(spec);
  await expect(input).toHaveValue("hello");
});

test("仅在提供数值参数时配置温度和 Top-K", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, "LanguageModel", {
      value: {
        availability: async () => "available",
        params: async () => ({
          defaultTemperature: 1,
          maxTemperature: 2,
          defaultTopK: 4,
          maxTopK: 40,
        }),
        create: async ({
          temperature,
          topK,
        }: {
          temperature?: number;
          topK?: number;
        }) => {
          sessionStorage.setItem(
            "sampling",
            JSON.stringify({ temperature, topK }),
          );
          return { destroy() {} };
        },
      },
    });
  });
  await openApp(page);
  await chooseProvider(page);
  await expect(page.getByRole("combobox", { name: "采样" })).toHaveCount(0);
  await page.getByRole("spinbutton", { name: "温度" }).fill("0.4");
  await page.getByRole("spinbutton", { name: "Top-K" }).fill("12");
  await page.getByRole("button", { name: "应用参数" }).click();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("sampling")))
    .toBe('{"temperature":0.4,"topK":12}');
  await page.getByRole("button", { name: "恢复默认采样" }).click();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("sampling")))
    .toBe("{}");
});
test("弃牌测试使用原生数组长度和牌编号约束", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, "LanguageModel", {
      value: {
        availability: async () => "available",
        create: async () => ({
          destroy() {},
          clone: async () => ({
            destroy() {},
            prompt: async (
              _text: string,
              options: { responseConstraint?: object },
            ) => {
              sessionStorage.setItem(
                "discardConstraint",
                JSON.stringify(options.responseConstraint),
              );
              return '{"kind":"discard","cards":[2,9]}';
            },
          }),
        }),
      },
    });
  });
  await openApp(page);
  await chooseProvider(page);
  await page.getByRole("button", { name: "模型测试" }).click();
  await page.getByRole("combobox", { name: "测试用例" }).click();
  await page.getByRole("option", { name: "弃牌", exact: true }).click();
  await page.getByRole("button", { name: "运行测试" }).click();
  await expect(page.getByText(/Schema 校验通过/)).toBeVisible();
  const constraint = await page.evaluate(() =>
    sessionStorage.getItem("discardConstraint"),
  );
  expect(JSON.parse(constraint ?? "null").properties.cards).toEqual({
    type: "array",
    minItems: 2,
    maxItems: 2,
    items: { type: "integer", enum: [2, 5, 9] },
  });
  await expect(
    page.getByText('{"kind":"discard","cards":[2,9]}', { exact: true }),
  ).toBeVisible();
});
