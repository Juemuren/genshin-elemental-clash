/** @jsxImportSource @emotion/react */
import { css } from "@emotion/react";
import { useTranslation } from "react-i18next";
import { entity } from "../../i18n";
import { elementAppearance } from "../../presentation/element-appearance";

const elementIconStyle = css({
  objectFit: "contain",
  flex: "0 0 auto",
});

export const ElementIcon = ({ element }: { element: string }) => {
  const { t } = useTranslation();
  const { icon } = elementAppearance(element);
  return (
    icon && (
      <img
        css={elementIconStyle}
        src={icon}
        width="28"
        height="28"
        alt={entity(t, "elements", element)}
      />
    )
  );
};
