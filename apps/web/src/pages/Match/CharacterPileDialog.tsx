import { isKnownCard, type PreviewCard } from "@gec/engine/types";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { text } from "../../shared/i18n/translator";
import { CloseButton } from "../../shared/ui/Button";
import * as D from "./Distribution/styles";
import { CardFace, cardDetails } from "./Hand/CardButton";
import { CardRow, rowWidth } from "./Hand/CardRow";
import { FloatingDetails } from "./Overlays";
import * as S from "./styles";
import { useDetails } from "./useDetails";

export function CharacterPileDialog({
  name,
  cards,
  close,
}: {
  name: string;
  cards: readonly PreviewCard[];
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
    <S.CharacterPile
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
        data-hint-area=""
        style={{
          width: Math.max(280, rowWidth(cards.length) + 40),
          maxWidth: "98%",
          gridTemplateRows: "auto minmax(0, 1fr)",
          justifyItems: "center",
        }}
      >
        <S.PanelHeader>
          <h2>{title}</h2>
          <CloseButton label={text(t, "shared.close.action")} onClick={close} />
        </S.PanelHeader>
        <CardRow
          cards={cards}
          render={(card) => (
            <S.PlayCard
              type="button"
              {...(isKnownCard(card)
                ? details.bind(cardDetails(t, card.kind, card), true)
                : { tabIndex: -1 })}
            >
              <CardFace card={card} />
            </S.PlayCard>
          )}
        />
      </D.Panel>
      {details.detail && <FloatingDetails detail={details.detail} />}
    </S.CharacterPile>
  );
}
