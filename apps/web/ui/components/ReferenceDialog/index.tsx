import { css } from "@emotion/react";
import GithubSlugger from "github-slugger";
import MarkdownIt from "markdown-it";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import archives from "../../../../../docs/user/archives.md?raw";
import rules from "../../../../../docs/user/rules.md?raw";
import { copy, referenceLabels } from "../../i18n";
import { dialogLayout, scrollBody } from "../../styles/mixins";
import { radius, spacing, typography } from "../../styles/tokens";
import { CloseButton } from "../Button";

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

const markdown = new MarkdownIt({ html: false });

function renderReference(reference: Reference) {
  const prefix = `reference-${reference}-`;
  const source = sources[reference].replace(
    /^---\r?\n[\s\S]*?\r?\n---\r?\n/,
    "",
  );
  const tokens = markdown.parse(source, {});
  const body = tokens.slice(
    tokens.findIndex(({ type }) => type === "heading_open"),
  );
  const slugger = new GithubSlugger();
  const headings = body.flatMap((token, index) => {
    if (token.type !== "heading_open") return [];
    const title = body[index + 1]?.content;
    if (!title) return [];
    const id = prefix + slugger.slug(title);
    token.attrSet("id", id);
    if (index === 0) token.attrSet("data-document-title", "");
    token.attrSet("tabindex", "-1");
    return [{ id, title, level: Number(token.tag.slice(1)) }];
  });
  for (const token of body) {
    for (const child of token.children ?? []) {
      if (child.type === "image") {
        const path = decodeURI(String(child.attrGet("src") ?? "")).replace(
          /^\.\.\/\.\.\//,
          "/",
        );
        if (illustrations[path]) child.attrSet("src", illustrations[path]);
      }
      const href = child.attrGet("href");
      if (
        child.type === "link_open" &&
        typeof href === "string" &&
        href.startsWith("#")
      ) {
        child.attrSet("href", `#${prefix}${href.slice(1)}`);
      }
    }
  }
  return {
    headings,
    markup: { __html: markdown.renderer.render(body, markdown.options, {}) },
  };
}

const dialogStyle = css({
  ...dialogLayout({ width: 960, height: 720, scroll: "body" }),
  containerType: "inline-size",
  padding: 0,
  color: "var(--text)",
  background: "var(--panel)",
  border: "1px solid var(--border)",
  borderRadius: radius["3xl"],
  "&[open]": {
    display: "grid",
    gridTemplateRows: "auto minmax(0, 1fr)",
  },
  "&::backdrop": { background: "var(--scrim)" },
});
const header = css({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  padding: spacing.md,
  borderBottom: "1px solid var(--border)",
});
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
  borderRight: "1px solid var(--border)",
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

export default function ReferenceDialog({
  reference,
  section,
  onClose,
}: {
  reference: Reference;
  section?: string;
  onClose: () => void;
}) {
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
      <dialog
        ref={dialog}
        css={dialogStyle}
        aria-labelledby={titleId}
        onClose={onClose}
      >
        <header css={header}>
          <h2 id={titleId}>{copy(t, referenceLabels[reference])}</h2>
          <CloseButton
            label={copy(t, "common.close")}
            onClick={() => dialog.current?.close()}
          />
        </header>
        <div css={layout}>
          <nav
            data-region="contents"
            css={[scrollArea, contents]}
            aria-label={copy(t, "menu.contents")}
          >
            <strong>{copy(t, "menu.contents")}</strong>
            <input
              type="search"
              data-region="search"
              css={{ width: "100%", marginBlock: 8, padding: 6 }}
              aria-label={copy(t, "menu.searchContents")}
              placeholder={copy(t, "menu.searchContents")}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <ol>
              {headings
                .filter(({ title }) =>
                  title.toLowerCase().includes(query.trim().toLowerCase()),
                )
                .map(({ id, title, level }) => (
                  <li key={id} style={{ paddingInlineStart: (level - 1) * 10 }}>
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
      </dialog>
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
