import type { Page } from "@playwright/test";

export async function openTrainingPicker(page: Page, player = "迪卢克") {
  await page
    .getByRole("article", { name: "1 号位" })
    .getByRole("button", { name: "选择角色" })
    .click();
  const dialog = page.getByRole("dialog", { name: "选择玩家角色" });
  await dialog
    .getByRole("region", { name: "选择角色" })
    .getByRole("button")
    .filter({ hasText: player })
    .click();
  return dialog;
}

export async function selectTrainingCharacters(page: Page, player = "迪卢克") {
  const dialog = await openTrainingPicker(page, player);
  await dialog.getByRole("button", { name: "确认选角" }).click();
}

export async function startTrainingFromLobby(page: Page) {
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
}

export async function setSeed(page: Page, seed: number) {
  await page.addInitScript((seed) => {
    crypto.getRandomValues = new Proxy(crypto.getRandomValues, {
      apply(target, receiver, [array]) {
        if (array instanceof Uint32Array && array.length === 1) {
          array[0] = seed;
          return array;
        }
        return Reflect.apply(target, receiver, [array]);
      },
    });
  }, seed);
}
