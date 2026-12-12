import { type PointerEvent, type ReactNode, useRef, useState } from "react";
import type { Card } from "../../../engine/types";
import { CardFace } from "./CardButton";
import * as S from "./styles";

const cardWidth = 94;
const cardGap = 7;
type Drop = { id: number; index: number; left: number; top: number };
type Gesture = {
  id: number;
  pointer: number;
  x: number;
  y: number;
  grabX: number;
  grabY: number;
};

function localPointer(event: PointerEvent, hand: HTMLDivElement) {
  const bounds = hand.getBoundingClientRect();
  const rotated = Boolean(hand.closest('[data-rotated="true"]'));
  const scale = (rotated ? bounds.height : bounds.width) / hand.offsetWidth;
  return rotated
    ? {
        x: (event.clientY - bounds.top) / scale,
        y: (bounds.right - event.clientX) / scale,
      }
    : {
        x: (event.clientX - bounds.left) / scale,
        y: (event.clientY - bounds.top) / scale,
      };
}

export function Hand({
  cards,
  reorder,
  render,
  onDrag,
}: {
  cards: readonly Card[];
  reorder: boolean;
  render: (card: Card) => ReactNode;
  onDrag: () => void;
}) {
  const [order, setOrder] = useState<number[]>([]);
  const [drop, setDrop] = useState<Drop>();
  const hand = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture>(null);
  const pending = useRef<Drop>(undefined);
  const suppressClick = useRef(false);
  const byId = new Map(cards.map((card) => [card.id, card]));
  const ids = reorder
    ? [
        ...order.filter((id) => byId.has(id)),
        ...cards.map(({ id }) => id).filter((id) => !order.includes(id)),
      ]
    : cards.map(({ id }) => id);
  const arranged = drop ? place(drop) : ids;

  function place(target: Drop) {
    const updated = ids.filter((id) => id !== target.id);
    updated.splice(target.index, 0, target.id);
    return updated;
  }

  function move(event: PointerEvent) {
    const drag = gesture.current;
    const element = hand.current;
    if (!drag || drag.pointer !== event.pointerId || !element) return;
    const { x, y } = localPointer(event, element);
    if (!pending.current) {
      if (Math.hypot(x - drag.x, y - drag.y) < 8) return;
      suppressClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      onDrag();
    }
    const step = Math.min(
      cardWidth + cardGap,
      Math.max(
        1,
        (element.offsetWidth - cardWidth) / Math.max(1, ids.length - 1),
      ),
    );
    const left = x - drag.grabX;
    pending.current = {
      id: drag.id,
      index: Math.max(0, Math.min(ids.length - 1, Math.round(left / step))),
      left,
      top: y - drag.grabY,
    };
    setDrop(pending.current);
  }

  function finish(event: PointerEvent, commit = false) {
    if (gesture.current?.pointer !== event.pointerId) return;
    if (commit && pending.current) setOrder(place(pending.current));
    gesture.current = null;
    pending.current = undefined;
    setDrop(undefined);
  }

  const ghost = drop && byId.get(drop.id);
  return (
    <S.Hand
      data-zone="hand"
      ref={hand}
      data-guide="hand"
      data-reordering={Boolean(drop)}
      onPointerMove={move}
      onPointerUp={(event) => finish(event, true)}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
      onClickCapture={(event) => {
        if (suppressClick.current) {
          event.stopPropagation();
          suppressClick.current = false;
        }
      }}
    >
      {arranged.map((id, index) => {
        const card = byId.get(id);
        if (!card) return null;
        const fraction = index / Math.max(1, ids.length - 1);
        const placeholder = drop?.id === id;
        return (
          <S.HandSlot
            key={id}
            data-drop-slot={placeholder || undefined}
            style={{
              left: `min(${index * (cardWidth + cardGap)}px, calc(${fraction * 100}% - ${fraction * cardWidth}px))`,
            }}
            onPointerDown={(event) => {
              suppressClick.current = false;
              if (
                !reorder ||
                ids.length < 2 ||
                event.button !== 0 ||
                !event.isPrimary ||
                !hand.current
              )
                return;
              const { x, y } = localPointer(event, hand.current);
              gesture.current = {
                id,
                pointer: event.pointerId,
                x,
                y,
                grabX: x - event.currentTarget.offsetLeft,
                grabY: y,
              };
            }}
          >
            {placeholder ? <S.DropSlot aria-hidden="true" /> : render(card)}
          </S.HandSlot>
        );
      })}
      {drop && ghost && (
        <S.DragGhost
          aria-hidden="true"
          data-drag-ghost
          style={{ left: drop.left, top: drop.top }}
        >
          <CardFace card={ghost} />
        </S.DragGhost>
      )}
    </S.Hand>
  );
}
