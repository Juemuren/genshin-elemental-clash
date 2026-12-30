import { expect, test } from "@playwright/test";
import { openApp } from "./app";
import { selectTrainingCharacters } from "./training-setup";

test("弃牌可改选，满额后只能撤选，提交时收起投降确认", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  const hand = page.locator('[data-zone="hand"] button');
  await expect(hand.first()).toBeVisible();
  for (const count of [1, 2]) {
    await page.evaluate(async (count) => {
      const path =
        performance
          .getEntriesByType("resource")
          .find(
            (e) =>
              new URL(e.name).pathname ===
              "/apps/web/src/application/match/store.ts",
          )?.name ?? "/apps/web/src/application/match/store.ts";
      const { matchStore }: typeof import("../../src/application/match/store") =
        await import(path);
      const game = matchStore.getState().game;
      if (!game) throw Error("未进入对局");
      matchStore.setState({
        decisionId: count,
        game: {
          ...game,
          decision: undefined,
          phase: "discard",
          offers: [
            {
              key: "discard",
              label: { kind: "confirmDiscard" },
              action: { kind: "discard", cards: [] },
              selection: { count, cards: game.player.hand.map((c) => c.id) },
            },
            {
              key: "truce",
              label: { kind: "modeOption", option: "发起议和" },
              action: { kind: "mode", option: "offerTruce" },
            },
            {
              key: "surrender",
              label: { kind: "surrender" },
              action: { kind: "surrender" },
            },
          ],
        },
        async submit(action) {
          document.body.dataset.action = JSON.stringify(action);
        },
      });
    }, count);
    await hand.first().click();
    await hand.nth(1).click();
    await expect(hand.first()).toHaveAttribute(
      "aria-pressed",
      String(count === 2),
    );
    if (count === 2) {
      await expect(hand.nth(2)).toBeDisabled();
      await hand.first().click();
      await expect(hand.nth(2)).toBeEnabled();
      await hand.nth(2).hover();
      const layers = await hand
        .locator("..")
        .evaluateAll((slots) =>
          slots.map((slot) => Number(getComputedStyle(slot).zIndex) || 0),
        );
      if (layers[1] === undefined) throw new Error("缺少中间手牌");
      expect(layers[0]).toBeLessThanOrEqual(layers[1]);
      expect(layers[2]).toBeGreaterThan(layers[1]);
      await hand.nth(2).click();
    }
    await page.getByRole("button", { name: "投降", exact: true }).click();
    await page.getByRole("button", { name: "确认弃牌" }).click();
    await expect(
      page.getByRole("button", { name: "投降", exact: true }),
    ).toBeVisible();
    const action = JSON.parse(
      (await page.locator("body").getAttribute("data-action")) ?? "",
    );
    expect(action.cards).toHaveLength(count);
  }
});

