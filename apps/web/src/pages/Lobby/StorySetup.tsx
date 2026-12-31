import { stories } from "@gec/data/stories";
import { useTranslation } from "react-i18next";
import * as S from "../../features/room/styles";
import { useSaves } from "../../features/saves/index";
import { useMatch } from "../../features/session";
import { copy, formatMessage } from "../../game/messages";
import { storyConfig } from "../../game/story";
import { Button } from "../../shared/ui/Button";

export function StorySetup({ mode }: { mode: string }) {
  const { t } = useTranslation();
  const completed = useSaves((s) => s.completed);
  const { start, busy, error } = useMatch();
  return (
    <S.Setup>
      <S.RoomSeats data-region="seats">
        {stories.map((level, i) => {
          const done = completed.includes(level.编号);
          const previous = stories[i - 1];
          const locked =
            !done &&
            previous !== undefined &&
            !completed.includes(previous.编号);
          const storyAction = () => {
            if (locked) {
              return "lobby.story.locked";
            }
            if (done) {
              return "lobby.story.retry";
            }
            return "lobby.story.start";
          };
          return (
            <S.RoomSeat
              key={level.编号}
              data-occupant={locked ? "empty" : "player"}
            >
              <strong>
                {level.编号} · {level.名称}
              </strong>
              <span>
                {[true, false]
                  .map((local) =>
                    level.座位
                      .filter((s) => (s.控制 === "玩家") === local)
                      .map((s) => s.角色)
                      .join("、"),
                  )
                  .join(" VS ")}
              </span>
              <div>
                {copy(t, "lobby.story.summary", {
                  limit: level.轮数上限,
                  tasks: level.通关条件
                    .map((c) =>
                      c.类型 === "击败敌方"
                        ? copy(t, "lobby.story.defeat")
                        : copy(t, "lobby.story.required", {
                            label: copy(t, "lobby.story.reaction", {
                              reaction: c.反应,
                            }),
                            times: c.次数,
                          }),
                    )
                    .join("，"),
                })}
              </div>
              <Button
                type="button"
                disabled={busy || locked}
                onClick={() => start(storyConfig(mode, level))}
              >
                {copy(t, storyAction())}
                <span data-key-slot="" />
              </Button>
            </S.RoomSeat>
          );
        })}
      </S.RoomSeats>
      {error && <p role="alert">{formatMessage(t, error)}</p>}
    </S.Setup>
  );
}
