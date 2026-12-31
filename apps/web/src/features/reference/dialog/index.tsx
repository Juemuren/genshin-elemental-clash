import { css } from "@emotion/react";
import { readBook, reference as resolveReference } from "@gec/markdown";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import archives from "../../../../../../docs/user/archives.md?raw";
import rules from "../../../../../../docs/user/rules.md?raw";
import { referenceLabels } from "../../../game/messages";
import type { ExactProps } from "../../../shared/exactProps";
import { text } from "../../../shared/i18n/translator";
import { scrollBody } from "../../../shared/styles/mixins";
import { radius, spacing, typography } from "../../../shared/styles/tokens";
import { CloseButton } from "../../../shared/ui/Button";
import { Panel, PanelBody, PanelHeader } from "../../../shared/ui/Panel";

const sources = { rules, archives };
// 示例图大小跨越 Vite 的 assetsInlineLimit，用 no-inline 让全部图都外置成文件。
const illustrations = import.meta.glob<string>(
  "/assets/cards/examples/**/*.svg",
  {
    eager: true,
    query: "?url&no-inline",
    import: "default",
  },
);
export type Reference = keyof typeof sources;

function renderReference(reference: Reference) {
  const prefix = `reference-${reference}-`;
  const {
    markdown,
    tokens: body,
    sections,
  } = readBook(sources[reference], `${reference}.md`);
  const headings = sections.map(({ title, level, anchor }) => ({
    title,
    level,
    id: prefix + anchor,
  }));
  for (const token of body) {
    const anchor = token.attrGet("id");
    if (anchor) {
      token.attrSet("id", prefix + anchor);
      if (token === body[0]) token.attrSet("data-document-title", "");
      token.attrSet("tabindex", "-1");
    }
    for (const child of token.children ?? []) {
      if (child.type === "image") {
        const path = decodeURI(String(child.attrGet("src") ?? "")).replace(
          /^\.\.\/\.\.\//,
          "/",
        );
        if (illustrations[path]) child.attrSet("src", illustrations[path]);
      }
      const href = child.attrGet("href");
      if (child.type !== "link_open" || !href) continue;
      const target = resolveReference(href);
      if (!target) continue;
      child.attrSet(
        "href",
        target.file
          ? `archives.md#${encodeURIComponent(target.anchor)}`
          : `#${prefix}${encodeURIComponent(target.anchor)}`,
      );
    }
  }
  return {
    headings,
    markup: { __html: markdown.renderer.render(body, markdown.options, {}) },
  };
}

const layout = css({
  display: "grid",
  gridTemplateColumns: "minmax(0, min(35%, 250px)) minmax(0, 1fr)",
});
const scrollArea = css(scrollBody, {
  paddingBlock: spacing.md,
  paddingInline: `clamp(${spacing.md}px, 2cqi, 24px)`,
  overflowWrap: "anywhere",
  a: { color: "var(--accent)" },
});
const contents = css({
  borderRadius: radius.lg,
  background: "var(--inset)",
  fontSize: typography.size.compact,
  ol: { listStyle: "none", padding: 0, margin: "8px 0" },
  a: { display: "block", padding: "4px 0", textDecoration: "none" },
  "a:hover": { textDecoration: "underline" },
  "@media (pointer: coarse)": {
    // 目录项需要可点中，选项长度不变，只放大条目高度。
    a: {
      display: "flex",
      alignItems: "center",
      minHeight: 44,
      padding: "6px 0",
    },
  },
});
const article = css({
  userSelect: "text",
  lineHeight: typography.lineHeight.relaxed,
  "h1, h2, h3, h4, h5, h6": {
    color: "var(--accent)",
    margin: "1.2em 0 0.5em",
    scrollMarginTop: spacing.md,
  },
  h1: { fontSize: "1.55rem", lineHeight: typography.lineHeight.reading },
  p: { marginBottom: "0.75em" },
  table: { marginInline: "auto", borderCollapse: "collapse" },
  "th, td": {
    border: "1px solid var(--border)",
    padding: "0.25em 0.75em",
    textAlign: "center",
    verticalAlign: "middle",
  },
  img: { maxWidth: "100%", height: "auto" },
  "[data-document-title]": { marginTop: 0 },
});

export default function ReferenceDialog<P>({
  reference,
  section,
  onClose,
}: ExactProps<
  {
    reference: Reference;
    section?: string;
    onClose: () => void;
  },
  P
>) {
  const { t } = useTranslation();
  const titleId = useId();
  const [query, setQuery] = useState("");
  const [archiveSection, setArchiveSection] = useState<string>();
  const dialog = useRef<HTMLDialogElement>(null);
  const [{ headings, markup }] = useState(() => renderReference(reference));

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    function followSection(event: MouseEvent) {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>(
        'a[href^="#"], a[href^="archives.md#"]',
      );
      if (!link) return;
      const id = decodeURIComponent(link.hash.slice(1));
      if (link.getAttribute("href")?.startsWith("archives.md#")) {
        event.preventDefault();
        setArchiveSection(id);
        return;
      }
      const heading = document.getElementById(id);
      if (!heading || !element?.contains(heading)) return;
      event.preventDefault();
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: "start" });
    }
    element.showModal();
    if (section) {
      const target = document.getElementById(
        `reference-${reference}-${section}`,
      );
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start" });
    }
    element.addEventListener("click", followSection);
    return () => element.removeEventListener("click", followSection);
  }, [reference, section]);

  return (
    <>
      <Panel
        layout={{ width: 960, height: 720, scroll: "body" }}
        density="compact"
        ref={dialog}
        container="inline"
        aria-labelledby={titleId}
        onClose={onClose}
      >
        <PanelHeader>
          <h2 id={titleId}>{text(t, referenceLabels[reference].title)}</h2>
          <CloseButton
            label={text(t, "shared.close.action")}
            onClick={() => dialog.current?.close()}
          />
        </PanelHeader>
        <PanelBody>
          <div css={layout}>
            <nav
              data-region="contents"
              css={[scrollArea, contents]}
              aria-label={text(t, "reference.contents.title")}
            >
              <strong>{text(t, "reference.contents.title")}</strong>
              <input
                type="search"
                data-region="search"
                css={{ width: "100%", marginBlock: 8, padding: 6 }}
                aria-label={text(t, "reference.contents.search.label")}
                placeholder={text(t, "reference.contents.search.label")}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <ol>
                {headings
                  .filter(({ title }) =>
                    title.toLowerCase().includes(query.trim().toLowerCase()),
                  )
                  .map(({ id, title, level }) => (
                    <li
                      key={id}
                      style={{ paddingInlineStart: (level - 1) * 10 }}
                    >
                      <a data-nav-id={id} href={`#${id}`}>
                        {title}
                      </a>
                    </li>
                  ))}
              </ol>
            </nav>
            <article
              data-region="article"
              data-scroll=""
              css={[scrollArea, article]}
              // biome-ignore lint/security/noDangerouslySetInnerHtml: Bundled Markdown is rendered with raw HTML disabled.
              dangerouslySetInnerHTML={markup}
            />
          </div>
        </PanelBody>
      </Panel>
      {archiveSection && (
        <ReferenceDialog
          reference="archives"
          section={archiveSection}
          onClose={() => setArchiveSection(undefined)}
        />
      )}
    </>
  );
}
