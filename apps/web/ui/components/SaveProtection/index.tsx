import { css } from "@emotion/react";
import { useTranslation } from "react-i18next";
import { copy } from "../../i18n";
import { scrollBody, stageZoom } from "../../styles/mixins";
import { Button } from "../Button";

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
  "@media (pointer: coarse)": {
    padding: 16,
    gap: 10,
    button: { minHeight: 44 },
  },
});

export function SaveProtection({
  confirm,
  cancel,
}: {
  confirm: (keep: boolean) => void;
  cancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div css={overlay}>
      <div role="dialog" aria-label={copy(t, "save.backup")} css={dialog}>
        <div css={[scrollBody, { display: "grid", gap: "inherit" }]}>
          <p>{copy(t, "save.backup")}</p>
          <Button type="button" variant="primary" onClick={() => confirm(true)}>
            {copy(t, "save.keep")}
          </Button>
          <Button type="button" onClick={() => confirm(false)}>
            {copy(t, "save.replace")}
          </Button>

          <Button type="button" data-cancel="" onClick={cancel}>
            {copy(t, "common.cancel")}
          </Button>
        </div>{" "}
      </div>
    </div>
  );
}
