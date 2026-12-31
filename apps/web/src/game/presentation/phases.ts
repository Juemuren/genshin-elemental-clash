import type { Phase } from "@gec/engine/types";
import type { UiKey } from "../../shared/i18n/copy";

interface PhasePresentation {
  heading: UiKey;
  help?: UiKey | undefined;
}
const play = {
  heading: "match.playHeading",
  help: undefined,
} satisfies PhasePresentation;
export const phasePresentation = {
  prepare: play,
  start: play,
  judgment: play,
  draw: { heading: "match.drawHeading", help: "match.drawHelp" },
  play,
  discard: { heading: "match.discardHeading", help: undefined },
  end: play,
} satisfies Record<Phase, PhasePresentation>;
