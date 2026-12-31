import { css } from "@emotion/react";
import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ExactProps } from "../../../shared/exactProps";
import { text } from "../../../shared/i18n/translator";
import { scrollBody, stageZoom } from "../../../shared/styles/mixins";
import { Button } from "../../../shared/ui/Button";
import { useSaves } from "..";

const overlay = css({
  position: "absolute",
  inset: 0,
  display: "grid",
  placeItems: "center",
  background: "var(--canvas-edge)",
  zIndex: 10,
});

const dialog = css({
  // 覆盖确认在舞台内，按屏幕尺寸排版后才能看清和点中按钮。
  zoom: stageZoom,
  padding: 26,
  maxWidth: 460,
  maxHeight: "100%",
  overflow: "hidden",
  borderRadius: 16,
  background: "var(--panel)",
  display: "grid",
  gap: 16,
  button: { position: "relative" },
  "@media (pointer: coarse)": {
    padding: 16,
    gap: 10,
    button: { minHeight: 44 },
  },
});

export function SaveProtection<P>({
  confirm,
  cancel,
}: ExactProps<
  {
    confirm: (keep: boolean) => void;
    cancel: () => void;
  },
  P
>) {
  const { t } = useTranslation();
  return (
    <div css={overlay}>
      <div
        role="dialog"
        aria-label={text(t, "history.save.backup.prompt")}
        css={dialog}
      >
        <div css={[scrollBody, { display: "grid", gap: "inherit" }]}>
          <p>{text(t, "history.save.backup.prompt")}</p>
          <div
            data-menu-hints=""
            css={{ textAlign: "center", "&:empty": { display: "none" } }}
          />
          <Button type="button" variant="primary" onClick={() => confirm(true)}>
            {text(t, "history.save.backup.keep.action")}
            <span data-key-slot="" />
          </Button>
          <Button type="button" onClick={() => confirm(false)}>
            {text(t, "history.save.backup.skip.action")}
            <span data-key-slot="" />
          </Button>

          <Button type="button" data-cancel="" onClick={cancel}>
            {text(t, "shared.cancel.action")}
            <span data-key-slot="" />
          </Button>
        </div>
      </div>
    </div>
  );
}

export function useSaveProtection() {
  const auto = useSaves((s) => s.entries.find((entry) => entry.id === "auto"));
  const [pending, setPending] = useState<{ proceed: () => void }>();
  const current = useRef<typeof pending>(undefined);
  useLayoutEffect(
    () => () => {
      current.current = undefined;
    },
    [],
  );
  function protect(proceed: () => void) {
    if (!auto) return proceed();
    current.current = { proceed };
    setPending(current.current);
  }
  function cancel() {
    current.current = undefined;
    setPending(undefined);
  }
  function confirm(keep: boolean) {
    if (!pending || current.current !== pending) return;
    if (keep && auto && !useSaves.getState().save(auto.snapshot)) return;
    cancel();
    pending.proceed();
  }
  return {
    auto,
    protect,
    protection: pending && <SaveProtection cancel={cancel} confirm={confirm} />,
  };
}
