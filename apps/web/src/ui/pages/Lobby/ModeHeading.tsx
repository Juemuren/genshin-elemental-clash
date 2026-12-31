import { type ReactNode, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import archives from "../../../../../../docs/user/archives.md?raw";
import rules from "../../../../../../docs/user/rules.md?raw";
import { CloseButton } from "../../components/Button";
import { Panel, PanelHeader, PanelScrollBody } from "../../components/Panel";
import { copy } from "../../i18n";
import * as S from "./styles";

const definitions = new Map<string, string>();
for (const [, title, description] of archives.matchAll(
  /^## ([^\r\n]+)\r?\n\r?\n([^#\r\n][^\r\n]*)/gm,
)) {
  if (title && description) definitions.set(title, description);
}

function renderRule(block: string) {
  if (block.startsWith("### ")) return <h3 key={block}>{block.slice(4)}</h3>;

  const notes = new Map<string, string>();
  const parts: ReactNode[] = [];
  let offset = 0;
  for (const match of block.matchAll(/\[([^\]]+)\]\(archives\.md#([^)]+)\)/g)) {
    const [link, label, title] = match;
    if (!label || !title) continue;
    const description = definitions.get(title);
    if (description) notes.set(title, description);
    parts.push(
      block.slice(offset, match.index),
      <strong key={match.index}>{label}</strong>,
    );
    offset = match.index + link.length;
  }
  if (!parts.length) return <p key={block}>{block}</p>;
  return (
    <div key={block}>
      <p>
        {parts}
        {block.slice(offset)}
      </p>
      {notes.size > 0 && (
        <aside>
          {Array.from(notes, ([title, description]) => (
            <p key={title}>
              <strong>【{title}】</strong>
              {description}
            </p>
          ))}
        </aside>
      )}
    </div>
  );
}

const specialRules = rules.split(/^# 特殊规则\s*$/m)[1] ?? "";
const sections = new Map(
  Array.from(
    specialRules.matchAll(
      /^## ([^\r\n]+)\r?\n([\s\S]*?)(?=^#{1,2} |(?![\s\S]))/gm,
    ),
    ([, mode, content]) => {
      if (!mode || content === undefined)
        throw new Error("特殊规则章节格式有误");
      return [mode.trim(), content.trim().split(/\r?\n\s*\r?\n/)] as const;
    },
  ),
);

export function ModeHeading({
  mode,
  children,
}: {
  mode: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const blocks = sections.get(mode);
  return (
    <S.ModeHeading>
      <h1>
        {mode}
        {children}
      </h1>
      {blocks && (
        <>
          <S.RulesButton
            type="button"
            aria-label={copy(t, "lobby.modeRules")}
            aria-haspopup="dialog"
            title={copy(t, "lobby.modeRules")}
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
                label={copy(t, "lobby.closeModeRules")}
                onClick={() => dialog.current?.close()}
              />
            </PanelHeader>
            <PanelScrollBody data-scroll="" data-region="rules">
              <S.RulesBody>{blocks.map(renderRule)}</S.RulesBody>
            </PanelScrollBody>
          </Panel>
        </>
      )}
      <div
        data-hint-area=""
        css={{
          display: "flex",
          marginLeft: "auto",
          "&:empty": { display: "none" },
        }}
      />
    </S.ModeHeading>
  );
}
