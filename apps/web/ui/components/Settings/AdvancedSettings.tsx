import { css } from "@emotion/react";
import { SlidersHorizontal } from "lucide-react";
import { useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import { verificationRequest } from "../../../application/ai/language";
import { advanced, configureModel } from "../../../application/ai/runtime";
import type { SettingsState } from "../../hooks/useSettings";
import { copy } from "../../i18n";
import { choiceField } from "../../styles/choiceField";
import { radius, spacing, typography } from "../../styles/tokens";
import { ButtonIcon, CloseButton } from "../Button";
import { HelpTip } from "../HelpTip";
import { Panel, PanelHeader, PanelScrollBody } from "../Panel";
import { SettingChoice } from "./SettingChoice";

const workspace = css({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit,minmax(min(100%, 250px),1fr))",
  gap: spacing.section,
  alignContent: "start",
  section: {
    display: "grid",
    alignContent: "start",
    gap: spacing.sm,
    minWidth: 0,
  },
  "section > span": { color: "var(--text-muted)" },
  ...choiceField({ width: "100%" }),
});
const instructions = css({
  padding: spacing.md,
  background: "var(--inset)",
  borderRadius: radius.lg,
  summary: { cursor: "pointer" },
  details: { minWidth: 0 },
  pre: {
    marginBlock: spacing.sm,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    userSelect: "text",
  },
  lineHeight: typography.lineHeight.relaxed,
  strong: { color: "var(--accent)" },
  p: {
    margin: 0,
    whiteSpace: "pre-line",
    overflowWrap: "anywhere",
    textWrap: "pretty",
  },
  progress: { width: "100%", accentColor: "var(--accent)" },
});

const guidance = {
  off: "ai.selectProvider",
  insecure: "ai.securePage",
  missingApi: "ai.edgeSetup",
  unavailable: "ai.diagnostics",
  checking: "ai.detect",
  downloadable: "ai.beforeDownload",
  downloading: "ai.inProgress",
  loading: "ai.wait",
  verifying: "ai.test",
  cancelled: "ai.resume",
  failed: "ai.loadError",
  verificationFailed: "ai.testError",
  invalidResponse: "ai.formatError",
  ready: "ai.start",
} as const;

type Props = Pick<
  SettingsState,
  | "advancedBot"
  | "botProvider"
  | "setAdvancedBot"
  | "setBotProvider"
  | "botTimeout"
  | "setBotTimeout"
>;

export function AdvancedSettings({
  advancedBot,
  botProvider,
  setAdvancedBot,
  setBotProvider,
  botTimeout,
  setBotTimeout,
}: Props) {
  const { t } = useTranslation();
  const id = useId();
  const workbench = useRef<HTMLDialogElement>(null);
  const status = useStore(advanced.state);
  const provider = copy(t, "ai.provider");
  function action() {
    switch (status.kind) {
      case "off":
      case "checking":
        return null;
      case "loading":
      case "verifying":
        return (
          <button type="button" onClick={advanced.cancel}>
            {copy(t, "common.cancel")}
          </button>
        );
      case "ready":
      case "missingApi":
      case "insecure":
      case "unavailable":
      case "cancelled":
      case "failed":
        return (
          <button type="button" onClick={() => configureModel(botProvider)}>
            {copy(t, "ai.recheck")}
          </button>
        );
      default: {
        const labels = {
          downloading: "ai.follow",
          downloadable: "ai.download",

          verificationFailed: "ai.retry",

          invalidResponse: "ai.retry",
        } as const;
        return (
          <button
            type="button"
            onClick={() => configureModel(botProvider, true)}
          >
            {copy(t, labels[status.kind])}
          </button>
        );
      }
    }
  }
  return (
    <>
      <div>
        <label htmlFor={id}>{copy(t, "ai.enable")}</label>
        <HelpTip
          id={`${id}-hint`}
          label={copy(t, "ai.help")}
          text={copy(t, "ai.hint")}
        />
        <input
          id={id}
          type="checkbox"
          checked={advancedBot}
          onChange={(event) => setAdvancedBot(event.target.checked)}
        />
      </div>
      {advancedBot && (
        <>
          <div>
            {copy(t, `ai.${botProvider}`)}
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => workbench.current?.showModal()}
            >
              <ButtonIcon icon={SlidersHorizontal} size="inline" />
              {copy(t, "ai.title")}
            </button>
          </div>
          <Panel
            ref={workbench}
            layout={{ width: 680, height: "content", scroll: "body" }}
            aria-label={copy(t, "ai.title")}
          >
            <PanelHeader>
              <strong>{copy(t, "ai.title")}</strong>
              <CloseButton
                label={copy(t, "common.close")}
                onClick={() => workbench.current?.close()}
              />
            </PanelHeader>
            <PanelScrollBody css={workspace}>
              <section>
                <span>{provider}</span>
                <SettingChoice
                  label={provider}
                  name="botProvider"
                  value={botProvider}
                  format={(key) => copy(t, `ai.${key}`)}
                  onChange={setBotProvider}
                />
                <span>{copy(t, "ai.timeout")}</span>
                <SettingChoice
                  label={copy(t, "ai.timeout")}
                  name="botTimeout"
                  value={botTimeout}
                  format={(seconds) => copy(t, "ai.seconds", { seconds })}
                  onChange={setBotTimeout}
                />
              </section>
              <section css={instructions}>
                <strong role="status">
                  {copy(t, `ai.${status.kind}`)}
                  {status.kind === "loading" &&
                    status.progress !== undefined &&
                    ` ${status.progress}%`}
                </strong>
                <p>{copy(t, guidance[status.kind])}</p>
                {("text" in status ||
                  status.kind === "verificationFailed" ||
                  status.kind === "verifying") && (
                  <details>
                    <summary>{copy(t, "ai.verificationRequest")}</summary>
                    <pre>{verificationRequest.prompt}</pre>
                    <strong>{copy(t, "ai.constraint")}</strong>
                    <pre>
                      {JSON.stringify(verificationRequest.schema, null, 2)}
                    </pre>
                  </details>
                )}
                {"text" in status && (
                  <details>
                    <summary>{copy(t, "ai.rawResponse")}</summary>
                    <pre>{status.text || copy(t, "ai.emptyResponse")}</pre>
                  </details>
                )}
                {status.kind === "loading" && (
                  <progress
                    aria-label={copy(t, "ai.progress")}
                    max={100}
                    value={status.progress}
                  />
                )}
                {action()}
              </section>
            </PanelScrollBody>
          </Panel>
        </>
      )}
    </>
  );
}
