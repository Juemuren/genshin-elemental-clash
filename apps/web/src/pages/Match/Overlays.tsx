import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { text } from "../../shared/i18n/translator";
import { observeLayout } from "../../shared/layout/observeLayout";
import { CloseButton } from "../../shared/ui/Button";
import { localBox } from "./overlay-position";
import { SuitText } from "./SuitText";
import * as S from "./styles";
import type { Detail } from "./useDetails";

const regions = [
  {
    id: "equipment",
    title: "match.zone.equipment.label",
    text: "match.help.equipment.description",
  },
  {
    id: "hand",
    title: "match.zone.hand.label",
    text: "match.help.hand.description",
  },
  {
    id: "judge",
    title: "match.zone.judgment.label",
    text: "match.help.judge.description",
  },
  {
    id: "fighter",
    title: "match.help.characterCard.title",
    text: "match.help.fighter.description",
  },
  {
    id: "log",
    title: "match.help.records.title",
    text: "match.help.log.description",
  },
  {
    id: "counters",
    title: "match.help.matchCounters.title",
    text: "match.help.counters.description",
  },
  {
    id: "center",
    title: "match.help.battlefield.title",
    text: "match.help.center.description",
  },
  {
    id: "controls",
    title: "match.help.operations.title",
    text: "match.help.controls.description",
  },
] as const;

export function Help({ close, seat }: { close: () => void; seat: number }) {
  const { t } = useTranslation();
  const [selected, setSelected] =
    useState<(typeof regions)[number]["id"]>("equipment");
  const [spot, setSpot] = useState<ReturnType<typeof localBox>>();
  const layer = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const region = regions.find(({ id }) => id === selected) ?? regions[0];
  useLayoutEffect(() => {
    closeButton.current?.focus();
  }, []);
  useLayoutEffect(() => {
    const overlay = layer.current;
    const board = overlay?.parentElement;
    const player = board?.querySelector<HTMLElement>(
      `[data-view-seat="${seat}"]`,
    );
    const anchor =
      (selected === "center" ? board : player)?.querySelector<HTMLElement>(
        `[data-guide="${selected}"]`,
      ) ?? board?.querySelector<HTMLElement>('[data-guide="center"]');
    if (!overlay || !anchor) return;
    const controls =
      selected === "center"
        ? player?.querySelector<HTMLElement>('[data-guide="controls"]')
        : undefined;
    const update = () => {
      const box = localBox(anchor, overlay);
      if (controls) {
        const limit = localBox(controls, overlay).top - box.top - 6;
        box.height = Math.max(0, Math.min(box.height, limit));
      }
      setSpot(box);
    };
    return observeLayout(
      update,
      overlay,
      anchor,
      ...(controls ? [controls] : []),
    );
  }, [selected, seat]);
  return (
    <S.HelpLayer
      ref={layer}
      role="dialog"
      aria-modal="true"
      aria-label={text(t, "match.help.title")}
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
      }}
    >
      {spot ? (
        <S.Spotlight data-help-highlight={selected} style={spot} />
      ) : (
        <S.HelpShade />
      )}
      <S.HelpNote data-hint-area="compact">
        <S.PanelHeader>
          <h2>{text(t, region.title)}</h2>
          <CloseButton
            ref={closeButton}
            label={text(t, "match.help.dismissHelp.action")}
            onClick={close}
          />
        </S.PanelHeader>
        <p>{text(t, region.text)}</p>
        <S.Tabs>
          {regions.map(({ id, title }) => (
            <button
              type="button"
              key={id}
              aria-pressed={id === selected}
              onClick={() => setSelected(id)}
            >
              {text(t, title)}
            </button>
          ))}
        </S.Tabs>
      </S.HelpNote>
    </S.HelpLayer>
  );
}

export function FloatingDetails({ detail }: { detail: Detail }) {
  const tooltip = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const node = tooltip.current;
    const board = node?.offsetParent;
    const anchor =
      detail.placement === "controls"
        ? (detail.anchor.closest<HTMLElement>('[data-guide="controls"]') ??
          detail.anchor)
        : detail.anchor;
    if (!node || !(board instanceof HTMLElement) || !anchor.isConnected) return;
    const position = () => {
      const box = localBox(anchor, board);
      const left = Math.max(
        8,
        Math.min(
          board.clientWidth - node.offsetWidth - 8,
          box.left + (box.width - node.offsetWidth) / 2,
        ),
      );
      const above = box.top - node.offsetHeight - 8;
      const top =
        above >= 8
          ? above
          : Math.max(
              8,
              Math.min(
                board.clientHeight - node.offsetHeight - 8,
                box.top + box.height + 8,
              ),
            );
      node.style.left = `${left}px`;
      node.style.top = `${top}px`;
      node.style.visibility = "visible";
    };
    const disconnect = observeLayout(position, board, anchor, node);
    board.addEventListener("scroll", position, true);
    return () => {
      disconnect();
      board.removeEventListener("scroll", position, true);
    };
  }, [detail]);
  return (
    <S.Inspector
      ref={tooltip}
      role="tooltip"
      data-compact={detail.placement === "controls" || undefined}
    >
      {detail.header}
      {typeof detail.text === "string" ? (
        <p>
          <SuitText>{detail.text}</SuitText>
        </p>
      ) : (
        detail.text
      )}
    </S.Inspector>
  );
}
