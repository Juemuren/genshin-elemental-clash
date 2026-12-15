/** @jsxImportSource @emotion/react */
import { css } from "@emotion/react";
import { useTranslation } from "react-i18next";
import { copy } from "../../i18n";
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
  padding: 26,
  maxWidth: 460,
  borderRadius: 16,
  background: "var(--panel)",
  display: "grid",
  gap: 16,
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
      <div role="dialog" aria-label={copy(t, "records.backup")} css={dialog}>
        <p>{copy(t, "records.backup")}</p>
        <Button type="button" variant="primary" onClick={() => confirm(true)}>
          {copy(t, "records.keep")}
        </Button>
        <Button type="button" onClick={() => confirm(false)}>
          {copy(t, "records.replace")}
        </Button>

        <Button type="button" onClick={cancel}>
          {copy(t, "records.cancel")}
        </Button>
      </div>
    </div>
  );
}
