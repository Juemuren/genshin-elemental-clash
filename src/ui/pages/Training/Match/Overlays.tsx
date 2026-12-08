import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { copy } from "../../../i18n";
import { localBox } from "./overlay-position";
import * as S from "./styles";
import type { Detail } from "./useDetails";

const regions = [
  {
    id: "equipment",
    title: "equipmentZone",
    text: "helpEquipment",
    width: 160,
    anchor: 0,
  },
  { id: "hand", title: "hand", text: "helpHand", width: 188, anchor: 1 },
  {
    id: "judge",
    title: "judgmentZone",
    text: "helpJudge",
    width: 150,
    anchor: 0,
  },
  {
    id: "fighter",
    title: "characterCard",
    text: "helpFighter",
    width: 184,
    anchor: 1,
  },
  { id: "log", title: "records", text: "helpLog", width: 186, anchor: 1 },
  {
    id: "center",
    title: "battlefield",
    text: "helpCenter",
    width: 170,
    anchor: 0.5,
  },
  {
    id: "controls",
    title: "operations",
    text: "helpControls",
    width: 166,
    anchor: 0.5,
  },
] as const;

type Guide = {
  region: (typeof regions)[number];
  box: ReturnType<typeof localBox>;
  labelLeft: number;
  labelTop: number;
};

export function Help({ close }: { close: () => void }) {
  const { t } = useTranslation();
  const [guide, setGuide] = useState<{ mask: string; items: Guide[] }>();
  const layer = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const overlay = layer.current;
    const board = overlay?.parentElement;
    if (!board || !overlay) return;
    overlay.focus();
    const targets = regions.flatMap((region) => {
      const anchor = board.querySelector<HTMLElement>(
        `[data-guide="${region.id}"]`,
      );
      return anchor ? [{ region, anchor }] : [];
    });
    const update = () => {
      const rect = (left: number, top: number, width: number, height: number) =>
        `M ${left} ${top} h ${width} v ${height} h ${-width} Z`;
      const items = targets.map(({ region, anchor }) => {
        const box = localBox(anchor, overlay);
        return {
          region,
          box,
          labelLeft: Math.max(
            6,
            Math.min(
              overlay.clientWidth - region.width - 6,
              box.left + (box.width - region.width) * region.anchor,
            ),
          ),
          labelTop:
            region.id === "log"
              ? box.top + 54
              : region.id === "center"
                ? Math.max(6, box.top - 64)
                : region.id === "controls"
                  ? Math.max(6, box.top - 68)
                  : Math.max(6, box.top - (region.id === "hand" ? 88 : 80)),
        };
      });
      const holes = items.map(({ box }) =>
        rect(box.left, box.top, box.width, box.height),
      );
      setGuide({
        items,
        mask: `path(evenodd, "${[rect(0, 0, overlay.clientWidth, overlay.clientHeight), ...holes].join(" ")}")`,
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(overlay);
    for (const { anchor } of targets) observer.observe(anchor);
    return () => observer.disconnect();
  }, []);
  return (
    <S.HelpLayer
      ref={layer}
      role="dialog"
      aria-modal="true"
      aria-label={copy(t, "help")}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
      }}
    >
      <S.HelpDismiss
        type="button"
        aria-label={copy(t, "dismissHelp")}
        onClick={close}
      />
      {guide && <S.HelpShade style={{ clipPath: guide.mask }} />}
      {guide?.items.map(({ region, box, labelLeft, labelTop }) => (
        <div key={region.id}>
          <S.Spotlight style={box} />
          <S.HelpNote
            style={{ left: labelLeft, top: labelTop, width: region.width }}
          >
            <h2>{copy(t, region.title)}</h2>
            <p>{copy(t, region.text)}</p>
          </S.HelpNote>
        </div>
      ))}
    </S.HelpLayer>
  );
}

export function FloatingDetails({ detail }: { detail: Detail }) {
  const tooltip = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const node = tooltip.current;
    const board = node?.parentElement;
    const anchor = detail.anchor;
    if (!node || !board || !anchor.isConnected) return;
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
    observer.observe(node);
    board.addEventListener("scroll", position, true);
    return () => {
      observer.disconnect();
      board.removeEventListener("scroll", position, true);
    };
  }, [detail]);
  return (
    <S.Inspector ref={tooltip} role="tooltip">
      <p>{detail.text}</p>
    </S.Inspector>
  );
}
