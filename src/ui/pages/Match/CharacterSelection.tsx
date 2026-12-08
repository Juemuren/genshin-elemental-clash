import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "../../../application/match";
import type { LocalMatchDraft } from "../../../content/mode-setup";
import { CharacterPicker } from "../../components/CharacterPicker";
import { copy, formatMessage } from "../../i18n";
import * as S from "./selection.styles";

type Pick = { character: string; deputy?: string };

export function CharacterSelection({ draft }: { draft: LocalMatchDraft }) {
  const { t } = useTranslation();
  const [picks, setPicks] = useState<Pick[]>([]);
  const start = useMatch((state) => state.start);
  const busy = useMatch((state) => state.busy);
  const error = useMatch((state) => state.error);
  const localSeats = draft.seats.flatMap(({ local }, index) =>
    local ? [index] : [],
  );
  const index = localSeats[picks.length];
  const seat = draft.seats[index];
  const used = new Set(
    picks.flatMap(({ character, deputy }) =>
      deputy ? [character, deputy] : [character],
    ),
  );
  const candidates = draft.options(index, used);
  return (
    <S.Selection>
      <header>
        <p>
          {draft.mode} · {copy(t, "seatNumber", { seat: index + 1 })}
          {seat.label && ` · ${seat.label}`}
        </p>
        <h1>{copy(t, "chooseCharacter")}</h1>
      </header>
      <CharacterPicker
        key={index}
        candidates={candidates}
        initial={seat.paired ? undefined : candidates[0]}
        paired={seat.paired}
        busy={busy}
        confirm={(choice) => {
          const next = [...picks, choice];
          if (next.length === localSeats.length) {
            start(draft.mode, draft.finish(next));
          } else {
            setPicks(next);
          }
        }}
      />
      {error && <p role="alert">{formatMessage(t, error)}</p>}
    </S.Selection>
  );
}
