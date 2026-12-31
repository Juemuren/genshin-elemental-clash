import type { Action, Offer, PreviewCard, Seat } from "@gec/engine/types";
import { requireAt } from "@gec/engine/types";
import type { HTMLAttributes } from "react";
import { type PointerEvent, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { text } from "../../../shared/i18n/translator";
import { useControls } from "../../../shared/input/controls";
import { itemActions } from "../../../shared/input/item";
import { useCommands } from "../../../shared/input/scene";
import { observeLayout } from "../../../shared/layout/observeLayout";
import type { HintItem } from "../../../shared/ui/KeyHint";
import { cardIndex, rowWidth } from "../Hand/CardRow";
import type { DetailBinding } from "../useDetails";
import {
  accepts,
  describeDistribution,
  distributionPlans,
  placeGroup,
} from "./model";

type Drag = { id: number; x: number; y: number; lane: number; index: number };

export type DistributionProps = {
  seat: Seat;
  cards: PreviewCard[];
  offers: Offer[];
  title: string;
  inspect: DetailBinding;
  clear: () => void;
  submit: (action: Action) => void;
  error?: string;
  inert: boolean;
};
export function useDistribution({
  seat,
  cards,
  offers,
  clear,
  submit,
  inert,
}: DistributionProps) {
  const { t } = useTranslation();
  const plans = distributionPlans(offers);
  const pass = offers.find(
    ({ action }) => action.kind === "answer" && action.option === "pass",
  );
  const { spec } = requireAt(plans, 0, "分配方案");
  const { groupBy } = spec;
  const labels = describeDistribution(t, seat, spec);
  const lanes = spec.lanes.map((lane, i) => {
    const sizes = [
      ...new Set(
        plans.map((plan) => requireAt(plan.spec.lanes, i, "分配区域").count),
      ),
    ].sort((a, b) => a - b);
    return {
      ...lane,
      sizes,
      limit: Math.max(...sizes),
      minimum: Math.min(...sizes),
      label: requireAt(labels.labels, i, "分配区域名称"),
    };
  });
  const [draftGroups, setGroups] = useState<number[][]>(() =>
    lanes.map(() => []),
  );
  const [active, setActive] = useState(0);
  const [drag, setDrag] = useState<Drag>();
  const start = useRef<{ id: number; pointer: number; x: number; y: number }>(
    null,
  );
  const suppress = useRef(false);
  const [order, setSourceOrder] = useState(() => cards.map((c) => c.id));
  const byId = new Map(cards.map((card) => [card.id, card]));
  const sourceOrder = [
    ...order.filter((id) => byId.has(id)),
    ...cards.map((c) => c.id).filter((id) => !order.includes(id)),
  ];
  const refreshed =
    sourceOrder.length !== order.length ||
    sourceOrder.some((id, i) => order[i] !== id);
  if (refreshed) setSourceOrder(sourceOrder);
  const validGroups = lanes.map(
    (_, i) => draftGroups[i]?.filter((id) => byId.has(id)) ?? [],
  );
  const compatible = plans.some((plan) => accepts(plan, validGroups));
  const groups = compatible ? validGroups : lanes.map(() => []);
  if (refreshed || !compatible || groups.length !== draftGroups.length)
    setGroups(groups);
  const remaining = sourceOrder
    .flatMap((id) => byId.get(id) ?? [])
    .filter((c) => !groups.some((group) => group.includes(c.id)));
  const sourceRow = useRef<HTMLDivElement>(null);
  const [sourceWidth, setSourceWidth] = useState<number>();
  useLayoutEffect(() => {
    const row = sourceRow.current;
    if (!row || !navigator.maxTouchPoints) return;
    return observeLayout(() => setSourceWidth(row.clientWidth), row);
  }, []);
  const canBrowse =
    sourceWidth !== undefined && sourceWidth < rowWidth(remaining.length);
  const possible = plans.filter((plan) => accepts(plan, groups));
  const match = !remaining.length ? possible[0]?.offer : undefined;
  const available = lanes.map((_, i) =>
    possible.some(
      (p) =>
        requireAt(p.spec.lanes, i, "分配区域").count >
        requireAt(groups, i, "分配牌组").length,
    ),
  );
  const current = available[active] ? active : available.indexOf(true);

  function previewDrop(id: number, lane: number, index = -1) {
    if (lane < -1 || lane >= lanes.length || !byId.has(id)) return;
    const from = groups.findIndex((group) => group.includes(id));
    if (from === lane) {
      if (index < 0) return;
      const order = lane < 0 ? sourceOrder : groups[lane];
      if (!order) return;
      let target = index;
      if (lane < 0) {
        const card = remaining[index];
        if (!card) return;
        target = order.indexOf(card.id);
      }
      const next = order.filter((value) => value !== id);
      next.splice(target, 0, id);
      return lane < 0
        ? { source: next }
        : { groups: groups.map((group, i) => (i === lane ? next : group)) };
    }
    const active = lane < 0 ? from : lane;
    if (groupBy) {
      const next = placeGroup(plans, groups, id, lane);
      return next === groups ? undefined : { groups: next, active };
    }
    const next = groups.map((group) => group.filter((value) => value !== id));
    if (lane >= 0) {
      const target = next[lane];
      if (!target) return;
      if (target.length === lanes[lane]?.limit) {
        if (index >= target.length) return;
        if (index < 0) return;
        const displaced = target[index];
        if (displaced === undefined) return;
        if (from >= 0)
          requireAt(next, from, "分配牌组").splice(
            requireAt(groups, from, "原始牌组").indexOf(id),
            0,
            displaced,
          );
        target[index] = id;
      } else target.splice(index < 0 ? target.length : index, 0, id);
    }
    if (plans.some((plan) => accepts(plan, next)))
      return { groups: next, active };
  }

  const hover =
    drag && previewDrop(drag.id, drag.lane, drag.index) ? drag : undefined;

  function place(id: number, lane: number, index = -1) {
    clear();
    const result = previewDrop(id, lane, index);
    if (!result) return;
    if (result.source) setSourceOrder(result.source);
    if (result.groups) setGroups(result.groups);
    if (result.active !== undefined) setActive(result.active);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const origin = start.current;
    if (!origin || origin.pointer !== event.pointerId) return;
    const dx = event.clientX - origin.x,
      dy = event.clientY - origin.y;
    if (!suppress.current) {
      if (Math.hypot(dx, dy) < 7) return;
      suppress.current = true;
      clear();
    }
    const cell = event.currentTarget;
    const rotated = cell.closest('[data-rotated="true"]');
    const bounds = cell.getBoundingClientRect();
    const scale = (rotated ? bounds.height : bounds.width) / cell.offsetWidth;
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    const row = hit?.closest<HTMLDivElement>("[data-card-row]");
    setDrag({
      id: origin.id,
      x: (rotated ? dy : dx) / scale,
      y: (rotated ? -dx : dy) / scale,
      lane: Number(
        hit?.closest<HTMLElement>("[data-lane]")?.dataset.lane ?? -2,
      ),
      index: row ? cardIndex(event, row) : -1,
    });
  }

  const controls = useControls();
  const [lane, setLane] = useState(-1);
  const [offset, setOffset] = useState(0);
  const [inspecting, inspectCard] = useState(false);
  const [held, hold] = useState<number>();
  const [notice, warn] = useState<string>();
  if (held !== undefined && (!byId.has(held) || !compatible)) hold(undefined);
  const skip = lane === lanes.length;
  const row = lane < 0 ? remaining.map((c) => c.id) : (groups[lane] ?? []);
  const max = Math.max(
    0,
    row.length -
      (held !== undefined &&
      lane >= 0 &&
      !row.includes(held) &&
      row.length < (lanes[lane]?.limit ?? 0)
        ? 0
        : 1),
  );
  const position = Math.min(offset, max);
  const preview =
    held !== undefined && !skip ? previewDrop(held, lane, position) : undefined;
  const shown = preview?.groups ?? groups;
  const source = (preview?.source ?? sourceOrder)
    .flatMap((id) => byId.get(id) ?? [])
    .filter((c) => !shown.some((group) => group.includes(c.id)));
  const laneOrder = [
    ...(remaining.length || held !== undefined ? [-1] : []),
    ...lanes.flatMap(({ limit }, i) => (limit ? [i] : [])),
    ...(pass && held === undefined ? [lanes.length] : []),
  ];
  if (!laneOrder.includes(lane) && laneOrder[0] !== undefined)
    setLane(laneOrder[0]);
  function confirm() {
    if (match?.action.kind === "answer" && held === undefined)
      submit({ ...match.action, cards: groups.flat() });
  }
  function commandHints(): HintItem[] {
    if (inert) return [];
    if (inspecting) return [[["back"], text(t, "shared.close.action")]];
    return [
      [["prev", "next"], text(t, "app.input.region.action")],
      [["up", "down"], text(t, "app.input.lane.action")],
      max > 0 && [["left", "right"], text(t, "app.input.position.action")],
      (skip || held !== undefined || row.length > 0) && [
        ["pick"],
        text(t, pickLabel()),
      ],
      !skip &&
        row.length > 0 && [["details"], text(t, "app.input.details.action")],
      !!match &&
        held === undefined &&
        !skip && [["accept"], text(t, "match.distribution.confirm.action")],
      [
        ["back"],
        held === undefined
          ? text(t, "match.pause.action")
          : text(t, "shared.cancel.action"),
      ],
    ];
  }
  useCommands(true, {
    scene: "distribution",
    hints: commandHints(),
    run: (key) => {
      if (inert || drag) return;
      warn(undefined);
      clear();
      if (inspecting) {
        inspectCard(false);
        if (key === "back" || key === "details") return;
      }
      if (key === "details") {
        const button = document.querySelector<HTMLElement>(
          "[data-lane] [data-cursor=true] button",
        );
        if (button) {
          itemActions.get(button)?.details();
          inspectCard(true);
        }
        return;
      }
      if (key === "back") {
        if (held !== undefined) {
          const origin = groups.findIndex((g) => g.includes(held));
          setLane(origin);
          setOffset(
            origin < 0
              ? remaining.findIndex((c) => c.id === held)
              : requireAt(groups, origin, "原始牌组").indexOf(held),
          );
          hold(undefined);
        } else controls.menu();
        return;
      }
      if (key === "menu") return controls.menu();
      if (key === "up" || key === "down" || key === "next" || key === "prev") {
        const rows = laneOrder;
        const next =
          rows[
            (rows.indexOf(lane) +
              (key === "up" || key === "prev" ? -1 : 1) +
              rows.length) %
              rows.length
          ];
        if (next === undefined) return;
        setLane(next);
        setOffset(0);
        return;
      }
      if (key === "left" || key === "right") {
        setOffset((position + (key === "left" ? -1 : 1) + max + 1) % (max + 1));
        return;
      }
      if (skip && pass && (key === "accept" || key === "pick"))
        return submit(pass.action);
      if (key === "accept") {
        if (held !== undefined)
          return warn(text(t, "match.distribution.placeFirst.hint"));
        if (!match) return warn(text(t, "match.distribution.finish.hint"));
        return confirm();
      }
      if (key !== "pick") return;
      if (held === undefined) hold(row[position]);
      else if (preview) {
        place(held, lane, position);
        hold(undefined);
      }
    },
    boundary: (key) =>
      !inspecting &&
      lane === (key === "prev" ? laneOrder[0] : laneOrder.at(-1)),
  });
  function pickLabel() {
    if (skip) {
      return "match.selection.skip.action";
    }
    if (held === undefined) {
      return "app.input.take.action";
    }
    return "app.input.drop.action";
  }
  function cardEvents(
    card: PreviewCard,
    lane: number,
    index: number,
  ): HTMLAttributes<HTMLDivElement> {
    return {
      onPointerDown: (event) => {
        hold(undefined);
        setLane(lane);
        setOffset(index);
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget
          .querySelector("button")
          ?.setPointerCapture(event.pointerId);
        suppress.current = false;
        start.current = {
          id: card.id,
          pointer: event.pointerId,
          x: event.clientX,
          y: event.clientY,
        };
      },
      onPointerMove: move,
      onPointerUp: (event) => {
        if (start.current?.pointer !== event.pointerId) return;
        if (drag) place(card.id, drag.lane, drag.index);
        start.current = null;
        setDrag(undefined);
      },
      onLostPointerCapture: () => {
        start.current = null;
        setDrag(undefined);
      },
      onPointerCancel: () => {
        start.current = null;
        setDrag(undefined);
      },
      onClickCapture: (event) => {
        if (suppress.current && event.detail) {
          event.stopPropagation();
          suppress.current = false;
        }
      },
    };
  }
  function reset() {
    hold(undefined);
    setLane(-1);
    setOffset(0);
    setSourceOrder(cards.map((card) => card.id));
    setGroups(lanes.map(() => []));
    setActive(0);
  }
  return {
    t,
    groupBy,
    labels,
    lanes,
    remaining,
    sourceRow,
    canBrowse,
    match,
    current,
    previewDrop,
    hover,
    drag,
    controls,
    lane,
    position,
    notice,
    skip,
    shown,
    source,
    confirm,
    pass,
    available,
    setActive,
    byId,
    sourceOrder,
    held,
    place,
    cardEvents,
    reset,
  };
}
