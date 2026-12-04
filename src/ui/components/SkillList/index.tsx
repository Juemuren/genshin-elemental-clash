import { useTranslation } from "react-i18next";
import { characterSkills } from "../../../content/characters";
import { entity } from "../../i18n";

export function SkillList({ character }: { character: string }) {
  const { t } = useTranslation();
  return (
    <dl className="skill-list">
      {characterSkills(character).map((skill) => (
        <div key={skill}>
          <dt>{entity(t, "skills", skill, "name")}</dt>
          <dd>{entity(t, "skills", skill, "description")}</dd>
        </div>
      ))}
    </dl>
  );
}
