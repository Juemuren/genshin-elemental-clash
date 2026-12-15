/** @jsxImportSource @emotion/react */

import { css } from "@emotion/react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSaves } from "../../../application/saves";
import { copy } from "../../i18n";
import { downloadSnapshot } from "../../pages/Records";
import { Button, IconButton } from "../Button";

const notice = css({
  position: "absolute",
  bottom: 20,
  left: "50%",
  transform: "translateX(-50%)",
  width: "max-content",
  maxWidth: "92%",
  display: "flex",
  alignItems: "center",
  gap: 12,
  borderRadius: 12,
  boxShadow: "0 6px 20px var(--shadow-strong)",
  border: "1px solid var(--hud-border)",
  fontSize: 14,
  button: { padding: "6px 12px" },
  background: "var(--panel)",
  padding: 16,
  zIndex: 20,
});

export function ErrorNotice() {
  const { t } = useTranslation();
  const error = useSaves((s) => s.error);
  const dismiss = useSaves((s) => s.dismiss);
  if (!error) return null;
  return (
    <div role="alert" css={notice}>
      <span>
        {copy(t, `records.${error.kind}`)}
        {error.full && <> · {copy(t, "records.full")}</>}
      </span>
      {error.backup && (
        <Button
          type="button"
          onClick={() => error.backup && downloadSnapshot(error.backup)}
        >
          {copy(t, "records.backupFile")}
        </Button>
      )}
      <IconButton
        icon={X}
        label={copy(t, "records.close")}
        type="button"
        onClick={dismiss}
      />
    </div>
  );
}
