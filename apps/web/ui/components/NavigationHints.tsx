import type { TFunction } from "i18next";
import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useControls } from "../hooks/controls";
import type { createRouter } from "../hooks/scene";
import { copy } from "../i18n";
import { CommandHints, type HintItem, KeyHint } from "./KeyHint";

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

function menuKey(button: Element, command: "pick" | "back") {
  return createPortal(
    <span
      inert
      css={{
        position: "absolute",
        [command === "pick" ? "right" : "left"]: 10,
        top: "50%",
        transform: "translateY(-50%)",
        letterSpacing: 0,
      }}
    >
      <KeyHint command={command} />
    </span>,
    button,
  );
}

function MenuHints({ state, menu }: { state: Context; menu: HTMLElement }) {
  const { t } = useTranslation();
  const { node, modal, back } = state;
  const pick =
    node?.matches("button:enabled") && node.closest("[data-region=menu],dialog")
      ? node
      : undefined;
  const cancel = modal?.querySelector<HTMLElement>("[data-cancel]");
  return (
    <>
      {createPortal(
        <span
          data-command-hints=""
          inert
          css={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            fontSize: 13,
            letterSpacing: 0,
          }}
        >
          <KeyHint command={pick ? "up" : "left"} />
          <KeyHint command={pick ? "down" : "right"} />
          {copy(t, "control.move")}
          {!cancel && (
            <>
              <KeyHint command="prev" />/<KeyHint command="next" />
              {copy(t, "control.region")}
            </>
          )}
          {!pick && (
            <>
              <KeyHint command="pick" />
              {copy(t, "control.select")}
            </>
          )}
          {!cancel && back && (
            <>
              <KeyHint command="back" />
              {copy(t, "common.back")}
            </>
          )}
        </span>,
        menu,
      )}
      {pick && menuKey(pick, "pick")}
      {cancel && menuKey(cancel, "back")}
    </>
  );
}

export function NavigationHints({
  router,
  inlineOnly,
}: {
  router: Router;
  inlineOnly: boolean;
}) {
  const { hints } = useControls();
  const { t } = useTranslation();
  const [view, setView] = useState<{ state: Context; host?: HTMLElement }>();
  useLayoutEffect(() => {
    let frame = 0;
    function refresh() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const state = router.context();
        if (!state) return;
        // 下拉菜单只接管命令，沿用所在面板的提示区。
        const dialog = state.modal?.closest<HTMLElement>(
          "dialog[open],[role=dialog],[role=alertdialog]",
        );
        setView({
          state,
          host:
            dialog?.querySelector<HTMLElement>("[data-hint-host]") ??
            dialog ??
            undefined,
        });
      });
    }
    const unsubscribe = router.subscribe(refresh);
    refresh();
    return () => {
      unsubscribe();
      cancelAnimationFrame(frame);
    };
  }, [router]);
  if (!view) return null;
  const { state } = view;
  if (state.menu) return <MenuHints state={state} menu={state.menu} />;
  const confirm =
    !state.editing && !state.inspecting && (state.pickerConfirm || state.start);
  const host = view.host;
  const bar = (
    <div
      data-command-hints=""
      inert
      css={{
        containerType: "inline-size",
        minWidth: 0,
        alignSelf: "stretch",
        justifySelf: "stretch",
        display: "grid",
        alignItems: "center",
        pointerEvents: "none",
        color: "var(--text)",
        ...(host && {
          flexShrink: 0,
          borderTop: "1px solid var(--border)",
          padding: "6px 8px",
          position: "relative",
          background: "var(--panel)",
        }),
      }}
    >
      <CommandHints items={commands(t, state, hints === "gamepad")} />
    </div>
  );
  return (
    <>
      {!inlineOnly && (host ? createPortal(bar, host) : bar)}
      {confirm &&
        createPortal(
          <span inert css={{ marginLeft: 8, letterSpacing: 0 }}>
            <KeyHint command="accept" />
          </span>,
          confirm,
        )}
    </>
  );
}
