import { css } from "@emotion/react";
import { Fragment, type ReactElement } from "react";
import { bindings, type Command, useControls } from "../hooks/controls";
import { palette } from "../styles/theme";
import { typography } from "../styles/tokens";

const cap = css({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  verticalAlign: "middle",
  height: 20,
  minWidth: 20,
  boxSizing: "border-box",
  whiteSpace: "nowrap",
  fontFamily: typography.family,
  fontSize: 12,
  fontWeight: typography.weight.semibold,
  fontVariantNumeric: typography.numeric,
  lineHeight: 1,
  textShadow: "none",
  border: "1px solid",
  boxShadow: "inset 0 1px 0 #ffffff24, 0 1px 2px #0005",
});
const keyboard = css(cap, {
  borderRadius: 5,
  padding: "0 5px 1px",
  "&[data-arrow=true]": { fontSize: 15 },
  borderColor: palette.overlay1,
  borderBottomWidth: 2,
  background: `linear-gradient(${palette.surface1}, ${palette.surface0})`,
  color: palette.text,
});
const pad = css(cap, {
  width: 21,
  height: 21,
  borderRadius: "50%",
  fontSize: 13,
  color: palette.crust,
  borderColor: "#ffffff55",
  boxShadow: "inset 0 -2px 0 #0003, inset 0 1px 1px #fff6, 0 1px 3px #0006",
  background: palette.subtext1,
  '&[data-shape="trigger"]': {
    borderRadius: "6px 10px 5px 5px",
    width: 29,
    fontSize: 12,
  },
  '&[data-shape="shoulder"]': {
    borderRadius: "8px 8px 4px 4px",
    width: 29,
    fontSize: 12,
  },
  '&[data-shape="direction"]': {
    borderRadius: "50%",
    background: palette.surface1,
    color: palette.text,
    fontSize: 15,
  },
  '&[data-shape="menu"]': {
    width: "auto",
    paddingInline: 6,
    borderRadius: 10,
    fontSize: 11,
  },
});
const buttonColors: Partial<Record<Command, string>> = {
  pick: palette.green,
  back: palette.red,
  accept: palette.yellow,
  details: palette.blue,
};
function KeyboardKey({ command }: { command: Command }) {
  const [code, , symbol] = bindings[command];
  if (!code) return null;
  let label: string;
  if (code.startsWith("Arrow")) label = symbol;
  else if (command === "back") label = "Esc";
  else label = code.replace(/^(Key|Digit)/, "");
  return (
    <kbd
      tabIndex={-1}
      aria-hidden="true"
      css={keyboard}
      data-arrow={code.startsWith("Arrow")}
      data-device="keyboard"
    >
      {label}
    </kbd>
  );
}
function buttonShape(command: Command) {
  switch (command) {
    case "left":
    case "right":
    case "up":
    case "down":
      return "direction";
    case "end":
      return "trigger";
    case "next":
    case "prev":
      return "shoulder";
    case "sort":
    case "menu":
      return "menu";
    default:
      return "face";
  }
}
function GamepadButton({ command }: { command: Command }) {
  const [, , symbol] = bindings[command];
  if (!symbol) return null;
  const shape = buttonShape(command);
  return (
    <kbd
      tabIndex={-1}
      aria-hidden="true"
      css={pad}
      data-device="gamepad"
      data-shape={shape}
      style={{ backgroundColor: buttonColors[command] }}
    >
      {symbol}
    </kbd>
  );
}

export function KeyHint({ command }: { command: Command }) {
  const { hints } = useControls();
  if (hints === "none") return null;
  return hints === "keyboard" ? (
    <KeyboardKey command={command} />
  ) : (
    <GamepadButton command={command} />
  );
}

export type HintItem =
  | readonly [readonly Command[], string]
  | false
  | undefined;
const row = css({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 4,
  fontSize: typography.size.small,
  minHeight: 22,
  "& > span": {
    display: "flex",
    alignItems: "center",
    gap: "4px clamp(8px, 1.6cqw, 24px)",
    flexWrap: "wrap",
  },
  "& > [data-actions]": { justifyContent: "flex-end" },
  "& > span > span": {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    whiteSpace: "nowrap",
  },
  "@container (width < 660px)": {
    fontSize: 12,
    "& > span > span": { gap: 2 },
    "kbd[data-device=keyboard]": { paddingInline: 2 },
  },
  "@container (width < 490px)": {
    flexWrap: "wrap",
    "& > [data-actions]": { marginLeft: "auto" },
  },
});
export function CommandHints({ items }: { items: HintItem[] }) {
  const { hints } = useControls();
  if (hints === "none" || !items.some(Boolean)) return null;
  const navigation: ReactElement[] = [];
  const actions: ReactElement[] = [];
  for (const item of items) {
    if (!item) continue;
    const [keys, label] = item;
    const group = keys.some((key) =>
      ["left", "right", "up", "down", "prev", "next"].includes(key),
    )
      ? navigation
      : actions;
    group.push(
      <span key={keys.join("-")}>
        <KeyGroup keys={keys} />
        {label}
      </span>,
    );
  }
  return (
    <small css={row}>
      <span>{navigation}</span>
      <span data-actions="">{actions}</span>
    </small>
  );
}

export function KeyGroup({ keys }: { keys: readonly Command[] }) {
  return (
    <>
      {keys.map((key, i) => (
        <Fragment key={key}>
          {i > 0 && keys[0] !== "left" && keys[0] !== "up" && "/"}
          <KeyHint command={key} />
        </Fragment>
      ))}
    </>
  );
}

export function InlineHints({ items }: { items: HintItem[] }) {
  return (
    <span
      inert
      data-command-hints=""
      css={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexWrap: "wrap",
        gap: "3px 12px",
        fontSize: 13,
        lineHeight: 1.2,
        color: "var(--text)",
        letterSpacing: 0,
        "& > span": {
          display: "inline-flex",
          alignItems: "center",
          gap: 3,
          whiteSpace: "nowrap",
        },
      }}
    >
      {items.map(
        (item) =>
          item && (
            <span key={item[0].join("-")}>
              <KeyGroup keys={item[0]} />
              {item[1]}
            </span>
          ),
      )}
    </span>
  );
}
