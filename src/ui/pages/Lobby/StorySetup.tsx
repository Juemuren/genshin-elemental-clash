import { useTranslation } from "react-i18next";
import { stories } from "../../../../data/stories";
import { useMatch } from "../../../application/match";
import { useSaves } from "../../../application/saves";
import { storyConfig } from "../../../application/story";
import { storyObjective } from "../../../content/story";
import { Button } from "../../components/Button";
import { copy, formatMessage } from "../../i18n";
import * as S from "./styles";

export function StorySetup() {
  const { t } = useTranslation();
  const completed = useSaves((s) => s.completed);
  const { start, busy, error } = useMatch();
  return (
    <S.Setup>
      <S.RoomSeats>
        {stories.map((level, i) => {
          const done = completed.includes(level.编号);
          const locked =
            !done && i > 0 && !completed.includes(stories[i - 1].编号);
          return (
            <S.RoomSeat
              key={level.编号}
              data-occupant={locked ? "empty" : "player"}
            >
              <strong>
                {level.编号} · {level.名称}
              </strong>
              <span>{level.座位.map((s) => s.角色).join(" VS ")}</span>
              <div>{storyObjective(level)}</div>
              <Button
                type="button"
                disabled={busy || locked}
                onClick={() => start(storyConfig(level))}
              >
                {copy(
                  t,
                  locked
                    ? "story.locked"
                    : done
                      ? "story.retry"
                      : "story.start",
                )}
              </Button>
            </S.RoomSeat>
          );
        })}
      </S.RoomSeats>
      {error && <p role="alert">{formatMessage(t, error)}</p>}
    </S.Setup>
  );
}
