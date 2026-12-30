import { readFile } from "node:fs/promises";
import { expect, type Page, type Request, test } from "@playwright/test";
import { decisionBlock, readDecision } from "../fixtures/decision-prompt";
import { openApp, reloadApp } from "./app";
import {
  expectCenteredMenu,
  expectWithin,
  renderedTextBox,
  screenBox,
  screenPoint,
  screenSize,
  tolerance,
} from "./geometry";
import { selectTrainingCharacters } from "./training-setup";

function decisionContent(request: Request) {
  const body = request.postDataJSON();
  const phase = readDecision(body.messages[0].content).prompt.kind;
  const action =
    phase === "draw" ? { kind: "draw", count: 1 } : { kind: "end" };
  const wrapped = body.response_format.json_schema.schema.properties.action;
  const content = JSON.stringify(wrapped ? { action } : action);
  return content;
}

async function openProvider(page: Page) {
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await page.getByRole("tab", { name: "人机" }).click();
  const toggle = page.getByRole("checkbox", { name: "LLM", exact: true });
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await page.getByRole("button", { name: "配置 LLM", exact: true }).click();
  const choice = page.getByRole("combobox", { name: "模型来源" });
  await expect(choice).toContainText("未选择模型");
  return choice;
}

async function startLlmGame(page: Page) {
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "新建对局" }).click();
  await page.getByRole("button", { name: "切换人机" }).click();
  await page.getByRole("button", { name: "LLM 人机", exact: true }).click();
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
  await page.getByRole("button", { name: "摸 0 张", exact: true }).click();
  await page.getByRole("button", { name: "结束出牌", exact: true }).click();
}
test("本地服务测试和对局共用模型，改端口后重新确认", async ({ page }) => {
  let ids = ["qwen2.5:1.5b"];
  await page.route("http://127.0.0.1:11434/v1/models", async (route) => {
    expect(route.request().method()).toBe("GET");
    expect(route.request().headers().authorization).toBeUndefined();
    await route.fulfill({ json: { data: ids.map((id) => ({ id })) } });
  });
  await page.route("http://127.0.0.1:11435/v1/models", (route) =>
    route.fulfill({ status: 404 }),
  );
  await openApp(page);
  const provider = await openProvider(page);
  await provider.click();
  await page.getByRole("option", { name: "本地服务 LLM" }).click();
  await page.getByRole("button", { name: "模型测试" }).click();
  const address = page.getByRole("textbox", { name: "基础地址", exact: true });
  await expect(address).toHaveValue("http://127.0.0.1:11434/v1");
  await expect(address).not.toBeEditable();
  const preset = page.getByRole("combobox", { name: "服务预设" });
  await expect(preset).toContainText("Ollama");
  const model = page.getByRole("combobox", { name: "模型名称", exact: true });
  const input = page.getByRole("textbox", { name: "模型名称", exact: true });
  const refresh = page.getByRole("button", { name: "刷新模型列表" });
  await expect(model).toBeVisible();
  ids = ["new:model", "qwen2.5:1.5b"];
  await refresh.click();
  await expect(
    page.locator('[role="listbox"]').getByText("new:model", { exact: true }),
  ).toHaveCount(1);
  await model.click();
  await page.getByRole("option", { name: "new:model" }).click();
  await page.getByRole("button", { name: "手动输入模型名称" }).click();
  await expect(input).toHaveValue("new:model");
  await input.fill("manual");
  await page.getByRole("button", { name: "选择模型", exact: true }).click();
  await expect(model).toContainText("manual");
  await preset.click();
  await expect(page.getByRole("option")).toHaveText(["Ollama", "自定义 API"]);
  await page.getByRole("option", { name: "自定义 API" }).click();
  await expect(address).toHaveValue("");
  await expect(page.getByLabel("API Key")).toHaveCount(0);
  await expect(model).toHaveCount(0);
  await expect(refresh).toBeDisabled();
  const apply = page.getByRole("button", { name: "应用配置" });
  await address.fill("https://example.invalid/v1");
  await expect(apply).toBeDisabled();
  await address.fill("http://127.0.0.1:11435/v1");
  await expect(input).toHaveAttribute("placeholder", "获取列表失败");
  await input.fill("qwen2.5:1.5b");
  await apply.click();
  await expect(page.getByRole("status")).toContainText("已就绪");
  await address.fill("http://127.0.0.1:11434/v1");
  await expect(apply).toBeEnabled();
  await apply.click();
  await preset.click();
  await page.getByRole("option", { name: "Ollama" }).click();
  await expect(page.getByRole("status")).toHaveCount(0);
  await model.click();
  await page.getByRole("option", { name: "qwen2.5:1.5b" }).click();
  const send = page.getByRole("button", { name: "运行测试" });
  for (const [width, height] of [
    [844, 390],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(
      page.locator("aside").filter({ has: apply }).locator(":scope > small"),
    ).toHaveCount(0);
    await expect(
      page.locator("footer").filter({ has: send }).locator("small"),
    ).toHaveCount(0);
    const edit = page.getByRole("button", { name: "手动输入模型名称" });
    const limit = page.getByRole("spinbutton", { name: "输出上限" });
    await edit.scrollIntoViewIfNeeded();
    const before = await screenBox(model);
    const next = await screenBox(limit);
    await edit.click();
    const after = await screenBox(input);
    expectWithin(
      screenSize(after).height,
      screenSize(before).height,
      tolerance.contract,
    );
    expectWithin((await screenBox(limit)).top, next.top, tolerance.contract);
    await page.getByRole("button", { name: "选择模型", exact: true }).click();
    expectWithin((await screenBox(limit)).top, next.top, tolerance.contract);
    await apply.scrollIntoViewIfNeeded();
    await expect(apply).toBeInViewport({ ratio: 1 });
    expectWithin(
      (await screenBox(model)).left,
      (await screenBox(address)).left,
      tolerance.contract,
    );
  }
  await page.getByRole("combobox", { name: "测试用例" }).click();
  await page.getByRole("option", { name: "实战样本" }).click();
  for (const label of ["Prompt", "JSON Schema"]) {
    await page.getByRole("button", { name: `放大查看 ${label}` }).click();
    const preview = page.getByRole("dialog", { name: label, exact: true });
    const content = await preview.locator("p").textContent();
    expect(content?.trim()).toBeTruthy();
    await preview.getByRole("button", { name: "关闭" }).click();
    expect(
      await page
        .getByRole("textbox", { name: label, exact: true })
        .inputValue(),
    ).toBe(content);
  }
  await page.route(
    "http://127.0.0.1:11434/v1/chat/completions",
    async (route) => {
      const request = route.request();
      expect(request.headers().authorization).toBeUndefined();
      expect(request.postDataJSON()).toMatchObject({
        model: "qwen2.5:1.5b",
        response_format: { type: "json_schema" },
      });
      await route.fulfill({
        json: {
          choices: [
            {
              message: { content: decisionContent(request) },
            },
          ],
        },
      });
    },
  );
  await send.click();
  await expect(page.getByText("Schema 校验通过 · 引擎校验通过")).toBeVisible();
  await apply.click();
  await page.keyboard.press("Escape");
  const logs: string[] = [];
  page.on("console", (message) => logs.push(message.text()));
  await startLlmGame(page);
  await expect
    .poll(() => logs.some((line) => line.includes("[LLM] 2 号位 · LLM · 摸")))
    .toBe(true);
});

test("同一远程模型校验样本并在启用后接管 LLM 人机座位", async ({ page }) => {
  await openApp(page);
  const provider = await openProvider(page);
  await provider.click();
  await page.getByRole("option", { name: "远程 LLM" }).click();
  await page.getByRole("button", { name: "模型测试" }).click();
  const address = page.getByRole("textbox", { name: "基础地址", exact: true });
  await address.fill("http://model.invalid/v1");
  const warning = page.getByRole("alert");
  await expect(address).toHaveAccessibleDescription(/HTTPS/);
  await expect(warning).toHaveCSS("color", "rgb(243, 139, 168)");
  await address.fill("https://model.invalid/v1/");
  await expect(warning).toHaveCount(0);
  await page
    .getByRole("textbox", { name: "模型名称", exact: true })
    .fill("example");
  const key = page.getByLabel("API Key").and(page.locator("input"));
  await key.fill("fake-secret");
  await page.route("https://model.invalid/v1/models", (route) =>
    route.fulfill({ status: 403 }),
  );
  await page.getByRole("button", { name: "刷新模型列表" }).click();
  await expect(warning).toContainText("请检查密钥和访问权限");
  await expect(
    page.getByRole("textbox", { name: "模型名称", exact: true }),
  ).toHaveValue("example");
  await page.getByRole("combobox", { name: "测试用例" }).click();
  await page.getByRole("option", { name: "实战样本" }).click();
  const received: string[] = [];
  await page.route(
    "https://model.invalid/v1/chat/completions",
    async (route) => {
      const request = route.request();
      received.push(request.postDataJSON().messages[0].content);
      expect(request.headers().authorization).toBe("Bearer fake-secret");
      expect(request.postData()).not.toContain("fake-secret");
      expect(request.postDataJSON()).toMatchObject({
        model: "example",
        messages: [
          { role: "user", content: expect.stringContaining("offers") },
        ],
        response_format: { type: "json_schema" },
      });
      const content = decisionContent(request);
      await route.fulfill({
        json: {
          choices: [{ message: { content } }],
          usage: {
            total_tokens: 123,
            prompt_tokens: 70,
            prompt_tokens_details: { cached_tokens: 32 },
            completion_tokens: 53,
            completion_tokens_details: { reasoning_tokens: 45 },
          },
        },
      });
    },
  );
  const send = page.getByRole("button", { name: "运行测试" });
  await send.click();
  await expect(page.getByText("Schema 校验通过 · 引擎校验通过")).toBeVisible();
  const usage = page.getByText(/^耗时 \d+ ms · Token 用量 123（含思考 45）$/);
  await expect(usage).toBeVisible();
  await expect(provider).toContainText("远程 LLM");
  const apply = page.getByRole("button", { name: "应用配置" });
  await apply.click();
  await expect(page.getByRole("status")).toContainText("已就绪");
  await expect(apply).toBeDisabled();
  await page.getByRole("button", { name: "清除密钥" }).click();
  await expect(key).toHaveValue("");
  await expect(page.getByRole("status")).toHaveCount(0);
  await key.fill("fake-secret");
  await apply.click();
  await address.fill("https://other.invalid/v1");
  await expect(key).toHaveValue("");
  await expect(send).toBeDisabled();
  await expect(apply).toBeDisabled();
  await address.fill("https://model.invalid/v1");
  await key.fill("fake-secret");
  await apply.click();
  await expect(page.getByRole("status")).toContainText("已就绪");
  await expect
    .poll(() =>
      page.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
    )
    .not.toContain("fake-secret");
  await page.keyboard.press("Escape");
  const logs: string[] = [];
  page.on("console", (message) => logs.push(message.text()));
  await startLlmGame(page);
  await expect
    .poll(() =>
      logs.some((line) => line.includes("[LLM] 2 号位 · LLM · 摸 1 张")),
    )
    .toBe(true);
  await expect
    .poll(() => logs.some((line) => line.includes("[LLM] 2 号位 · LLM · end")))
    .toBe(true);
  expect(received[0]).not.toContain("## 本座位近期行动");
  expect(received[1]).not.toContain("## 本座位近期行动");
  expect(received.at(-1)).toContain('"action":{"kind":"draw","count":1}');
  expect(received.at(-1)).toContain('"source":"success"');
  await page.getByRole("button", { name: "暂停", exact: true }).click();
  const stats = page.getByRole("dialog", { name: "人机统计" });
  const open = page.getByRole("button", { name: "人机统计" });
  await open.click();
  await expect(stats.getByText("100.0% · 2/2")).toBeVisible();
  await expect(stats.getByText("64", { exact: true })).toBeVisible();
  await expect(stats.getByText("246", { exact: true })).toBeVisible();
  await stats.getByRole("combobox", { name: "座位" }).click();
  await page.getByRole("option", { name: "2 号位", exact: true }).click();
  await expect(stats.getByText("246", { exact: true })).toBeVisible();
  await stats.getByRole("combobox", { name: "阶段" }).click();
  await page.getByRole("option", { name: "摸牌", exact: true }).click();
  await expect(stats.getByText("100.0% · 1/1")).toBeVisible();
  await stats.getByRole("button", { name: "决策明细" }).click();
  await stats.locator("summary").first().click();
  await expect(stats.getByText("example", { exact: true })).toBeVisible();
  const exported = page.waitForEvent("download");
  await stats.getByRole("button", { name: "导出本次 JSON" }).click();
  const raw = await readFile(await (await exported).path(), "utf8");
  expect(raw).not.toContain("fake-secret");
  expect(JSON.parse(raw)).toMatchObject({
    phase: "draw",
    seat: 1,
    attempts: [
      {
        debug: { prompt: expect.stringContaining("offers") },
        usage: {
          input: 70,
          cachedInput: 32,
          output: 53,
          thinking: 45,
          total: 123,
        },
      },
    ],
  });
  await page.keyboard.press("Escape");
  await expect(stats).not.toBeVisible();
  await page.getByRole("button", { name: "继续对局", exact: true }).click();
  await page.getByRole("button", { name: "摸 0 张", exact: true }).click();
  await page.getByRole("button", { name: "结束出牌", exact: true }).click();
  await page.getByRole("button", { name: "投降", exact: true }).click();
  await page.getByRole("button", { name: "确认投降" }).click();
  await open.click();
  await expect(stats.getByText(/模型决策成功率/)).toBeVisible();
  await expect(stats.getByText("100.0% · 4/4")).toBeVisible();
  await stats.getByRole("button", { name: "关闭", exact: true }).click();
});

test("远程预设切换清除密钥，宽窄屏字段对齐，按服务选择 JSON 格式", async ({
  page,
}) => {
  await openApp(page);
  const source = await openProvider(page);
  await source.click();
  await expect(page.getByRole("option")).toHaveText([
    "未选择模型",
    "浏览器内置 LLM",
    "本地服务 LLM",
    "远程 LLM",
  ]);
  await page.getByRole("option", { name: "远程 LLM" }).click();
  await page.getByRole("button", { name: "模型测试" }).click();
  const key = page.getByLabel("API Key", { exact: true });
  const model = page.getByRole("textbox", { name: "模型名称", exact: true });
  const address = page.getByRole("textbox", { name: "基础地址", exact: true });
  for (const [provider, base, name, format, width, height] of [
    [
      "DeepSeek",
      "https://api.deepseek.com",
      "deepseek-flash",
      "json_object",
      1440,
      900,
    ],
    [
      "OpenAI",
      "https://api.openai.com/v1",
      "gpt-5.4-mini",
      "json_schema",
      844,
      390,
    ],
  ] as const) {
    await page.setViewportSize({ width, height });
    const memory = page.getByRole("checkbox", { name: "对局记忆" });
    await expect(memory).toBeChecked();
    const context = page.getByRole("combobox", { name: "上下文档位" });
    const help = page.getByRole("button", { name: "对局记忆说明" });
    await help.click();
    await expect(page.getByRole("tooltip")).toBeInViewport({ ratio: 1 });
    await help.click();
    const chat = page.getByRole("checkbox", { name: "对局聊天" });
    expectWithin(
      screenPoint(await screenBox(chat)).y,
      screenPoint(await screenBox(memory)).y,
      tolerance.contract,
    );
    expectWithin(
      (await screenBox(chat)).right,
      (await screenBox(context)).right,
      tolerance.contract,
    );
    expectWithin(
      screenPoint(await screenBox(memory)).y,
      screenPoint(await screenBox(help)).y,
      tolerance.contract,
    );
    await page.getByRole("combobox", { name: "服务预设" }).click();
    await page.getByRole("option", { name: provider }).click();
    await expect(address).toHaveValue(base);
    await expect(model).toHaveValue(name);
    await expect(key).toHaveValue("");
    for (const input of [model, key]) {
      expectWithin(
        (await screenBox(input)).left,
        (await screenBox(address)).left,
        tolerance.contract,
      );
    }
    const refresh = page.getByRole("button", { name: "刷新模型列表" });
    await expect(refresh).toBeDisabled();
    const selected = `${name}-test`;
    let calls = 0;
    await page.route(`${base}/models`, async (route) => {
      calls++;
      const request = route.request();
      expect(request.method()).toBe("GET");
      expect(request.headers().authorization).toBe("Bearer mock-secret");
      expect(request.postData()).toBeNull();
      await route.fulfill({ json: { data: [{ id: name }, { id: selected }] } });
    });
    await key.fill("mock-secret");
    await expect(refresh).toBeEnabled();
    expect(calls).toBe(0);
    await refresh.click();
    const picker = page.getByRole("combobox", {
      name: "模型名称",
      exact: true,
    });
    await expect(picker).toContainText(name);
    expect(calls).toBe(1);
    await picker.click();
    await page.getByRole("option", { name: selected, exact: true }).click();
    await expect(picker).toContainText(selected);
    const temp = page.getByRole("spinbutton", { name: "温度" });
    expectWithin(
      (await screenBox(temp)).right,
      (await screenBox(address)).right,
      tolerance.contract,
    );
    await page.getByRole("combobox", { name: "思考强度" }).click();
    await page.getByRole("option", { name: "关闭", exact: true }).click();
    await page.getByRole("spinbutton", { name: "输出上限" }).fill("512");
    await page.route(`${base}/chat/completions`, async (route) => {
      const body = route.request().postDataJSON();
      expect(body.model).toBe(selected);
      expect(body.reasoning_effort).toBe("none");
      expect(
        body[provider === "DeepSeek" ? "max_tokens" : "max_completion_tokens"],
      ).toBe(512);
      expect(body.response_format.type).toBe(format);
      if (format === "json_object")
        expect(body.messages[0].content).toContain("JSON Schema");
      await route.fulfill({
        json: {
          choices: [{ message: { content: '{"kind":"draw","count":1}' } }],
        },
      });
    });
    await page.getByRole("button", { name: "运行测试" }).click();
    await expect(page.getByText(/Schema 校验通过/)).toBeVisible();
    await key.fill("changed-secret");
    await expect(picker).toHaveCount(0);
    await expect(model).toHaveValue(selected);
  }
});

test("对局聊天开关控制聊天风格页签，关闭时返回对战风格", async ({ page }) => {
  await openApp(page);
  await chooseProvider(page);
  const chat = page.getByRole("checkbox", { name: "对局聊天", exact: true });
  const tab = page.getByRole("button", { name: "聊天风格" });
  await expect(chat).not.toBeChecked();
  await expect(tab).toHaveCount(0);
  await chat.check();
  await tab.click();
  await page.getByRole("button", { name: "复制到自定义" }).click();
  await page.getByLabel("聊天提示词").fill("用诗句交流");
  await chat.uncheck();
  await expect(tab).toHaveCount(0);
  await expect(page.getByRole("button", { name: "对战风格" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await chat.check();
  await tab.click();
  await expect(page.getByLabel("聊天提示词")).toHaveValue("用诗句交流");
});

test("风格预设和测试用例菜单在视口居中", async ({ page }) => {
  await openApp(page);
  await openProvider(page);
  for (const name of ["风格预设", "测试用例"]) {
    if (name === "测试用例")
      await page.getByRole("button", { name: "模型测试" }).click();
    await page.getByRole("combobox", { name }).click();
    await expectCenteredMenu(page.getByRole("listbox"));
    await page.keyboard.press("Escape");
  }
});

test("模型来源按钮居中且菜单紧贴按钮", async ({ page }) => {
  await openApp(page);
  const choice = await openProvider(page);
  const box = await screenBox(choice);
  const text = await renderedTextBox(choice);
  const arrow = await screenBox(choice.locator("svg"));
  await choice.click();
  await expect(choice).toHaveAttribute("aria-expanded", "true");
  const menu = await screenBox(page.getByRole("listbox"));
  expectWithin(
    (text.left + arrow.right) / 2,
    screenPoint(box).x,
    tolerance.font,
  );
  expectWithin(menu.top, box.bottom, tolerance.contract);
  await page.keyboard.press("Escape");
  await expect(choice).toBeFocused();
  await choice.press("ArrowDown");
  await expect(page.getByRole("option").first()).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(choice).toBeFocused();
  await expect(choice).not.toContainText("未选择模型");
});

test.describe("触屏工作台", () => {
  test.use({ isMobile: true, hasTouch: true });
  for (const rotated of [true, false]) {
    test(rotated ? "旋转舞台贴边" : "矮屏贴边", async ({ page }) => {
      const viewport = rotated
        ? { width: 390, height: 844 }
        : { width: 844, height: 390 };
      await page.setViewportSize(viewport);
      await openApp(page);
      const choice = await openProvider(page);
      await choice.tap();
      await expect(choice).toHaveAttribute("aria-expanded", "true");
      const box = await screenBox(choice);
      const menu = await screenBox(page.getByRole("listbox"));
      expect(menu.left).toBeGreaterThanOrEqual(7);
      expect(menu.top).toBeGreaterThanOrEqual(7);
      expect(menu.right).toBeLessThanOrEqual(viewport.width - 7);
      expect(menu.bottom).toBeLessThanOrEqual(viewport.height - 7);
      const edges = rotated
        ? [menu.right - box.left, menu.left - box.right]
        : [menu.top - box.bottom, menu.bottom - box.top];
      expect(Math.min(...edges.map(Math.abs))).toBeLessThan(tolerance.contract);
      await page.getByRole("option", { name: "浏览器内置 LLM" }).tap();
      await expect(choice).toContainText("浏览器内置 LLM");
      const context = page.getByRole("combobox", { name: "上下文档位" });
      await context.tap();
      await expect(context).toHaveAttribute("aria-expanded", "true");
      const list = page.getByRole("listbox");
      expect(
        await list.evaluate((el) => el.scrollHeight > el.clientHeight),
      ).toBe(true);
      await page.keyboard.press("End");
      await expect(page.getByRole("option").last()).toBeInViewport();
      await page.keyboard.press("Escape");
      await expect(context).toBeFocused();
    });
  }
});

async function chooseProvider(page: Page) {
  const choice = await openProvider(page);
  await choice.click();
  await page.getByRole("option", { name: "浏览器内置 LLM" }).click();
}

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
  await expect(page.getByText("采样", { exact: true })).toHaveCount(0);
  await expect(page.getByText("由模型管理")).toHaveCount(0);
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
