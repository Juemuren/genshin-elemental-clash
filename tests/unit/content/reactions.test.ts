import { expect, test } from "vitest";
import {
  type Element,
  elements,
  reactionFor,
} from "../../../src/content/elements";

const reactions = [
  ["hydro", "pyro", "vaporize"],
  ["cryo", "pyro", "melt"],
  ["electro", "hydro", "electroCharged"],
  ["electro", "pyro", "overload"],
  ["cryo", "electro", "superconduct"],
  ["cryo", "hydro", "freeze"],
  ["dendro", "hydro", "bloom"],
  ["cryo", "dendro", "dormant"],
  ["dendro", "electro", "quicken"],
  ["dendro", "pyro", "burning"],
  ["ameno", "geo", "erosion"],
  ...(["cryo", "dendro", "electro", "hydro", "pyro"] as const).flatMap(
    (element) => [
      ["ameno", element, "swirl"] as const,
      ["geo", element, "petrify"] as const,
    ],
  ),
] satisfies ReadonlyArray<readonly [Element, Element, string]>;

const expected = new Map(
  reactions.map(([first, second, id]) => [
    [first, second].sort().join("+"),
    id,
  ]),
);
const pairs = elements.flatMap((first) =>
  elements.map((second) => ({
    first,
    second,
    reaction: expected.get([first, second].sort().join("+")),
  })),
);

test.each(pairs)(
  "$first + $second → $reaction",
  ({ first, second, reaction }) => {
    expect(reactionFor(first, second)).toBe(reaction);
  },
);
