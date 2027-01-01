import { BookOpen, LibraryBig } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Reference } from "../../features/reference/dialog";
import { referenceLabels } from "../../game/messages/text";
import { text } from "../../shared/i18n/translator";
import { ButtonIcon } from "../../shared/ui/Button";
export function References({
  onReference,
}: {
  onReference: (item: Reference) => void;
}) {
  const { t } = useTranslation();
  return (["rules", "archives"] as const).map((item) => (
    <button
      key={item}
      type="button"
      aria-haspopup="dialog"
      onClick={() => {
        onReference(item);
      }}
    >
      <ButtonIcon icon={item === "rules" ? BookOpen : LibraryBig} />
      {text(t, referenceLabels[item].open)}
    </button>
  ));
}
