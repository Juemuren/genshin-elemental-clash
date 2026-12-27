import { stories } from "@gec/data/stories";
import { useTranslation } from "react-i18next";
import { useMatch } from "../../../application/match";
import { useSaves } from "../../../application/saves";
import { storyConfig } from "../../../application/story";

import { Button } from "../../components/Button";
import { copy, formatMessage } from "../../i18n";
import * as S from "./styles";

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
              return "story.locked";
            }
            if (done) {
              return "story.retry";
            }
            return "story.start";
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
                {copy(t, "story.summary", {
                  limit: level.轮数上限,
                  tasks: level.通关条件
                    .map((c) =>
                      c.类型 === "击败敌方"
                        ? copy(t, "story.defeat")
                        : copy(t, "story.required", {
                            label: copy(t, "story.reaction", {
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
