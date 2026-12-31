import { reference, type Section } from "@gec/markdown";
import { type ReactNode, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { archives, modes, rules } from "../../game/books";
import { text } from "../../shared/i18n/translator";
import { CloseButton } from "../../shared/ui/Button";
import { Panel, PanelHeader, PanelScrollBody } from "../../shared/ui/Panel";
import * as S from "./styles";

function paragraphs(section: Section) {
  return archives
    .contentTokens(section, false)
    .filter((t) => t.type === "inline");
}

function renderRules(section: Section) {
  const tokens = rules.contentTokens(section);
  return tokens.map((token, index) => {
    if (token.type !== "inline") return null;
    if (tokens[index - 1]?.type === "heading_open")
      return <h3 key={token.map?.[0]}>{token.content}</h3>;
    const notes = new Map<string, Section>();
    const parts: ReactNode[] = [];
    let label: string[] | undefined;
    for (const child of token.children ?? []) {
      if (child.type === "link_open") {
        const target = reference(child.attrGet("href"));
        const entry = target?.file && archives.anchors.get(target.anchor);
        if (entry) notes.set(entry.anchor, entry);
        label = [];
      } else if (child.type === "link_close") {
        parts.push(<strong key={parts.length}>{label?.join("")}</strong>);
        label = undefined;
      } else {
        const value = child.type === "softbreak" ? " " : child.content;
        if (label) label.push(value);
        else parts.push(value);
      }
    }
    if (!notes.size) return <p key={token.map?.[0]}>{parts}</p>;
    return (
      <div key={token.map?.[0]}>
        <p>{parts}</p>
        <aside>
          {Array.from(notes.values(), (entry) =>
            paragraphs(entry).map((paragraph, i) => (
              <p key={paragraph.map?.[0]}>
                {i === 0 && <strong>【{entry.title}】</strong>}
                {paragraph.content}
              </p>
            )),
          )}
        </aside>
      </div>
    );
  });
}

export default function ModeRules({ mode }: { mode: string }) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const section = modes.find((s) => s.title === mode);
  if (!section) return null;
  return (
    <>
      <S.RulesButton
        type="button"
        aria-label={text(t, "setup.mode.rules.title")}
        aria-haspopup="dialog"
        title={text(t, "setup.mode.rules.title")}
        onClick={() => dialog.current?.showModal()}
      >
        ?
      </S.RulesButton>
      <Panel
        layout={{
          width: 680,
          height: "content",
          maxHeight: 560,
          scroll: "body",
        }}
        ref={dialog}
        aria-labelledby={titleId}
        key={mode}
      >
        <PanelHeader>
          <h2 id={titleId}>{mode}</h2>
          <CloseButton
            label={text(t, "setup.mode.rules.close.action")}
            onClick={() => dialog.current?.close()}
          />
        </PanelHeader>
        <PanelScrollBody data-scroll="" data-region="rules">
          <S.RulesBody>{renderRules(section)}</S.RulesBody>
        </PanelScrollBody>
      </Panel>
    </>
  );
}
