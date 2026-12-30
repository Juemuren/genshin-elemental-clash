import type { GameEvent } from "@gec/engine/types";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { copy, entity } from "../../i18n";
import { CardFace } from "./CardButton";
import * as S from "./styles";

const Face = motion.create(S.DisplayCard);
const back = { faceDown: true, id: -1 } as const;
type Judgment = Extract<
  GameEvent["message"],
  { kind: "judged" | "judgmentReplaced" }
>;

export function JudgmentPanel({
  message,
  id,
  waiting,
  reveal,
}: {
  message: Judgment;
  id: number;
  waiting: boolean;
  reveal: (id: number) => void;
}) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [turned, setTurned] = useState(-1);
  const replaced = message.kind === "judgmentReplaced";
  const revealed = reduced || replaced || turned === id;
  const front = replaced ? { x: 40, opacity: 0 } : { rotateY: 90, scale: 1.08 };
  const initial = revealed ? front : { y: 10, opacity: 0 };
  const source =
    message.kind === "judged" && message.delayed
      ? entity(t, "cards", message.delayed.kind, "name")
      : entity(t, "skills", message.skill, "name");
  return (
    <S.Duel role="status">
      <strong>
        {copy(t, replaced ? "judgment.replaced" : "judgment.title", { source })}
      </strong>
      <figure>
        <figcaption>
          {copy(t, "fighter.seatNumber", { seat: message.character.seat + 1 })}
        </figcaption>
        <S.DuelSlot css={{ margin: "auto" }} data-winner={revealed}>
          <AnimatePresence>
            <Face
              key={revealed ? id : "back"}
              initial={reduced ? false : initial}
              exit={
                revealed && !reduced
                  ? { x: -40, opacity: 0 }
                  : { opacity: 0, transition: { duration: 0 } }
              }
              animate={
                revealed
                  ? { rotateY: 0, scale: 1, x: 0, opacity: 1 }
                  : { y: 0, opacity: 1, rotateY: -90, scale: 1.08 }
              }
              transition={
                revealed
                  ? { duration: 0.2, ease: "easeOut" }
                  : {
                      duration: 0.18,
                      rotateY: { delay: 0.32, duration: 0.18, ease: "easeIn" },
                    }
              }
              onAnimationComplete={() => {
                if (!revealed) setTurned(id);
                else if (!replaced) reveal(id);
              }}
            >
              <CardFace card={revealed ? message.face : back} />
            </Face>
          </AnimatePresence>
        </S.DuelSlot>
      </figure>
      {waiting && revealed && (
        <div css={{ marginTop: 6 }}>{copy(t, "judgment.waiting")}</div>
      )}
    </S.Duel>
  );
}
