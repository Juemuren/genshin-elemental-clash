import styled from "@emotion/styled";
import { RulesDialog } from "./styles";

export const Picker = styled(RulesDialog)({
  width: "min(1050px, calc(100vw - 2rem))",
  height: "min(560px, 85dvh)",
});

export const PickerBody = styled.div({
  minHeight: 0,
  flex: 1,
  display: "grid",
  gridTemplateRows: "minmax(0, 1fr)",
  padding: "0.75rem",
});
