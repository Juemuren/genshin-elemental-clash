import { X } from "lucide-react";
import { useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import rules from "../../../../docs/user/rules.md?raw";
import { ButtonIcon } from "../../components/Button";
import { copy } from "../../i18n";
import * as S from "./styles";

const specialRules = rules.split(/^# 特殊规则\s*$/m)[1] ?? "";
const sections = new Map(
  Array.from(
    specialRules.matchAll(
      /^## ([^\r\n]+)\r?\n([\s\S]*?)(?=^#{1,2} |(?![\s\S]))/gm,
    ),
    ([, mode, content]) => [mode.trim(), content.trim().split(/\r?\n\s*\r?\n/)],
  ),
);

export function ModeHeading({ mode }: { mode: string }) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const blocks = sections.get(mode);
  return (
    <S.ModeHeading>
      <h1>{mode}</h1>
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
          <S.RulesDialog ref={dialog} aria-labelledby={titleId} key={mode}>
            <S.RulesHeader>
              <h2 id={titleId}>{mode}</h2>
              <button
                type="button"
                aria-label={copy(t, "lobby.closeModeRules")}
                onClick={() => dialog.current?.close()}
              >
                <ButtonIcon icon={X} size="control" />
              </button>
            </S.RulesHeader>
            <S.RulesBody>
              {blocks.map((block) =>
                block.startsWith("### ") ? (
                  <h3 key={block}>{block.slice(4)}</h3>
                ) : (
                  <p key={block}>{block}</p>
                ),
              )}
            </S.RulesBody>
          </S.RulesDialog>
        </>
      )}
    </S.ModeHeading>
  );
}
