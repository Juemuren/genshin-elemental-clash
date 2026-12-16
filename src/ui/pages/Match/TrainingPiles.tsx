import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "../../../application/match";
import type { Card } from "../../../engine/types";
import { Button, IconButton } from "../../components/Button";
import { copy } from "../../i18n";
import { CardButton } from "./CardButton";
import * as D from "./Distribution/styles";
import { FloatingDetails } from "./Overlays";
import * as S from "./styles";
import { useDetails } from "./useDetails";
import { usePileDrag } from "./usePileDrag";

type Zone = "deck" | "discard";
export function TrainingPiles({
  piles,
  locked,
  close,
}: {
  piles: Record<Zone, readonly Card[]>;
  locked: boolean;
  close: () => void;
}) {
  const { t } = useTranslation();
  const busy = useMatch((state) => state.busy);
  const move = useMatch((state) => state.movePileCard);
  const [zone, setZone] = useState<Zone>("deck");
  const [id, select] = useState<number>();
  const details = useDetails();
  const cards = piles[zone];
  const disabled = busy || locked;
  const drag = usePileDrag(
    () => {
      details.clear();
      select(undefined);
    },
    (id, index) => move(zone, id, { kind: "insert", index }),
  );
  const title = copy(t, "pile.management");
  const hint =
    copy(t, zone === "deck" ? "pile.deckOrderHint" : "pile.discardOrderHint") +
    copy(t, "pile.help");
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    panel.current?.focus();
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);
  return (
    <S.PileLayer
      {...details.handlers}
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
      }}
    >
      <D.Panel style={{ height: "100%" }}>
        <D.Heading>
          <h2>{title}</h2>
          <D.Hint
            type="button"
            aria-label={copy(t, "distribution.helpLabel", { label: title })}
            aria-description={hint}
            {...details.bind(hint, true)}
          >
            ?
          </D.Hint>
          {(["deck", "discard"] as const).map((key) => (
            <button
              type="button"
              key={key}
              aria-pressed={zone === key}
              onClick={() => {
                details.clear();
                setZone(key);
                select(undefined);
              }}
            >
              {copy(t, key === "deck" ? "zone.deck" : "zone.discard")} ·{" "}
              {piles[key].length}
            </button>
          ))}
        </D.Heading>
        {cards.length ? (
          <S.PileGrid key={zone} data-pile-grid="" onScroll={details.clear}>
            {cards.map((card, i) => (
              <div key={card.id} data-pile-index={i}>
                <span>{i + 1}</span>
                <D.Cell
                  data-pile-cell=""
                  onPointerDown={(event) => {
                    if (!disabled) drag.begin(event, card.id);
                  }}
                  onClickCapture={(event) => {
                    if (event.detail && drag.suppress.current)
                      event.stopPropagation();
                  }}
                >
                  <CardButton
                    card={card}
                    enabled={!disabled}
                    selected={id === card.id}
                    index={-1}
                    showDetails={details.bind}
                    onClick={() => {
                      if (id === undefined) {
                        select(card.id);
                        return;
                      }
                      if (id !== card.id) {
                        details.clear();
                        move(zone, id, { kind: "swap", index: i });
                      }
                      select(undefined);
                    }}
                  />
                </D.Cell>
              </div>
            ))}
          </S.PileGrid>
        ) : (
          <p>{copy(t, "pile.empty")}</p>
        )}
        <S.Actions>
          <IconButton
            icon={X}
            label={copy(t, "menu.closeReference")}
            type="button"
            onClick={close}
          />
          {disabled ? (
            copy(t, "pile.locked")
          ) : (
            <Button
              type="button"
              disabled={id === undefined}
              variant={id === undefined ? undefined : "primary"}
              onClick={() => {
                if (id !== undefined) move(zone, id, "hand");
                details.clear();
                select(undefined);
              }}
            >
              {copy(t, "pile.take")}
            </Button>
          )}
        </S.Actions>
      </D.Panel>
      {details.detail && <FloatingDetails detail={details.detail} />}
    </S.PileLayer>
  );
}
