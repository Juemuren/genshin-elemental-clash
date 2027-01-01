import { Info } from "lucide-react";
import { useTranslation } from "react-i18next";
import { text } from "../../shared/i18n/translator";
import { ButtonIcon } from "../../shared/ui/Button";
export function AboutTrigger({ open }: { open: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" aria-haspopup="dialog" onClick={open}>
      <ButtonIcon icon={Info} />
      {text(t, "menu.openAbout.action")}
    </button>
  );
}
