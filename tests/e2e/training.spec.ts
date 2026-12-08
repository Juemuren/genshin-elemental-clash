import { expect, test } from "@playwright/test";
import { selectTrainingCharacters } from "./training-setup";

test("进行中的对局可以继续或确认返回大厅", async ({ page }) => {
  await page.goto("/");
  await selectTrainingCharacters(page);
  const start = page.getByRole("button", { name: "开始训练" });
  await start.click();
  const back = page.getByRole("button", { name: "返回", exact: true });
  const confirm = page.getByRole("button", { name: "确认离开" });
  await back.click();
  await expect(confirm).toBeInViewport();
  await page.getByRole("button", { name: "继续对局" }).click();
  await expect(confirm).toHaveCount(0);
  await back.click();
  await confirm.click();
  await expect(start).toBeVisible();
});

test("在浏览器中选择角色、使用技能、出牌并完成对局", async ({ page }) => {
  await page.addInitScript(() => {
    crypto.getRandomValues = new Proxy(crypto.getRandomValues, {
      apply(target, receiver, [array]) {
        if (array instanceof Uint32Array && array.length === 1) {
          array[0] = 422;
          return array;
        }
        return Reflect.apply(target, receiver, [array]);
      },
    });
  });
  await page.goto("/");
  await expect(page).toHaveTitle("原神杀");
  await selectTrainingCharacters(page, "莫娜");
  await page.getByRole("button", { name: "开始训练" }).click();
  await expect(
    page.getByRole("heading", { name: "观星", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "展示牌" })).toHaveCount(0);
  await page.getByRole("button", { name: "观星", exact: true }).click();
  await expect(page.getByRole("heading", { name: "使用观星" })).toBeVisible();
  await page.getByRole("button", { name: "使用观星", exact: true }).click();
  await page
    .getByRole("button", { name: "牌顶 2 张 · 牌底 0 张", exact: true })
    .click();
  const preview = page
    .getByRole("region", { name: "展示牌" })
    .getByRole("button");
  await preview.nth(0).click();
  await preview.nth(1).click();
  await page
    .getByRole("button", { name: "确认 · 牌顶 2 张 · 牌底 0 张", exact: true })
    .click();
  await expect(page.getByRole("log")).toContainText("莫娜发动观星");
  await page.getByRole("button", { name: "跳过摸牌" }).click();
  const attack = page
    .getByRole("region", { name: "卡牌区" })
    .getByRole("button", { name: /普通攻击|元素攻击/ })
    .first();
  const dummyHp = page.getByRole("img", { name: /^木桩 HP/ });
  const useCard = page.getByRole("button", { name: "使用", exact: true });
  await attack.click();
  await expect(attack).toHaveAttribute("aria-pressed", "true");
  await expect(useCard).toBeDisabled();
  await expect(dummyHp).toHaveAccessibleName("木桩 HP 100 / 100");
  await expect(
    page.getByRole("button", { name: "选择莫娜为目标" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "选择木桩为目标" }).click();
  await expect(useCard).toBeEnabled();
  await expect(dummyHp).toHaveAccessibleName("木桩 HP 100 / 100");
  await page.getByRole("button", { name: "取消选择" }).click();
  await expect(attack).toBeEnabled();
  await expect(dummyHp).toHaveAccessibleName("木桩 HP 100 / 100");
  await attack.click();
  await expect(useCard).toBeDisabled();
  await page.getByRole("button", { name: "选择木桩为目标" }).click();
  await useCard.click();
  await expect(dummyHp).toHaveAccessibleName("木桩 HP 99 / 100");
  await expect(page.getByRole("log")).toContainText("莫娜对木桩使用");
  await page.getByRole("button", { name: "结束出牌" }).click();
  await page.getByRole("button", { name: "跳过", exact: true }).click();
  await page.getByRole("button", { name: "跳过摸牌" }).click();
  await page.getByRole("button", { name: "结束出牌" }).click();
  await page.getByRole("button", { name: "投降", exact: true }).click();
  await page.getByRole("button", { name: "确认投降" }).click();
  await expect(page.getByRole("status")).toContainText("失败");
  await expect(page.getByRole("status")).toContainText("莫娜投降");
  await expect(page.getByRole("log")).toContainText("失败 · 莫娜投降");
  await page.getByRole("button", { name: "返回" }).click();
  await expect(page.getByRole("button", { name: "开始训练" })).toBeVisible();
});

test("黎明确认前不消耗 AP，确认后按顺序分配预览牌", async ({ page }) => {
  await page.goto("/");
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  const dawn = page.getByRole("button", { name: "黎明", exact: true });
  const option = page.getByRole("button", { name: "2 AP", exact: true });
  await expect(option).toHaveCount(0);
  await dawn.click();
  await expect(dawn).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "使用黎明" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "1 AP", exact: true }),
  ).toBeVisible();
  await expect(option).toBeVisible();
  await page.getByRole("button", { name: "取消选择" }).click();
  await expect(option).toHaveCount(0);
  await expect(
    page.getByRole("img", { name: "AP 6 / 6", exact: true }).first(),
  ).toBeVisible();
  await dawn.click();
  await option.click();
  await expect(dawn).toHaveAttribute("aria-pressed", "true");
  const preview = page
    .getByRole("region", { name: "展示牌" })
    .getByRole("button");
  await expect(preview).toHaveCount(4);
  for (const index of [2, 0, 3, 1]) await preview.nth(index).click();
  await page.getByRole("button", { name: "确认顺序", exact: true }).click();
  await expect(page.getByRole("log")).toContainText("黎明 · 获得 2 张牌");
  await expect(
    page.getByRole("img", { name: "AP 4 / 6", exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "结束出牌" })).toBeVisible();
});
