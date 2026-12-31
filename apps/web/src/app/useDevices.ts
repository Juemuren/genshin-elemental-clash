import { useEffect, useState } from "react";
import type { SettingsState } from "../features/settings/useSettings";
import { shortcutName } from "../shared/input/bossKey";
import {
  bindings,
  type Command,
  commands,
  directions,
  pulse,
  readPad,
  type TextField,
} from "../shared/input/controls";
import { createRouter, sceneRegistry } from "../shared/input/scene";
import { jumpToWork } from "./jumpToWork";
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
