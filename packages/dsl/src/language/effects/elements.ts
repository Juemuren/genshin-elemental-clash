import type { ElementName } from "../../domain";
import type { Step } from "../ast";

import type { 角色 } from "../references";

export function 附着元素(target: 角色, element: ElementName): Step {
  return (s) => ({ kind: "attach", target: target.build(s), element });
}
export function 褪去附着元素(target: 角色): Step {
  return (s) => ({ kind: "clearAura", target: target.build(s) });
}
export const 褪去本次附着 = { kind: "clearEventAura" } as const;
