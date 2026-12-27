import { isKnownCard, type Offer, type PreviewCard } from "@gec/engine/types";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { useMatch } from "../../../application/match";
import type { HintItem } from "../../components/KeyHint";
import { type Command, useControls } from "../../hooks/controls";
import {
  adjacent,
  insertCard,
  locate,
  type Position,
} from "../../hooks/regions";
import { useCommands } from "../../hooks/scene";
import { copy, type UiKey } from "../../i18n";
import { cardDetails } from "./CardButton";
import { characterDetails, ruleDetails } from "./EntityDetails";
import type { useInteraction } from "./hooks";
import type { DetailContent, useDetails } from "./useDetails";

type Game = NonNullable<ReturnType<typeof useMatch.getState>["game"]>;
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
  truce?: Offer,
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
  const [moving, carry] = useState<number>();
  const [order, onOrder] = useState<number[]>([]);
  const [memory, remember] = useState<Partial<Record<Area, Position<Item>>>>(
    {},
  );
  const [focus, setFocus] = useState<Area>();
  const [previous, change] = useState(identity);
  const [ending, end] = useState(false);
  const [inspect, inspectObject] = useState(false);
  if (identity !== previous) {
    change(identity);
    carry(undefined);
    setFocus(undefined);
    remember({ hand: memory.hand });
    end(false);
    inspectObject(false);
    details.clear();
  }
  const waiting = state.kind === "waiting";
  const playing = state.kind === "playCard";
  const finish = actions.find((o) => o.label.kind === "endPlay");
  const free = !!finish && !playing && !selectedSkill;
  const multi = playing ? cardPlay.multiTarget : targetOffers.multiTarget;
  const targets = playing ? cardPlay.targets : targetOffers.seats;
  const selected = playing ? cardPlay.selectedTargets : targetOffers.selected;
  const options = actions.filter(
    (o) =>
      o !== finish &&
      o.action.kind !== "play" &&
      targetOffers.matches(o) &&
      !(o.action.kind === "mode" && o.action.option === "offerTruce"),
  );
  const ids = hand.map((c) => c.id);
  const sorted = [
    ...order.filter((id) => ids.includes(id)),
    ...ids.filter((id) => !order.includes(id)),
  ];
  if (moving !== undefined && !sorted.includes(moving)) carry(undefined);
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
  if (free || waiting) add("hand", sorted);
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
  if (!focus && area?.startsWith("row") && previous === identity)
    setFocus(area);
  const items: Item[] = group?.items ?? [];
  const position = area ? memory[area] : undefined;
  const { id, index, stale } = locate(items, position);
  // 同一决策刷新候选时，首次高亮的项也可能消失。确认前先让玩家看到新的焦点。
  if (area && id !== undefined && !position && previous === identity)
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
  function selectCard(value: number, source: Area = "hand") {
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
  function skill(value: string | undefined) {
    if (value === undefined || !available.includes(value)) return;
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
    setFocus(undefined);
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
      : copy(t, "card.faceDownCard");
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
        copy(t, "control.needCards", { counts: view.counts.join(" / ") }),
        anchor,
      );
    } else if (targets.length) details.show(copy(t, "action.pickSeat"), anchor);
    else details.show(copy(t, "control.unavailable"), anchor);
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
  const sameAction =
    singleTarget || area === "ap" || area === "action" || area === "choice";
  const skip =
    option?.label.kind === "skipDraw" ||
    (option?.action.kind === "answer" && option.action.option === "pass");
  let action: UiKey;
  if (singleTarget) {
    action = "action.confirmTarget";
  } else if (skip) {
    action = "action.skip";
  } else if (option?.label.kind === "draw") {
    action = "control.draw";
  } else if (
    choice &&
    view.confirmation.kind === "ready" &&
    view.confirmation.offer === choice
  ) {
    action = "common.confirm";
  } else {
    action = "control.select";
  }
  function commandHints(): HintItem[] {
    if (locked || game.result) return [];
    if (inspect && details.detail) return [[["back"], copy(t, "common.close")]];
    if (ending || leaving)
      return [
        [["pick", "accept"], copy(t, "common.confirm")],
        [["back"], copy(t, "common.cancel")],
      ];
    if (moving !== undefined)
      return [
        [["left", "right"], copy(t, "control.position")],
        [["pick", "accept"], copy(t, "control.drop")],
        [["back"], copy(t, "common.cancel")],
      ];
    const browsing =
      area === "log" ||
      area === "public" ||
      area === "pile" ||
      area === "other";
    return [
      [["prev", "next"], copy(t, "control.region")],
      items.length > 1 && [["left", "right"], copy(t, "control.switch")],
      area === "log" && [["up", "down"], copy(t, "control.scroll")],
      area === "hand" &&
        sorted.length > 1 && [["sort"], copy(t, "control.take")],
      area === "pile" && [["pick"], copy(t, "pile.management")],
      !!canPick &&
        !waiting &&
        area !== "pile" && [
          sameAction ? ["pick", "accept"] : ["pick"],
          copy(t, action),
        ],
      !!content && [["details"], copy(t, "control.details")],
      !browsing &&
        canSubmit &&
        !sameAction && [["accept"], copy(t, "common.confirm")],
      free && [["end"], copy(t, "control.endPlay")],
      [
        ["back"],
        copy(
          t,
          browsing || playing || selectedSkill || picked.length
            ? "common.back"
            : "match.pause",
        ),
      ],
    ];
  }
  useCommands(!game.result && state.kind !== "distribution", {
    scene: "match",
    hints: commandHints(),
    boundary: (key) =>
      !ending &&
      moving === undefined &&
      !leaving &&
      !inspect &&
      (key === "next" ? group === groups.at(-1) : group === groups[0]),
    run: (key) => {
      if (locked) return;
      if ((inspect && details.detail) || (details.detail && key === "back")) {
        details.clear();
        inspectObject(false);
        return;
      }
      details.clear();
      inspectObject(false);
      if (moving !== undefined) {
        if (key === "back" || key === "next" || key === "prev") {
          carry(undefined);
          point("hand", moving);
          if (key === "back") return;
        } else if (key === "pick" || key === "accept" || key === "sort") {
          if (
            area === "hand" &&
            typeof id === "number" &&
            position?.id === id &&
            sorted.includes(moving)
          ) {
            onOrder(insertCard(sorted, moving, sorted.indexOf(id)));
            point("hand", moving);
          }
          carry(undefined);
          return;
        } else if (key !== "left" && key !== "right") return;
      }
      if (key === "sort" && area === "hand" && typeof id === "number") {
        carry(id);
        return;
      }
      if (key === "menu") return menu();
      if (leaving && view.surrender) {
        if (key === "back") requestLeave(false);
        if (key === "accept" || key === "pick") choose(view.surrender);
        return;
      }
      if (ending) {
        if (key === "back") end(false);
        if ((key === "accept" || key === "pick") && finish) {
          end(false);
          view.choose(finish);
        }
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
      if (key === "end" && free) return end(true);
      if (
        !waiting &&
        !playing &&
        !selectedSkill &&
        ["first", "second", "third"].includes(key)
      )
        return skill(
          game.player.skills[["first", "second", "third"].indexOf(key)],
        );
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
        if (!multi) return view.confirmTarget(id);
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
    point,
    order: sorted,
    moving,
    onOrder: (ids: number[]) => {
      carry(undefined);
      onOrder(ids);
    },
    selectCard,
    skill,
    target,
    choose,
    ending,
    end,
    selected,
    multi,
    cursor: active && typeof id === "number" ? id : undefined,
    showHint: (key: Command) =>
      !locked &&
      !waiting &&
      !(key === "accept" && (!canSubmit || sameAction) && !ending) &&
      !(
        ["first", "second", "third"].includes(key) &&
        (playing || selectedSkill)
      ),
  };
}
