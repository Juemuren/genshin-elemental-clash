import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "../../../application/match";
import { characters } from "../../../content/characters";
import { deputiesFor, type LocalMatchDraft } from "../../../content/mode-setup";
import { Button } from "../../components/Button";
import { CharacterIdentity } from "../../components/CharacterIdentity";
import { SkillList } from "../../components/SkillList";
import { copy, entity, formatMessage } from "../../i18n";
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
      <SelectionStep
        key={index}
        candidates={candidates}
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

function SelectionStep({
  candidates,
  paired,
  busy,
  confirm,
}: {
  candidates: string[];
  paired: boolean;
  busy: boolean;
  confirm: (choice: Pick) => void;
}) {
  const { t } = useTranslation();
  const [main, setMain] = useState(
    paired
      ? (candidates.find((name) => deputiesFor(name, candidates).length) ??
          candidates[0])
      : candidates[0],
  );
  const [second, setSecond] = useState("");
  const partners = paired ? deputiesFor(main, candidates) : [];
  const deputy = partners.includes(second) ? second : partners[0];
  return (
    <S.SelectionLayout>
      <S.Choices>
        <S.SelectionCards
          role="group"
          aria-label={copy(t, paired ? "mainGeneral" : "chooseCharacter")}
        >
          {candidates.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={main === name}
              disabled={paired && !deputiesFor(name, candidates).length}
              onClick={() => {
                setMain(name);
                setSecond("");
              }}
            >
              <CharacterIdentity
                element={characters[name].element}
                name={entity(t, "characters", name, "name")}
              />
            </button>
          ))}
        </S.SelectionCards>
        {paired && (
          <S.Deputy>
            {copy(t, "deputyGeneral")}
            <select
              value={deputy}
              onChange={(event) => setSecond(event.target.value)}
            >
              {partners.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </S.Deputy>
        )}
      </S.Choices>
      <S.SelectionDetail>
        <CharacterIdentity
          element={characters[main].element}
          name={entity(t, "characters", main, "name")}
        />
        <S.Skills data-skills>
          <SkillList character={main} />
        </S.Skills>
        <Button
          type="button"
          variant="primary"
          disabled={busy}
          onClick={() => confirm({ character: main, deputy })}
        >
          {copy(t, "confirmCharacter")}
        </Button>
      </S.SelectionDetail>
    </S.SelectionLayout>
  );
}
