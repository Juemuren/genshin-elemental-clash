import { battleStyles, chatStyles, examples } from "../game/ai/presets";
import { archives, rules } from "../game/books";
import { bindings } from "../shared/input/controls";
import { symbols } from "../shared/symbols";

export { suitAppearance } from "../game/presentation/suit-appearance";

export const books = { archives, rules };
export const interfaceText = {
  battleStyles,
  chatStyles,
  examples: Object.values(examples).map(({ prompt }) => prompt),
  controls: Object.values(bindings).map((binding) => binding[2]),
  symbols,
};
