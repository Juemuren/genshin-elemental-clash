import {
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { copy } from "../../i18n";
import * as S from "./styles";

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
    const observer = new ResizeObserver(update);
    observer.observe(view.current);
    observer.observe(content.current);
    update();
    return () => observer.disconnect();
  }, [update]);
  return (
    <S.SkillShelf>
      <S.SkillViewport
        ref={view}
        onScroll={update}
        role="group"
        aria-label={copy(t, "skill.skills")}
      >
        <S.Skills ref={content}>{children}</S.Skills>
      </S.SkillViewport>
      {above && <S.SkillCue data-direction="up" aria-hidden="true" />}
      {below && <S.SkillCue data-direction="down" aria-hidden="true" />}
    </S.SkillShelf>
  );
}
