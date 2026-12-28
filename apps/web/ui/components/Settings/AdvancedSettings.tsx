import { css } from "@emotion/react";
import { SlidersHorizontal } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import { advanced, configureModel } from "../../../application/ai/runtime";
import type { ExactProps } from "../../exactProps";
import type { SettingsState } from "../../hooks/useSettings";
import { copy } from "../../i18n";
import { choiceField } from "../../styles/choiceField";
import {
  focusOutlineWidth,
  radius,
  spacing,
  typography,
} from "../../styles/tokens";
import { ButtonIcon, CloseButton } from "../Button";
import { HelpTip } from "../HelpTip";
import { Panel, PanelHeader, PanelScrollBody } from "../Panel";
import { PlayStyle, Probe, RemoteEditor, SamplingEditor } from "./ModelTools";
import { SettingChoice } from "./SettingChoice";

const workspace = css({
  display: "grid",
  gridTemplateColumns: "minmax(342px, 39%) minmax(0, 1fr)",
  gap: spacing.section,
  alignContent: "start",
  "@container workbench (max-width: 740px)": {
    gridTemplateColumns: "minmax(0,1fr)",
  },
  section: {
    display: "grid",
    alignContent: "start",
    gap: spacing.sm,
    minWidth: 0,
  },
  "[data-fields]": {
    display: "grid",
    gridTemplateColumns: "max-content minmax(0,1fr)",
    gap: spacing.sm,
    alignItems: "center",
    "& > span:not([popover])": {
      display: "flex",
      alignItems: "center",
      color: "var(--text-muted)",
    },
    "& > small, & > footer": { gridColumn: "1 / -1" },
    "@container workbench (max-width: 420px)": {
      gridTemplateColumns: "minmax(0,1fr)",
    },
  },
  "[data-caption]": { marginTop: spacing.xs },
  "span[data-caption]": { color: "var(--text-muted)" },
  ...choiceField({ width: "100%" }),
  nav: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: spacing.xs,
    padding: spacing.xs,
    background: "var(--inset)",
    borderRadius: radius.lg,
  },
  "nav button": { border: "1px solid transparent", background: "transparent" },
  "nav button[aria-pressed=true]": {
    borderColor: "var(--border)",
    background: "var(--panel)",
    color: "var(--accent)",
  },
  "pre,aside": {
    display: "grid",
    gap: spacing.sm,
    padding: spacing.md,
    background: "var(--inset)",
    borderRadius: radius.lg,
    minWidth: 0,
  },
  "aside a": { color: "var(--accent)", textDecoration: "underline" },
  strong: { color: "var(--accent)" },
  "pre,p": {
    margin: 0,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    userSelect: "text",
    lineHeight: typography.lineHeight.reading,
  },
  "textarea,input": {
    width: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    padding: spacing.sm,
    background: "var(--inset)",
    border: "1px solid var(--control-border)",
    borderRadius: radius.md,
    color: "var(--text)",
    font: "inherit",
    lineHeight: typography.lineHeight.reading,
    userSelect: "text",
  },
  textarea: { resize: "vertical", outlineOffset: -focusOutlineWidth },
  "textarea:read-only": { color: "var(--text-muted)" },
  "form input[type=number]": { width: 96 },
  progress: { width: "100%", accentColor: "var(--accent)" },
  footer: {
    display: "flex",
    flexWrap: "wrap",
    gap: spacing.sm,
    justifyContent: "flex-end",
  },
  form: { display: "grid", gap: spacing.sm },
});

const guidance = {
  off: "ai.selectProvider",
  insecure: "ai.securePage",
  missingApi: "ai.browserSetup",
  unavailable: "ai.diagnostics",
  checking: "ai.detect",
  downloadable: "ai.beforeDownload",
  downloading: "ai.inProgress",
  loading: "ai.wait",
  cancelled: "ai.resume",
  failed: "ai.loadError",
  ready: "ai.start",
} as const;

type Props = Pick<
  SettingsState,
  | "advancedBot"
  | "botProvider"
  | "setAdvancedBot"
  | "setBotProvider"
  | "botProfile"
  | "setBotProfile"
  | "botTimeout"
  | "setBotTimeout"
>;

