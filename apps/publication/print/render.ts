import { chromium } from "@playwright/test";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRef } from "pdf-lib";
import { fontFace, fontLoadSpec, fontStack, serveFont } from "../font";
import printStyles from "./print.css?raw";

// Chromium 将页内链接的目标写入 Dests，数组首项引用目标页。
async function destinationPages(pdf: Uint8Array) {
  const doc = await PDFDocument.load(pdf);
  const numbers = new Map(doc.getPages().map((page, i) => [page.ref, i + 1]));
  const destinations = doc.catalog.lookup(PDFName.of("Dests"), PDFDict);
  const result: Record<string, number> = {};
  for (const key of destinations.keys()) {
    const ref = destinations.lookup(key, PDFArray).get(0);
    if (!(ref instanceof PDFRef)) throw new Error(`无效的页引用 ${key}`);
    const number = numbers.get(ref);
    if (!number) throw new Error(`无法定位目录页码 ${key}`);
    result[decodeURIComponent(key.decodeText())] = number;
  }
  return result;
}

export async function render(html: string, path: string, image?: string) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 794, height: 1123 },
      deviceScaleFactor: 2,
    });
    await page.emulateMedia({ media: "print" });
    await serveFont(page);
    await page.setContent(
      `<!doctype html><meta charset="utf-8"><style>${fontFace}:root{--print-font:${fontStack}}${printStyles}</style>
${html}`,
      { waitUntil: "load" },
    );
    const loaded = await page.evaluate(async (spec) => {
      const faces = await document.fonts.load(spec, "原神杀");
      await document.fonts.ready;
      return (
        faces.length > 0 && faces.every((face) => face.status === "loaded")
      );
    }, fontLoadSpec);
    if (!loaded) throw new Error("出版字体未加载");
    const errors = await page.evaluate(async () => {
      await document.fonts.ready;
      return Array.from(document.querySelectorAll("svg text"))
        .filter((t) => {
          if (!t.textContent) return false;
          const b = t.getBoundingClientRect(),
            svg = t.closest("svg"),
            box = svg?.getBoundingClientRect();
          if (!svg || !box) return false;
          // 以模板坐标检查留白，随印刷比例缩放。
          const margin = (1.6 * box.width) / svg.viewBox.baseVal.width;
          return (
            b.left < box.left + margin ||
            b.right > box.right - margin ||
            b.top < box.top + margin ||
            b.bottom > box.bottom - margin
          );
        })
        .map((t) => t.textContent);
    });
    if (errors.length)
      throw new Error(`牌面文字越界 ${[...new Set(errors)].join("、")}`);
    if (image) await page.screenshot({ path: image });
    const options = {
      outline: true,
      tagged: true,
      preferCSSPageSize: true,
      printBackground: true,
    };
    const links = page.locator("nav a");
    if (!(await links.count())) {
      await page.pdf({ ...options, path });
      return;
    }
    const numbers = await destinationPages(await page.pdf(options));
    await links.evaluateAll((anchors, numbers) => {
      for (const anchor of anchors) {
        const id = anchor.getAttribute("href")?.slice(1);
        const slot = anchor.querySelector(".page-number");
        if (!id || !slot || !numbers[id]) throw new Error(`目录缺少页码 ${id}`);
        slot.textContent = String(numbers[id]);
      }
    }, numbers);
    const final = await destinationPages(await page.pdf({ ...options, path }));
    for (const [id, number] of Object.entries(numbers)) {
      if (final[id] !== number) throw new Error(`回填目录后分页发生变化 ${id}`);
    }
  } finally {
    await browser.close();
  }
}
