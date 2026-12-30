import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  cardTemplates,
  characterTemplates,
  skillTemplates,
} from "../../src/templates";
import { pointTemplates } from "../../src/templates/points";
import { reactionTemplates } from "../../src/templates/reactions";
import { statusTemplates } from "../../src/templates/statuses";

const archive = readFileSync(
  new URL("../../../../docs/user/archives.md", import.meta.url),
  "utf8",
).replaceAll("\r", "");
for (const [section, templates] of [
  ["元素反应", reactionTemplates],
  ["状态", statusTemplates],
  ["积分", pointTemplates],
] as const) {
  test(`图鉴中的${section}与 DSL 一一对应`, () => {
    const chapter = archive.split(`\n# ${section}\n`)[1]?.split(/^# /m)[0];
    if (!chapter) throw new Error(`图鉴缺少章节：${section}`);
    const entries = chapter
      .split(/^## /m)
      .slice(1)
      .map((entry) => {
        const [name, ...body] = entry.split("\n");
        return [name, body.join("\n").trim().replace(/^### /gm, "")];
      });
    expect(entries).toEqual(
      Object.values(templates).map(({ 名称, 描述 }) => [名称, 描述]),
    );
  });
}

const entries = archive
  .split(/^#### /m)
  .slice(1)
  .map((section) => {
    const [entry] = section.split(/\n(?=#)/);
    if (!entry) throw new Error("图鉴条目为空");
    const [name, ...lines] = entry.split("\n");
    if (!name) throw new Error("图鉴条目缺少名称");
    return {
      name,
      body: lines.join("\n"),
      headings: archive.slice(0, archive.indexOf(`#### ${name}\n`)),
    };
  })
  .filter(({ name }) => name !== "待定");

test("图鉴和模板中的具名条目一一对应", () => {
  expect(entries.map((e) => e.name).sort()).toEqual(
    [...cardTemplates.keys(), ...characterTemplates.keys()].sort(),
  );
});
test.each(entries)("$name 与图鉴一致", ({ name, body, headings }) => {
  const character = characterTemplates.get(name);
  const card = cardTemplates.get(name);
  const type = headings
    .match(/^## .+$/gm)
    ?.at(-1)
    ?.slice(3);
  const subtype = headings
    .match(/^### .+$/gm)
    ?.at(-1)
    ?.slice(4);
  if (character) {
    expect(character.势力).toBe(type);
    expect(character.子势力).toBe(subtype);
    expect(body.match(/^HP：(.+)$/m)?.[1]).toBe(String(character.生命点数上限));
    expect(body.match(/^AP：(.+)$/m)?.[1]).toBe(String(character.行动点数上限));
    expect(body.match(/^属性：(.+)$/m)?.[1]).toBe(
      [character.神之眼属性].flat().join("/"),
    );
  }
  if (card) {
    expect(card.类型).toBe(type);
    expect(card.子类型).toBe(subtype);
    const variants = body.match(/^(\d+) 张（(.+)）$/m);
    if (!variants?.[2]) throw new Error(`图鉴缺少卡牌变体：${name}`);
    expect(card.变体).toHaveLength(Number(variants[1]));
    expect(card.变体.map((v) => `${v.花色} ${v.点数}`).sort()).toEqual(
      variants[2].split("，").sort(),
    );
    if ("攻击范围" in card) expect(body).toContain(`Range：${card.攻击范围}`);
    if ("费用" in card) {
      expect(body).toContain(`Cost：${card.费用}`);
      for (const action of [card.使用, card.打出])
        if (action?.描述) expect(body).toContain(action.描述);
    }
  }
  const skills =
    character?.技能 ?? (card && "技能" in card ? card.技能 : undefined);
  if (!skills) return;
  expect([...skills].sort()).toEqual(
    [...body.matchAll(/^【([^】]+)】：/gm)].map((m) => m[1]).sort(),
  );
  for (const id of skills) {
    const skill = skillTemplates.get(id);
    expect(skill, id).toBeDefined();
    expect(body).toContain(`【${id}】：${skill?.描述}`);
  }
});
