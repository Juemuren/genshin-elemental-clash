import { css } from "@emotion/react";
import { Fragment } from "react";
import type { ExactProps } from "../exactProps";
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
  else label = code.replace(/^Key/, "");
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
    case "accept":
    case "back":
    case "details":
    case "pick":
      return "face";
    default:
      return command satisfies never;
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

export function KeyHint<P>({ command }: ExactProps<{ command: Command }, P>) {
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
const directions = [
  ["up", 17, 5, 0],
  ["left", 5, 15, -90],
  ["down", 17, 15, 180],
  ["right", 29, 15, 90],
] as const;

function DirectionKeys({ keys }: { keys: readonly Command[] }) {
  const { hints } = useControls();
  if (hints === "none") return null;
  const pad = hints === "gamepad";
  return (
    <kbd
      data-device={hints}
      data-directions={keys.join(" ")}
      css={{ display: "inline-flex", flex: "none", color: palette.text }}
    >
      <svg
        aria-hidden="true"
        width={pad ? 21 : 34}
        height={pad ? 21 : 20}
        viewBox={pad ? "-10.5 -10.5 21 21" : "0 0 34 20"}
        fill={palette.surface0}
        stroke={palette.overlay1}
      >
        {pad && (
          <path
            strokeLinejoin="round"
            d="M-3.5 -10H3.5V-3.5H10V3.5H3.5V10H-3.5V3.5H-10V-3.5H-3.5Z"
          />
        )}
        {directions.map(([key, x, y, angle]) => (
          <g
            key={key}
            opacity={keys.includes(key) ? 1 : 0.32}
            transform={pad ? `rotate(${angle})` : `translate(${x} ${y})`}
          >
            {pad ? (
              <path d="M0 -9L2.5 -5H-2.5Z" stroke="none" fill="currentColor" />
            ) : (
              <>
                <rect
                  x="-5"
                  y="-4.5"
                  width="10"
                  height="9"
                  rx="1.75"
                  fill={palette.surface1}
                />
                <path
                  transform={`rotate(${angle})`}
                  d="M0 2.5V-2.5M-2.3 0L0 -2.5L2.3 0"
                  stroke="currentColor"
                  strokeWidth="1.25"
                  strokeLinecap="round"
                  fill="none"
                />
              </>
            )}
          </g>
        ))}
      </svg>
    </kbd>
  );
}

export function KeyGroup<P>({
  keys,
}: ExactProps<{ keys: readonly Command[] }, P>) {
  if (
    keys.length > 1 &&
    keys.every((key) => directions.some(([name]) => name === key))
  )
    return <DirectionKeys keys={keys} />;
  return (
    <>
      {keys.map((key, i) => (
        <Fragment key={key}>
          {i > 0 && "/"}
          <KeyHint command={key} />
        </Fragment>
      ))}
    </>
  );
}

const compact = {
  fontSize: 12,
  columnGap: 8,
  "& > span": { gap: 2 },
  "kbd[data-device=keyboard]:not([data-directions])": { paddingInline: 2 },
} as const;

const row = css({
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
  '[data-hint-area="compact"] > &': compact,
  '[data-hint-area="controls"] > &': {
    flexWrap: "nowrap",
    minHeight: 22,
    columnGap: 10,
  },
});

const footerRow = css({
  minHeight: 22,
  fontSize: typography.size.small,
  justifyContent: "flex-start",
  "& > [data-action]:first-of-type, & > :not([data-action]) + [data-action]": {
    marginLeft: "auto",
  },
  "@container (width < 660px)": compact,
});

export function CommandHints<P>({
  items,
  footer = false,
}: ExactProps<
  {
    items: readonly HintItem[];
    footer?: boolean;
  },
  P
>) {
  const { hints } = useControls();
  if (hints === "none" || !items.some(Boolean)) return null;
  return (
    <span
      inert
      data-command-hints={footer ? undefined : ""}
      css={[row, footer && footerRow]}
    >
      {items.map((item) => {
        if (!item) return null;
        const [keys, label] = item;
        const action =
          footer &&
          !keys.some((key) =>
            ["left", "right", "up", "down", "prev", "next"].includes(key),
          );
        return (
          <span key={keys.join("-")} data-action={action || undefined}>
            <KeyGroup keys={keys} />
            {label}
          </span>
        );
      })}
    </span>
  );
}
