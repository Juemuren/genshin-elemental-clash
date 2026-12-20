import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import type { SettingsState } from "./useSettings";
export const bindings = {
  left: ["ArrowLeft", 14, "←"],
  right: ["ArrowRight", 15, "→"],
  up: ["ArrowUp", 12, "↑"],
  down: ["ArrowDown", 13, "↓"],
  pick: ["Space", 0, "A"],
  accept: ["Enter", 3, "Y"],
  back: ["Escape", 1, "B"],
  details: ["KeyQ", 2, "X"],
  end: ["KeyE", 7, "RT"],
  menu: ["", 9, "Menu"],
  next: ["Tab", 5, "RB"],
  prev: ["Shift+Tab", 4, "LB"],
  first: ["Digit1", -1, ""],
  second: ["Digit2", -1, ""],
  third: ["Digit3", -1, ""],
} as const;
export type Command = keyof typeof bindings;
const commands = Object.keys(bindings) as Command[];
const directions: Command[] = ["left", "right", "up", "down"];
export const Controls = createContext({
  keyboard: false,
  gamepad: false,
  hints: "none" as SettingsState["hints"],
  back: () => {},
  menu: () => {},
});
export function useControls() {
  const context = useContext(Controls);
  return {
    ...context,
    enabled: context.keyboard || context.gamepad,
    hint: (key: Command) =>
      context.hints === "none"
        ? ""
        : context.hints === "gamepad"
          ? bindings[key][2]
          : bindings[key][0].startsWith("Arrow")
            ? bindings[key][2]
            : key === "back"
              ? "Esc"
              : bindings[key][0].replace(/^(Key|Digit)/, ""),
  };
}
export function readPad(pad: Pick<Gamepad, "buttons" | "axes">) {
  const [x = 0, y = 0] = pad.axes;
  const held = commands.filter((key) => pad.buttons[bindings[key][1]]?.pressed);
  if (Math.max(Math.abs(x), Math.abs(y)) > 0.55)
    held.push(
      Math.abs(x) > Math.abs(y)
        ? x < 0
          ? "left"
          : "right"
        : y < 0
          ? "up"
          : "down",
    );
  return new Set(held);
}
export function pulse() {
  let previous: Map<Command, number> | undefined;
  return (keys: Set<Command>, time: number) => {
    const next = new Map<Command, number>();
    const fired: Command[] = [];
    for (const key of keys) {
      const deadline = previous?.get(key);
      const fire =
        previous !== undefined &&
        (deadline === undefined ||
          (directions.includes(key) && time >= deadline));
      if (fire) fired.push(key);
      next.set(
        key,
        deadline === undefined ? time + 400 : fire ? time + 115 : deadline,
      );
    }
    previous = next;
    return fired;
  };
}
type Handler = (key: Command) => void;
const handlers = new Map<
  Handler,
  { priority: number; root?: HTMLElement | null }
