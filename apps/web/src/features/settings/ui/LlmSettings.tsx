import { css } from "@emotion/react";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import { configureModel, llmRuntime } from "../../../game/ai/llm-runtime";
import type { ExactProps } from "../../../shared/exactProps";
import { text } from "../../../shared/i18n/translator";
import { choiceField } from "../../../shared/styles/choiceField";
import { textField } from "../../../shared/styles/textField";
import {
  focusOutlineWidth,
  radius,
  spacing,
  typography,
} from "../../../shared/styles/tokens";
import { CloseButton } from "../../../shared/ui/Button";
import { HelpTip } from "../../../shared/ui/HelpTip";
import { Panel, PanelHeader, PanelScrollBody } from "../../../shared/ui/Panel";
import type { SettingsState } from "../useSettings";
import { BattleStyle, ChatStyle } from "./ModelStyle";
import { Probe } from "./Probe";
import { SamplingEditor } from "./SamplingEditor";
import { ServiceEditor } from "./ServiceEditor";
import { SettingChoice } from "./SettingChoice";
import { SettingToggle } from "./SettingToggle";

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
    gridAutoFlow: "column",
    gridAutoColumns: "1fr",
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
  "textarea,input:not([type=checkbox])": textField,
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
  off: "app.settings.llm.selectProvider.hint",
  insecure: "app.settings.llm.securePage.hint",
  missingApi: "app.settings.llm.browserSetup.hint",
  unavailable: "app.settings.llm.diagnostics.hint",
  checking: "app.settings.llm.detect.hint",
  downloadable: "app.settings.llm.beforeDownload.hint",
  downloading: "app.settings.llm.inProgress.hint",
  loading: "app.settings.llm.wait.hint",
  cancelled: "app.settings.llm.resume.hint",
  failed: "app.settings.llm.loadError.hint",
  ready: "app.settings.llm.start.hint",
} as const;

type Props = Pick<
  SettingsState,
  | "llmBot"
  | "llmProvider"
  | "setLlmBot"
  | "setLlmProvider"
  | "llmProfile"
  | "setLlmProfile"
  | "llmTimeout"
  | "setLlmTimeout"
>;

