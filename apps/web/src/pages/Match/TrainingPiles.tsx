import { cards as cardRules } from "@gec/content/cards";
import type { Card } from "@gec/engine/types";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { tableControls, useMatch } from "../../features/session";
import { entity } from "../../game/messages";
import {
  cardTypeOrder,
  groupedOptions,
} from "../../game/presentation/filter-order";
import { text } from "../../shared/i18n/translator";
import { Button, CloseButton } from "../../shared/ui/Button";
import { Choice } from "../../shared/ui/Choice";
import * as D from "./Distribution/styles";
import { CardButton } from "./Hand/CardButton";
import { FloatingDetails } from "./Overlays";
import * as S from "./styles";
import { useDetails } from "./useDetails";
import { usePileDrag } from "./usePileDrag";

type Zone = "deck" | "discard";
const templates = Object.values(cardRules).map((rule) => rule.template);
const categories = templates.map((item) => [item.类型, item.子类型] as const);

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
  const session = useMatch();
  const controls = tableControls(session);
  const move = controls.kind === "live" ? controls.movePileCard : undefined;
  const busy = session.busy || !move;
  const [zone, setZone] = useState<Zone>("deck");
  const [id, select] = useState<number>();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<
    "" | (typeof categories)[number][number]
  >("");
  const details = useDetails();
  const cards = piles[zone];
  const keyword = query.trim().toLowerCase();
  const matches = cards
    .map((card, index) => ({ card, index }))
    .filter(({ card }) => {
      const template = cardRules[card.kind]?.template;
      if (!template) throw new Error(`训练牌堆缺少模板：${card.kind}`);
      return (
        (!category ||
          template.类型 === category ||
          template.子类型 === category) &&
        (!keyword ||
          entity(t, "cards", card.kind, "name").toLowerCase().includes(keyword))
      );
    });
  function clearSelection() {
    details.clear();
    select(undefined);
  }
  const disabled = busy || locked;
  function insert(source: number, index: number) {
    if (disabled || !cards.some((card) => card.id === source) || !cards[index])
      return;
    move?.(zone, source, { kind: "insert", index });
    clearSelection();
  }
  const drag = usePileDrag(clearSelection, insert);
  const title = text(t, "match.pile.management.title");
  const hint =
    text(
      t,
      zone === "deck"
        ? "match.pile.deckOrderHint.hint"
        : "match.pile.discardOrderHint.hint",
    ) + text(t, "match.pile.help.hint");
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
        if (event.key === "Escape") {
          if (id !== undefined) clearSelection();
          else close();
        }
      }}
    >
      <D.Panel style={{ height: "100%" }}>
        <S.PanelHeader>
          <D.Heading>
            <h2>{title}</h2>
            <D.Hint
              type="button"
              aria-label={text(t, "shared.help.accessibleName", {
                label: title,
              })}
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
                  clearSelection();
                  setZone(key);
                }}
              >
                {text(
                  t,
                  key === "deck"
                    ? "match.zone.deck.label"
                    : "match.zone.discard.label",
                )}{" "}
                · {piles[key].length}
              </button>
            ))}
            <S.PileFilters>
              <input
                type="search"
                aria-label={text(t, "card.search.label")}
                placeholder={text(t, "card.search.label")}
                value={query}
                onChange={(event) => {
                  clearSelection();
                  setQuery(event.target.value);
                }}
              />
              <Choice
                label={text(t, "card.filter.category.label")}
                value={category}
                options={[
                  ["", text(t, "card.filter.category.all.option")],
                  ...groupedOptions(cardTypeOrder, categories, (type) =>
                    entity(t, "cardTypeLabels", type),
                  ),
                ]}
                onChange={(key) => {
                  clearSelection();
                  setCategory(key);
                }}
              />
            </S.PileFilters>
          </D.Heading>
          <CloseButton label={text(t, "shared.close.action")} onClick={close} />
        </S.PanelHeader>
        {matches.length ? (
          <S.PileGrid
            key={`${zone}:${category}:${keyword}`}
            data-pile-grid=""
            data-grid=""
            data-region="cards"
            onScroll={details.clear}
          >
            {matches.map(({ card, index: i }) => (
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
                    insert={id !== undefined ? () => insert(id, i) : undefined}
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
                        move?.(zone, id, { kind: "swap", index: i });
                      }
                      select(undefined);
                    }}
                  />
                </D.Cell>
              </div>
            ))}
          </S.PileGrid>
        ) : (
          <p>
            {text(
              t,
              cards.length
                ? "card.search.noResults.status"
                : "match.pile.empty.status",
            )}
          </p>
        )}
        <S.Actions data-region="take" data-hint-area="">
          {disabled ? (
            text(t, "match.pile.locked.hint")
          ) : (
            <Button
              type="button"
              disabled={id === undefined}
              variant={id === undefined ? undefined : "primary"}
              onClick={() => {
                if (id !== undefined) move?.(zone, id, "hand");
                details.clear();
                select(undefined);
              }}
            >
              {text(t, "match.pile.take.action")}
            </Button>
          )}
        </S.Actions>
      </D.Panel>
      {details.detail && <FloatingDetails detail={details.detail} />}
    </S.PileLayer>
  );
}
