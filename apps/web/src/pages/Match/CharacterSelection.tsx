import { requireAt } from "@gec/engine/types";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  CharacterPicker,
  GeneralHelp,
} from "../../features/room/CharacterPicker";
import { useBotConfirmation } from "../../features/room/ConfirmBasic";
import * as S from "../../features/room/selection.styles";
import { useMatch } from "../../features/session";
import { formatMessage } from "../../game/messages";
import type { RoomDraft } from "../../game/room";
import { text } from "../../shared/i18n/translator";

type Pick = { character: string; deputy?: string };

export function CharacterSelection({ draft }: { draft: RoomDraft }) {
  const { t } = useTranslation();
  const [picks, setPicks] = useState<Pick[]>([]);
  const start = useMatch((state) => state.start);
  const { confirmBots, confirmation } = useBotConfirmation();
  const busy = useMatch((state) => state.busy);
  const error = useMatch((state) => state.error);
  const localSeats = draft.seats.flatMap(({ local }, index) =>
    local ? [index] : [],
  );
  const index = requireAt(localSeats, picks.length, "本地选角顺序");
  const seat = requireAt(draft.seats, index, "选角座位");
  const used = new Set(
    picks.flatMap(({ character, deputy }) =>
      deputy ? [character, deputy] : [character],
    ),
  );
  const candidates = draft.options(index, used);
  return (
    <S.Selection>
      {confirmation}
      <header data-region="instructions">
        <p>
          {draft.mode} ·{" "}
          {text(t, "match.fighter.seatNumber.label", { seat: index + 1 })}
          {seat.label && ` · ${seat.label}`}
        </p>
        <h1>
          {text(t, "setup.character.choose.title")}
          {seat.paired && <GeneralHelp />}
        </h1>
      </header>
      <CharacterPicker
        key={index}
        candidates={candidates}
        paired={seat.paired}
        busy={busy}
        confirm={(choice) => {
          const next = [...picks, choice];
          if (next.length === localSeats.length) {
            confirmBots(draft.mode, draft.bots, (bots) => {
              void start({
                mode: draft.mode,
                setup: draft.finish(next),
                bots,
              });
            });
          } else {
            setPicks(next);
          }
        }}
      />
      {error && <p role="alert">{formatMessage(t, error)}</p>}
    </S.Selection>
  );
}
