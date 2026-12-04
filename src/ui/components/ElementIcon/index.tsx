import { useTranslation } from "react-i18next";
import { entity } from "../../i18n";
import { elementAppearance } from "../../presentation/element-appearance";

export const ElementIcon = ({ element }: { element: string }) => {
  const { t } = useTranslation();
  const { icon } = elementAppearance(element);
  return (
    icon && (
      <img
        className="element-icon"
        src={icon}
        width="28"
        height="28"
        alt={entity(t, "elements", element)}
      />
    )
  );
};
