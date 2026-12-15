import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  cardTemplates,
  characterTemplates,
  skillTemplates,
} from "../../../data/templates";
import { pointTemplates } from "../../../data/templates/points";
import { reactionTemplates } from "../../../data/templates/reactions";
import { statusTemplates } from "../../../data/templates/statuses";

const archive = readFileSync(
  new URL("../../../docs/user/archives.md", import.meta.url),
  "utf8",
).replaceAll("\r", "");
const rules = readFileSync(
  new URL("../../../docs/user/rules.md", import.meta.url),
  "utf8",
).replaceAll("\r", "");

const definitions = Array.from(
  `${archive}\n${rules}`.matchAll(/^【([^】]+(?:状态|积分))】：(.+)$/gm),
  ([, name, description]) => ({ name, description }),
);
const reactions = rules
  .split(/^### 元素反应$/m)[1]
  .split(/^#{1,3} /m)[0]
  .split(/^#### /m)
  .slice(1)
  .map((section) => {
    const [name, ...body] = section.split("\n");
    // 保留情况标题和段落，单独校验反应后附列的状态或积分定义。
    const description = body
      .join("\n")
      .split(/^【[^】]+】：/m)[0]
      .replace(/^##### /gm, "")
      .replace(/^\n+|\n+$/g, "");
    return { name: `${name}反应`, description };
  });
const templates = [
  ...Object.values(statusTemplates),
  ...Object.values(pointTemplates),
  ...Object.values(reactionTemplates),
];
const documented = [...definitions, ...reactions];

test("状态、积分和元素反应与图鉴及规则中的条目一一对应", () => {
  expect(templates.map((item) => item.名称).sort()).toEqual(
    documented.map((item) => item.name).sort(),
  );
});

test.each(documented)("$name 描述与原文逐字一致", ({ name, description }) => {
  expect(templates.find((item) => item.名称 === name)?.描述).toBe(description);
});

const entries = archive
  .split(/^#### /m)
  .slice(1)
  .map((section) => {
    const [name, ...lines] = section.split(/\n(?=#)/)[0].split("\n");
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
    expect(card.变体).toHaveLength(Number(variants?.[1]));
    expect(card.变体.map((v) => v.花色 + v.点数).sort()).toEqual(
      variants?.[2].split("，").sort(),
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
