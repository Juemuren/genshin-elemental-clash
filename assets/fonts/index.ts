/** 仓库内字体的唯一来源，Web 界面与出版系统共用。 */
export const font = {
  family: "Noto Sans SC",
  file: "NotoSansSC-Variable.woff2",
  style: "normal",
  weight: "100 900",
  display: "swap",
  stack: "Noto Sans SC, Microsoft YaHei, Noto Sans CJK SC, sans-serif",
} as const;

export function fontFaceStyle(src: string) {
  return {
    fontFamily: `"${font.family}"`,
    fontStyle: font.style,
    fontWeight: font.weight,
    fontDisplay: font.display,
    src: `url("${src}") format("woff2")`,
  };
}

export function fontFaceCss(src: string) {
  const { fontFamily, fontStyle, fontWeight, fontDisplay, src: source } =
    fontFaceStyle(src);
  return `@font-face {
  font-family: ${fontFamily};
  font-style: ${fontStyle};
  font-weight: ${fontWeight};
  font-display: ${fontDisplay};
  src: ${source};
}`;
}
