import styled from "@emotion/styled";
import { radius, spacing } from "../../styles/tokens";
import { RulesDialog } from "./styles";

export const Picker = styled(RulesDialog)({
  width: "min(1050px, calc(var(--dialog-width, 100vw) - 2rem))",
  height: "min(560px, calc(var(--dialog-height, 100dvh) * 0.85))",
});

export const PickerBody = styled.div({
  minHeight: 0,
  flex: 1,
  display: "grid",
  gap: spacing.sm,
  gridTemplateRows: "auto minmax(0, 1fr)",
  padding: spacing.regular,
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
