import { expect, test } from "@playwright/test";
import { selectTrainingCharacters } from "./training-setup";

test("响应窗口直接选牌，确认前可换牌或撤销", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  const controls = page.locator('[data-guide="controls"]');
  await expect(controls).toBeVisible();
  const hand = page.locator('[data-zone="hand"] button');
  for (const kind of [
    "useTrickResponse",
    "dodgePrompt",
    "guardPrompt",
    "selectCards",
  ] as const) {
    for (const mode of kind === "selectCards"
      ? ["empty", "hand", "preview"]
      : ["empty", "hand"]) {
      const available = mode !== "empty";
      const preview = mode === "preview";
      const cards = preview ? controls.locator("[data-card-row] button") : hand;
      await page.evaluate(
        async ({ kind, available, preview }) => {
          const path =
            performance
              .getEntriesByType("resource")
              .find(
                (entry) =>
                  new URL(entry.name).pathname === "/src/application/match.ts",
              )?.name ?? "/src/application/match.ts";
          const { useMatch }: typeof import("../../src/application/match") =
            await import(path);
          const game = useMatch.getState().game;
          if (!game) throw Error("未进入对局");
          const name =
            kind === "useTrickResponse"
              ? "无懈可击"
              : kind === "guardPrompt"
                ? "格挡"
                : "闪避";
          const hand = [name, name, "普通攻击"].map((kind, id) => ({
            kind,
            id,
            suit: "spade",
            rank: 4,
          }));
          const options =
            kind === "selectCards"
              ? [
                  {
                    key: "confirm",
                    label: { kind: "confirmCardSelection" as const },
                    selection: { cards: [0, 1], count: 1 },
                  },
                ]
              : hand.slice(0, 2).map((face) => ({
                  key: String(face.id),
                  label: { kind: "card" as const, face },
                  responseCard: face.id,
                  targets: kind === "useTrickResponse" ? [1] : undefined,
                }));
          document.body.dataset.submitted = "";
          useMatch.setState({
            game: {
              ...game,
              player: { ...game.player, hand },
              preview: preview ? hand : [],
              decision: { kind, amount: 1 },
              offers: [
                ...(available ? options : []),
                { key: "pass", label: { kind: "pass" as const } },
              ].map((o) => ({
                ...o,
                action: { kind: "answer", option: o.key, cards: [] },
              })),
            },
            submit(action) {
              document.body.dataset.submitted = JSON.stringify(action);
            },
          });
        },
        { kind, available, preview },
      );
      const confirm = controls.getByRole("button", {
        name: kind === "selectCards" ? "确认选择" : "确认",
        exact: true,
      });
      await expect(confirm).toBeDisabled();
      await expect(cards.nth(2)).toHaveAttribute("aria-disabled", "true");
      await expect(cards.nth(0)).toHaveAttribute(
        "aria-disabled",
        String(!available),
      );
      if (preview)
        await expect(hand.first()).toHaveAttribute("aria-disabled", "true");
      if (!available) continue;
      await cards.first().click();
      await expect(confirm).toBeEnabled();
      await cards.first().click();
      await expect(confirm).toBeDisabled();
      await cards.first().click();
      await cards.nth(1).click();
      await expect(page.locator("body")).toHaveAttribute("data-submitted", "");
      await confirm.click();
      expect(
        JSON.parse(
          (await page.locator("body").getAttribute("data-submitted")) ?? "",
        ),
      ).toEqual({
        kind: "answer",
        option: kind === "selectCards" ? "confirm" : "1",
        cards: kind === "selectCards" ? [1] : [],
      });
    }
  }
});
