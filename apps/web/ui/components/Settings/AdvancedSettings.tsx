import { css } from "@emotion/react";
import { useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import { advanced, configureModel } from "../../../application/ai/runtime";
import type { SettingsState } from "../../hooks/useSettings";
import { copy } from "../../i18n";
import { spacing, typography } from "../../styles/tokens";
import { CloseButton } from "../Button";
import { HelpTip } from "../HelpTip";
import { Panel, PanelFooter, PanelHeader, PanelScrollBody } from "../Panel";
import { SettingChoice } from "./SettingChoice";

const instructions = css({
  lineHeight: typography.lineHeight.relaxed,
  strong: { color: "var(--accent)" },
  p: {
    margin: 0,
    marginTop: spacing.sm,
    whiteSpace: "pre-line",
    overflowWrap: "anywhere",
    textWrap: "pretty",
  },
  progress: { width: "100%", accentColor: "var(--accent)" },
});

const guidance = {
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
  incompatible: "ai.wrongAnswer",
  invalidResponse: "ai.formatError",
  ready: "ai.start",
} as const;

type Props = Pick<
  SettingsState,
  "advancedBot" | "botProvider" | "setAdvancedBot" | "setBotProvider"
>;

export function AdvancedSettings({
  advancedBot,
  botProvider,
  setAdvancedBot,
  setBotProvider,
}: Props) {
  const { t } = useTranslation();
  const id = useId();
  const guide = useRef<HTMLDialogElement>(null);
  const status = useStore(advanced.state);
  const provider = copy(t, "ai.provider");
  function action() {
    switch (status.kind) {
      case "off":
      case "ready":
      case "checking":
        return null;
      case "loading":
      case "verifying":
        return (
          <button type="button" onClick={advanced.cancel}>
            {copy(t, "common.cancel")}
          </button>
        );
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

          incompatible: "ai.retry",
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
            {provider}
            <SettingChoice
              label={provider}
              name="botProvider"
              value={botProvider}
              format={(key) => copy(t, `ai.${key}`)}
              onChange={setBotProvider}
            />
          </div>
          {botProvider === "browser" && status.kind !== "off" && (
            <>
              <div>
                <span role="status">
                  {copy(t, `ai.${status.kind}`)}
                  {status.kind === "loading" &&
                    status.progress !== undefined &&
                    ` ${status.progress}%`}
                </span>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => guide.current?.showModal()}
                >
                  {copy(t, "ai.guide")}
                </button>
              </div>
              <Panel
                ref={guide}
                layout={{ width: 540, height: "content", scroll: "body" }}
                aria-label={copy(t, "ai.title")}
              >
                <PanelHeader>
                  <strong>{copy(t, "ai.title")}</strong>
                  <CloseButton
                    label={copy(t, "common.close")}
                    onClick={() => guide.current?.close()}
                  />
                </PanelHeader>
                <PanelScrollBody css={instructions}>
                  <strong role="status">
                    {copy(t, `ai.${status.kind}`)}
                    {status.kind === "loading" &&
                      status.progress !== undefined &&
                      ` ${status.progress}%`}
                  </strong>
                  <p>{copy(t, guidance[status.kind])}</p>
                  {"text" in status && (
                    <details>
                      <summary>{copy(t, "ai.rawResponse")}</summary>
                      <p>
                        <code>{JSON.stringify(status.text)}</code>
                      </p>
                    </details>
                  )}
                  {status.kind === "loading" && (
                    <progress
                      aria-label={copy(t, "ai.progress")}
                      max={100}
                      value={status.progress}
                    />
                  )}
                </PanelScrollBody>
                <PanelFooter>
                  {status.kind === "ready" ? (
                    <button
                      type="button"
                      onClick={() => guide.current?.close()}
                    >
                      {copy(t, "ai.done")}
                    </button>
                  ) : (
                    action()
                  )}
                </PanelFooter>
              </Panel>
            </>
          )}
        </>
      )}
    </>
  );
}
