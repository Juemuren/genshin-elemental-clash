import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ExactProps } from "../shared/exactProps";
import { text } from "../shared/i18n/translator";
import type { TextField } from "../shared/input/controls";
import symbols from "../shared/symbols.json";
import { Panel, PanelScrollBody } from "../shared/ui/Panel";

const alphabet =
  "1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ .:/+-_=,;!?@#$%&*()[]{}<>|~^'\"\\\u0060";
export function ScreenKeyboard<P>({
  field,
  close,
}: ExactProps<
  {
    field: TextField;
    close: () => void;
  },
  P
>) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setText] = useState(field.value);
  const [hex, setHex] = useState<string>();
  useLayoutEffect(() => {
    const panel = dialog.current;
    panel?.showModal();
    return () => {
      panel?.close();
      field.focus();
    };
  }, [field]);
  function apply() {
    if (hex !== undefined) {
      const point = Number.parseInt(hex, 16);
      if (
        point > 0 &&
        point <= 0x10ffff &&
        !(point >= 0xd800 && point <= 0xdfff)
      ) {
        setText(draft + String.fromCodePoint(point));
        setHex(undefined);
      }
      return;
    }
    if (!field.isConnected) return close();
    const proto =
      field instanceof HTMLInputElement
        ? HTMLInputElement.prototype
        : HTMLTextAreaElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(field, draft);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    close();
  }
  return (
    <Panel
      layout={{ width: 600, height: "content", scroll: "body" }}
      ref={dialog}
      aria-label={field.ariaLabel ?? field.placeholder}
      onCancel={close}
    >
      <PanelScrollBody>
        <div
          css={{
            button: { minHeight: 34 },
            output: {
              display: "block",
              overflowWrap: "anywhere",
              maxHeight: 90,
              overflow: "auto",
              minHeight: 32,
            },
          }}
        >
          <output data-scroll="" data-region="text">
            {draft}
            {hex !== undefined && ` U+${hex}`}
          </output>
          <div
            data-grid=""
            data-region="keys"
            css={{
              display: "grid",
              gridTemplateColumns: "repeat(10,1fr)",
              gap: 3,
            }}
          >
            {Array.from(
              hex === undefined ? alphabet : "0123456789ABCDEF",
              (letter) => (
                <button
                  type="button"
                  key={letter}
                  onClick={() => {
                    if (hex !== undefined) setHex((hex + letter).slice(0, 6));
                    else setText(draft + letter);
                  }}
                >
                  {letter === " " ? symbols.space : letter}
                </button>
              ),
            )}
          </div>
          <div
            data-region="edit"
            css={{ display: "flex", gap: 6, marginTop: 8 }}
          >
            <button
              type="button"
              onClick={() =>
                hex === undefined
                  ? setText(Array.from(draft).slice(0, -1).join(""))
                  : setHex(hex.slice(0, -1))
              }
            >
              ⌫
            </button>
            <button type="button" onClick={() => setText("")}>
              ⌧
            </button>
            <button
              type="button"
              onClick={() => setHex(hex === undefined ? "" : undefined)}
            >
              U+
            </button>
            <button
              type="button"
              disabled={field.maxLength >= 0 && draft.length > field.maxLength}
              data-hint-keys="accept"
              data-confirm=""
              onClick={apply}
            >
              {text(t, "shared.confirm.action")}
              <span data-key-slot="" />
            </button>
            <button type="button" onClick={close}>
              {text(t, "shared.cancel.action")}
            </button>
          </div>
        </div>
      </PanelScrollBody>
      <div
        data-hint-area=""
        css={{ textAlign: "center", "&:empty": { display: "none" } }}
      />
    </Panel>
  );
}
