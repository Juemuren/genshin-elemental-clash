import { css } from "@emotion/react";
import { characterSkills } from "@gec/content/characters";
import { useTranslation } from "react-i18next";
import type { ExactProps } from "../../../shared/exactProps";
import { typography } from "../../../shared/styles/tokens";
import { entity } from "../../messages";

const skillListStyle = css({
  display: "grid",
  gap: "0.7rem",
  margin: "0",
  dt: {
    color: "var(--accent)",
    fontWeight: typography.weight.medium,
    fontSize: "0.95rem",
  },
  dd: {
    margin: "0.22rem 0 0",
    color: "var(--text-muted)",
    lineHeight: typography.lineHeight.reading,
    fontSize: "0.9rem",
  },
});

export function SkillList<P>({
  character,
}: ExactProps<{ character: string }, P>) {
  const { t } = useTranslation();
  return (
    <dl css={skillListStyle}>
      {characterSkills(character).map((skill) => (
        <div key={skill}>
          <dt>{entity(t, "skills", skill, "name")}</dt>
          <dd>{entity(t, "skills", skill, "description")}</dd>
        </div>
      ))}
    </dl>
  );
}
