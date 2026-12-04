import type { CSSProperties } from "react";
import ameno from "../../../assets/icons/elements/ameno.svg";
import cryo from "../../../assets/icons/elements/cryo.svg";
import dendro from "../../../assets/icons/elements/dendro.svg";
import electro from "../../../assets/icons/elements/electro.svg";
import geo from "../../../assets/icons/elements/geo.svg";
import hydro from "../../../assets/icons/elements/hydro.svg";
import pyro from "../../../assets/icons/elements/pyro.svg";
import type { Element } from "../../content/elements";

const defaultColor = "#5a6645";

const elements = {
  ameno: { icon: ameno, color: "#336758" },
  cryo: { icon: cryo, color: defaultColor },
  dendro: { icon: dendro, color: "#52693c" },
  electro: { icon: electro, color: "#604675" },
  geo: { icon: geo, color: defaultColor },
  hydro: { icon: hydro, color: "#345f77" },
  pyro: { icon: pyro, color: "#784335" },
} satisfies Record<Element, { icon: string; color: string }>;

export function elementAppearance(id: string) {
  const element = elements[id as Element];
  return {
    icon: element?.icon,
    style: { "--element": element?.color ?? defaultColor } as CSSProperties,
  };
}
