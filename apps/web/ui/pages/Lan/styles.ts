import styled from "@emotion/styled";
import { dialogBoundHeight, dialogLayout } from "../../styles/mixins";

export const Scene = styled.section({
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  alignItems: "center",
  background:
    "radial-gradient(ellipse 48% 84% at 26% 48%, var(--menu-glow),transparent 90%),linear-gradient(120deg,var(--canvas),var(--header))",
  overflow: "hidden",
  "h1,h2,p": { margin: 0 },
  "@media (pointer:coarse)": {
    gridTemplateColumns: "42% 58%",
    "&& p,&& h2,&& footer button": { fontSize: 21 },
    "&& nav button": { fontSize: 25 },
    "&& button": { fontSize: 22, minHeight: 68 },
    "&& nav": { marginBottom: 26 },
    "&& h2": { marginTop: 20 },
    "&& h1": { marginBottom: 20 },
  },
  h1: {
    font: "bold 40px/1.35 'Songti SC',SimSun,serif",
    letterSpacing: 3,
    color: "var(--accent)",
  },
  p: { fontSize: 17, lineHeight: 1.7 },
});
export const Art = styled.div({
  justifySelf: "center",
  position: "relative",
  display: "grid",
  placeItems: "center",
  width: "min(80%,480px)",
  aspectRatio: "1",
  borderRadius: "50%",
  border: "1px solid var(--menu-orbit)",
  outline: "1px dashed var(--menu-orbit)",
  outlineOffset: 18,
  img: {
    position: "absolute",
    width: "46%",
    filter: "drop-shadow(0 18px 20px var(--menu-shadow))",
  },
  "img:first-of-type": {
    transform: "translate(-32%,-5%) rotate(-16deg)",
    opacity: 0.82,
  },
  "img:last-of-type": { transform: "translate(30%,5%) rotate(13deg)" },
});
export const Content = styled.div({
  width: "min(90%,520px)",
  "@media (pointer:coarse)": {
    width: "min(93%,640px)",
    height: 610,
    marginRight: "4%",
  },
  height: 552,
  display: "flex",
  flexDirection: "column",
  justifySelf: "center",
  marginRight: "8%",
  nav: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    "& > [data-command-hints]": { paddingBottom: 10 },
    borderBottom: "1px solid var(--border)",
    marginBottom: 44,
  },
  "nav button,footer button": {
    background: "transparent",
    border: 0,
    color: "var(--text-muted)",
    padding: "12px 0",
    borderRadius: 0,
  },
  "nav button": {
    fontSize: 21,
    letterSpacing: 2,
    borderBottom: "3px solid transparent",
  },
  "nav button:hover,footer button:hover": { color: "var(--accent)" },
  h1: { marginBottom: 28 },
  footer: {
    marginTop: "auto",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    borderTop: "1px solid var(--border)",
    paddingTop: 8,
  },
  h2: {
    fontSize: 17,
    fontWeight: 400,
    margin: "30px 0 12px",
    color: "var(--text-muted)",
  },
  "[role=alert]": { marginBlock: 20 },
});
export const Actions = styled.div({
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: 16,
  "& > button:only-of-type, & > [data-command-hints]": { gridColumn: "1/-1" },
  button: {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
    fontSize: 18,
    padding: "17px 6px",
    borderRadius: 8,
    transition: "transform .16s, border-color .16s",
  },
  "button:hover:not(:disabled)": { transform: "translateY(-2px)" },
  "button:active:not(:disabled)": { transform: "translateY(0)" },
});

export const Entry = styled.div({ marginTop: 48 });
export const Count = styled.small({
  fontSize: "0.65em",
  color: "var(--text-muted)",
  fontWeight: 400,
});
export const Diagnose = styled.button({ marginLeft: "auto" });
export const Reply = styled.div({ display: "flex", gap: 8 });
export const Dot = styled.i({
  display: "inline-block",
  width: 9,
  height: 9,
  borderRadius: "50%",
  background: "var(--accent)",
  marginLeft: 10,
  "&[data-offline=true]": { background: "var(--text-muted)" },
});
export const Self = styled.div({
  color: "var(--accent)",
  padding: "0.4rem 0.65rem",
});
export const Progress = styled.ol({
  display: "grid",
  gridAutoFlow: "column",
  gridAutoColumns: "minmax(0,1fr)",
  gap: 10,
  padding: 0,
  margin: 0,
  li: {
    display: "grid",
    padding: "8px 10px",
    gap: 4,
    background: "var(--panel)",
    borderRadius: 10,
    border: "1px solid var(--border)",
  },
  span: { color: "var(--text-muted)", fontSize: "0.85rem" },
  "[aria-current=true]": {
    borderColor: "var(--accent)",
    color: "var(--accent)",
  },
  "[data-active=true]": { background: "var(--selection)" },
  "@media (pointer:coarse)": {
    // 触屏小屏把三行座位信息合成一行，给选角列表和详情留出阅读高度。
    li: {
      display: "flex",
      alignItems: "baseline",
      flexWrap: "wrap",
      gap: "0 8px",
      padding: "6px 10px",
    },
  },
});
export const Tools = styled.aside({
  position: "absolute",
  top: 8,
  left: "38%",
  zIndex: 100,
  display: "flex",
  alignItems: "center",
  gap: 16,
  "summary,button,strong,p": {
    background: "var(--header)",
    padding: "10px 16px",
    fontSize: 18,
  },
  summary: { cursor: "pointer" },
  details: { maxWidth: 580 },
});
export const Dialog = styled.dialog({
  position: "fixed",
  inset: "50% auto auto 50%",
  transform: "translate(-50%, -50%)",
  margin: 0,
  "&[open]": { display: "grid", gridTemplateRows: "minmax(0,1fr) auto" },
  ...dialogLayout({
    width: 760,
    height: "content",
    inlineInset: 24,
    scroll: "body",
  }),
  padding: "clamp(18px,4vmin,36px)",
  background: "var(--panel)",
  color: "var(--text)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  "::backdrop": { background: "rgba(0,0,0,.68)" },
  header: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    "button:last-of-type": { marginLeft: "auto" },
    marginBottom: 12,
    fontSize: 24,
    color: "var(--accent)",
  },
  "input,textarea": {
    display: "block",
    width: "100%",
    marginBlock: 12,
    padding: 12,
    background: "var(--inset)",
    color: "var(--text)",
    fontSize: 16,
    borderRadius: 6,
    border: "1px solid var(--control-border)",
  },
  textarea: {
    resize: "none",
    height: dialogBoundHeight(96, 236, 340),
    lineHeight: 1.5,
    overflowWrap: "anywhere",
  },
  p: { fontSize: 17, lineHeight: 1.55, marginBlock: 14 },
  "p[id]": { padding: 12, background: "var(--inset)", borderRadius: 6 },
  "[role=alert]": { color: "var(--danger)" },
  footer: {
    display: "flex",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 20,
  },
});
