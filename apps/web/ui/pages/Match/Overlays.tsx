import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CloseButton } from "../../components/Button";
import { copy } from "../../i18n";
import { localBox } from "./overlay-position";
import { SuitText } from "./SuitText";
import * as S from "./styles";
import type { Detail } from "./useDetails";

const regions = [
  { id: "equipment", title: "zone.equipment", text: "help.equipment" },
  { id: "hand", title: "zone.hand", text: "help.hand" },
  { id: "judge", title: "zone.judgment", text: "help.judge" },
  { id: "fighter", title: "help.characterCard", text: "help.fighter" },
  { id: "log", title: "help.records", text: "help.log" },
  { id: "counters", title: "help.matchCounters", text: "help.counters" },
  { id: "center", title: "help.battlefield", text: "help.center" },
  { id: "controls", title: "help.operations", text: "help.controls" },
] as const;

export function Help({ close }: { close: () => void }) {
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
    const anchor =
      overlay?.parentElement?.querySelector<HTMLElement>(
        `[data-guide="${selected}"]`,
      ) ??
      overlay?.parentElement?.querySelector<HTMLElement>(
        '[data-guide="center"]',
      );
    if (!overlay || !anchor) return;
    const controls =
      selected === "center"
        ? overlay.parentElement?.querySelector<HTMLElement>(
            '[data-guide="controls"]',
          )
        : undefined;
    const update = () => {
      const box = localBox(anchor, overlay);
      if (controls) {
        const limit = localBox(controls, overlay).top - box.top - 6;
        box.height = Math.max(0, Math.min(box.height, limit));
      }
      setSpot(box);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(overlay);
    observer.observe(anchor);
    if (controls) observer.observe(controls);
    return () => observer.disconnect();
  }, [selected]);
  return (
    <S.HelpLayer
      ref={layer}
      role="dialog"
      aria-modal="true"
      aria-label={copy(t, "help.title")}
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
      }}
    >
      {spot ? (
        <S.Spotlight data-help-highlight={selected} style={spot} />
      ) : (
        <S.HelpShade />
      )}
      <S.HelpNote>
        <S.PanelHeader>
          <h2>{copy(t, region.title)}</h2>
          <CloseButton
            ref={closeButton}
            label={copy(t, "help.dismissHelp")}
            onClick={close}
          />
        </S.PanelHeader>
        <p>{copy(t, region.text)}</p>
        <S.Tabs>
          {regions.map(({ id, title }) => (
            <button
              type="button"
              key={id}
              aria-pressed={id === selected}
              onClick={() => setSelected(id)}
            >
              {copy(t, title)}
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
    position();
    const observer = new ResizeObserver(position);
    observer.observe(board);
    observer.observe(anchor);
    observer.observe(node);
    board.addEventListener("scroll", position, true);
    return () => {
      observer.disconnect();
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
