import { css } from "@emotion/react";
import { useTranslation } from "react-i18next";
import { useSaves } from "../../../application/saves";
import { copy } from "../../i18n";
import { downloadSnapshot } from "../../pages/Records";
import { Button, CloseButton } from "../Button";

const errorLabels = {
  autoFailed: "storage.autoFailed",
  deleteFailed: "storage.deleteFailed",
  isolateFailed: "storage.isolateFailed",
  isolatedAuto: "storage.isolatedAuto",
  isolatedRecords: "storage.isolatedRecords",
  manualFailed: "storage.manualFailed",
  readFailed: "storage.readFailed",
  replayFailed: "storage.replayFailed",
  settingFailed: "storage.settingFailed",
} as const;

const notice = css({
  position: "absolute",
  bottom: 20,
  left: "50%",
  transform: "translateX(-50%)",
  width: "max-content",
  maxWidth: "92%",
  display: "flex",
  alignItems: "flex-start",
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
        {copy(t, errorLabels[error.kind])}
        {error.full && <> · {copy(t, "storage.full")}</>}
      </span>
      {error.backup && (
        <Button
          type="button"
          onClick={() => error.backup && downloadSnapshot(error.backup)}
        >
          {copy(t, "storage.backupFile")}
        </Button>
      )}
      <CloseButton label={copy(t, "common.close")} onClick={dismiss} />
    </div>
  );
}
