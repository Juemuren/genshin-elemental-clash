import { expect, test } from "vitest";
import {
  cardTemplates,
  characterTemplates,
  skillTemplates,
} from "../../../data/templates";
import archives from "../../../docs/user/archives.md?raw";

function sections(content: string) {
  return content
    .split(/^#### /m)
    .slice(1)
    .map((section) => {
      const [name, ...lines] = section.trim().split(/\r?\n/);
      return [name, lines.join("\n")] as const;
    });
}

test("图鉴中每种手牌的牌面都已登记", () => {
  const [cards] = archives.split(/^# 角色$/m);
  expect([...cardTemplates.keys()].sort()).toEqual(
    sections(cards)
      .map(([name]) => name)
      .sort(),
  );
  for (const [name, text] of sections(cards)) {
    const line = text.match(/^\d+ 张（(.+)）$/m)?.[1];
    expect(line, name).toBeDefined();
    const faces = line?.split(/[，、]/).sort();
    const template = cardTemplates.get(name);
    expect(
      template?.变体.map(({ 花色, 点数 }) => `${花色}${点数}`).sort(),
      name,
    ).toEqual(faces);
  }
});

test("图鉴中每名已定义角色和每项技能都已登记", () => {
  const [cards, roles] = archives.split(/^# 角色$/m);
  const defined = sections(roles).filter(([name]) => name !== "待定");
  expect([...characterTemplates.keys()].sort()).toEqual(
    defined.map(([name]) => name).sort(),
  );
  for (const [name, text] of defined) {
    const template = characterTemplates.get(name);
    expect(template?.生命点数上限, name).toBe(
      Number(text.match(/^HP：(\d+)/m)?.[1]),
    );
    expect(template?.行动点数上限, name).toBe(
      Number(text.match(/^AP：(\d+)/m)?.[1]),
    );
    expect(template?.技能, name).toEqual(
      [...text.matchAll(/^【([^】]+)】：/gm)].map((match) => match[1]),
    );
  }
  const skills = new Set(
    [
      ...cards.matchAll(/^【([^】]+)】：/gm),
      ...roles.matchAll(/^【([^】]+)】：/gm),
    ].map((match) => match[1]),
  );
  skills.delete("连环状态");
  expect([...skillTemplates.keys()].sort()).toEqual([...skills].sort());
});
