import { stories } from "@gec/data/stories";
import { useTranslation } from "react-i18next";
import * as S from "../../features/room/styles";
import { useSaves } from "../../features/saves/index";
import { useSetup } from "../../features/session";
import { formatMessage } from "../../game/messages";
import { storyConfig } from "../../game/story";
import { text } from "../../shared/i18n/translator";
import { Button } from "../../shared/ui/Button";

export function StorySetup({ mode }: { mode: string }) {
  const { t } = useTranslation();
  const completed = useSaves((s) => s.completed);
  const { start, busy, error } = useSetup();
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
          const team = (local: boolean) =>
            level.座位
              .filter((s) => (s.控制 === "玩家") === local)
              .map((s) => s.角色)
              .join("、");
          const storyAction = () => {
            if (locked) {
              return "mode.story.locked.status";
            }
            if (done) {
              return "mode.story.retry.action";
            }
            return "mode.story.start.action";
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
                {text(t, "mode.story.matchup.label", {
                  player: team(true),
                  opponent: team(false),
                })}
              </span>
              <div>
                {text(t, "mode.story.summary.description", {
                  limit: level.轮数上限,
                  tasks: level.通关条件
                    .map((c) =>
                      c.类型 === "击败敌方"
                        ? text(t, "mode.story.defeat.description")
                        : text(t, "mode.story.required.description", {
                            label: text(t, "mode.story.reaction.description", {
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
                {text(t, storyAction())}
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
