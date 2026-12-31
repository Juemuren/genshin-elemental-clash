import { useTranslation } from "react-i18next";
import type { useRoom } from "../../features/session/multiplayer";
import { text } from "../../shared/i18n/translator";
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
          label={text(t, "shared.help.accessibleName", { label: title })}
        />
      )}
      <CloseButton label={text(t, "shared.close.action")} onClick={close} />
    </PanelHeader>
  );
}

export const exchangeLayout = {
  width: 760,
  height: "content",
  inlineInset: 24,
  scroll: "body",
} as const;
