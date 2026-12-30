import { type Entry, effectText, type Variant } from "../content/catalog";

import { type Advance, wrap } from "./layout";
import {
  backStyle,
  colors,
  elements,
  icons,
  identityStyle,
  type Kind,
  panels,
  points,
  sizes,
  suits,
  typography,
} from "./templates";

export { type Kind, sizes } from "./templates";

const sources = import.meta.glob<string>(
  [
    "/assets/cards/templates/*.svg",
    "/assets/icons/points/*.svg",
    "/assets/icons/elements/*.svg",
  ],
  { eager: true, query: "?raw", import: "default" },
);
function source(path: string) {
  const content = sources[`/assets/${path}.svg`];
  if (!content) throw new Error(`缺少 SVG 资源 ${path}`);
  return content.replaceAll("\r", "").trim();
}
function template(
  name: string,
  kind: Kind,
  slots: Record<string, string | number>,
) {
  const [width, height] = sizes[kind];
  const data: Record<string, string | number> = {
    width,
    height,
    font: typography.font,
    ...slots,
  };
  return `${source(`cards/templates/${name}`).replace(
    /{{(\w+)}}/g,
    (_, key: string) => {
      if (data[key] === undefined) throw new Error(`${name} 缺少字段 ${key}`);
      return String(data[key]);
    },
  )}\n`;
}
function xml(s: string) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
function icon(path: string, x: number, y: number, size: number) {
  return source(`icons/${path}`)
    .replace(/ id="[^"]+"/g, "")
    .replace(
      "<svg ",
      `<svg x="${x}" y="${y}" width="${size}" height="${size}" `,
    );
}
function asset<T>(table: Readonly<Record<string, T>>, key: string) {
  const value = Object.hasOwn(table, key) ? table[key] : undefined;
  if (value === undefined) throw new Error(`缺少牌面资源：${key}`);
  return value;
}
function strip(group: string, value: number) {
  if (!Number.isInteger(value) || value < 1 || value > 5)
    throw new RangeError("点数牌面值须为 1 至 5");
  const { inset, maxSize, scale } = icons.point;
  const pitch = (sizes.点数[0] - 2 * inset) / value;
  const size = Math.min(maxSize, pitch * scale);
  const symbols = Array.from({ length: value }, (_, i) =>
    icon(
      `points/${group}`,
      inset + (i + 0.5) * pitch - size / 2,
      (sizes.点数[1] - size) / 2,
      size,
    ),
  ).join("");
  return template("point", "点数", {
    icons: symbols,
    color: asset(points, group),
  });
}
function token(group: string, name: string) {
  if (group === "元素牌") {
    const [file, color] = asset(elements, name);
    return template("element", "标记", {
      name,
      color,
      icon: icon(
        `elements/${file}`,
        icons.element.x,
        icons.element.y,
        icons.element.size,
      ),
    });
  }
  if (group === "积分牌")
    return template("score", "标记", {
      name: xml(name),
      type: group,
      color: colors.score,
    });
  if (group === "状态牌")
    return template("status", "标记", {
      name: xml(name),
      type: group,
      color: colors.status,
    });
  throw new Error(`未知标记牌类别：${group}`);
}