export function LlmSettings<P>({
  llmBot,
  llmProvider,
  setLlmBot,
  setLlmProvider,
  llmProfile,
  setLlmProfile,
  llmTimeout,
  setLlmTimeout,
}: ExactProps<Props, P>) {
  const { t } = useTranslation();
  const workbench = useRef<HTMLDialogElement>(null);
  const memoryId = useId();
  const status = useStore(llmRuntime.state);
  const chatId = useId();
  const [tab, setTab] = useState<"battleStyle" | "chatStyle" | "probe">(
    "battleStyle",
  );
  const Editor =
    tab === "chatStyle" && llmProfile.chat ? ChatStyle : BattleStyle;
  const service = llmProvider === "remote" || llmProvider === "local";
  const provider = text(t, "app.settings.llm.provider.label");
  function action() {
    switch (status.kind) {
      case "off":
      case "checking":
        return null;
      case "loading":
        return (
          <button type="button" onClick={llmRuntime.cancel}>
            {text(t, "shared.cancel.action")}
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
              configureModel(llmProvider, false, llmProfile.sampling)
            }
          >
            {text(t, "app.settings.llm.recheck.action")}
          </button>
        );
      case "downloadable":
      case "downloading": {
        const labels = {
          downloading: "app.settings.llm.follow.action",
          downloadable: "app.settings.llm.download.action",
        } as const;
        return (
          <button
            type="button"
            onClick={() =>
              configureModel(llmProvider, true, llmProfile.sampling)
            }
          >
            {text(t, labels[status.kind])}
          </button>
        );
      }
      default:
        return status satisfies never;
    }
  }
  return (
    <>
      <SettingToggle
        setting="llm"
        enabled={llmBot}
        onChange={setLlmBot}
        configure={() => workbench.current?.showModal()}
      />
      {llmBot && (
        <Panel
          ref={workbench}
          container="workbench"
          layout={{ width: 1240, height: 850, scroll: "body" }}
          onClose={() => setTab("battleStyle")}
          aria-label={text(t, "app.settings.llm.title")}
        >
          <PanelHeader>
            <strong>{text(t, "app.settings.llm.title")}</strong>
            <CloseButton
              label={text(t, "shared.close.action")}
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
                    name="llmProvider"
                    value={llmProvider}
                    format={(key) => text(t, `app.settings.llm.${key}.option`)}
                    onChange={setLlmProvider}
                  />
                  <span
                    css={{
                      display: "flex",
                      alignItems: "center",
                      height: "1lh",
                    }}
                  >
                    {text(t, "app.settings.llm.context.label")}
                    <HelpTip
                      label={text(t, "app.settings.llm.contextHelp.hint")}
                      text={text(t, "app.settings.llm.context.hint")}
                    />
                  </span>
                  <SettingChoice
                    placement="anchor"
                    name="context"
                    label={text(t, "app.settings.llm.context.label")}
                    value={llmProfile.context}
                    format={(key) =>
                      text(t, `app.settings.llm.context.${key}.option`)
                    }
                    onChange={(context) => setLlmProfile({ context })}
                  />
                  <span>{text(t, "app.settings.llm.timeout.label")}</span>
                  <SettingChoice
                    placement="anchor"
                    label={text(t, "app.settings.llm.timeout.label")}
                    name="llmTimeout"
                    value={llmTimeout}
                    format={(seconds) =>
                      text(t, "app.settings.bots.seconds.label", {
                        seconds: Number(seconds),
                      })
                    }
                    onChange={setLlmTimeout}
                  />
                  <span css={{ gridColumn: "1 / -1" }}>
                    <label htmlFor={memoryId}>
                      {text(t, "app.settings.llm.memory.label")}
                    </label>
                    <HelpTip
                      label={text(t, "app.settings.llm.memoryHelp.hint")}
                      text={text(t, "app.settings.llm.memory.hint")}
                    />
                    <input
                      id={memoryId}
                      type="checkbox"
                      checked={llmProfile.memory}
                      onChange={(event) =>
                        setLlmProfile({ memory: event.target.checked })
                      }
                    />
                    <label css={{ marginLeft: spacing.md }} htmlFor={chatId}>
                      {text(t, "app.settings.llm.chatEnabled.label")}
                    </label>
                    <HelpTip
                      label={text(t, "app.settings.llm.chatHelp.hint")}
                      text={text(t, "app.settings.llm.chat.hint")}
                    />
                    <input
                      id={chatId}
                      type="checkbox"
                      checked={llmProfile.chat}
                      onChange={(event) => {
                        const chat = event.target.checked;
                        if (!chat && tab === "chatStyle") setTab("battleStyle");
                        setLlmProfile({ chat });
                      }}
                    />
                  </span>
                </div>
                {service ? (
                  <ServiceEditor />
                ) : (
                  <>
                    <aside>
                      <strong role="status">
                        {text(t, `app.settings.llm.${status.kind}.status`)}
                        {status.kind === "loading" &&
                          status.progress !== undefined &&
                          ` ${status.progress}%`}
                      </strong>
                      <p>{text(t, guidance[status.kind])}</p>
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
                              {text(t, "app.settings.llm.chrome.label")}
                            </a>
                          </li>
                          <li>
                            <a
                              href="https://learn.microsoft.com/zh-cn/microsoft-edge/web-platform/prompt-api"
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {text(t, "app.settings.llm.edge.label")}
                            </a>
                          </li>
                        </ul>
                      )}
                      {status.kind === "loading" && (
                        <progress
                          aria-label={text(
                            t,
                            "app.settings.llm.progress.label",
                          )}
                          max={100}
                          value={status.progress}
                        />
                      )}
                      {action()}
                    </aside>
                    {(status.kind === "ready" || llmProfile.sampling) && (
                      <SamplingEditor
                        key={JSON.stringify([status.kind, llmProfile.sampling])}
                        llmProfile={llmProfile}
                        setLlmProfile={setLlmProfile}
                        capabilities={
                          status.kind === "ready" ? status.sampling : undefined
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
                    aria-pressed={tab === "battleStyle"}
                    onClick={() => setTab("battleStyle")}
                  >
                    {text(t, "app.settings.llm.battleStyle.label")}
                  </button>
                  {llmProfile.chat && (
                    <button
                      type="button"
                      aria-pressed={tab === "chatStyle"}
                      onClick={() => setTab("chatStyle")}
                    >
                      {text(t, "app.settings.llm.chatStyle.label")}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-pressed={tab === "probe"}
                    onClick={() => setTab("probe")}
                  >
                    {text(t, "app.settings.llm.probe.label")}
                  </button>
                </nav>
                {tab === "probe" ? (
                  <Probe
                    key={llmProvider}
                    service={service}
                    llmTimeout={llmTimeout}
                    llmProfile={llmProfile}
                    setLlmProfile={setLlmProfile}
                    ready={status.kind === "ready"}
                  />
                ) : (
                  <Editor
                    llmProfile={llmProfile}
                    setLlmProfile={setLlmProfile}
                  />
                )}
              </section>
            </div>
          </PanelScrollBody>
        </Panel>
      )}
    </>
  );
}
