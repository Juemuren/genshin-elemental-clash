import type { PreviewCard } from "@gec/engine/types";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { text } from "../../../shared/i18n/translator";
import { observeLayout } from "../../../shared/layout/observeLayout";
import symbols from "../../../shared/symbols.json";
import { CardRow, rowWidth } from "../Hand/CardRow";
import * as S from "./styles";

export function SlotRow({
  cards,
  render,
  limit,
  available,
  label,
  activate,
}: {
  cards: PreviewCard[];
  render: (card: PreviewCard, index: number) => ReactNode;
  limit?: number;
  available: boolean;
  label: string;
  activate: () => void;
}) {
  const { t } = useTranslation();
  const row = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = row.current;
    if (!node) return;
    return observeLayout(() => setWidth(node.clientWidth), node);
  }, []);
  const next = cards.length + 1;
  function empty(position?: number) {
    return (
      <S.Empty
        key={position ?? "append"}
        type="button"
        onClick={activate}
        aria-label={
          position === undefined
            ? text(t, "match.distribution.append.action", { label })
            : `${label} · ${position}`
        }
      >
        {position ?? symbols.emptySlot}
      </S.Empty>
    );
  }
  const renderEmptySlots = () => {
    if (limit === undefined) {
      return empty();
    }
    if (limit - next >= 2 && rowWidth(limit) > width) {
      return (
        <>
          {empty(next)}
          <S.More aria-hidden="true">···</S.More>
          {empty(limit)}
        </>
      );
    }
    return Array.from({ length: limit - next + 1 }, (_, i) => next + i).map(
      empty,
    );
  };
  return (
    <S.Row ref={row}>
      {cards.length > 0 && <CardRow cards={cards} render={render} />}
      {available && renderEmptySlots()}
    </S.Row>
  );
}
