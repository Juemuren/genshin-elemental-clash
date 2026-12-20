import type { ElementName } from "./dsl";

export const suitCodes = {
  梅花: "club",
  黑桃: "spade",
  方片: "diamond",
  红桃: "heart",
} as const;
export const elementCodes = {
  火: "pyro",
  水: "hydro",
  风: "ameno",
  雷: "electro",
  草: "dendro",
  冰: "cryo",
  岩: "geo",
} as const;
export function elementName(code: string): ElementName {
  const element = (Object.keys(elementCodes) as ElementName[]).find(
    (name) => elementCodes[name] === code,
  );
  if (!element) throw new Error(`未知元素：${code}`);
  return element;
}