export function AdvancedSettings<P>({
  advancedBot,
  botProvider,
  setAdvancedBot,
  setBotProvider,
  botProfile,
  setBotProfile,
  botTimeout,
  setBotTimeout,
}: ExactProps<Props, P>) {
  const { t } = useTranslation();
  const id = useId();
  const workbench = useRef<HTMLDialogElement>(null);
  const status = useStore(advanced.state);
  const [testing, setTesting] = useState(false);
  const remote = botProvider === "remote";
  const provider = copy(t, "ai.provider");
  function action() {
    switch (status.kind) {
      case "off":
      case "checking":
        return null;
      case "loading":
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
          <button
            type="button"
            onClick={() =>
              configureModel(botProvider, false, botProfile.sampling)
            }
          >
            {copy(t, "ai.recheck")}
          </button>
        );
      case "downloadable":
      case "downloading": {
        const labels = {
          downloading: "ai.follow",
          downloadable: "ai.download",
        } as const;
        return (
          <button
            type="button"
            onClick={() =>
              configureModel(botProvider, true, botProfile.sampling)
            }
          >
            {copy(t, labels[status.kind])}
          </button>
        );
      }
      default:
        return status satisfies never;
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
            {copy(t, "ai.llm")}
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => workbench.current?.showModal()}
            >
              <ButtonIcon icon={SlidersHorizontal} size="inline" />
              {copy(t, "ai.configure")}
            </button>
          </div>
          <Panel
            ref={workbench}
            container="workbench"
            layout={{ width: 1240, height: 850, scroll: "body" }}
            onClose={() => setTesting(false)}
            aria-label={copy(t, "ai.title")}
          >
            <PanelHeader>
              <strong>{copy(t, "ai.title")}</strong>
              <CloseButton
                label={copy(t, "common.close")}
                onClick={() => workbench.current?.close()}
              />
            </PanelHeader>
            <PanelScrollBody>
              <div css={workspace}>
                <section>
                  <div data-fields="">
                    <span>{provider}</span>
                    <SettingChoice
                      placement="anchor"
                      label={provider}
                      name="botProvider"
                      value={botProvider}
                      format={(key) => copy(t, `ai.${key}`)}
                      onChange={setBotProvider}
                    />
                    <span
                      css={{
                        display: "flex",
                        alignItems: "center",
                        height: "1lh",
                      }}
                    >
                      {copy(t, "ai.context")}
                      <HelpTip
                        label={copy(t, "ai.contextHelp")}
                        text={copy(t, "ai.contextHint")}
                      />
                    </span>
                    <SettingChoice
                      placement="anchor"
                      name="context"
                      label={copy(t, "ai.context")}
                      value={botProfile.context}
                      format={(key) => copy(t, `ai.context_${key}`)}
                      onChange={(context) => setBotProfile({ context })}
                    />
                    <span>{copy(t, "ai.timeout")}</span>
                    <SettingChoice
                      placement="anchor"
                      label={copy(t, "ai.timeout")}
                      name="botTimeout"
                      value={botTimeout}
                      format={(seconds) => copy(t, "ai.seconds", { seconds })}
                      onChange={setBotTimeout}
                    />
                  </div>
                  {remote ? (
                    <RemoteEditor />
                  ) : (
                    <>
                      <aside>
                        <strong role="status">
                          {copy(t, `ai.${status.kind}`)}
                          {status.kind === "loading" &&
                            status.progress !== undefined &&
                            ` ${status.progress}%`}
                        </strong>
                        <p>{copy(t, guidance[status.kind])}</p>
                        {(status.kind === "missingApi" ||
                          status.kind === "unavailable") && (
                          <ul
                            css={{
                              margin: 0,
                              paddingInlineStart: "1.5em",
                              "li + li": { marginTop: spacing.xs },
                            }}
                          >
                            <li>
                              <a
                                href="https://developer.chrome.com/docs/ai/prompt-api?hl=zh-cn"
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {copy(t, "ai.chrome")}
                              </a>
                            </li>
                            <li>
                              <a
                                href="https://learn.microsoft.com/zh-cn/microsoft-edge/web-platform/prompt-api"
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {copy(t, "ai.edge")}
                              </a>
                            </li>
                          </ul>
                        )}
                        {status.kind === "loading" && (
                          <progress
                            aria-label={copy(t, "ai.progress")}
                            max={100}
                            value={status.progress}
                          />
                        )}
                        {action()}
                      </aside>
                      {(status.kind === "ready" || botProfile.sampling) && (
                        <SamplingEditor
                          key={JSON.stringify([
                            status.kind,
                            botProfile.sampling,
                          ])}
                          botProfile={botProfile}
                          setBotProfile={setBotProfile}
                          capabilities={
                            status.kind === "ready"
                              ? status.sampling
                              : undefined
                          }
                        />
                      )}
                    </>
                  )}
                </section>
                <section>
                  <nav>
                    <button
                      type="button"
                      aria-pressed={!testing}
                      onClick={() => setTesting(false)}
                    >
                      {copy(t, "ai.style")}
                    </button>
                    <button
                      type="button"
                      aria-pressed={testing}
                      onClick={() => setTesting(true)}
                    >
                      {copy(t, "ai.probe")}
                    </button>
                  </nav>
                  {testing ? (
                    <Probe
                      key={botProvider}
                      remote={remote}
                      botTimeout={botTimeout}
                      botProfile={botProfile}
                      setBotProfile={setBotProfile}
                      ready={status.kind === "ready"}
                    />
                  ) : (
                    <PlayStyle
                      botProfile={botProfile}
                      setBotProfile={setBotProfile}
                    />
                  )}
                </section>
              </div>
            </PanelScrollBody>
          </Panel>
        </>
      )}
    </>
  );
}
