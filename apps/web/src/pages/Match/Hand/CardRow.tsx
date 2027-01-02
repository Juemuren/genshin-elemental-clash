import type { PreviewCard } from "@gec/engine/types";
import {
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useControls } from "../../../shared/input/controls";
import { insertCard } from "../../../shared/input/regions";
import { observeLayout } from "../../../shared/layout/observeLayout";
import { stageTouchSize } from "../../../shared/styles/mixins";
import { cardSize } from "../../../shared/styles/tokens";
import { localPointer } from "../navigation/localPointer";
import * as S from "../styles";
import { CardFace } from "./CardButton";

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
  scrolling?: boolean;
};

export function CardRow({
  onBrowse,
  cards,
  reorder,
  moving,
  cursor,
  onOrder,
  render,
  onDrag,
}: {
  cards: readonly PreviewCard[];
  reorder?: number[];
  moving?: number;
  cursor?: number;
  onOrder?: (ids: number[]) => void;
  onBrowse?: (id: number) => void;
  render: (card: PreviewCard, index: number) => ReactNode;
  onDrag?: () => void;
}) {
  const { navigating } = useControls();
  const [drop, setDrop] = useState<Drop>();
  const hand = useRef<HTMLDivElement>(null);
  const previous = useRef(reorder);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = reorder;
    const row = hand.current;
    if (
      !row ||
      !before ||
      !reorder ||
      before.length !== reorder.length ||
      before.every((id, i) => reorder[i] === id) ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const positions = new Map(before.map((id, i) => [id, i]));
    if (reorder.some((id) => !positions.has(id))) return;
    // 使用牌列本地坐标，舞台缩放和竖屏旋转由父层统一处理。
    const slots = row.querySelectorAll<HTMLElement>("[data-card-position]");
    const offsets = Array.from(slots, (slot) => slot.offsetLeft);
    slots.forEach((slot, index) => {
      const id = reorder[index];
      const from = id === undefined ? undefined : positions.get(id);
      const start = from === undefined ? undefined : offsets[from];
      const end = offsets[index];
      if (start === undefined || end === undefined || start === end) return;
      slot.animate(
        [{ translate: `${start - end}px 0` }, { translate: "0 0" }],
        { duration: 260, easing: "cubic-bezier(.22,.8,.25,1)" },
      );
    });
  }, [reorder]);
  const gesture = useRef<Gesture>(null);
  const pending = useRef<Drop>(undefined);
  const suppressClick = useRef(false);
  const byId = new Map(cards.map((card) => [card.id, card]));
  const ids = reorder ?? cards.map((card) => card.id);
  const arranged = drop ? place(drop) : ids;
  function place(target: Drop) {
    return insertCard(ids, target.id, target.index);
  }
  function move(event: PointerEvent) {
    const drag = gesture.current;
    const element = hand.current;
    if (!drag || drag.pointer !== event.pointerId || !element) return;
    const { x, y } = localPointer(event, element);
    const viewport = element.parentElement;
    if (!pending.current && !drag.scrolling) {
      if (Math.hypot(x - drag.x, y - drag.y) < 8) return;
      // 手牌溢出时横滑浏览，先纵向提起再拖动排序。手势方向按舞台坐标判断。
      drag.scrolling =
        event.pointerType === "touch" &&
        !!viewport &&
        viewport.scrollWidth > viewport.clientWidth &&
        Math.abs(x - drag.x) > Math.abs(y - drag.y);
      suppressClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      onDrag?.();
    }
    if (drag.scrolling && viewport) {
      // x 相对随滚动移动的牌列，差值已经扣除了此前的滚动量。
      viewport.scrollLeft += drag.x - x;
      return;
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
    if (commit && pending.current) {
      const next = place(pending.current);
      // 拖动预览已把牌移到落点，不重复播放位移动画。
      previous.current = next;
      onOrder?.(next);
    }
    gesture.current = null;
    pending.current = undefined;
    setDrop(undefined);
  }

  const swipe = useRef<{
    pointer: number;
    x: number;
    y: number;
    id?: number;
  }>(null);
  const [browsing, setBrowsing] = useState<number>();
  function endSwipe(event: PointerEvent<HTMLDivElement>, commit = false) {
    const current = swipe.current;
    if (current?.pointer !== event.pointerId) return;
    swipe.current = null;
    setBrowsing(undefined);
    if (current.id === undefined) return;
    if (commit) {
      const { x, y } = localPointer(event, event.currentTarget);
      if (
        x >= 0 &&
        x <= event.currentTarget.offsetWidth &&
        y >= 0 &&
        y <= event.currentTarget.offsetHeight &&
        ids.includes(current.id)
      )
        onBrowse?.(current.id);
    }
  }
  useLayoutEffect(() => {
    const row = hand.current;
    const viewport = row?.parentElement;
    if (!row || !viewport || !reorder || cursor === undefined) return;
    const slot = row.querySelector<HTMLElement>('[data-cursor="true"]');
    if (!slot) return;
    return observeLayout(
      () => {
        if (viewport.scrollWidth > viewport.clientWidth)
          slot.scrollIntoView({ block: "nearest", inline: "nearest" });
      },
      row,
      viewport,
    );
  }, [reorder, cursor]);
  const ghost = drop && byId.get(drop.id);
  return (
    <S.CardRow
      data-zone={reorder ? "hand" : undefined}
      data-card-row=""
      data-browsable={onBrowse ? true : undefined}
      style={
        {
          width: reorder ? undefined : rowWidth(cards.length),
          "--hand-width": `calc(${cardWidth}px + ${Math.max(0, cards.length - 1)} * ${stageTouchSize})`,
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
        if (current.id === undefined) {
          if (Math.hypot(x - current.x, y - current.y) < 8) return;
          if (Math.abs(y - current.y) > Math.abs(x - current.x)) {
            swipe.current = null;
            return;
          }
          row.setPointerCapture(event.pointerId);
          onDrag?.();
          suppressClick.current = true;
        }
        current.id = ids[cardIndex(event, row)];
        setBrowsing(current.id);
        event.stopPropagation();
      }}
      onPointerUpCapture={(event) => endSwipe(event, true)}
      onPointerCancelCapture={(event) => endSwipe(event)}
      ref={hand}
      data-reordering={Boolean(drop)}
      onPointerMove={move}
      onPointerUp={(event) => finish(event, true)}
      onPointerCancel={finish}
      onLostPointerCapture={(event) => {
        // 触摸从卡槽转交牌列捕获时，卡槽的丢失事件也会冒泡到牌列。
        if (event.target === event.currentTarget) finish(event);
      }}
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
            data-moving={moving !== undefined && moving === id}
            data-cursor={cursor === id}
            data-card-position={index + 1}
            data-browsing={
              browsing === id || (navigating && cursor === id) || undefined
            }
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
