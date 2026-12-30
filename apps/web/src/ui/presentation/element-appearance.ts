import type { Element } from "@gec/content/elements";
import type { CSSProperties } from "react";
import ameno from "../../../../../assets/icons/elements/ameno.svg";
import cryo from "../../../../../assets/icons/elements/cryo.svg";
import dendro from "../../../../../assets/icons/elements/dendro.svg";
import electro from "../../../../../assets/icons/elements/electro.svg";
import geo from "../../../../../assets/icons/elements/geo.svg";
import hydro from "../../../../../assets/icons/elements/hydro.svg";
import pyro from "../../../../../assets/icons/elements/pyro.svg";

const defaultColor = "#b4befe";

const elements = {
  ameno: { icon: ameno, color: "#65d6b5" },
  cryo: { icon: cryo, color: "#98e5f5" },
  dendro: { icon: dendro, color: "#a4ce53" },
  electro: { icon: electro, color: "#bf91ed" },
  geo: { icon: geo, color: "#f5bc55" },
  hydro: { icon: hydro, color: "#49b6f5" },
  pyro: { icon: pyro, color: "#ff8056" },
} satisfies Record<Element, { icon: string; color: string }>;

export function elementAppearance(id = "") {
  const element = elements[id as Element];
  return {
    icon: element?.icon,
    style: { "--element": element?.color ?? defaultColor } as CSSProperties,
  };
}
