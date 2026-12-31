import styled from "@emotion/styled";
import { choiceField } from "../../styles/choiceField";
import { panelQueries } from "../../styles/contracts";
import { radius, spacing } from "../../styles/tokens";

export const HandCount = styled.input({
  width: "5em",
  backgroundColor: "var(--control)",
  color: "var(--text)",
  border: "1px solid var(--control-border)",
  borderRadius: radius.sm,
  padding: spacing.xs,
  font: "inherit",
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
