import { type PointerEvent, type ReactNode, useRef, useState } from "react";
import type { Card } from "../../../../engine/types";
import * as S from "./styles";

export function Hand({
  cards,
  reorder,
  render,
}: {
  cards: readonly Card[];
  reorder: boolean;
  render: (card: Card) => ReactNode;
}) {
  const [order, setOrder] = useState<number[]>([]);
  const [moving, setMoving] = useState<number>();
  const hand = useRef<HTMLDivElement>(null);
  const gesture = useRef<{
    id: number;
    pointer: number;
    start: number;
    moved: boolean;
  }>(null);
  const suppressClick = useRef(false);
  const byId = new Map(cards.map((card) => [card.id, card]));
  const ids = reorder
    ? [
        ...order.filter((id) => byId.has(id)),
        ...cards.map(({ id }) => id).filter((id) => !order.includes(id)),
      ]
    : cards.map(({ id }) => id);

  function axis(event: PointerEvent) {
    return hand.current?.closest('[data-rotated="true"]')
      ? event.clientY
      : event.clientX;
  }

  function move(event: PointerEvent) {
    const drag = gesture.current;
    if (!drag || drag.pointer !== event.pointerId || !hand.current) return;
    if (!drag.moved && Math.abs(axis(event) - drag.start) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      suppressClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setMoving(drag.id);
    }
    const bounds = hand.current.getBoundingClientRect();
    const rotated = Boolean(hand.current.closest('[data-rotated="true"]'));
    const extent = rotated ? bounds.height : bounds.width;
    const start = rotated ? bounds.top : bounds.left;
    const cardWidth = (94 * extent) / hand.current.offsetWidth;
    const step = Math.min(
      cardWidth + (7 * extent) / hand.current.offsetWidth,
      (extent - cardWidth) / Math.max(1, ids.length - 1),
    );
    if (step <= 0) return;
    const next = Math.max(
      0,
      Math.min(ids.length - 1, Math.floor((axis(event) - start) / step)),
    );
    if (ids[next] === drag.id) return;
    const updated = ids.filter((id) => id !== drag.id);
    updated.splice(next, 0, drag.id);
    setOrder(updated);
  }

  function finish() {
    gesture.current = null;
    setMoving(undefined);
  }

  return (
    <S.Hand
      ref={hand}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
      onClickCapture={(event) => {
        if (suppressClick.current) {
          event.stopPropagation();
          suppressClick.current = false;
        }
      }}
    >
      {ids.map((id, index) => {
        const card = byId.get(id);
        if (!card) return null;
        const fraction = index / Math.max(1, ids.length - 1);
        return (
          <S.HandSlot
            key={id}
            data-dragging={moving === id}
            style={{
              left: `min(${index * 101}px, calc(${fraction * 100}% - ${fraction * 94}px))`,
            }}
            onPointerDown={(event) => {
              suppressClick.current = false;
              if (!reorder || event.button !== 0 || !event.isPrimary) return;
              gesture.current = {
                id,
                pointer: event.pointerId,
                start: axis(event),
                moved: false,
              };
            }}
          >
            {render(card)}
          </S.HandSlot>
        );
      })}
    </S.Hand>
  );
}
