import { createContext, useContext, useEffect, useState } from "react";
import { jumpToWork, shortcutName } from "./bossKey";
import { createRouter, sceneRegistry } from "./scene";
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
  sort: ["KeyR", 8, "View"],
  end: ["KeyE", 7, "RT"],
  menu: ["", 9, "Menu"],
  next: ["Tab", 5, "RB"],
  prev: ["Shift+Tab", 4, "LB"],
} as const;
export type Command = keyof typeof bindings;
const commands = Object.keys(bindings) as Command[];
const directions: Command[] = ["left", "right", "up", "down"];
export const Controls = createContext({
  navigating: false,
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
  };
}
export function readPad(pad: Pick<Gamepad, "buttons" | "axes">) {
  const [x = 0, y = 0] = pad.axes;
  const held = commands.filter((key) => pad.buttons[bindings[key][1]]?.pressed);
  if (Math.max(Math.abs(x), Math.abs(y)) > 0.55) {
    if (Math.abs(x) > Math.abs(y)) held.push(x < 0 ? "left" : "right");
    else held.push(y < 0 ? "up" : "down");
  }
  return new Set(held);
}
export function pulse() {
  let previous: Map<Command, number> | undefined;
  return (keys: Set<Command>, time: number) => {
    if (!previous && keys.size) return [];
    const next = new Map<Command, number>();
    const fired: Command[] = [];
    for (const key of keys) {
      const deadline = previous?.get(key);
      const fire =
        previous !== undefined &&
        (deadline === undefined ||
          (directions.includes(key) && time >= deadline));
      if (fire) fired.push(key);
      if (deadline === undefined) next.set(key, time + 400);
      else next.set(key, fire ? time + 115 : deadline);
    }
    previous = next;
    return fired;
  };
}
export type TextField = HTMLInputElement | HTMLTextAreaElement;
export function useDevices({ keyboard, gamepad, bossKey }: SettingsState) {
  const [device, setDevice] = useState<
    "none" | "mouse" | "keyboard" | "gamepad"
  >(() =>
    keyboard && !matchMedia("(pointer: coarse)").matches ? "keyboard" : "none",
  );
  const [navigation, setNavigation] =
    useState<ReturnType<typeof createRouter>>();
  const [scenes] = useState(sceneRegistry);
  const [description, notice] = useState<HTMLElement>();
  const [field, edit] = useState<TextField>();
  useEffect(() => {
    const router = createRouter(scenes, notice, edit);
    setNavigation(router);
    const pointer = (event: PointerEvent) =>
      setDevice(event.pointerType === "mouse" && keyboard ? "mouse" : "none");
    window.addEventListener("pointerdown", pointer, true);
    function route(key: Command, pad: boolean) {
      const handled = router.run(key, pad);
      if (handled) setDevice(pad ? "gamepad" : "keyboard");
      return handled;
    }
    function down(e: KeyboardEvent) {
      if (e.target instanceof Element && e.target.closest("[data-recording]"))
        return;
      if (
        bossKey.enabled &&
        !e.isComposing &&
        !e.defaultPrevented &&
        shortcutName(e) === bossKey.shortcut
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) jumpToWork(bossKey);
        return;
      }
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
      if (
        e.key.length === 1 &&
        e.code !== "Space" &&
        document.activeElement?.matches(
          "textarea,input:not([type=checkbox],[type=radio],[type=range])",
        )
      )
        return;
      if (e.repeat && !directions.includes(key)) {
        if (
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
      window.removeEventListener("pointerdown", pointer, true);
      router.dispose();
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("blur", reset);
      window.removeEventListener("gamepaddisconnected", reset);
    };
  }, [keyboard, gamepad, scenes, bossKey]);
  return {
    navigation,
    device: device === "mouse" ? "keyboard" : device,
    mouse: device === "mouse",
    navigating: device === "keyboard" || device === "gamepad",
    scenes,
    description,
    field,
    close: () => edit(undefined),
  };
}
