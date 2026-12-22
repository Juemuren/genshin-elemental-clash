import { createInstance } from "i18next";
import { expect, test } from "vitest";
import { formatMessage } from "../../ui/i18n";
import { zhCN } from "../../ui/i18n/locales/zh-CN";

test("记录、提示和选项分组维护模板，句中不用实体分隔符", () => {
  const seen = new Set<string>();
  for (const group of ["events", "prompts", "options"] as const) {
    for (const [key, value] of Object.entries(zhCN.messages[group])) {
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
      expect(value, `${group}.${key}`).not.toMatch(/[·\r\n]/);
    }
  }
});

test("结算原因、操作提示和选项从对应的分组中插值", async () => {
  const i18n = createInstance();
  await i18n.init({
    lng: "zh-CN",
    resources: { "zh-CN": { translation: zhCN } },
  });
  const t = i18n.t.bind(i18n);
  expect(
    formatMessage(t, {
      kind: "finished",
      result: "draw",
      reason: { kind: "truce" },
    }),
  ).toBe("议和达成，本局平局");
  expect(formatMessage(t, { kind: "chooseSkillTarget", skill: "黎明" })).toBe(
    "请为黎明选择目标",
  );
  expect(
    formatMessage(t, {
      kind: "skillTargetOption",
      skill: "黎明",
      characters: ["琴"],
    }),
  ).toBe("对琴发动黎明");
});
