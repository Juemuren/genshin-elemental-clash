import type { CSSProperties } from "react";
import ameno from "../../../assets/icons/elements/ameno.svg";
import cryo from "../../../assets/icons/elements/cryo.svg";
import dendro from "../../../assets/icons/elements/dendro.svg";
import electro from "../../../assets/icons/elements/electro.svg";
import geo from "../../../assets/icons/elements/geo.svg";
import hydro from "../../../assets/icons/elements/hydro.svg";
import pyro from "../../../assets/icons/elements/pyro.svg";
import type { Element } from "../../content/elements";

const defaultColor = "var(--character-neutral)";

const elements = {
  ameno: { icon: ameno, color: "var(--element-ameno)" },
  cryo: { icon: cryo, color: "var(--element-cryo)" },
  dendro: { icon: dendro, color: "var(--element-dendro)" },
  electro: { icon: electro, color: "var(--element-electro)" },
  geo: { icon: geo, color: "var(--element-geo)" },
  hydro: { icon: hydro, color: "var(--element-hydro)" },
  pyro: { icon: pyro, color: "var(--element-pyro)" },
} satisfies Record<Element, { icon: string; color: string }>;

export function elementAppearance(id: string) {
  const element = elements[id as Element];
  return {
    icon: element?.icon,
    style: { "--element": element?.color ?? defaultColor } as CSSProperties,
  };
}
