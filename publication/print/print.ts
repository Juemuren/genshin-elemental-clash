import { chromium } from "@playwright/test";
import MarkdownIt from "markdown-it";
import { sizes } from "../card/svg";
import { backs, type Card } from "../deck";
import coverTemplate from "./cover.html?raw";
import printStyles from "./print.css?raw";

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

const inventoryUnits: Record<string, string> = {
  角色牌: "个角色",
  "HP 牌": "种面值",
  "AP 牌": "种面值",
  "SP 牌": "种面值",
  元素牌: "种元素",
  积分牌: "种积分",
  状态牌: "种状态",
};
export function inventory(cards: Card[]) {
  const groups = new Map<string, Map<string, number>>();
  for (const { component, item, copies } of cards) {
    const items = groups.get(component) ?? new Map<string, number>();
    items.set(item, (items.get(item) ?? 0) + copies);
    groups.set(component, items);
  }
  return [...groups].map(([label, items]) => {
    const counts = [...items.values()];
    const count = counts.reduce((sum, n) => sum + n, 0);
    const unit = inventoryUnits[label];
    const detail =
      unit && counts.every((n) => n === counts[0])
        ? `${items.size} ${unit}，每${unit} ${counts[0]} 张`
        : [...items].map(([name, n]) => `${name} ${n} 张`).join("　");
    return { label, count, detail };
  });
}

export async function print(cards: Card[], rules: string, path: string) {
  const pages = sheets(cards);
  const totals = inventory(cards);
  const rows = totals
    .map(
      ({ label, count, detail }) =>
        `<tr><th scope="row">${label}</th><td>${count} 张</td><td>${detail}</td></tr>`,
    )
    .join("");
  const cover = coverTemplate
    .replaceAll("{{lastCardPage}}", String(pages.length + 2))
    .replaceAll(
      "{{totalCopies}}",
      String(totals.reduce((sum, row) => sum + row.count, 0)),
    )
    .replaceAll("{{totals}}", rows);
  const md = new MarkdownIt();
  const body = rules
    .slice(rules.indexOf("# 通用规则\n"))
    .replace(/^##### .*模板\d*\n\n(?:!\[.*\n)+/gm, "");
  // 首页背面留白，卡牌正面从第 3 页开始。
  await render(
    `${cover}
 <section></section>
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
