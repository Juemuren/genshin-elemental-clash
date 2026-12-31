import type { TFunction } from "i18next";
import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { ExactProps } from "../shared/exactProps";
import { text } from "../shared/i18n/translator";
import { useControls } from "../shared/input/controls";
import type { createRouter } from "../shared/input/scene";
import {
  CommandHints,
  type HintItem,
  KeyGroup,
  KeyHint,
} from "../shared/ui/KeyHint";

type Router = ReturnType<typeof createRouter>;
type Context = NonNullable<ReturnType<Router["context"]>>;

function showRegionHint(state: Context) {
  if (state.modal) return (state.regionCount ?? 0) > 1;
  return state.root.dataset.scene !== "result";
}

function commands(t: TFunction, state: Context, pad: boolean): HintItem[] {
  const {
    node,
    modal,
    hints,
    text: isTextInput,
    editing,
    inspecting,
    inserting,
    back,
  } = state;
  const cancel: HintItem = [["back"], text(t, "shared.back.action")];
  const regions: HintItem = showRegionHint(state) && [
    ["prev", "next"],
    text(t, "app.input.region.action"),
  ];
  if (inspecting) return [[["back"], text(t, "shared.close.action")]];
  if (hints) return hints;
  if (editing && !pad)
    return [[["back"], text(t, "app.input.exitEdit.action")], regions];
  const scroll = node?.matches("[data-scroll],[role=log],textarea[readonly]");
  const grid = !!node?.closest("[data-grid]");
  const keyboard = !!modal?.querySelector("[data-confirm]");
  const detail = node?.matches("[data-inspect],[title],[aria-describedby]");
  function action() {
    if (isTextInput) return text(t, "app.input.edit.action");
    if (inserting) return text(t, "app.input.exchange.action");
    if (node?.matches("[type=checkbox],[type=radio]"))
      return text(t, "app.input.toggle.action");
    if (node?.matches("[aria-haspopup],a,summary"))
      return text(t, "app.input.open.action");
    return text(t, "app.input.select.action");
  }
  return [
    regions,
    [
      grid ? ["left", "right", "up", "down"] : ["left", "right"],
      text(t, "app.input.move.action"),
    ],
    !!scroll && [["up", "down"], text(t, "app.input.scroll.action")],
    !!node?.matches(
      "button:not(:disabled,[aria-disabled=true]),a,summary,input:not(:disabled,[readonly],[type=range]),textarea:not([readonly])",
    ) && [["pick"], action()],
    !!detail && [["details"], text(t, "app.input.details.action")],
    inserting && [["accept"], text(t, "app.input.insert.action")],
    keyboard && [["accept"], text(t, "shared.confirm.action")],
    back && cancel,
  ];
}

