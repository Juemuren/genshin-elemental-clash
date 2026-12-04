/** @jsxImportSource @emotion/react */
import { css } from "@emotion/react";
import { useTranslation } from "react-i18next";
import { characterSkills } from "../../../content/characters";
import { entity } from "../../i18n";

const skillListStyle = css({
  display: "grid",
  gap: "0.7rem",
  margin: "0",
  dt: {
    color: "var(--gold)",
    fontWeight: "600",
    fontSize: "0.95rem",
  },
  dd: {
    margin: "0.22rem 0 0",
    color: "var(--muted)",
    lineHeight: "1.5",
    fontSize: "0.9rem",
  },
});

export function SkillList({ character }: { character: string }) {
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
