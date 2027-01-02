import { isKnownCard, type Offer, type PreviewCard } from "@gec/engine/types";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Game } from "../../../game/perspective";

import { type TextKey, text } from "../../../shared/i18n/translator";
import { useControls } from "../../../shared/input/controls";
import {
  adjacent,
  insertCard,
  locate,
  type Position,
} from "../../../shared/input/regions";
import { useCommands } from "../../../shared/input/scene";
import type { HintItem } from "../../../shared/ui/KeyHint";
import { characterDetails, ruleDetails } from "../EntityDetails";
import { cardDetails } from "../Hand/CardButton";
import type { useInteraction } from "../interaction/hooks";
import type { DetailContent, useDetails } from "../useDetails";
import { archiveOrder, swapCards } from "./handOrder";

type Area =
  | "hand"
  | "skill"
  | "seat"
  | "ap"
  | "choice"
  | "action"
  | "log"
  | "pile"
  | "other"
  | "public"
  | `row:${string}`;
type Item = string | number;
type Group = { area: Area; items: [Item, ...Item[]] };

type Sorting =
  | { kind: "swap"; from?: number }
  | { kind: "insert"; from: number };

export function useNavigation(
  game: Game,
  view: ReturnType<typeof useInteraction>,
  details: ReturnType<typeof useDetails>,
  hand: PreviewCard[],
  rows: { area: `row:${string}`; cards: PreviewCard[] }[],
  locked: boolean,
  identity: unknown,
  openPile: () => void,
  leaving: boolean,
  requestLeave: (value: boolean) => void,
) {
  const { t } = useTranslation();
  const { enabled, menu } = useControls();
  const {
    state,
    cardPlay,
    targetOffers,
    available,
    selectedSkill,
    picked,
    choices,
    actions,
    selectable,
    apOptions,
    selectedAp,
  } = view;
  const [sorting, carry] = useState<Sorting>();
  const moving = sorting?.from;
  const [order, onOrder] = useState<number[]>([]);
  const [memory, remember] = useState<Partial<Record<Area, Position<Item>>>>(
    {},
  );
  const [focus, setFocus] = useState<Area>();
  const [previous, change] = useState({ identity, seat: game.seat });
  const { ending, finish, free } = view;
  const [inspect, inspectObject] = useState(false);
  if (identity !== previous.identity) {
    change({ identity, seat: game.seat });
    carry(undefined);
    setFocus(undefined);
    if (previous.seat === game.seat) remember({ hand: memory.hand });
    else {
      onOrder([]);
      remember({});
    }
    inspectObject(false);
    details.clear();
  }
  const waiting = state.kind === "waiting";
  const playing = state.kind === "playCard";
  const multi = playing ? cardPlay.multiTarget : targetOffers.multiTarget;
  const targets = playing ? cardPlay.targets : targetOffers.seats;
  const selected = playing ? cardPlay.selectedTargets : targetOffers.selected;
  const { truce, options } = view;
  const ids = hand.map((c) => c.id);
  const sorted = [
    ...order.filter((id) => ids.includes(id)),
    ...ids.filter((id) => !order.includes(id)),
  ];
  if (
    sorting &&
    (sorted.length < 2 || (moving !== undefined && !sorted.includes(moving)))
  )
    carry(undefined);
  const groups: Group[] = [];
  function add(area: Area, [first, ...rest]: Item[]) {
    if (first !== undefined) groups.push({ area, items: [first, ...rest] });
  }
  if (!waiting && !playing && selectedSkill && selectedAp === undefined)
    add("ap", apOptions);
  if (!waiting && !playing && choices.length)
    add(
      "choice",
      choices.map((o) => o.key),
    );
  const materials = selectable?.selection.cards ?? [];
  const readyForTargets =
    !!targets.length &&
    (playing || !selectable || view.counts.includes(picked.length));
  if (readyForTargets)
    add(
      "seat",
      [...targets].sort((a, b) => a - b),
    );
  if (free || waiting || sorting !== undefined) add("hand", sorted);
  else if (!playing && selectable) {
    if (rows.length)
      rows.forEach(({ area, cards }) => {
        add(
          area,
          cards.map((c) => c.id).filter((id) => materials.includes(id)),
        );
      });
    else
      add(
        "hand",
        sorted.filter((id) => materials.includes(id)),
      );
  }
  if (!waiting && !playing && !selectedSkill) {
    if (!free && !view.direct && !view.fixed && !game.activationSkill)
      add(
        "action",
        options.map((o) => o.key),
      );
    add(
      "skill",
      [...new Set([...game.player.skills, ...available])].filter((s) =>
        available.includes(s),
      ),
    );
    if (
      (view.direct || view.fixed || free || game.activationSkill) &&
      !picked.length
    )
      add(
        "action",
        options.map((o) => o.key),
      );
  }
  const primary = groups.length;
  add(
    "public",
    game.fighters.map((_, i) => i),
  );
  add("log", ["log"]);
  if (game.editablePiles) add("pile", ["pile"]);
  if (!waiting && !playing && !selectedSkill && !picked.length)
    add(
      "other",
      [view.surrender, truce].flatMap((o) => (o ? [o.key] : [])),
    );
  const group =
    groups.find((g) => g.area === focus) ?? (primary ? groups[0] : undefined);
  const area = group?.area;
  // 预览行可能整个消失。保留自动聚焦的行，避免下一次按键直接触发“跳过”。
  if (!focus && area?.startsWith("row") && previous.identity === identity)
    setFocus(area);
  const items: Item[] = group?.items ?? [];
  const position = area ? memory[area] : undefined;
  const { id, index, stale } = locate(items, position);
  // 同一决策刷新候选时，首次高亮的项也可能消失。确认前先让玩家看到新的焦点。
  if (area && id !== undefined && !position && previous.identity === identity)
    remember({ ...memory, [area]: { id, index } });
  const active =
    enabled &&
    !locked &&
    !ending &&
    !game.result &&
    state.kind !== "distribution";
  const at = (a: Area, value?: Item) =>
    active && area === a && (value === undefined || id === value);
  function point(a: Area, value: Item | undefined) {
    if (value === undefined) return;
    const index = groups.find((g) => g.area === a)?.items.indexOf(value) ?? 0;
    remember((old) => ({
      ...old,
      [a]: { id: value, index: Math.max(0, index) },
    }));
  }
  function resetForSort() {
    details.clear();
    view.reset();
    setFocus("hand");
    requestLeave(false);
  }
  function selectCard(value: number, source: Area = "hand") {
    if (source === "hand" && sorting !== undefined) {
      details.clear();
      if (!sorted.includes(value)) return;
      point("hand", sorting.from ?? value);
      switch (sorting.kind) {
        case "swap":
          if (sorting.from === undefined) carry({ kind: "swap", from: value });
          else {
            onOrder(swapCards(sorted, sorting.from, value));
            carry({ kind: "swap" });
          }
          break;
        case "insert":
          onOrder(insertCard(sorted, sorting.from, sorted.indexOf(value)));
          carry(undefined);
          break;
        default:
          sorting satisfies never;
      }
      return;
    }
    carry(undefined);
    point(source, value);
    setFocus(source.startsWith("row") && !targets.length ? source : undefined);
    details.clear();
    if (selectable) view.toggle(value);
    else if (
      actions.some((o) => o.action.kind === "play" && o.action.card === value)
    ) {
      remember((old) => ({ ...old, seat: undefined }));
      cardPlay.selectCard(value);
    }
  }
  function skill(value: string) {
    if (!available.includes(value)) return;
    details.clear();
    point("skill", value);
    remember((old) => ({
      ...old,
      seat: undefined,
      ap: undefined,
      choice: undefined,
    }));
    setFocus(undefined);
    view.selectSkill(value);
  }
  function target(value: number) {
    point("seat", value);
    setFocus(undefined);
    view.selectTarget(value);
  }
  function choose(o: Offer) {
    if (o !== finish) setFocus(undefined);
    view.choose(o);
  }
  const card = [...hand, ...rows.flatMap((r) => r.cards)].find(
    (c) => c.id === id,
  );
  const fighter = typeof id === "number" ? game.fighters[id] : undefined;
  const option =
    area === "action" ? options.find((o) => o.key === id) : undefined;
  const choice =
    area === "choice" ? choices.find((o) => o.key === id) : undefined;
  let content: DetailContent | string | undefined;
  if (area === "skill") {
    content = ruleDetails(t, String(id), "skills");
  } else if (
    (area === "seat" || area === "public") &&
    fighter?.character &&
    !fighter.hidden
  ) {
    content = characterDetails(
      t,
      fighter.character,
      fighter.generals?.shown === 3 ? fighter.deputy : undefined,
    );
  } else if ((area === "hand" || area?.startsWith("row")) && card) {
    content = isKnownCard(card)
      ? cardDetails(t, card.kind, card, game.cost(card))
      : text(t, "card.faceDown.name");
  } else {
    content = undefined;
  }
  function explain() {
    const anchor =
      document.querySelector<HTMLElement>("[data-cursor=true]") ??
      document.querySelector<HTMLElement>("[data-guide=controls]");
    if (!anchor) return;
    if (selectable && !view.counts.includes(picked.length)) {
      details.show(
        text(t, "match.selection.needCards.prompt", {
          counts: view.counts.join(" / "),
        }),
        anchor,
      );
    } else if (targets.length)
      details.show(text(t, "match.selection.pickSeat.prompt"), anchor);
    else details.show(text(t, "app.input.unavailable.hint"), anchor);
  }
  const confirm = () => (playing ? cardPlay.confirm() : view.confirm());
  const canSubmit = playing
    ? cardPlay.ready
    : view.confirmation.kind === "ready";
  const canPick =
    area === "hand"
      ? !!selectable ||
        actions.some((o) => o.action.kind === "play" && o.action.card === id)
      : area && area !== "public" && area !== "log";
  const singleTarget = area === "seat" && !multi;
  const sameAction = area === "ap" || area === "action" || area === "choice";
  const skip =
    option?.label.kind === "skipDraw" ||
    (option?.action.kind === "answer" && option.action.option === "pass");
  function commandHints(): HintItem[] {
    if (locked || game.result) return [];
    if (inspect && details.detail)
      return [[["back"], text(t, "shared.close.action")]];
    if (ending || leaving)
      return [
        [["accept"], text(t, "shared.confirm.action")],
        [["back"], text(t, "shared.cancel.action")],
      ];
    if (moving !== undefined)
      return [
        [["left", "right"], text(t, "app.input.position.action")],
        [["pick", "accept"], text(t, "app.input.drop.action")],
        [["back"], text(t, "shared.cancel.action")],
      ];
    let action: TextKey;
    if (skip) {
      action = "match.selection.skip.action";
    } else if (option?.label.kind === "draw") {
      action = "match.draw.action";
    } else if (
      choice &&
      view.confirmation.kind === "ready" &&
      view.confirmation.offer === choice
    ) {
      action = "shared.confirm.action";
    } else {
      action = "app.input.select.action";
    }
    const browsing =
      area === "log" ||
      area === "public" ||
      area === "pile" ||
      area === "other";
    return [
      [["prev", "next"], text(t, "app.input.region.action")],
      items.length > 1 && [
        ["left", "right"],
        text(t, "app.input.switch.action"),
      ],
      area === "log" && [["up", "down"], text(t, "app.input.scroll.action")],
      area === "hand" &&
        sorted.length > 1 && [["sort"], text(t, "app.input.take.action")],
      area === "pile" && [["pick"], text(t, "match.pile.management.title")],
      !!canPick &&
        !waiting &&
        area !== "pile" && [
          sameAction ? ["pick", "accept"] : ["pick"],
          text(t, action),
        ],
      !!content && [["details"], text(t, "app.input.details.action")],
      !browsing &&
        (singleTarget || canSubmit) &&
        !sameAction && [
          ["accept"],
          text(
            t,
            singleTarget
              ? "match.selection.confirmTarget.action"
              : "shared.confirm.action",
          ),
        ],
      free && [["end"], text(t, "match.phase.play.end.action")],
      [
        ["back"],
        browsing || playing || selectedSkill || picked.length
          ? text(t, "shared.back.action")
          : text(t, "match.pause.action"),
      ],
    ];
  }
  useCommands(!game.result && state.kind !== "distribution", {
    scene: "match",
    hints: commandHints(),
    boundary: (key) =>
      !ending &&
      sorting === undefined &&
      !leaving &&
      !inspect &&
      (key === "next" ? group === groups.at(-1) : group === groups[0]),
    run: (key) => {
      if (locked) return;
      if (ending) {
        if (key === "back") view.cancelEnd();
        if (key === "accept") view.confirmEnd();
        return;
      }
      if ((inspect && details.detail) || (details.detail && key === "back")) {
        details.clear();
        inspectObject(false);
        return;
      }
      details.clear();
      inspectObject(false);
      if (sorting !== undefined) {
        if (key === "back" || key === "next" || key === "prev") {
          carry(undefined);
          point("hand", moving);
          if (key === "back") return;
        } else if (key === "pick" || key === "accept" || key === "sort") {
          if (area === "hand" && typeof id === "number" && position?.id === id)
            selectCard(id);
          else carry(undefined);
          return;
        } else if (key !== "left" && key !== "right") return;
      }
      if (key === "sort" && area === "hand" && typeof id === "number") {
        carry({ kind: "insert", from: id });
        return;
      }
      if (key === "menu") return menu();
      if (leaving && view.surrender) {
        if (key === "back") requestLeave(false);
        if (key === "accept") choose(view.surrender);
        return;
      }
      if (key === "back") {
        if (focus && groups.slice(primary).some((g) => g.area === focus)) {
          setFocus(undefined);
          return;
        }
        setFocus(undefined);
        if (playing) cardPlay.cancel();
        else if (
          area === "seat" &&
          picked.length &&
          !("targets" in state && state.targets?.length)
        )
          setFocus(
            groups.find((g) => g.area === "hand" || g.area.startsWith("row"))
              ?.area,
          );
        else if (!view.undo()) menu();
        return;
      }
      if (key === "end" && free) return view.requestEnd();
      if (key === "details" && content) {
        const anchor = document.querySelector<HTMLElement>(
          '[data-cursor="true"]',
        );
        if (anchor) {
          inspectObject(true);
          details.show(content, anchor);
        }
        return;
      }
      if (key === "next" || key === "prev" || key === "up" || key === "down") {
        if (area === "log" && (key === "up" || key === "down")) {
          document
            .querySelector('[data-guide="log"] [role=log]')
            ?.scrollBy(0, key === "up" ? -80 : 80);
          return;
        }
        const cycle =
          key === "next" || key === "prev" ? groups : groups.slice(0, primary);
        const next = adjacent(
          cycle,
          group,
          key === "next" || key === "down" ? 1 : -1,
        );
        if (next) setFocus(next.area);
        return;
      }
      if (key === "left" || key === "right") {
        if (area) point(area, adjacent(items, id, key === "right" ? 1 : -1));
        return;
      }
      if (key !== "pick" && key !== "accept") return;
      if (focus && focus !== area) {
        setFocus(area);
        return;
      }
      if (area && id !== undefined && stale) {
        point(area, id);
        return;
      }
      if (area === "other") {
        if (id === view.surrender?.key) requestLeave(true);
        else if (truce && id === truce.key) choose(truce);
        return;
      }
      if (area === "pile") return openPile();
      if (area === "public" || area === "log" || waiting) return;
      if (area === "seat" && typeof id === "number") {
        if (!multi && key === "accept") return view.confirmTarget(id);
        if (key === "pick") return target(id);
      }
      if (key === "accept" && canSubmit && area !== "choice") return confirm();
      if (area === "action" && option) return choose(option);
      if (area === "choice" && choice) {
        if (
          view.confirmation.kind === "ready" &&
          view.confirmation.offer === choice
        )
          return confirm();
        view.selectChoice(choice.key);
        return;
      }
      if (area === "ap" && typeof id === "number") {
        setFocus(undefined);
        view.selectAp(id);
        return;
      }
      if (area === "skill") return skill(String(id));
      if (
        key === "pick" &&
        typeof id === "number" &&
        (area === "hand" || area?.startsWith("row"))
      ) {
        if (
          !materials.includes(id) &&
          !actions.some(
            (offer) => offer.action.kind === "play" && offer.action.card === id,
          )
        )
          return explain();
        return selectCard(id, area);
      }
      if (key === "accept" && !canSubmit) return explain();
      if (!area) confirm();
    },
  });
  return {
    at,
    selectAp(count: number) {
      details.clear();
      point("ap", count);
      view.selectAp(count);
    },
    selectChoice(key: string) {
      details.clear();
      point("choice", key);
      view.selectChoice(key);
    },
    order: sorted,
    moving,
    swapping: sorting?.kind === "swap",
    toggleSort() {
      resetForSort();
      carry(sorting?.kind === "swap" ? undefined : { kind: "swap" });
    },
    autoSort() {
      resetForSort();
      carry(undefined);
      onOrder(archiveOrder(game.player.hand));
    },
    onOrder: (ids: number[]) => {
      carry(undefined);
      onOrder(ids);
    },
    selectCard,
    skill,
    target,
    choose,
    ending,
    selected,
    multi,
    cursor: active && typeof id === "number" ? id : undefined,
  };
}
