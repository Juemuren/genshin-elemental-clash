import styled from "@emotion/styled";
import { choiceField } from "../../styles/choiceField";
import { panelQueries } from "../../styles/contracts";
import { dialogLayout } from "../../styles/mixins";
import { radius, spacing, typography } from "../../styles/tokens";
import { LobbyDialog } from "./styles";

export const Picker = styled(LobbyDialog)({
  ...dialogLayout({ width: 1050, height: 560, inset: 6, scroll: "body" }),
  container: "training / size",
  [panelQueries.trainingCompactHeight]: {
    "> header": {
      padding: "4px 12px",
      h2: { fontSize: typography.size.heading },
    },
  },
});

export const PickerBody = styled.div({
  minHeight: 0,
  flex: 1,
  display: "grid",
  gap: spacing.sm,
  gridTemplateRows: "auto minmax(0, 1fr)",
  padding: spacing.regular,
  [panelQueries.trainingCompactHeight]: {
    padding: spacing.xs,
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
