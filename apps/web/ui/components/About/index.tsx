import { css } from "@emotion/react";
import { Download, ExternalLink, Info } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { version } from "../../../../../package.json";
import { copy } from "../../i18n";
import { radius, spacing, typography } from "../../styles/tokens";
import { Button, ButtonIcon, CloseButton } from "../Button";
import { useInstall } from "./hooks";

const repository = "https://github.com/Juemuren/genshin-elemental-clash";
const links = [
  ["about.repository", repository],
  ["about.feedback", `${repository}/issues`],
  ["about.license", `${repository}/blob/main/LICENSE.md`],
] as const;

const panel = css({
  width: "min(400px, calc(var(--dialog-width, 100vw) - 24px))",
  maxHeight: "calc(var(--dialog-height, 100dvh) - 24px)",
  background: "var(--panel)",
  color: "var(--text)",
  border: "1px solid var(--border)",
  borderRadius: radius["2xl"],
  padding: 20,
  "&::backdrop": { background: "var(--scrim)" },
  "&[open]": { display: "grid", gap: spacing.md, textAlign: "center" },
  "header, a": {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },
  img: { margin: "auto", borderRadius: radius.lg },
  b: { fontSize: typography.size.heading, color: "var(--accent)" },
  p: {
    whiteSpace: "pre-line",
    textAlign: "left",
    lineHeight: 1.6,
    fontSize: typography.size.compact,
  },
  a: {
    borderTop: "1px solid var(--border)",
    paddingTop: spacing.md,
    color: "inherit",
    textDecoration: "none",
    "&:hover": { color: "var(--accent)" },
  },
});

const messages = {
  pending: "about.pending",
  accepted: "about.accepted",
  installed: "about.installed",
  failed: "about.failed",
} as const;

export function About() {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const { status, install } = useInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const manual = status === "manual" || status === "failed";
  const title = copy(t, "about.title");
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <ButtonIcon icon={Info} />
        {title}
      </button>
      <dialog
        ref={dialog}
        css={panel}
        aria-label={title}
        onClose={() => setGuideOpen(false)}
      >
        <header>
          <strong>{title}</strong>
          <CloseButton
            label={copy(t, "common.close")}
            onClick={() => dialog.current?.close()}
          />
        </header>
        <img src="./icon-192.png" width={64} height={64} alt="" />
        <div>
          <b>{copy(t, "menu.brand")}</b> <small>v{version}</small>
        </div>
        {status === "ready" || manual ? (
          <Button
            type="button"
            variant="primary"
            aria-expanded={manual ? guideOpen : undefined}
            onClick={() => {
              if (manual) setGuideOpen(!guideOpen);
              else {
                setGuideOpen(false);
                void install();
              }
            }}
          >
            <ButtonIcon icon={Download} />
            {copy(t, "about.install")}
          </Button>
        ) : (
          <div role="status">{copy(t, messages[status])}</div>
        )}
        {status === "failed" && (
          <div role="status">{copy(t, messages.failed)}</div>
        )}
        {manual && guideOpen && (
          <div>
            <strong>{copy(t, "about.guide")}</strong>
            <p>{copy(t, "about.manual")}</p>
          </div>
        )}
        {links.map(([key, url]) => (
          <a key={key} href={url} target="_blank" rel="noopener noreferrer">
            {copy(t, key)}
            <ButtonIcon icon={ExternalLink} />
          </a>
        ))}
      </dialog>
    </>
  );
}
