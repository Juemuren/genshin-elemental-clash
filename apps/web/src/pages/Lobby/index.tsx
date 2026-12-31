import { lobbyModes, modeTemplates } from "@gec/data/modes";
import { useTranslation } from "react-i18next";
import { ModeHeading } from "../../features/room/ModeHeading";
import * as S from "../../features/room/styles";
import type { RoomDraft } from "../../game/room";
import { text } from "../../shared/i18n/translator";
import { ModeSetup } from "./ModeSetup";
import { StorySetup } from "./StorySetup";
import { TrainingSetup } from "./TrainingSetup";

export function Lobby({
  active,
  selected,
  select,
  enter,
}: {
  active: boolean;
  selected: string;
  select: (mode: string) => void;
  enter: (draft: RoomDraft) => void;
}) {
  const { t } = useTranslation();
  const renderSetup = () => {
    const definition = modeTemplates.get(selected);
    if (!definition) return null;
    const setup = definition.开始;
    switch (setup.方式) {
      case "关卡":
        return <StorySetup key={selected} mode={selected} />;
      case "自由选角":
        return <TrainingSetup key={selected} mode={selected} setup={setup} />;
      case "房间":
      case undefined:
        return <ModeSetup key={selected} mode={selected} enter={enter} />;
      default:
        return setup satisfies never;
    }
  };
  return (
    <>
      <S.Modes
        data-region="modes"
        aria-label={text(t, "setup.mode.choose.title")}
      >
        {lobbyModes.map((名称) => (
          <button
            key={名称}
            data-nav-id={名称}
            type="button"
            aria-pressed={selected === 名称}
            onClick={() => select(名称)}
          >
            {名称}
          </button>
        ))}
      </S.Modes>
      {active && <ModeHeading mode={selected} />}
      {renderSetup()}
    </>
  );
}
