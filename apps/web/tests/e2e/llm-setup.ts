import { expect, type Page, type Request } from "@playwright/test";
import { readDecision } from "../fixtures/decision-prompt";
import { selectTrainingCharacters } from "./training-setup";

export function decisionContent(request: Request) {
  const body = request.postDataJSON();
  const phase = readDecision(body.messages[0].content).prompt.kind;
  const action =
    phase === "draw" ? { kind: "draw", count: 1 } : { kind: "end" };
  const wrapped = body.response_format.json_schema.schema.properties.action;
  const content = JSON.stringify(wrapped ? { action } : action);
  return content;
}

export async function openProvider(page: Page) {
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

export async function startLlmGame(page: Page) {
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
  await page.getByRole("button", { name: "确认", exact: true }).click();
}
export async function chooseProvider(page: Page) {
  const choice = await openProvider(page);
  await choice.click();
  await page.getByRole("option", { name: "浏览器内置 LLM" }).click();
}
