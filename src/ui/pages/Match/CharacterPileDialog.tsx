import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { Card } from "../../../engine/types";
import { IconButton } from "../../components/Button";
import { copy } from "../../i18n";
import { CardFace, cardDetails } from "./CardButton";
import { CardRow, rowWidth } from "./CardRow";
import * as D from "./Distribution/styles";
import { FloatingDetails } from "./Overlays";
import * as S from "./styles";
import { useDetails } from "./useDetails";

export function CharacterPileDialog({
  name,
  cards,
  close,
}: {
  name: string;
  cards: readonly Card[];
  close: () => void;
}) {
  const { t } = useTranslation();
  const details = useDetails();
  const title = `${name}[${cards.length}]`;
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    panel.current?.focus();
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);
  return (
    <S.PileLayer
      {...details.handlers}
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
      }}
    >
      <D.Panel
        style={{
          width: Math.max(280, rowWidth(cards.length) + 40),
          maxWidth: "98%",
          gridTemplateRows: "auto auto",
          justifyItems: "center",
        }}
      >
        <D.Heading>
          <h2>{title}</h2>
          <IconButton
            icon={X}
            label={copy(t, "menu.closeReference")}
            type="button"
            onClick={close}
          />
        </D.Heading>
        <CardRow
          cards={cards}
          render={(card) => (
            <S.PlayCard
              type="button"
              {...(card.kind
                ? details.bind(cardDetails(t, card.kind, card))
                : { tabIndex: -1 })}
            >
              <CardFace card={card} />
            </S.PlayCard>
          )}
        />
      </D.Panel>
      {details.detail && <FloatingDetails detail={details.detail} />}
    </S.PileLayer>
  );
}
