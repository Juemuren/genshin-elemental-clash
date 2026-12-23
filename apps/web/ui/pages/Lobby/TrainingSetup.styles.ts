import styled from "@emotion/styled";
import { breakpoints } from "../../styles/breakpoints";
import { dialogSize } from "../../styles/mixins";
import { radius, spacing, typography } from "../../styles/tokens";
import { RulesDialog } from "./styles";

export const Picker = styled(RulesDialog)({
  ...dialogSize(1050, 560, 6),
  container: "training / size",
  [breakpoints.shortTraining]: {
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
  [breakpoints.shortTraining]: { padding: spacing.xs, gap: spacing.xs },
});

export const Filters = styled.div({
  display: "grid",
  gridTemplateColumns: "minmax(0,1fr) auto auto",
  gap: spacing.sm,
  "input, button[role=combobox]": {
    minWidth: 0,
    padding: spacing.sm,
    font: "inherit",
    color: "var(--text)",
    background: "var(--panel)",
    border: "1px solid var(--control-border)",
    borderRadius: radius.md,
  },
});
