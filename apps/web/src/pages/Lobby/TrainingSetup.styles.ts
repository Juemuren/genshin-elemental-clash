import styled from "@emotion/styled";
import { choiceField } from "../../shared/styles/choiceField";
import {
  choiceButtonContract as choice,
  panelQueries,
} from "../../shared/styles/contracts";
import { stageTouchSize } from "../../shared/styles/mixins";
import { radius, spacing } from "../../shared/styles/tokens";

export const HandField = styled.div({
  containerType: "inline-size",
  width: "min(100%,12em)",
  display: "grid",
  gridTemplateColumns: "1fr auto 2.35em auto",
  alignItems: "stretch",
  minHeight: choice.height,
  background: "var(--control)",
  border: "1px solid var(--control-border)",
  borderRadius: "0.5em",
  "label,button": {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: choice.gap,
    padding: 0,
  },
  label: { cursor: "text", whiteSpace: "nowrap" },
  svg: { width: choice.icon, height: choice.icon },
  button: {
    width: `max(1.9em, ${stageTouchSize})`,
    border: 0,
    background: "transparent",
    "&:enabled:hover": {
      background: "var(--selection)",
      color: "var(--accent)",
    },
  },
  input: {
    minWidth: 0,
    width: "100%",
    border: 0,
    padding: 0,
    font: "inherit",
    color: "var(--text)",
    background: "transparent",
    textAlign: "center",
    appearance: "textfield",
    "&::-webkit-inner-spin-button, &::-webkit-outer-spin-button": {
      appearance: "none",
      margin: 0,
    },
    "&:focus": { background: "var(--selection)" },
  },
  "@container (width < 10.5em)": { "label span": { display: "none" } },
});

export const PickerBody = styled.div({
  display: "grid",
  gap: spacing.sm,
  gridTemplateRows: "auto minmax(0, 1fr)",
  [panelQueries.trainingCompactHeight]: {
    gap: spacing.xs,
  },
});

export const Filters = styled.div({
  display: "grid",
  gridTemplateColumns: "minmax(0,1fr) auto auto",
  gap: spacing.sm,
  ...choiceField(
    {
      minWidth: 0,
      padding: spacing.sm,
      font: "inherit",
      color: "var(--text)",
      backgroundColor: "var(--panel)",
      border: "1px solid var(--control-border)",
      borderRadius: radius.md,
    },
    "input",
  ),
});
