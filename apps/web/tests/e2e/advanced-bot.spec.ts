import { expect, type Page, test } from "@playwright/test";
import { openApp, reloadApp } from "./app";
import { selectTrainingCharacters } from "./training-setup";

async function chooseProvider(page: Page) {
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await page.getByRole("tab", { name: "人机" }).click();
  const toggle = page.getByRole("checkbox", { name: "启用高级人机" });
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await page.getByRole("button", { name: "模型工作台" }).click();
  const choice = page.getByRole("combobox", { name: "模型来源" });
  await expect(choice).toContainText("未选择模型");
  await choice.click();
  await page.getByRole("option", { name: "浏览器内置 LLM" }).click();
}

test("默认模型可下载时提示准备，下载前不开放高级人机座位", async ({ page }) => {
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
    page.getByRole("button", { name: "高级人机", exact: true }),
  ).toHaveCount(0);
});

test("准备模型后可选择高级人机，刷新后模型不可用可改用基础人机续局", async ({
  page,
}) => {
  await page.addInitScript(() => {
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
                const input = JSON.parse(text.split("\n").at(-1) ?? "{}");
                if (!input.state) return '{"kind":"draw","count":0}';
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
  });
  await openApp(page);
  await chooseProvider(page);
  await expect(page.getByText(/数 GB/)).toBeVisible();
  await expect(page.getByText(/edge:\/\/flags/)).toHaveCount(0);
  await page.getByRole("button", { name: "下载模型" }).click();
  await expect(
    page.getByRole("dialog", { name: /模型工作台/ }).getByRole("status"),
  ).toContainText("已就绪");
  await page.getByText("验证请求", { exact: true }).click();
  await expect(page.getByText(/从 offers 中任选/)).toBeVisible();
  await expect(page.getByText("JSON Schema", { exact: true })).toBeVisible();
  await page.getByText("验证请求", { exact: true }).click();
  await page.getByText("原始回复", { exact: true }).click();
  await expect(
    page.getByText('{"kind":"draw","count":0}', { exact: true }),
  ).toBeVisible();
  const timeout = page.getByRole("combobox", { name: "决策超时" });
  await expect(timeout).toContainText("30 秒");
  await timeout.click();
  await page.getByRole("option", { name: "60 秒" }).click();
  await expect(timeout).toContainText("60 秒");
  await page
    .getByRole("dialog", { name: "模型工作台" })
    .getByRole("button", { name: "关闭" })
    .click();
  await expect(page.getByRole("button", { name: "模型工作台" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveCount(0);
  const logs: string[] = [];
  page.on("console", (message) => logs.push(message.text()));
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "新建对局" }).click();
  await page.getByRole("button", { name: "切换人机" }).click();
  await page.getByRole("button", { name: "高级人机", exact: true }).click();
  await selectTrainingCharacters(page);
  await page
    .getByRole("article", { name: "2 号位" })
    .getByRole("button", { name: "选择角色" })
    .click();
  const bot = page.getByRole("dialog", { name: "选择人机角色" });
  await bot
    .getByRole("region", { name: "选择角色" })
    .getByRole("button")
    .filter({ hasText: "琴" })
    .first()
    .click();
  await bot.getByRole("button", { name: "确认选角" }).click();
  await page.getByRole("button", { name: "开始训练" }).click();
  await page.getByRole("button", { name: "跳过摸牌", exact: true }).click();
  await page.getByRole("button", { name: "结束出牌", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("decision")))
    .toBe("yes");
  await expect
    .poll(() =>
      logs.some((line) => line.includes("[高级人机] 2 号位 · LLM · 摸 1 张")),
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
  await page.keyboard.press("Escape");
  const help = page.getByRole("button", { name: "高级人机说明" });
  await help.click();
  await expect(page.getByRole("tooltip")).toContainText("基础人机");
  await help.click();
  await expect(page.getByText(/edge:\/\/flags/)).toBeHidden();
  await page.getByRole("button", { name: "模型工作台" }).click();
  await expect(page.getByText(/edge:\/\/flags/)).toBeVisible();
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
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "42");
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(status).toContainText("已取消");
});
