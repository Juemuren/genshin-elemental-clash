export function shortcutName(e: KeyboardEvent) {
  return [
    e.ctrlKey && "Ctrl",
    e.altKey && "Alt",
    e.metaKey && "Meta",
    e.shiftKey && "Shift",
    e.code.replace(/^(Key|Digit)/, ""),
  ]
    .filter(Boolean)
    .join("+");
}
