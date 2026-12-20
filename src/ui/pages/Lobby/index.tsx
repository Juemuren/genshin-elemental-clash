import { useTranslation } from "react-i18next";
import { lobbyModes } from "../../../../data/modes";
import type { RoomDraft } from "../../../application/room";
import { copy } from "../../i18n";
import { ModeHeading } from "./ModeHeading";
import { ModeSetup } from "./ModeSetup";
import { StorySetup } from "./StorySetup";
import * as S from "./styles";
import { TrainingSetup } from "./TrainingSetup";

export function Lobby({
  selected,
  select,
  enter,
}: {
  selected: string;
  select: (mode: string) => void;
  enter: (draft: RoomDraft) => void;
}) {
  const { t } = useTranslation();
  const renderSetup = () => {
    if (selected === "故事模式") {
      return <StorySetup />;
    }
    if (selected === "训练模式") {
      return <TrainingSetup />;
    }
    return <ModeSetup key={selected} mode={selected} enter={enter} />;
  };
  return (
    <>
      <S.Modes aria-label={copy(t, "lobby.chooseMode")}>
        {lobbyModes.map((名称) => (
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
      {renderSetup()}
    </>
  );
}
