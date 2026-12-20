import styled from "@emotion/styled";
import { spacing } from "../../styles/tokens";
import { RulesDialog } from "./styles";

export const Picker = styled(RulesDialog)({
  width: "min(1050px, calc(var(--dialog-width, 100vw) - 2rem))",
  height: "min(560px, calc(var(--dialog-height, 100dvh) * 0.85))",
});

export const PickerBody = styled.div({
  minHeight: 0,
  flex: 1,
  display: "grid",
  gridTemplateRows: "minmax(0, 1fr)",
  padding: spacing.regular,
});
