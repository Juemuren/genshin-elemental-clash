import { useTranslation } from "react-i18next";
import type { useRoom } from "../../features/session/multiplayer";
import { copy } from "../../game/messages";
import { CloseButton } from "../../shared/ui/Button";
import { HelpTip } from "../../shared/ui/HelpTip";
import { PanelHeader } from "../../shared/ui/Panel";

export type Session = ReturnType<typeof useRoom>;

export function DialogHeader({
  title,
  hint,
  close,
}: {
  title: string;
  hint?: string;
  close: () => void;
}) {
  const { t } = useTranslation();
  return (
    <PanelHeader>
      <strong>{title}</strong>
      {hint && (
        <HelpTip
          text={hint}
          label={copy(t, "common.helpLabel", { label: title })}
        />
      )}
      <CloseButton label={copy(t, "common.close")} onClick={close} />
    </PanelHeader>
  );
}

export const exchangeLayout = {
  width: 760,
  height: "content",
  inlineInset: 24,
  scroll: "body",
} as const;
