import { chromium } from "@playwright/test";
import { fontFace, fontLoadSpec, serveFont } from "../font";
import { typography } from "./templates";

// 单位为 em，排版器再按 SVG 字号换算成毫米。
export type Advance = (glyph: string) => number;

export async function measure(paragraphs: string[]): Promise<Advance> {
  const glyphs = [...new Set(paragraphs.join(""))];
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await serveFont(page);
    await page.setContent(`<style>${fontFace}</style>`);
    const widths = await page.evaluate(
      async ({ glyphs, font, fontLoadSpec }) => {
        const ctx = document.createElement("canvas").getContext("2d");
        if (!ctx) throw new Error("无法测量正文");
        const faces = await document.fonts.load(fontLoadSpec, glyphs.join(""));
        await document.fonts.ready;
        if (!faces.every((face) => face.status === "loaded"))
          throw new Error("出版字体未加载");
        ctx.font = `1000px ${font}`;
        ctx.fontKerning = "none";
        return glyphs.map((glyph) => ctx.measureText(glyph).width / 1000);
      },
      { glyphs, font: typography.font, fontLoadSpec },
    );
    const advances = new Map(glyphs.map((glyph, i) => [glyph, widths[i]]));
    return (glyph) => {
      const width = advances.get(glyph);
      if (width === undefined) throw new Error(`未测量字符 ${glyph}`);
      return width;
    };
  } finally {
    await browser.close();
  }
}

// 允许中文术语跨行。避开行首标点、行末开括号和拉丁单词内部的断点。
export function wrap(text: string, limit: number, advance: Advance) {
  const chars = Array.from(text);
  const lines: string[] = [];
  for (let start = 0; start < chars.length; ) {
    let end = start,
      width = 0,
      lastBreak = start;
    while (end < chars.length) {
      const ch = chars[end];
      if (ch === undefined) break;
      const next = chars[end + 1] ?? "";
      width += advance(ch);
      if (width > limit) break;
      end++;
      if (
        !/[【（《“]/.test(ch) &&
        !/[，。！？、；：）】》”]/.test(next) &&
        !(/[a-z0-9/]/i.test(ch) && /[a-z0-9/]/i.test(next))
      )
        lastBreak = end;
    }
    if (end === start) throw new Error("正文区域容不下单个字符");
    const cut = end === chars.length || lastBreak === start ? end : lastBreak;
    lines.push(chars.slice(start, cut).join(""));
    start = cut;
  }
  return lines;
}
