import { keyframes } from "@emotion/react";
import styled from "@emotion/styled";
import { stageSize, stageTouchSize } from "../../shared/styles/mixins";
import {
  matchLayers,
  radius,
  shadow,
  spacing,
  typography,
} from "../../shared/styles/tokens";
import { actionSize, boardLayout, seatWidth } from "./layout";

export const EventFace = styled.span({
  whiteSpace: "nowrap",
  span: {
    background: "#fff6e4",
    borderRadius: "3px",
    paddingInline: "0.15em",
    fontWeight: 700,
    textShadow: "none",
  },
});
export const Board = styled.section({
  isolation: "isolate",
  display: "grid",
  gridTemplateColumns: `minmax(0, 1fr) ${boardLayout.sidebarWidth}px`,
  // 中间行容纳本方额外状态，只压缩右侧记录区，不移动牌桌和操作栏。
  gridTemplateRows: `minmax(0, 1fr) auto ${boardLayout.footerHeight}px`,
  position: "relative",
  background:
    "radial-gradient(ellipse at 42% 38%, var(--arena-glow) 0%, var(--panel) 45%, var(--header) 85%)",
  gap: spacing.sm,
  padding: "0 10px 10px",
  minHeight: 0,
  fontSize: typography.size.compact,
});
export const Arena = styled.section({
  gridArea: "1 / 1 / 3 / 2",
  position: "relative",

  "&::before, &::after": {
    content: '""',
    pointerEvents: "none",
    position: "absolute",
    left: "50%",
    top: "48%",
    width: 218,
    aspectRatio: "1",
    transform: "translate(-50%, -50%) rotate(45deg)",
    border: "1px solid var(--arena-decoration)",
    borderRadius: 28,
  },
  "&::after": { width: 250, borderColor: "var(--arena-decoration-faint)" },
});
export const SeatSlot = styled.div({
  position: "absolute",
  width: seatWidth,
  transform: "translateX(-50%)",
  zIndex: matchLayers.content,
});

export const Controls = styled.section({
  // 按钮留在牌桌中间，提示行可以使用两侧空白，不参与按钮区的宽度计算。
  "&:not([data-card-preview=true]):has(> [data-command-hints])": {
    gridTemplateColumns: "minmax(0, 1fr)",
    bottom: 0,
    paddingBlock: 0,
    "& > [data-command-hints]": {
      width: "max-content",
      marginTop: 3,
    },
  },
  "&:not([data-card-preview=true])": {
    fontSize: stageSize({ base: 14, limit: 22 }),
    "& > [data-actions]": {
      "--action-height": `max(${actionSize.normal}, ${stageTouchSize})`,
      "--action-width": stageTouchSize,
    },
    "@media (pointer: coarse)": {
      fontSize: stageSize({ base: 16, limit: 27, screenMin: 13 }),
      "& > [data-actions]": {
        "--action-height": `max(${actionSize.touch}, ${stageTouchSize})`,
      },
    },
    h2: { fontSize: stageSize({ base: 16, limit: 24 }) },
    p: { fontSize: stageSize({ base: 12, limit: 18 }) },
  },
  gridColumn: "1 / 2",
  gridRow: "1 / 3",
  position: "absolute",
  inset: "auto 20% 8px",
  zIndex: matchLayers.controls,
  display: "grid",
  justifyItems: "center",
  textAlign: "center",
  gap: 5,
  padding: 6,
  textShadow: shadow.text,
  h2: { fontSize: typography.size.body, color: "var(--accent)" },
  p: { fontSize: typography.size.caption },
  '&[data-card-preview="true"]': {
    gridRow: "1 / -1",
    inset: "50% auto auto 50%",
    transform: "translate(-50%, -50%)",
    width: "max-content",
    minWidth: "min(290px, 75%)",
    maxWidth: "94%",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    maxHeight: "calc(100% - 24px)",
    overflow: "hidden",
    zIndex: matchLayers.decision,
    gap: spacing.sm,
    padding: spacing.md,
    background: "var(--panel-raised)",
    border: "1px solid var(--card-border)",
    borderRadius: radius.md,
    boxShadow: shadow.floating,
  },
});
const actionTarget = {
  minHeight: "var(--action-height)",
  minWidth: "var(--action-width)",
};
export const Actions = styled.div({
  "& > [data-text-button]": { padding: "5px 9px" },
  "&[data-actions] > [data-text-button]": actionTarget,
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 5,
});
export const DrawButton = styled.button({
  ...actionTarget,
  width: actionSize.normal,
  "@media (pointer: coarse)": { width: actionSize.touch },
  height: actionSize.base,
  padding: 0,
  fontVariantNumeric: typography.numeric,
});
export const Footer = styled.footer({
  zIndex: matchLayers.content,
  gridColumn: "1 / -1",
  gridRow: "2 / -1",
  pointerEvents: "none",
  "& > *": { pointerEvents: "auto" },
  display: "grid",
  gridTemplateColumns: `${boardLayout.equipmentWidth}px minmax(0, 1fr) max-content`,
  gap: spacing.md,
  alignItems: "end",
  padding: "0 10px 6px",
});
export const Equipment = styled.section({
  position: "relative",
  alignSelf: "end",
  minWidth: 0,
});
export const Surrender = styled.div({
  position: "absolute",
  inset: "auto auto calc(100% + 5px) 0",
  display: "flex",
  whiteSpace: "nowrap",
  gap: 3,
  "& > button": {
    color: "var(--danger)",
    border: 0,
    background: "transparent",
    fontSize: typography.size.caption,
  },
});
export const LocalFighter = styled.div({
  display: "grid",
  gridTemplateAreas: '"meta meta" "skills card"',
  gridTemplateColumns: `${boardLayout.skillsWidth}px ${boardLayout.portraitWidth}px`,
  alignItems: "end",
  gap: "4px 7px",
});
const arrive = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });
export const Center = styled.div({
  gridArea: "1 / 1 / 3 / 2",
  position: "absolute",
  inset: "210px 20% 100px",
  zIndex: matchLayers.status,
  display: "grid",
  alignContent: "center",
  justifyItems: "center",
  textAlign: "center",
  gap: spacing.sm,
  pointerEvents: "none",
});
export const Broadcast = styled.div({
  maxWidth: "100%",
  padding: "6px 14px",
  color: "var(--accent)",
  textShadow: shadow.text,
  "@media (prefers-reduced-motion: no-preference)": {
    animation: `${arrive} 200ms ease-out`,
  },
});
export const CenterCards = styled.div({
  display: "flex",
  gap: 5,
  justifyContent: "center",
  "& > div": { width: 70, height: 96 },
});
export * from "./Board/fighter.styles";
export * from "./Hand/cards.styles";
export * from "./Log/info.styles";
export * from "./overlay.styles";
