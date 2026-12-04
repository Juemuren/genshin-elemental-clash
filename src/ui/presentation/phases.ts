import type { Phase } from "../../engine/types";
import type { UiKey } from "../i18n/text";

interface PhasePresentation {
  heading: UiKey;
  help?: UiKey;
}
const play = { heading: "playHeading" } satisfies PhasePresentation;
export const phasePresentation: Record<Phase, PhasePresentation> = {
  prepare: play,
  start: play,
  judgment: play,
  draw: { heading: "drawHeading", help: "drawHelp" },
  play,
  discard: { heading: "discardHeading" },
  end: play,
};
