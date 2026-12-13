import type { Phase } from "../../engine/types";
import type { UiKey } from "../i18n/text";

interface PhasePresentation {
  heading: UiKey;
  help?: UiKey;
}
const play = { heading: "match.playHeading" } satisfies PhasePresentation;
export const phasePresentation: Record<Phase, PhasePresentation> = {
  prepare: play,
  start: play,
  judgment: play,
  draw: { heading: "match.drawHeading", help: "match.drawHelp" },
  play,
  discard: { heading: "match.discardHeading" },
  end: play,
};
