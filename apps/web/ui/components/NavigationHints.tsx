import type { TFunction } from "i18next";
import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useControls } from "../hooks/controls";
import type { createRouter } from "../hooks/scene";
import { copy } from "../i18n";
import { dialogViewport, floatingWidth } from "../styles/mixins";
import { CommandHints, type HintItem } from "./KeyHint";

type Router = ReturnType<typeof createRouter>;
type Context = NonNullable<ReturnType<Router["context"]>>;

function commands(t: TFunction, state: Context, pad: boolean): HintItem[] {
  const { node, modal, hints, text, editing, inspecting, inserting, back } =
    state;
  const cancel: HintItem = [["back"], copy(t, "common.back")];
  const regions: HintItem = [["prev", "next"], copy(t, "control.region")];
  if (inspecting) return [[["back"], copy(t, "common.close")]];
  if (hints) return hints;
  if (modal?.matches(":popover-open"))
    return [
      [["up", "down"], copy(t, "control.move")],
      modal.matches("[role=tree]") && [
        ["left", "right"],
        copy(t, "control.expand"),
      ],
      [["pick"], copy(t, "control.select")],
      cancel,
    ];
  if (editing && !pad)
    return [[["back"], copy(t, "control.exitEdit")], regions];
  const scroll = node?.matches("[data-scroll],[role=log],textarea[readonly]");
  const grid = !!node?.closest("[data-grid]");
  const keyboard = !!modal?.querySelector("[data-confirm]");
  const detail = node?.matches("[data-inspect],[title],[aria-describedby]");
  function action() {
    if (text) return copy(t, "control.input");
    if (inserting) return copy(t, "control.exchange");
    if (node?.matches("[type=checkbox],[type=radio]"))
      return copy(t, "control.toggle");
    if (node?.matches("[aria-haspopup],a,summary"))
      return copy(t, "control.open");
    return copy(t, "control.select");
  }
  return [
    regions,
    [
      grid ? ["left", "right", "up", "down"] : ["left", "right"],
      copy(t, "control.move"),
    ],
    !!scroll && [["up", "down"], copy(t, "control.scroll")],
    !!node?.matches(
      "button:not(:disabled,[aria-disabled=true]),a,summary,input:not(:disabled,[readonly],[type=range]),textarea:not([readonly])",
    ) && [["pick"], action()],
    !!detail && [["details"], copy(t, "control.details")],
    inserting && [["accept"], copy(t, "control.insert")],
    keyboard && [["accept"], copy(t, "common.confirm")],
    back && cancel,
  ];
}

export function NavigationHints({ router }: { router: Router }) {
  const { hints } = useControls();
  const { t } = useTranslation();
  const panel = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<{
    items: HintItem[];
    modal?: HTMLElement;
    top: boolean;
  }>();
  useLayoutEffect(() => {
    let frame = 0;
    function refresh() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const state = router.context();
        if (!state) return;
        const rect = state.node?.getBoundingClientRect();
        const rotated = panel.current?.closest("[data-rotated=true]");
        const top =
          !!rect &&
          (rotated
            ? rect.left < innerWidth * 0.2
            : rect.bottom > innerHeight * 0.8);
        setView({
          items: commands(t, state, hints === "gamepad"),
          modal: state.modal,
          top,
        });
      });
    }
    const unsubscribe = router.subscribe(refresh);
    refresh();
    return () => {
      unsubscribe();
      cancelAnimationFrame(frame);
    };
  }, [router, hints, t]);
  // 模态框和下拉菜单位于浏览器顶层。提示随顶层变化重新显示，不获取焦点。
  const modal = view?.modal;
  const visible = !!view?.items.some(Boolean);
  useLayoutEffect(() => {
    const node = panel.current;
    if (!visible || !node || modal?.isConnected === false) return;
    node.showPopover();
    return () => node.hidePopover();
  }, [modal, visible]);
  const edge = view?.top ? "-1" : "1";
  return (
    <div
      data-command-hints=""
      popover="manual"
      inert
      ref={panel}
      css={{
        position: "fixed",
        inset: "50% auto auto 50%",
        margin: 0,
        transform: `translate(-50%, -50%) rotate(var(--hint-rotation, 0deg)) translateY(calc(${edge} * (${dialogViewport.height} / 2 - 50% - 6px)))`,
        pointerEvents: "none",
        background: "var(--panel)",
        color: "var(--text)",
        border: "1px solid var(--border)",
        borderRadius: 10,
        boxShadow: "0 2px 12px #0004",
        padding: "6px 12px",
        width: "max-content",
        maxWidth: floatingWidth(1100, 6),
        "&::backdrop": { pointerEvents: "none" },
      }}
    >
      {view && <CommandHints items={view.items} />}
    </div>
  );
}
