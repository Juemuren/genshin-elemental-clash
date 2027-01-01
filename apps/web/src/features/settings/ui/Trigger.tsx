import { Settings as SettingsIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { text } from "../../../shared/i18n/translator";
import { ButtonIcon } from "../../../shared/ui/Button";
export function SettingsTrigger({ open }: { open: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" aria-haspopup="dialog" onClick={open}>
      <ButtonIcon icon={SettingsIcon} />
      {text(t, "menu.openSettings.action")}
    </button>
  );
}
