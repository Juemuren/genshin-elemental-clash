import { useState } from "react";
import { useTranslation } from "react-i18next";
import { modeTemplates } from "../../../../data/modes";
import { useMatch } from "../../../application/match";
import {
  deputiesFor,
  godRoster,
  prepareLocalMatch,
  visionRoster,
} from "../../../content/mode-setup";
import { Button } from "../../components/Button";
import { copy, formatMessage } from "../../i18n";
import * as S from "./styles";

export function ModeSetup({ mode }: { mode: string }) {
  const { t } = useTranslation();
  const definition = modeTemplates.get(mode);
  const [min, max] = definition?.阵营.人数 ?? [2, 2];
  const [count, setCount] = useState(min);
  const [group, setGroup] = useState(0);
  const [chosen, setCharacter] = useState("");
  const [chosenDeputy, setDeputy] = useState("");
  const start = useMatch((state) => state.start);
  const busy = useMatch((state) => state.busy);
  const error = useMatch((state) => state.error);
  if (!definition) return null;
  const groups = definition.阵营.控制分配?.[count];
  const god = Boolean(groups && group === 0);
  const pairs = Boolean(definition.特殊玩法?.双将);
  const candidates = god
    ? godRoster
    : pairs
      ? visionRoster.filter((name) => deputiesFor(name).length)
      : visionRoster;
  const character = candidates.includes(chosen) ? chosen : candidates[0];
  const partners = pairs ? deputiesFor(character) : [];
  const deputy = partners.includes(chosenDeputy) ? chosenDeputy : partners[0];
  return (
    <S.Setup>
      <h1>{mode}</h1>
      <p>{copy(t, "localMatchHelp")}</p>
      <S.Fields>
        {max > min && (
          <label>
            {copy(t, "playerCount")}
            <select
              value={count}
              onChange={(event) => {
                setCount(Number(event.target.value));
                setGroup(0);
              }}
            >
              {Array.from(
                { length: max - min + 1 },
                (_, offset) => min + offset,
              ).map((amount) => (
                <option key={amount} value={amount}>
                  {amount}
                </option>
              ))}
            </select>
          </label>
        )}
        {groups && (
          <label>
            {copy(t, "controlledSeats")}
            <select
              value={group}
              onChange={(event) => setGroup(Number(event.target.value))}
            >
              {groups.map((positions, index) => (
                <option key={positions.join(",")} value={index}>
                  {positions
                    .map(
                      (seat) =>
                        definition.阵营.座位身份?.[seat - 1] ?? String(seat),
                    )
                    .join("、")}{" "}
                  · {positions.join("、")}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          {copy(t, pairs ? "mainGeneral" : "chooseCharacter")}
          <select
            value={character}
            onChange={(event) => setCharacter(event.target.value)}
          >
            {candidates.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        {pairs && (
          <label>
            {copy(t, "deputyGeneral")}
            <select
              value={deputy}
              onChange={(event) => setDeputy(event.target.value)}
            >
              {partners.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
        )}
      </S.Fields>
      {error && <p role="alert">{formatMessage(t, error)}</p>}
      <div>
        <Button
          type="button"
          variant="primary"
          disabled={busy || !character || (pairs && !deputy)}
          onClick={() =>
            start(
              mode,
              prepareLocalMatch(definition, {
                count,
                group,
                character,
                deputy,
                seed: crypto.getRandomValues(new Uint32Array(1))[0],
              }),
            )
          }
        >
          {copy(t, "startMatch")}
        </Button>
      </div>
    </S.Setup>
  );
}
