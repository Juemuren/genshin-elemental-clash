import { chromium } from "@playwright/test";
import MarkdownIt from "markdown-it";
import { backs, type Card, identities } from "./deck";
import printStyles from "./print.css?raw";
import { sizes } from "./svg";

export function reverseColumns<T>(slots: T[], columns: number) {
  return slots.map((_, i) => slots[i + columns - 1 - 2 * (i % columns)]);
}

export function sheets(cards: Card[]) {
  const pages: string[] = [];
  for (const [kind, [w, h]] of Object.entries(sizes)) {
    const cols = Math.round(210 / w),
      rows = Math.round(297 / h),
      count = cols * rows;
    const copies = cards
      .filter((c) => c.kind === kind)
      .flatMap((c) => Array<Card>(c.copies).fill(c));
    function sheet(slots: string[], front: boolean) {
      const cells = slots
        .map((s) => `<div class="${front ? "cut" : ""}">${s}</div>`)
        .join("");
      pages.push(
        `<section><div style="display:grid;grid-template-columns:repeat(${cols},${w}mm);grid-auto-rows:${h}mm">${cells}</div></section>`,
      );
    }
    for (let i = 0; i < copies.length; i += count) {
      const slots = Array.from({ length: count }, (_, j) => copies[i + j]);
      sheet(
        slots.map((c) => c?.svg ?? ""),
        true,
      );
      sheet(
        reverseColumns(
          slots.map((c) =>
            c && c.kind !== "点数" && c.kind !== "标记" ? backs[c.kind] : "",
          ),
          cols,
        ),
        false,
      );
    }
  }
  return pages;
}

export async function print(cards: Card[], rules: string, path: string) {
  const pages = sheets(cards);
  const totals = Object.keys(sizes).map(
    (kind) =>
      (kind === "手牌" ? "手牌 " : `${kind}牌 `) +
      cards.filter((c) => c.kind === kind).reduce((n, c) => n + c.copies, 0) +
      " 张",
  );
  const table = Object.entries(identities)
    .map(
      ([n, row]) =>
        `<p>${n} 人　${Object.entries(row)
          .map(([role, count]) => `${role} × ${count}`)
          .join("　")}</p>`,
    )
    .join("");
  const md = new MarkdownIt();
  const body = rules
    .slice(rules.indexOf("# 通用规则\n"))
    .replace(/^##### .*模板\d*\n\n(?:!\[.*\n)+/gm, "");
  await render(
    ` <section><header><h1>原神杀　/　实体套装</h1>
 <p>A4 无边距纵向 · 实际大小 100% · 双面长边翻转 · 保留空白页</p>
 <p>先试印第 1–2 页，量取下方校准线。第 3–${pages.length + 2} 页沿正面分界线裁切，空格丢弃。末尾规则页整页保留。</p>
 <h2>组件清点</h2><p>${totals.join("　")}</p>
 <p>手牌全部混洗。每种角色两张，通常只取一张，另一张供同名对局备用。点数牌和标记牌按八人分配，每人每种各一张。</p>
 <p>HP 和 AP 按上限取牌，用角色牌遮住已消耗的图标。SP 按当前值换牌，零点不放牌。超过 5 点时组合使用，例如 8 点取 5 和 3。特殊上限和叠加积分在背页记录。</p>
 <h2>身份模式</h2>${table}
 <p>身份模式人数较多时，建议依次选角，每人选完后将其余候选放回并洗匀。国战目前仅蒙德、璃月、稻妻可组成双将，无法按四势力完整开局。</p>
 <aside>50 mm</aside></header></section>
 <section><header><h1>积分与点数记录</h1>${Array.from({ length: 8 }, (_, i) => `<div style="height:26mm;border-bottom:1px solid">${i + 1} 号</div>`).join("")}</header></section>
 ${pages.join("")}<article>${md.render(body)}</article>`,
    path,
  );
}
export async function render(html: string, path: string, image?: string) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 794, height: 1123 },
      deviceScaleFactor: 2,
    });
    await page.emulateMedia({ media: "print" });
    await page.setContent(
      `<!doctype html><meta charset="utf-8"><style>${printStyles}</style>
${html}`,
      { waitUntil: "load" },
    );
    const errors = await page.evaluate(async () => {
      await document.fonts.ready;
      return Array.from(document.querySelectorAll("svg text"))
        .filter((t) => {
          if (!t.textContent) return false;
          const b = t.getBoundingClientRect(),
            box = t.closest("svg")?.getBoundingClientRect();
          return (
            box &&
            (b.left < box.left + 6 ||
              b.right > box.right - 6 ||
              b.top < box.top + 6 ||
              b.bottom > box.bottom - 6)
          );
        })
        .map((t) => t.textContent);
    });
    if (errors.length)
      throw new Error(`牌面文字越界 ${[...new Set(errors)].join("、")}`);
    if (image) await page.screenshot({ path: image });
    await page.pdf({ path, preferCSSPageSize: true, printBackground: true });
  } finally {
    await browser.close();
  }
}
