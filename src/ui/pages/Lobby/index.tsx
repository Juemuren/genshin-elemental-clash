import { useTranslation } from "react-i18next";
import { modeTemplates } from "../../../../data/modes";
import type { LocalMatchDraft } from "../../../content/mode-setup";
import { copy } from "../../i18n";
import { ModeHeading } from "./ModeHeading";
import { ModeSetup } from "./ModeSetup";
import * as S from "./styles";
import { TrainingSetup } from "./TrainingSetup";

export function Lobby({
  selected,
  select,
  enter,
}: {
  selected: string;
  select: (mode: string) => void;
  enter: (draft: LocalMatchDraft) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <S.Modes aria-label={copy(t, "chooseMode")}>
        {[...modeTemplates.values()]
          .sort(
            (a, b) =>
              Number(b.名称 === "训练模式") - Number(a.名称 === "训练模式"),
          )
          .map(({ 名称 }) => (
            <button
              key={名称}
              type="button"
              aria-pressed={selected === 名称}
              onClick={() => select(名称)}
            >
              {名称}
            </button>
          ))}
      </S.Modes>
      <ModeHeading mode={selected} />
      {selected === "训练模式" ? (
        <TrainingSetup />
      ) : (
        <ModeSetup key={selected} mode={selected} enter={enter} />
      )}
    </>
  );
}
