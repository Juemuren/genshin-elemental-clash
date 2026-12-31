import type { Phase } from "@gec/engine/types";
import type { TextKey } from "../../shared/i18n/translator";

interface PhasePresentation {
  heading: TextKey;
  help?: TextKey | undefined;
}
const play = {
  heading: "match.phase.play.title",
  help: undefined,
} satisfies PhasePresentation;
export const phasePresentation = {
  prepare: play,
  start: play,
  judgment: play,
  draw: { heading: "match.phase.draw.title", help: "match.phase.draw.hint" },
  play,
  discard: { heading: "match.phase.discard.title", help: undefined },
  end: play,
} satisfies Record<Phase, PhasePresentation>;
