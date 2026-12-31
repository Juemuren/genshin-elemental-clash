import { expect, test } from "@playwright/test";
import { openApp } from "./app";
import {
  expectCenteredMenu,
  expectWithin,
  renderedTextBox,
  screenBox,
  screenPoint,
  tolerance,
} from "./geometry";

import { chooseProvider, openProvider } from "./llm-setup";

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
    const tip = page.getByRole("tooltip");
    await expect(tip).toBeInViewport({ ratio: 1 });
    expect(await tip.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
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
