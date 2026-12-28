import { css } from "@emotion/react";
import { useTranslation } from "react-i18next";
import type { ExactProps } from "../../exactProps";
import { entity } from "../../i18n";
import { elementAppearance } from "../../presentation/element-appearance";
import { panelQueries } from "../../styles/contracts";

const elementIconStyle = css({
  objectFit: "contain",
  flex: "0 0 auto",
});

function square(size: number) {
  return { width: size, height: size };
}
const sizes = {
  detail: square(28),
  card: { ...square(20), pointerEvents: "none" },
  title: { ...square(24), [panelQueries.pickerCompactHeight]: square(18) },
  mark: { ...square(60), "[data-seat] &": square(27) },
  aura: square(13),
} as const;

type ElementIconProps = { element: string; usage?: keyof typeof sizes };
export function ElementIcon<P>({
  element,
  usage = "detail",
}: ExactProps<ElementIconProps, P>) {
  const { t } = useTranslation();
  const { icon } = elementAppearance(element);
  return (
    icon && (
      <img
        css={[elementIconStyle, sizes[usage]]}
        src={icon}
        alt={entity(t, "elements", element)}
      />
    )
  );
}