// 按钮文案会随决策变化，键帽使用独立的空节点，避免文案更新清除 Portal。
function keySlot(button: Element) {
  return button.querySelector<HTMLElement>(":scope > [data-key-slot]");
}
function menuKey(button: Element, command: "pick" | "back") {
  const slot = keySlot(button);
  if (!slot) return null;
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
    slot,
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
          <KeyGroup keys={pick ? ["up", "down"] : ["left", "right"]} />
          {text(t, "app.input.move.action")}
          {!cancel && showRegionHint(state) && (
            <>
              <KeyHint command="prev" />/<KeyHint command="next" />
              {text(t, "app.input.region.action")}
            </>
          )}
          {!pick && (
            <>
              <KeyHint command="pick" />
              {text(t, "app.input.select.action")}
            </>
          )}
          {!cancel && back && (
            <>
              <KeyHint command="back" />
              {text(t, "shared.back.action")}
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

// 场景声明按键所在的控件，未单独指定的命令留在该场景的操作区。
function placement(state: Context) {
  const { root, scene } = state;
  // 大厅在对局中仍挂载，隐藏页面和下层弹窗不能接收提示。
  const targets = [
    ...root.querySelectorAll<HTMLElement>("[data-hint-area],[data-hint-keys]"),
  ].filter((node) => !node.closest("[hidden],[inert],dialog:not([open])"));
  const fallback = targets.find((node) => node.hasAttribute("data-hint-area"));

  if (!fallback) return;
  const slots = new Map<string, HTMLElement>();
  for (const node of targets) {
    if (scene === "playback" && !state.hints) continue;
    if (node.matches(":disabled") && scene !== "playback") continue;
    for (const key of node.dataset.hintKeys?.split(" ") ?? [])
      slots.set(key, node);
  }
  if (
    state.node instanceof HTMLButtonElement &&
    state.node.matches(":enabled") &&
    state.node.closest("[data-region=seats],[data-region=start]") &&
    state.node !== state.start
  ) {
    slots.set("pick", state.node);
  }
  return { fallback, slots };
}

function localHints(
  layout: NonNullable<ReturnType<typeof placement>>,
  items: HintItem[],
  inlineOnly: boolean,
) {
  const groups = new Map<HTMLElement, HintItem[]>();
  for (const item of items) {
    if (!item) continue;
    const slot = layout.slots.get(item[0][0] ?? "") ?? layout.fallback;
    const group = groups.get(slot) ?? [];
    group.push(item);
    groups.set(slot, group);
  }
  return Array.from(groups, ([slot, group]) => {
    const key =
      slot === layout.fallback ? "default" : (slot.dataset.hintKeys ?? "pick");
    const target = slot.matches("button") ? keySlot(slot) : slot;
    if (!target) return null;
    if (slot.matches("button,[data-keys-only]"))
      return createPortal(
        <span
          data-command-hints=""
          aria-hidden="true"
          inert
          css={{ marginLeft: 6, letterSpacing: 0, whiteSpace: "nowrap" }}
        >
          {group.map(
            (item) =>
              item && <KeyGroup key={item[0].join("-")} keys={item[0]} />,
          )}
        </span>,
        target,
        key,
      );
    if (inlineOnly) return null;
    return createPortal(<CommandHints items={group} />, slot, key);
  });
}

function cursorReading(t: TFunction, { node, hints }: Context) {
  if (!node || !hints) return "";
  const item =
    node.querySelector("[data-target-button], button[data-nav-id]") ?? node;
  const pressed = item.getAttribute("aria-pressed");
  const position = node
    .closest("[data-card-position]")
    ?.getAttribute("data-card-position");
  const actions = hints.flatMap((hint) =>
    hint && (hint[0].includes("pick") || hint[0].includes("accept"))
      ? [hint[1]]
      : [],
  );
  const label =
    node.getAttribute("data-cursor-label") ??
    item.getAttribute("aria-label") ??
    (item.textContent?.trim() || item.querySelector("img")?.alt);
  return [
    node.closest("[data-lane]")?.getAttribute("aria-label"),
    position &&
      text(t, "match.hand.position.label", { position: Number(position) }),
    node.matches("[data-guide=log]") ? text(t, "match.info.log.label") : label,
    node.querySelector("[data-point=HP]")?.getAttribute("aria-label"),
    pressed !== null &&
      text(
        t,
        pressed === "true"
          ? "app.input.selected.status"
          : "app.input.unselected.status",
      ),
    item.matches(":disabled,[aria-disabled=true]") &&
      text(t, "app.input.disabled.status"),
    ...actions,
  ]
    .filter(Boolean)
    .join("，");
}

function CursorReading({ text }: { text: string }) {
  // 新弹窗内先挂载空的播报区，等浏览器建立无障碍节点后再写入首项。
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div
      data-cursor-reading=""
      role="status"
      aria-live="polite"
      aria-atomic="true"
      css={{
        position: "absolute",
        width: 1,
        height: 1,
        overflow: "hidden",
        clipPath: "inset(50%)",
      }}
    >
      {ready && text}
    </div>
  );
}

export function NavigationHints<P>({
  router,
  inlineOnly,
}: ExactProps<
  {
    router: Router;
    inlineOnly: boolean;
  },
  P
>) {
  const { hints, navigating } = useControls();
  const { t } = useTranslation();
  const [view, setView] = useState<{
    state: Context;
    layout: ReturnType<typeof placement>;
  }>();
  useLayoutEffect(() => {
    let frame = 0;
    function refresh() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const state = router.context();
        if (!state) return;
        // 下拉菜单用高亮项导航，保持宿主尺寸，避免展开时移动触发按钮。
        if (state.modal?.matches(":popover-open")) return;
        setView({ state, layout: placement(state) });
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
  const reading = createPortal(
    <CursorReading text={navigating ? cursorReading(t, state) : ""} />,
    state.root,
  );
  if (hints === "none") return reading;
  if (state.menu) return <MenuHints state={state} menu={state.menu} />;
  const button =
    !state.editing && !state.inspecting && (state.pickerConfirm || state.start);
  const confirm = button && keySlot(button);
  const items = commands(t, state, hints === "gamepad");

  const host = state.modal;
  const bar =
    !view.layout &&
    host &&
    !inlineOnly &&
    createPortal(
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
          flexShrink: 0,
          borderTop: "1px solid var(--border)",
          padding: "6px 8px",
          position: "relative",
          background: "var(--panel)",
        }}
      >
        <CommandHints footer items={items} />
      </div>,
      host,
    );
  return (
    <>
      {view.layout ? localHints(view.layout, items, inlineOnly) : bar}
      {reading}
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
