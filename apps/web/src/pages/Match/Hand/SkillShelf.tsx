import {
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { text } from "../../../shared/i18n/translator";
import { observeLayout } from "../../../shared/layout/observeLayout";
import * as S from "../styles";

export function SkillShelf({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const view = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [above, setAbove] = useState(false);
  const [below, setBelow] = useState(false);
  const update = useCallback(() => {
    const node = view.current;
    if (!node) return;
    setAbove(node.scrollTop > 1);
    setBelow(node.scrollHeight - node.clientHeight - node.scrollTop > 1);
  }, []);
  useLayoutEffect(() => {
    if (!view.current || !content.current) return;
    return observeLayout(update, view.current, content.current);
  }, [update]);
  return (
    <S.SkillShelf>
      <S.SkillViewport
        ref={view}
        onScroll={update}
        role="group"
        aria-label={text(t, "match.skill.skills.title")}
      >
        <S.Skills ref={content}>{children}</S.Skills>
      </S.SkillViewport>
      {above && <S.SkillCue data-direction="up" aria-hidden="true" />}
      {below && <S.SkillCue data-direction="down" aria-hidden="true" />}
    </S.SkillShelf>
  );
}
