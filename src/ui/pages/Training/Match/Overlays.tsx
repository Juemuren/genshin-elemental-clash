import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { copy } from "../../../i18n";
import { type Detail, localBox } from "./overlay-position";
import * as S from "./styles";

const steps = [
  ["equipment", "equipmentZone", "helpEquipment"],
  ["hand", "hand", "helpHand"],
  ["judge", "judgmentZone", "helpJudge"],
  ["fighter", "characterCard", "helpFighter"],
  ["log", "log", "helpLog"],
] as const;

export function Help({
  close,
  inspect,
  inspecting,
}: {
  close: () => void;
  inspect: () => void;
  inspecting: boolean;
}) {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const [box, setBox] = useState<ReturnType<typeof localBox>>();
  const layer = useRef<HTMLDivElement>(null);
  const [target, title, text] = steps[step];
  useLayoutEffect(() => {
    const container = layer.current?.parentElement;
    if (!container) return;
    const anchor = container.querySelector<HTMLElement>(
      `[data-guide="${target}"]`,
    );
    if (!anchor) return;
    const update = () => setBox(localBox(anchor, container));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(container);
    observer.observe(anchor);
    return () => observer.disconnect();
  }, [target]);
  return (
    <S.HelpLayer
      ref={layer}
      role="dialog"
      aria-modal="true"
      aria-label={copy(t, "help")}
    >
      {box && <S.Spotlight style={box} />}
      <S.HelpSheet>
        <h2>{copy(t, title)}</h2>
        <p>{copy(t, text)}</p>
        <S.Tabs>
          {steps.map(([id, label], index) => (
            <button
              type="button"
              key={id}
              aria-pressed={index === step}
              onClick={() => setStep(index)}
            >
              {copy(t, label)}
            </button>
          ))}
        </S.Tabs>
        <S.Tabs>
          <button type="button" onClick={inspect}>
            {copy(t, inspecting ? "stopInspect" : "touchInspect")}
          </button>
          <button type="button" onClick={close}>
            {copy(t, "closeHelp")}
          </button>
        </S.Tabs>
      </S.HelpSheet>
    </S.HelpLayer>
  );
}

export function FloatingDetails({
  detail,
  close,
}: {
  detail: Detail;
  close: () => void;
}) {
  const { t } = useTranslation();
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
    <S.Inspector
      ref={tooltip}
      data-pinned={detail.pinned}
      role={detail.pinned ? undefined : "tooltip"}
    >
      <p>{detail.text}</p>
      {detail.pinned && (
        <button type="button" onClick={close}>
          {copy(t, "closeDetails")}
        </button>
      )}
    </S.Inspector>
  );
}
