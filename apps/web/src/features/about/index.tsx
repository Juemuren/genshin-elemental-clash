import { css } from "@emotion/react";
import { Check, Download, ExternalLink, Info, RefreshCw } from "lucide-react";
import { type ReactNode, type RefObject, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { copy } from "../../game/messages";
import type { ExactProps } from "../../shared/exactProps";
import { radius, spacing, typography } from "../../shared/styles/tokens";
import { Button, ButtonIcon, CloseButton } from "../../shared/ui/Button";
import { Panel, PanelHeader, PanelScrollBody } from "../../shared/ui/Panel";
import { useInstall, useUpdate } from "./hooks";
import { buildLabel } from "./update";

const repository = "https://github.com/Juemuren/genshin-elemental-clash";
const downloads = [
  ["about.archives", "archives.pdf"],
  ["about.rules", "rules.pdf"],
  ["about.deck", "deck.pdf"],
] as const;
const links = [
  ["about.repository", repository],
  ["about.feedback", `${repository}/issues`],
  ["about.license", `${repository}/blob/main/LICENSE.md`],
] as const;

const panel = css({
  textAlign: "center",
  img: { margin: "auto", borderRadius: radius.lg },
  "a + a": {
    marginTop: -spacing.md,
    borderTop: "1px solid var(--border)",
  },
  "@media (pointer: coarse)": {
    button: { minHeight: 44, minWidth: 44 },
  },
  "a small": { display: "flex", alignItems: "center", gap: spacing.sm },
  b: { fontSize: typography.size.heading, color: "var(--accent)" },
  p: {
    whiteSpace: "pre-line",
    textAlign: "left",
    lineHeight: 1.6,
    fontSize: typography.size.compact,
  },
  a: {
    minHeight: 44,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    color: "inherit",
    textDecoration: "none",
    "&:hover": { color: "var(--accent)" },
  },
});

const body = css({
  display: "grid",
  gap: spacing.md,
  alignContent: "start",
  padding: 4,
});
function AboutPanel({
  dialog,
  title,
  children,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  title: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Panel
      layout={{ width: 400, height: "content", scroll: "body" }}
      ref={dialog}
      aria-label={title}
    >
      <PanelHeader>
        <strong>{title}</strong>
        <CloseButton
          label={copy(t, "common.close")}
          onClick={() => dialog.current?.close()}
        />
      </PanelHeader>
      <PanelScrollBody data-scroll="" data-region="about">
        <div css={[panel, body]}>{children}</div>
      </PanelScrollBody>
    </Panel>
  );
}

const messages = {
  pending: "about.pending",
  accepted: "about.accepted",
} as const;

const noticeTitle = "about.check";

export function About<P>(_props: ExactProps<unknown, P>) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const guide = useRef<HTMLDialogElement>(null);
  const resources = useRef<HTMLDialogElement>(null);
  const notice = useRef<HTMLDialogElement>(null);
  const { status, install } = useInstall();
  const update = useUpdate();
  const title = copy(t, "about.title");
  useEffect(() => {
    const { status: result } = update.state;
    const node = notice.current;
    if (!node || node.open) return;
    if (result === "latest" || result === "failed" || result === "available") {
      node.showModal();
    }
  }, [update.state]);
  const installButton = () => {
    switch (status) {
      case "installed":
        return (
          <Button type="button" disabled>
            <ButtonIcon icon={Check} />
            {copy(t, "about.installed")}
          </Button>
        );
      case "ready":
        return (
          <Button
            type="button"
            variant="primary"
            onClick={() => void install()}
          >
            <ButtonIcon icon={Download} />
            {copy(t, "about.install")}
          </Button>
        );
      case "manual":
      case "failed":
        return (
          <Button
            type="button"
            variant="primary"
            onClick={() => guide.current?.showModal()}
          >
            <ButtonIcon icon={Download} />
            {copy(t, "about.install")}
          </Button>
        );
      case "accepted":
      case "pending":
        return <div role="status">{copy(t, messages[status])}</div>;
      default:
        return status satisfies never;
    }
  };
  const updateResult = () => {
    switch (update.state.status) {
      case "latest":
        return <p>{copy(t, "about.latest")}</p>;
      case "failed":
        return <p>{copy(t, "about.failedCheck")}</p>;
      case "available":
        return (
          <>
            <p>
              {copy(t, "about.available", {
                build: buildLabel(update.state.build),
              })}
            </p>
            <Button type="button" variant="primary" onClick={update.refresh}>
              <ButtonIcon icon={RefreshCw} />
              {copy(t, "about.refresh")}
            </Button>
          </>
        );
      case "checking":
      case "idle":
        return null;
      default:
        return update.state satisfies never;
    }
  };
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
      <AboutPanel dialog={dialog} title={title}>
        <img src="./icon-192.png" width={64} height={64} alt="" />
        <div>
          <b>{copy(t, "menu.brand")}</b> <small>{update.current}</small>
        </div>
        {installButton()}
        {status === "failed" && (
          <div role="status">{copy(t, "about.failed")}</div>
        )}
        <Button
          type="button"
          disabled={update.state.status === "checking"}
          onClick={() => void update.check()}
        >
          <ButtonIcon icon={RefreshCw} />
          {copy(
            t,
            update.state.status === "checking"
              ? "about.checking"
              : "about.check",
          )}
        </Button>
        <Button
          type="button"
          aria-haspopup="dialog"
          onClick={() => resources.current?.showModal()}
        >
          <ButtonIcon icon={Download} />
          {copy(t, "about.downloads")}
        </Button>
        {links.map(([key, url]) => (
          <a key={key} href={url} target="_blank" rel="noopener noreferrer">
            {copy(t, key)}
            <ButtonIcon icon={ExternalLink} />
          </a>
        ))}
      </AboutPanel>
      <AboutPanel dialog={resources} title={copy(t, "about.downloads")}>
        {downloads.map(([key, file]) => {
          const label = copy(t, key);
          const name = `${copy(t, "menu.brand")}-${label}.pdf`;
          const href = import.meta.env.DEV
            ? `./artifacts/print/${name}`
            : `./downloads/${file}`;
          return (
            <a key={key} href={href} download={name}>
              {label}
              <small>
                PDF <ButtonIcon icon={Download} />
              </small>
            </a>
          );
        })}
      </AboutPanel>
      <AboutPanel dialog={guide} title={copy(t, "about.guide")}>
        <p>{copy(t, "about.manual")}</p>
      </AboutPanel>
      <AboutPanel dialog={notice} title={copy(t, noticeTitle)}>
        {updateResult()}
      </AboutPanel>
    </>
  );
}
