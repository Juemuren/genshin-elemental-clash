/** @jsxImportSource @emotion/react */
import { css, keyframes } from "@emotion/react";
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

const shimmer = keyframes({
  from: { backgroundPosition: "0 0, 0% 50%" },
  to: { backgroundPosition: "0 0, 200% 50%" },
});

const skillButton = css({
  '&[aria-pressed="true"]': {
    color: "var(--gold)",
    border: "2px solid transparent",
    background:
      "linear-gradient(var(--button), var(--button)) padding-box, linear-gradient(110deg, #af803a, #fff1af, #af803a) border-box",
    backgroundSize: "100% 100%, 200% 100%",
    boxShadow: "0 0 0.65rem #e9b44a55",
    "@media (prefers-reduced-motion: no-preference)": {
      animation: `${shimmer} 2s linear infinite`,
    },
  },
});

export function SkillList({
  character,
  skills,
  controls,
}: {
  character: string;
  skills?: readonly string[];
  controls?: {
    available: readonly string[];
    selected?: string;
    select: (skill: string) => void;
  };
}) {
  const { t } = useTranslation();
  return (
    <dl css={skillListStyle}>
      {(skills ?? characterSkills(character)).map((skill) => (
        <div key={skill}>
          <dt>
            {controls ? (
              <button
                type="button"
                css={skillButton}
                disabled={!controls.available.includes(skill)}
                aria-pressed={controls.selected === skill}
                onClick={() => controls.select(skill)}
              >
                {entity(t, "skills", skill, "name")}
              </button>
            ) : (
              entity(t, "skills", skill, "name")
            )}
          </dt>
          <dd>{entity(t, "skills", skill, "description")}</dd>
        </div>
      ))}
    </dl>
  );
}
