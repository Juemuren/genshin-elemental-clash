import { createContext, useContext } from "react";
import symbols from "../symbols.json";
export const bindings = {
  left: ["ArrowLeft", 14, symbols.arrows.left],
  right: ["ArrowRight", 15, symbols.arrows.right],
  up: ["ArrowUp", 12, symbols.arrows.up],
  down: ["ArrowDown", 13, symbols.arrows.down],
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
export const commands = Object.keys(bindings) as Command[];
export const directions: Command[] = ["left", "right", "up", "down"];
export const Controls = createContext({
  navigating: false,
  keyboard: false,
  gamepad: false,
  hints: "none" as "none" | "auto" | "keyboard" | "gamepad",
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
