import { measure } from "../card/layout";
import { face, marker } from "../card/svg";
import { characters, effectText, hands } from "../content/catalog";
import { render } from "./render";
import { sheetGrid } from "./sheets";

// 单张 A4 样张，上半页两张角色，下半页四张手牌及两排辅助牌。
export async function preview(dir: string, art?: (image?: string) => string) {
  const advance = await measure(
    [...characters, ...hands].flatMap((e) => e.effects.map(effectText)),
  );
  const rows = {
    角色: ["甘雨", "巴尔泽布"].map((name) => {
      const entry = characters.find((c) => c.name === name);
      if (!entry) throw new Error(`找不到样张角色 ${name}`);
      return face(advance, entry, undefined, art?.(entry.image));
    }),
    手牌: ["元素攻击", "阿莫斯之弓", "玉璋护盾", "七天神像"].map((name) => {
      const entry = hands.find((c) => c.name === name);
      if (!entry) throw new Error(`找不到样张手牌 ${name}`);
      return face(advance, entry, entry.variants[0], art?.(entry.image));
    }),
    点数: [
      marker("点数", "HP", "4"),
      marker("点数", "AP", "5"),
      marker("点数", "SP", "3"),
      marker("点数", "HP", "1"),
    ],
    标记: [
      ...["水", "火", "雷", "冰", "草"].map((e) => marker("标记", "元素牌", e)),
      marker("标记", "积分牌", "磨损"),
      marker("标记", "状态牌", "冻结"),
      marker("标记", "状态牌", "燃烧"),
    ],
  };
  const page = (["角色", "手牌", "点数", "标记"] as const)
    .map((kind) => sheetGrid(kind, rows[kind]))
    .join("");
  await render(
    `<main>${page}</main>`,
    `${dir}/原神杀-实体卡样张.pdf`,
    `${dir}/原神杀-实体卡样张.png`,
  );
}