test("响应窗口直接选牌，确认前可换牌或撤销", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("control-keyboard", "true"),
  );
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  const controls = page.locator('[data-guide="controls"]');
  await expect(controls).toBeVisible();
  const hand = page.locator('[data-zone="hand"] button');
  for (const kind of [
    "useTrickResponse",
    "auraResponse",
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
                  new URL(entry.name).pathname ===
                  "/apps/web/src/application/match/store.ts",
              )?.name ?? "/apps/web/src/application/match/store.ts";
          const {
            matchStore,
          }: typeof import("../../src/application/match/store") = await import(
            path
          );
          const game = matchStore.getState().game;
          if (!game) throw Error("未进入对局");
          const name = (
            {
              auraResponse: "净化重置",
              useTrickResponse: "无懈可击",
              guardPrompt: "格挡",
              dodgePrompt: "闪避",
              selectCards: "闪避",
            } satisfies Record<typeof kind, string>
          )[kind];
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
          const decision = () => {
            if (kind === "selectCards") {
              return { kind, skill: "血梅" };
            }
            if (kind === "auraResponse") {
              return { kind, element: "pyro" };
            }
            return { kind, amount: 1 };
          };
          matchStore.setState({
            decisionId: (matchStore.getState().decisionId ?? 0) + 1,
            ...(kind === "selectCards"
              ? {
                  events: [
                    {
                      id: 1,
                      message: {
                        kind: "skillActivated" as const,
                        character: { seat: 0, id: "胡桃" },
                        skill: "血梅",
                      },
                    },
                  ],
                }
              : {}),
            game: {
              ...game,
              player: {
                ...game.player,
                hand: preview
                  ? hand.map((c) => ({ ...c, id: c.id + 10 }))
                  : hand,
              },
              responseContext:
                kind === "useTrickResponse"
                  ? {
                      kind: "played",
                      character: { seat: 1, id: "魈" },
                      characters: [{ seat: 0, id: "巴巴托斯" }],
                      face: {
                        id: 10,
                        kind: "顺手牵羊",
                        suit: "diamond",
                        rank: 6,
                      },
                    }
                  : undefined,
              preview: preview
                ? hand.map(({ id }) => ({ id, faceDown: true as const }))
                : [],
              decision: decision(),
              offers: [
                ...(available ? options : []),
                { key: "pass", label: { kind: "pass" as const } },
              ].map((o) => ({
                ...o,
                action: { kind: "answer", option: o.key, cards: [] },
              })),
            },
            async submit(action) {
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
      if (kind === "useTrickResponse") {
        await expect(controls).toContainText(
          "【二号位 · 魈】对【一号位 · 巴巴托斯】使用【♦ 6 · 顺手牵羊】",
        );
        await expect(controls.getByText("♦", { exact: true })).toHaveCSS(
          "color",
          "rgb(191, 22, 50)",
        );
      }
      await expect(confirm).toBeDisabled();
      await expect(cards.nth(2)).toHaveAttribute("aria-disabled", "true");
      await expect(cards.nth(0)).toHaveAttribute(
        "aria-disabled",
        String(!available),
      );
      if (preview) {
        await expect(hand.first()).toHaveAttribute("aria-disabled", "true");
        await expect(cards.first().getByRole("img")).toBeVisible();
      }
      if (kind === "selectCards") {
        await expect(
          controls.getByRole("heading", { name: "血梅", exact: true }),
        ).toBeVisible();
        if (!available) {
          await page
            .getByRole("log")
            .getByText("【血梅】", { exact: true })
            .hover();
          await expect(page.getByRole("tooltip")).toContainText("点数相同");
        }
      }
      if (kind === "auraResponse")
        await expect(controls).toContainText("火元素");
      if (!available) continue;
      if (kind === "dodgePrompt") {
        await page.keyboard.press("Space");
        await expect(confirm).toBeEnabled();
        await page.keyboard.press("Escape");
        await expect(confirm).toBeDisabled();
        await expect(page.locator("body")).toHaveAttribute(
          "data-submitted",
          "",
        );
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Enter");
        await expect(page.locator("body")).toHaveAttribute(
          "data-submitted",
          /"option":"pass"/,
        );
        await page.evaluate(() => {
          document.body.dataset.submitted = "";
        });
        await page.keyboard.press("ArrowUp");
      }
      await cards.first().click();
      await expect(confirm).toBeEnabled();
      if (kind === "useTrickResponse")
        await expect(controls).toContainText("确认使用【♠ 4 · 无懈可击】");
      if (kind === "auraResponse") {
        await expect(controls).toContainText("确认打出【♠ 4 · 净化重置】");
        await expect(controls).toContainText("火元素");
      }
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

test("质变在选择不同张数时共用一次确认", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  const controls = page.locator('[data-guide="controls"]');
  await expect(controls).toBeVisible();
  await page.evaluate(async () => {
    const path =
      performance
        .getEntriesByType("resource")
        .find(
          (e) =>
            new URL(e.name).pathname ===
            "/apps/web/src/application/match/store.ts",
        )?.name ?? "/apps/web/src/application/match/store.ts";
    const { matchStore }: typeof import("../../src/application/match/store") =
      await import(path);
    const game = matchStore.getState().game;
    if (!game) throw Error("未进入对局");
    const player = { ...game.player, skills: ["质变"] };
    matchStore.setState({
      game: {
        ...game,
        player,
        phase: "play",
        activationSkill: undefined,
        decision: undefined,
        offers: [1, 2, 3, 4].map((count) => ({
          key: String(count),
          label: { kind: "skillCardCount", skill: "质变", count },
          action: { kind: "skill", skill: "质变", cards: [] },
          selection: { count, cards: player.hand.map((c) => c.id) },
        })),
      },
      async submit(action) {
        document.body.dataset.action = JSON.stringify(action);
      },
    });
  });
  await page.getByRole("button", { name: "质变", exact: true }).click();
  const confirm = controls.getByRole("button", { name: /确认|发动/ });
  await expect(confirm).toBeDisabled();
  const hand = page.locator('[data-zone="hand"] button');
  for (let i = 0; i < 3; i++) {
    await hand.nth(i).click();
    await expect(confirm).toBeEnabled();
  }
  await confirm.click();
  expect(
    JSON.parse((await page.locator("body").getAttribute("data-action")) ?? "")
      .cards,
  ).toHaveLength(3);
});

test("顺手牵羊跨区查看暗牌，预览行删掉当前牌后不会选中替代牌，清空后仍可切区和返回", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("control-keyboard", "true"),
  );
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  await expect(page.locator("[data-zone=hand] button").first()).toBeVisible();
  const update = (ids: number[]) =>
    page.evaluate(async (ids) => {
      const path =
        performance
          .getEntriesByType("resource")
          .find(
            (entry) =>
              new URL(entry.name).pathname ===
              "/apps/web/src/application/match/store.ts",
          )?.name ?? "/apps/web/src/application/match/store.ts";
      const { matchStore }: typeof import("../../src/application/match/store") =
        await import(path);
      const { game } = matchStore.getState();
      if (!game) throw new Error("未进入对局");
      matchStore.setState({
        decisionId: 91,
        game: {
          ...game,
          activationSkill: undefined,
          decision: { kind: "selectCards", card: "顺手牵羊" },
          preview: ids.map((id) => ({ id, faceDown: true as const })),
          offers: [
            ...(ids.length
              ? [
                  {
                    key: "confirm",
                    label: { kind: "confirmCardSelection" as const },
                    selection: { cards: ids, count: 1 },
                    action: {
                      kind: "answer" as const,
                      option: "confirm",
                      cards: [],
                    },
                  },
                ]
              : []),
            {
              key: "pass",
              label: { kind: "pass" },
              action: { kind: "answer", option: "pass", cards: [] },
            },
          ],
        },
        async submit() {
          document.body.dataset.submitted = "true";
        },
      });
    }, ids);
  await update([1000, 1001]);
  const row = page.locator("[data-card-row]:not([data-zone=hand])");
  await expect(row.locator("[data-cursor=true]")).toHaveCount(1);
  await page.keyboard.press("q");
  await expect(page.getByRole("tooltip")).toHaveText("背面朝上的牌");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(row.locator("button").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(row.locator("[data-cursor=true] button")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await update([1001]);
  await page.keyboard.press("Space");
  await expect(row.locator("button")).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Space");
  await expect(row.locator("button")).toHaveAttribute("aria-pressed", "true");
  await update([]);
  await expect(row.locator("button")).toHaveCount(0);
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
  await expect(page.locator("[data-fighter][data-cursor=true]")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-fighter][data-cursor=true]")).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveAttribute(
    "data-submitted",
    "true",
  );
});

test("单目标随光标确认，重复视图保留草稿，失效目标不会重定向提交", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("control-keyboard", "true"),
  );
  await openApp(page);
  await page.getByRole("button", { name: "新建对局" }).click();
  await selectTrainingCharacters(page);
  await page.getByRole("button", { name: "开始训练" }).click();
  const hand = page.locator("[data-zone=hand] button").first();
  await expect(hand).toBeVisible();
  const update = async (targets: number[], decisionId = 88) =>
    page.evaluate(
      async ({ targets, decisionId }) => {
        const {
          matchStore,
        }: typeof import("../../src/application/match/store") = await import(
          performance
            .getEntriesByType("resource")
            .find(
              (e) =>
                new URL(e.name).pathname ===
                "/apps/web/src/application/match/store.ts",
            )?.name ?? "/apps/web/src/application/match/store.ts"
        );
        const game = matchStore.getState().game;
        if (!game) throw Error("未进入对局");
        const face = game.player.hand[0];
        if (!face) throw new Error("缺少出牌样本");
        matchStore.setState({
          decisionId,
          game: {
            ...game,
            activationSkill: undefined,
            decision: undefined,
            phase: "play",
            offers: [
              {
                key: "end",
                label: { kind: "endPlay" },
                action: { kind: "end" },
              },
              ...targets.map((target) => ({
                key: `test-${target}`,
                label: { kind: "playCard" as const, face },
                action: { kind: "play" as const, target, card: face.id },
              })),
            ],
          },
          async submit(action) {
            if (action.kind === "play")
              document.body.dataset.played = String(action.target);
          },
        });
      },
      { targets, decisionId },
    );
  await update([1, 0]);
  await hand.click();
  const first = page.locator("[data-fighter='0']");
  const second = page.locator("[data-fighter='1']");
  await expect(first).toHaveAttribute("data-cursor", "true");
  await first.locator('button[aria-label^="选择"]').click();
  await page.keyboard.press("ArrowRight");
  await expect(second).toHaveAttribute("data-cursor", "true");
  await update([0, 1]);
  await expect(hand).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Enter");
  await expect(page.locator("body")).toHaveAttribute("data-played", "1");
  await update([0]);
  await page.keyboard.press("Enter");
  await expect(page.locator("body")).toHaveAttribute("data-played", "1");
  await page.keyboard.press("Enter");
  await expect(page.locator("body")).toHaveAttribute("data-played", "0");
  await update([0], 89);
  await expect(hand).toHaveAttribute("aria-pressed", "false");
});
