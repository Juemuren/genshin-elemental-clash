import { expect, test } from "@playwright/test";
import { decisionBlock } from "../fixtures/decision-prompt";
import { openApp, reloadApp } from "./app";

import { chooseProvider, startLlmGame } from "./llm-setup";

test("默认模型可下载时提示准备，下载前不开放 LLM 人机座位", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(globalThis, "LanguageModel", {
      value: {
        create: async () => {
          throw new Error("不应下载");
        },
        availability: async (options?: object) =>
          options ? "unavailable" : "downloadable",
      },
    }),
  );
  await openApp(page);
  await chooseProvider(page);
  await expect(page.getByRole("status")).toContainText("待下载");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "新建对局" }).click();
  await page.getByRole("button", { name: "切换人机" }).click();
  await expect(
    page.getByRole("button", { name: "基础人机", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "LLM 人机", exact: true }),
  ).toHaveCount(0);
});

test("准备模型后可选择 LLM 人机，刷新后模型不可用可改用基础人机续局", async ({
  page,
}) => {
  await page.addInitScript((pattern) => {
    const decision = new RegExp(pattern, "m");
    Object.defineProperty(globalThis, "LanguageModel", {
      value: {
        availability: async () =>
          sessionStorage.getItem("opened") ? "unavailable" : "downloadable",
        create: async (options: object) => {
          if ("expectedInputs" in options) throw new Error("应使用默认语言");
          sessionStorage.setItem("opened", "yes");
          return {
            destroy() {},
            clone: async () => ({
              destroy() {},
              prompt: async (text: string) => {
                const input = JSON.parse(text.match(decision)?.[1] ?? "{}");
                if (!input.state) return '{"kind":"draw","count":0}';
                if (text.includes("陪玩家"))
                  sessionStorage.setItem("decision", "yes");
                if (input.prompt?.kind === "play")
                  return JSON.stringify({ kind: "end" });
                return JSON.stringify({ kind: "draw", count: 1 });
              },
            }),
          };
        },
      },
    });
  }, decisionBlock.source);
  await openApp(page);
  await chooseProvider(page);
  await expect(page.getByText(/数 GB/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Google Chrome" })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "下载模型" }).click();
  await expect(
    page.getByRole("dialog", { name: /模型工作台/ }).getByRole("status"),
  ).toContainText("已就绪");
  await expect(page.getByRole("combobox", { name: "采样" })).toHaveCount(0);
  await page.getByRole("button", { name: "模型测试" }).click();
  await page.getByRole("button", { name: "运行测试" }).click();
  await expect(page.getByText(/Schema 校验通过/)).toBeVisible();
  await expect(
    page.getByText('{"kind":"draw","count":0}', { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "对战风格" }).click();
  await page.getByRole("combobox", { name: "风格预设" }).click();
  await page.getByRole("option", { name: "商务型" }).click();
  const timeout = page.getByRole("combobox", { name: "决策超时" });
  await expect(timeout).toContainText("30 秒");
  await timeout.click();
  await page.getByRole("option", { name: "60 秒" }).click();
  await expect(timeout).toContainText("60 秒");
  await page
    .getByRole("dialog", { name: "模型工作台" })
    .getByRole("button", { name: "关闭" })
    .click();
  await expect(
    page.getByRole("button", { name: "配置 LLM", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("status")).toHaveCount(0);
  const logs: string[] = [];
  page.on("console", (message) => logs.push(message.text()));
  await startLlmGame(page);
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("decision")))
    .toBe("yes");
  await expect
    .poll(() =>
      logs.some((line) => line.includes("[LLM] 2 号位 · LLM · 摸 1 张")),
    )
    .toBe(true);
  await page.getByRole("button", { name: "暂停", exact: true }).click();
  await page.getByRole("button", { name: "自动存档并返回主菜单" }).click();
  await reloadApp(page);
  await page.getByRole("button", { name: "继续对局" }).click();
  await page.getByRole("button", { name: "改用基础人机" }).click();
  await expect(
    page.getByRole("button", { name: "暂停", exact: true }),
  ).toBeVisible();
});

test("模型不可用时提供浏览器官方指南", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, "LanguageModel", {
      value: {
        availability: async () => "unavailable",
        create: async () => ({}),
      },
    });
  });
  await openApp(page);
  await chooseProvider(page);
  await expect(page.getByRole("status")).toContainText("模型不可用");
  await expect(page.locator("aside ul").getByRole("listitem")).toHaveText([
    "Google Chrome",
    "Microsoft Edge",
  ]);
  await expect(page.getByRole("link", { name: "Google Chrome" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Microsoft Edge" }),
  ).toBeVisible();
});

test("接口缺失时提供指引，重新检测后可查看进度并取消", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, "LanguageModel", {
      configurable: true,
      value: undefined,
    });
  });
  await openApp(page);
  await chooseProvider(page);
  const status = page.getByRole("status");
  await expect(status).toContainText("Prompt API");
  await expect(page.locator("aside ul").getByRole("listitem")).toHaveText([
    "Google Chrome",
    "Microsoft Edge",
  ]);
  await expect(
    page.getByRole("link", { name: "Google Chrome" }),
  ).toHaveAttribute(
    "href",
    "https://developer.chrome.com/docs/ai/prompt-api?hl=zh-cn",
  );
  await expect(
    page.getByRole("link", { name: "Microsoft Edge" }),
  ).toHaveAttribute(
    "href",
    "https://learn.microsoft.com/zh-cn/microsoft-edge/web-platform/prompt-api",
  );
  await page.keyboard.press("Escape");
  const help = page.getByRole("button", { name: "LLM 说明" });
  await help.click();
  await expect(page.getByRole("tooltip")).toContainText("基础人机");
  await help.click();
  await expect(page.getByRole("link", { name: "Google Chrome" })).toBeHidden();
  await page.getByRole("button", { name: "配置 LLM", exact: true }).click();
  await expect(page.getByRole("link", { name: "Google Chrome" })).toBeVisible();
  await expect(page.getByText(/数 GB/)).toHaveCount(0);
  await page.evaluate(() => {
    Object.defineProperty(globalThis, "LanguageModel", {
      value: {
        availability: async () => "downloading",
        create: ({
          monitor,
          signal,
        }: {
          monitor: (target: EventTarget) => void;
          signal: AbortSignal;
        }) => {
          const target = new EventTarget();
          monitor(target);
          target.dispatchEvent(
            new ProgressEvent("downloadprogress", { loaded: 0.42 }),
          );
          return new Promise((_, reject) =>
            signal.addEventListener("abort", () => reject(signal.reason)),
          );
        },
      },
    });
  });
  await page.getByRole("button", { name: "重新检测" }).click();
  await page.getByRole("button", { name: "查看进度" }).click();
  await expect(page.getByRole("link", { name: "Microsoft Edge" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "42");
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(status).toContainText("已取消");
});
