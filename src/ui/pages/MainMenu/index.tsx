/** @jsxImportSource @emotion/react */
import { css } from "@emotion/react";
import { motion, useReducedMotion } from "motion/react";
import { useTranslation } from "react-i18next";
import cardBack from "../../../../assets/card-back.svg";
import { copy } from "../../i18n";

const scene = css({
  position: "absolute",
  inset: 0,
  display: "flex",
  alignItems: "center",
  paddingLeft: "10%",
  background:
    "radial-gradient(circle at 72% 49%, var(--menu-glow), var(--canvas) 52%, var(--header))",
  h1: {
    font: "bold 78px/1.25 'Songti SC', SimSun, serif",
    letterSpacing: ".17em",
    color: "var(--accent)",
  },
  p: {
    letterSpacing: ".36em",
    color: "var(--menu-starlight)",
    fontSize: 14,
    margin: "8px 0 58px 4px",
  },
  button: {
    width: 310,
    padding: "16px 24px",
    fontSize: 21,
    letterSpacing: ".2em",
    textAlign: "left",
    background: "var(--accent)",
    color: "var(--text-inverse)",
    border: 0,
    "&::before": { content: '"✦"', marginRight: 18 },
    "&:hover, &:focus-visible": { background: "var(--accent-hover)" },
  },
});
const orbit = css({
  position: "absolute",
  left: "72%",
  top: "50%",
  transform: "translate(-50%,-50%)",
  width: "min(42%, 526px)",
  aspectRatio: "1",
  borderRadius: "50%",
  border: "1px solid var(--menu-orbit)",
  outline: "1px dashed var(--menu-orbit)",
  outlineOffset: 16,
  display: "grid",
  placeItems: "center",
  "&::before": {
    content: '""',
    position: "absolute",
    inset: "9%",
    border: "1px solid var(--menu-orbit)",
    transform: "rotate(45deg)",
  },
  span: { position: "absolute", color: "var(--accent)", fontSize: 22 },
  div: { width: "43%", display: "grid" },
  img: {
    gridArea: "1 / 1",
    width: "100%",
    filter: "drop-shadow(0 14px 17px var(--menu-shadow))",
    transform: "translate(-11%, 4%) rotate(-4deg)",
  },
  "img:first-child": { transform: "translate(-35%, -3%) rotate(-23deg)" },
  "img:nth-child(2)": { transform: "translate(32%, -6%) rotate(16deg)" },
});

export function MainMenu({ onStart }: { onStart: () => void }) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  return (
    <section css={scene}>
      <motion.div
        initial={{ opacity: 0, x: -12 }}
        animate={{ opacity: 1, x: 0 }}
      >
        <h1>{copy(t, "menu.brand")}</h1>
        <p>{copy(t, "menu.brandEn")}</p>
        <motion.button type="button" onClick={onStart} whileHover={{ x: 6 }}>
          {copy(t, "menu.newMatch")}
        </motion.button>
      </motion.div>
      <div css={orbit} aria-hidden="true">
        {[12, 66, 134, 189, 230, 287, 326].map((angle) => (
          <span
            key={angle}
            style={{
              transform: `rotate(${angle}deg) translateY(-1px)`,
              inset: -13,
              textAlign: "center",
            }}
          >
            ✦
          </span>
        ))}
        <motion.div
          animate={{ y: reduced ? 0 : [0, -7, 0] }}
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
        >
          <img src={cardBack} alt="" />
          <img src={cardBack} alt="" />
          <img src={cardBack} alt="" />
        </motion.div>
      </div>
    </section>
  );
}