function panel(
  entry: Entry,
  kind: "角色" | "手牌",
  color: string,
  tint: string,
  gold: string,
  advance: Advance,
) {
  const box = panels[kind];
  const width = box.x + box.width - box.textX - box.right;
  const { sizes, leading, compactLeading, inset, gap, minBlock } = typography;
  for (const size of sizes) {
    const compact = size === sizes.at(-1);
    const step = size * (compact ? compactLeading : leading);
    const blocks = entry.effects.map((effect) => {
      const text = kind === "角色" ? effect.text : effectText(effect);
      const lines = wrap(text, width / size, advance);
      return {
        skill: kind === "角色" ? effect.skill : undefined,
        lines,
        height: Math.max(minBlock, lines.length * step + gap),
      };
    });
    const height = blocks.reduce((n, b) => n + b.height, 0) + 2 * inset;
    if (height > (compact ? box.compactHeight : box.maxHeight)) continue;
    let y = inset,
      content = "";
    for (const block of blocks) {
      if (block.skill)
        content += template("skill", kind, {
          y: y + inset,
          color,
          gold,
          name: xml(block.skill),
        });
      block.lines.forEach((line, i) => {
        const baseline = y + inset + step * (i + 1);
        const align =
          i < block.lines.length - 1 && line.length > 1
            ? ` textLength="${width}" lengthAdjust="spacing"`
            : "";
        content += `<text x="${box.textX}" y="${baseline}" font-size="${size}" text-anchor="start" fill="${typography.color}"${align}>${xml(line)}</text>`;
      });
      y += block.height;
    }
    return template("panel", kind, {
      x: box.x,
      width: box.width,
      height,
      top: box.bottom - height,
      tint,
      gold,
      opacity: typography.opacity,
      content,
    });
  }
  throw new Error(`全文超出版面 ${entry.name}`);
}
function artwork(art: string) {
  return art
    ? `<image width="100%" height="100%" href="${art}" preserveAspectRatio="xMidYMid slice"/>`
    : `<rect width="100%" height="100%" fill="${colors.paper}"/>`;
}
function roleFace(advance: Advance, entry: Entry, art = "") {
  if (typeof entry.stats === "string")
    throw new Error(`缺少角色属性 ${entry.name}`);
  const { hp, ap, visions } = entry.stats;
  if (!visions[0]) throw new Error(`缺少角色属性 ${entry.name}`);
  const [file, base] = asset(elements, visions[0]);
  const special = colors.roles[entry.group];
  const color = special ?? base;
  const gold = special ? colors.specialGold : colors.gold;
  const tint = `color-mix(in srgb, ${color} ${colors.tint}%, white)`;
  return template("character", "角色", {
    color,
    gold,
    art: artwork(art),
    faction: xml(entry.type),
    region: xml(entry.group),
    vision: xml(visions.join("/")),
    hp,
    ap,
    element: icon(
      `elements/${file}`,
      icons.vision.x,
      icons.vision.y,
      icons.vision.size,
    ),
    name: xml(entry.name),
    skills: panel(entry, "角色", color, tint, gold, advance),
  });
}
export function handFace(
  advance: Advance,
  entry: Entry,
  { suit, rank }: Variant,
  art = "",
  frameType = entry.type,
) {
  if (typeof entry.stats !== "string")
    throw new Error(`缺少手牌属性 ${entry.name}`);
  const color = asset(colors.hands, frameType);
  return template("hand", "手牌", {
    color,
    art: artwork(art),
    suitColor: /方片|红桃/.test(suit) ? colors.red : colors.black,
    rank: xml(rank),
    suit: asset(suits, suit),
    nameSize: Math.min(
      typography.nameSize,
      typography.nameWidth / entry.name.length,
    ),
    name: xml(entry.name),
    type: xml(entry.type),
    group: xml(entry.group),
    stat: xml(entry.stats),
    effects: panel(
      entry,
      "手牌",
      color,
      colors.handTint,
      colors.handGold,
      advance,
    ),
  });
}

export function back(kind: "角色" | "手牌" | "身份") {
  const [width, height] = sizes[kind];
  return template("back", kind, {
    cx: width / 2,
    cy: height * backStyle.center,
    radius: width * backStyle.radius,
    size: backStyle.size,
    name: "原 神 杀",
    type: kind === "手牌" ? kind : `${kind}牌`,
  });
}

function identity(name: string) {
  const [width, height] = sizes.身份;
  return template("identity", "身份", {
    cx: width / 2,
    cy: height * identityStyle.center,
    radius: width * identityStyle.radius,
    size: identityStyle.size,
    name: xml(name),
    type: "身份牌",
  });
}

export function marker(
  kind: "点数" | "身份" | "标记",
  group: string,
  name: string,
) {
  switch (kind) {
    case "点数":
      return strip(group, Number(name));
    case "标记":
      return token(group, name);
    case "身份":
      return identity(name);
    default:
      return kind satisfies never;
  }
}

export function face(
  advance: Advance,
  entry: Entry,
  variant?: Variant,
  art = "",
) {
  return variant
    ? handFace(advance, entry, variant, art)
    : roleFace(advance, entry, art);
}
