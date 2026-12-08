import { useTranslation } from "react-i18next";
import { modeTemplates } from "../../../../data/modes";
import { copy } from "../../i18n";
import { Lobby as TrainingLobby } from "../Training/Lobby";
import { ModeSetup } from "./ModeSetup";
import * as S from "./styles";

export function Lobby({
  selected,
  select,
}: {
  selected: string;
  select: (mode: string) => void;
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
      {selected === "训练模式" ? (
        <TrainingLobby />
      ) : (
        <ModeSetup key={selected} mode={selected} />
      )}
    </>
  );
}
