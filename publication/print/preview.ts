import { 元素 } from "../../data/domain";
import { measure } from "../card/layout";
import { face, marker } from "../card/svg";
import { characters, hands } from "../content/catalog";
import { render } from "./print";

// 单张 A4 样张，上半页两张角色，下半页三张手牌及两排辅助牌。
export async function preview(dir: string, art: Record<string, string>) {
  const advance = await measure(
    [...characters, ...hands].flatMap((e) => e.effects),
  );
  const rows = [
    ["甘雨", "巴尔泽布"].map((name) => {
      const entry = characters.find((c) => c.name === name);
      if (!entry) throw new Error(`找不到样张角色 ${name}`);
      return face(advance, entry, "", art[name]);
    }),
    ["元素攻击", "阿莫斯之弓", "玉璋护盾"].map((name) => {
      const entry = hands.find((c) => c.name === name);
      if (!entry) throw new Error(`找不到样张手牌 ${name}`);
      return face(advance, entry, entry.variants[0]);
    }),
    [
      marker("点数", "HP", "4"),
      marker("点数", "AP", "5"),
      marker("点数", "SP", "3"),
    ],
    [
      ...元素.map((e) => marker("标记", "元素牌", e)),
      marker("标记", "积分牌", "磨损"),
      marker("标记", "状态牌", "冻结"),
      marker("标记", "状态牌", "燃烧"),
    ],
  ];
  const page = rows
    .map(
      (row) =>
        `<div style="display:flex">${row.map((svg) => `<div class="cut">${svg}</div>`).join("")}</div>`,
    )
    .join("");
  await render(`<main>${page}</main>`, `${dir}/样张.pdf`, `${dir}/样张.png`);
}