>();
export function useCommands(
  active: boolean,
  run: Handler,
  priority = 1,
  root?: React.RefObject<HTMLElement | null>,
) {
  const latest = useRef(run);
  useLayoutEffect(() => {
    latest.current = run;
  });
  useLayoutEffect(() => {
    if (!active) return;
    const handler: Handler = (k) => latest.current(k);
    handlers.set(handler, { priority, root: root?.current });
    return () => {
      handlers.delete(handler);
    };
  }, [active, priority, root]);
}
function route(key: Command, pad: boolean) {
  const focus = document.activeElement;
  const modal =
    document.querySelector<HTMLElement>("dialog:modal") ??
    [
      ...document.querySelectorAll<HTMLElement>(
        "dialog[open],[role=dialog],[role=alertdialog],[role=listbox]",
      ),
    ]
      .filter((el) => el.checkVisibility())
      .at(-1);
  if (
    (!pad || !["next", "prev", "back"].includes(key)) &&
    focus?.closest(
      "textarea,input:not([type=checkbox],[type=radio],[type=range]),[contenteditable=true]",
    )
  )
    return false;
  if (
    pad &&
    focus instanceof HTMLElement &&
    focus.matches(
      "textarea,input:not([type=checkbox],[type=radio],[type=range]),[contenteditable=true]",
    ) &&
    !modal
  ) {
    focus.blur();
    return true;
  }
  const handler = [...handlers]
    .filter(
      ([, v]) =>
        (!v.root || v.root.checkVisibility()) &&
        (!modal || (!!v.root && modal.contains(v.root))),
    )
    .sort((a, b) => b[1].priority - a[1].priority)[0];
  if (handler) {
    handler[0](key);
    return true;
  }
  if (!pad) return false;
  // Native focus navigation is confined to menus and dialogs.
  const items = [
    ...(modal ?? document).querySelectorAll<HTMLElement>(
      'button:not(:disabled),input,select,[tabindex="0"]',
    ),
  ].filter((el) => el.checkVisibility() && !el.closest("[inert]"));
  const index = focus instanceof HTMLElement ? items.indexOf(focus) : -1;
  if (key === "back") {
    if (modal instanceof HTMLDialogElement && modal.matches(":modal"))
      modal.requestClose();
    else
      (focus ?? document).dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
  } else if (focus instanceof HTMLSelectElement && directions.includes(key)) {
    focus.selectedIndex =
      (focus.selectedIndex +
        (key === "left" || key === "up" ? -1 : 1) +
        focus.length) %
      focus.length;
    focus.dispatchEvent(new Event("change", { bubbles: true }));
  } else if (directions.includes(key) || key === "next" || key === "prev")
    items[
      index < 0
        ? 0
        : (index +
            (key === "left" || key === "up" || key === "prev" ? -1 : 1) +
            items.length) %
          items.length
    ]?.focus();
  else if (key === "pick" || key === "accept") items[index]?.click();
  return true;
}
export function useDevices({ keyboard, gamepad }: SettingsState) {
  useEffect(() => {
    function down(e: KeyboardEvent) {
      if (
        !keyboard ||
        e.isComposing ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.defaultPrevented
      )
        return;
      const code = e.shiftKey && e.code === "Tab" ? "Shift+Tab" : e.code;
      const aliases: Record<string, Command> = {
        KeyW: "up",
        KeyA: "left",
        KeyS: "down",
        KeyD: "right",
      };
      const key =
        aliases[code] ?? commands.find((k) => bindings[k][0] === code && code);
      if (!key) return;
      if (e.repeat && !directions.includes(key)) {
        if (
          handlers.size &&
          !document.activeElement?.matches("input,textarea,[contenteditable]")
        )
          e.preventDefault();
        return;
      }
      if (route(key, false)) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    const pads = new Map<number, ReturnType<typeof pulse>>();
    let frame = 0;
    function poll(time: number) {
      frame = requestAnimationFrame(poll);
      if (!document.hasFocus()) {
        pads.clear();
        return;
      }
      const seen = new Set<number>();
      for (const pad of navigator.getGamepads()) {
        if (!pad?.connected || pad.mapping !== "standard") continue;
        seen.add(pad.index);
        const update = pads.get(pad.index) ?? pulse();
        pads.set(pad.index, update);
        const [key] = update(readPad(pad), time);
        if (key) route(key, true);
      }
      for (const index of pads.keys()) if (!seen.has(index)) pads.delete(index);
    }
    const reset = () => pads.clear();
    window.addEventListener("blur", reset);
    window.addEventListener("gamepaddisconnected", reset);
    window.addEventListener("keydown", down, true);
    if (gamepad && "getGamepads" in navigator)
      frame = requestAnimationFrame(poll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("blur", reset);
      window.removeEventListener("gamepaddisconnected", reset);
    };
  }, [keyboard, gamepad]);
}
