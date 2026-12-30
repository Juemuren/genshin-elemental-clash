import { requireAt } from "@gec/engine/types";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "../../../application/match";
import type { RoomDraft } from "../../../application/room";
import { CharacterPicker, GeneralHelp } from "../../components/CharacterPicker";
import { useBotConfirmation } from "../../components/ConfirmBasic";
import { copy, formatMessage } from "../../i18n";
import * as S from "./selection.styles";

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
          {draft.mode} · {copy(t, "fighter.seatNumber", { seat: index + 1 })}
          {seat.label && ` · ${seat.label}`}
        </p>
        <h1>
          {copy(t, "character.chooseCharacter")}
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
