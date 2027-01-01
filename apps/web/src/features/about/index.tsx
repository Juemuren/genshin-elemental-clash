import { css } from "@emotion/react";
import { Check, Download, ExternalLink, RefreshCw } from "lucide-react";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import { useTranslation } from "react-i18next";
import type { ExactProps } from "../../shared/exactProps";
import { text } from "../../shared/i18n/translator";
import { radius, spacing, typography } from "../../shared/styles/tokens";
import { Button, ButtonIcon, CloseButton } from "../../shared/ui/Button";
import { Panel, PanelHeader, PanelScrollBody } from "../../shared/ui/Panel";
import { useUpdate } from "./hooks";
import { useInstall } from "./install";
import { AboutTrigger } from "./Trigger";
import { buildLabel } from "./update";

const repository = "https://github.com/Juemuren/genshin-elemental-clash";
const downloads = [
  ["app.download.archives.name", "archives.pdf"],
  ["app.download.rules.name", "rules.pdf"],
  ["app.download.deck.name", "deck.pdf"],
] as const;
const links = [
  ["app.repository.action", repository],
  ["app.feedback.action", `${repository}/issues`],
  ["app.license.action", `${repository}/blob/main/LICENSE.md`],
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
          label={text(t, "shared.close.action")}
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
  pending: "app.install.pending.status",
  accepted: "app.install.accepted.status",
} as const;

const noticeTitle = "app.update.check.title";

export function About<P>({
  initiallyOpen,
}: ExactProps<{ initiallyOpen?: boolean }, P>) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    if (initiallyOpen) dialog.current?.showModal();
  }, [initiallyOpen]);
  const guide = useRef<HTMLDialogElement>(null);
  const resources = useRef<HTMLDialogElement>(null);
  const notice = useRef<HTMLDialogElement>(null);
  const { status, install } = useInstall();
  const update = useUpdate();
  const title = text(t, "app.about.title");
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
            {text(t, "app.install.complete.status")}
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
            {text(t, "app.install.action")}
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
            {text(t, "app.install.action")}
          </Button>
        );
      case "accepted":
      case "pending":
        return <div role="status">{text(t, messages[status])}</div>;
      default:
        return status satisfies never;
    }
  };
  const updateResult = () => {
    switch (update.state.status) {
      case "latest":
        return <p>{text(t, "app.update.latest.status")}</p>;
      case "failed":
        return <p>{text(t, "app.update.check.error")}</p>;
      case "available":
        return (
          <>
            <p>
              {text(t, "app.update.available.status", {
                build: buildLabel(update.state.build),
              })}
            </p>
            <Button type="button" variant="primary" onClick={update.refresh}>
              <ButtonIcon icon={RefreshCw} />
              {text(t, "app.update.refresh.action")}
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
      <AboutTrigger open={() => dialog.current?.showModal()} />
      <AboutPanel dialog={dialog} title={title}>
        <img src="./icon-192.png" width={64} height={64} alt="" />
        <div>
          <b>{text(t, "menu.name")}</b> <small>{update.current}</small>
        </div>
        {installButton()}
        {status === "failed" && (
          <div role="status">{text(t, "app.install.error")}</div>
        )}
        <Button
          type="button"
          disabled={update.state.status === "checking"}
          onClick={() => void update.check()}
        >
          <ButtonIcon icon={RefreshCw} />
          {text(
            t,
            update.state.status === "checking"
              ? "app.update.checking.status"
              : "app.update.check.action",
          )}
        </Button>
        <Button
          type="button"
          aria-haspopup="dialog"
          onClick={() => resources.current?.showModal()}
        >
          <ButtonIcon icon={Download} />
          {text(t, "navigation.openDownloads.action")}
        </Button>
        {links.map(([key, url]) => (
          <a key={key} href={url} target="_blank" rel="noopener noreferrer">
            {text(t, key)}
            <ButtonIcon icon={ExternalLink} />
          </a>
        ))}
      </AboutPanel>
      <AboutPanel dialog={resources} title={text(t, "app.download.title")}>
        {downloads.map(([key, file]) => {
          const label = text(t, key);
          const name = `${text(t, "menu.name")}-${label}.pdf`;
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
      <AboutPanel dialog={guide} title={text(t, "app.install.guide.title")}>
        <p>{text(t, "app.install.guide.description")}</p>
      </AboutPanel>
      <AboutPanel dialog={notice} title={text(t, noticeTitle)}>
        {updateResult()}
      </AboutPanel>
    </>
  );
}
