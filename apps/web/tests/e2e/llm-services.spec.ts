import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { openApp } from "./app";
import { expectWithin, screenBox, screenSize, tolerance } from "./geometry";

import { decisionContent, openProvider, startLlmGame } from "./llm-setup";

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
  await page.getByRole("button", { name: "确认", exact: true }).click();
  await page.getByRole("button", { name: "投降", exact: true }).click();
  await page.getByRole("button", { name: "确认投降" }).click();
  await open.click();
  await expect(stats.getByText(/模型决策成功率/)).toBeVisible();
  await expect(stats.getByText("100.0% · 4/4")).toBeVisible();
  await stats.getByRole("button", { name: "关闭", exact: true }).click();
});
