import {
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  useRef,
  useState,
} from "react";
import type { Card } from "../../../engine/types";
import { cardSize } from "../../styles/tokens";
import { CardFace } from "./CardButton";
import * as S from "./styles";

const { width: cardWidth, gap: cardGap } = cardSize;
export function rowWidth(count: number) {
  return Math.max(0, count * (cardWidth + cardGap) - cardGap);
}
function stepFor(width: number, count: number) {
  return Math.min(
    cardWidth + cardGap,
    Math.max(1, (width - cardWidth) / Math.max(1, count - 1)),
  );
}
export function cardIndex(event: PointerEvent, row: HTMLDivElement) {
  const { x } = localPointer(event, row);
  const count = row.childElementCount;
  return Math.max(
    0,
    Math.min(count - 1, Math.floor(x / stepFor(row.offsetWidth, count))),
  );
}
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

export function CardRow({
  onBrowse,
  cards,
  reorder,
  render,
  onDrag,
}: {
  cards: readonly Card[];
  reorder?: boolean;
  onBrowse?: (id: number) => void;
  render: (card: Card, index: number) => ReactNode;
  onDrag?: () => void;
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
      onDrag?.();
    }
    const step = stepFor(element.offsetWidth, ids.length);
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

  const swipe = useRef<{
    pointer: number;
    x: number;
    y: number;
    index?: number;
  }>(null);
  const [browsing, setBrowsing] = useState<number>();
  function endSwipe(event: PointerEvent<HTMLDivElement>, commit = false) {
    const current = swipe.current;
    if (current?.pointer !== event.pointerId) return;
    swipe.current = null;
    setBrowsing(undefined);
    if (current.index === undefined) return;
    if (commit) {
      const { x, y } = localPointer(event, event.currentTarget);
      if (
        x >= 0 &&
        x <= event.currentTarget.offsetWidth &&
        y >= 0 &&
        y <= event.currentTarget.offsetHeight
      )
        onBrowse?.(ids[current.index]);
    }
  }
  const ghost = drop && byId.get(drop.id);
  return (
    <S.CardRow
      data-zone={reorder ? "hand" : undefined}
      data-card-row=""
      data-browsable={onBrowse ? true : undefined}
      style={
        {
          width: reorder ? undefined : rowWidth(cards.length),
          "--card-hit": `min(${cardWidth}px, (100cqw - ${cardWidth}px) / ${Math.max(1, cards.length - 1)})`,
        } as CSSProperties
      }
      onPointerDownCapture={(event) => {
        suppressClick.current = false;
        if (
          !onBrowse ||
          event.pointerType !== "touch" ||
          !event.isPrimary ||
          event.currentTarget.offsetWidth >= rowWidth(cards.length)
        )
          return;
        const { x, y } = localPointer(event, event.currentTarget);
        swipe.current = { pointer: event.pointerId, x, y };
      }}
      onPointerMoveCapture={(event) => {
        const current = swipe.current;
        if (!current || current.pointer !== event.pointerId) return;
        const row = event.currentTarget;
        const { x, y } = localPointer(event, row);
        if (current.index === undefined) {
          if (Math.hypot(x - current.x, y - current.y) < 8) return;
          if (Math.abs(y - current.y) > Math.abs(x - current.x)) {
            swipe.current = null;
            return;
          }
          row.setPointerCapture(event.pointerId);
          onDrag?.();
          suppressClick.current = true;
        }
        current.index = cardIndex(event, row);
        setBrowsing(current.index);
        event.stopPropagation();
      }}
      onPointerUpCapture={(event) => endSwipe(event, true)}
      onPointerCancelCapture={(event) => endSwipe(event)}
      ref={hand}
      data-guide={reorder ? "hand" : undefined}
      data-reordering={Boolean(drop)}
      onPointerMove={move}
      onPointerUp={(event) => finish(event, true)}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
      onClickCapture={(event) => {
        if (suppressClick.current && event.detail) {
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
          <S.CardSlot
            data-browsing={browsing === index || undefined}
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
            {placeholder ? (
              <S.DropSlot aria-hidden="true" />
            ) : (
              render(card, index)
            )}
          </S.CardSlot>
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
    </S.CardRow>
  );
}
