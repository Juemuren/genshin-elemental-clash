import { css } from "@emotion/react";
import { History, Network, Play, Swords } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import cardBack from "../../../../../../assets/card-back.svg";
import type { Snapshot } from "../../../application/record";
import { ButtonIcon } from "../../components/Button";
import { FourPointStar } from "../../components/FourPointStar";
import { copy } from "../../i18n";
import { stageSize } from "../../styles/mixins";
import { spacing } from "../../styles/tokens";
import { Summary } from "../Records";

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
    fontSize: stageSize({ base: 14, limit: 18 }),
    margin: "8px 0 58px 4px",
  },
  "button:where(:not([role]))": {
    position: "relative",
    display: "block",
    marginBottom: spacing.md,
    small: {
      display: "block",
      margin: "6px 0 0 35px",
      fontSize: stageSize({ base: 13, limit: 21, screenMin: 10 }),
      letterSpacing: 0,
    },
    "&[data-secondary]": {
      color: "var(--text)",
      background: "var(--panel)",
      border: "1px solid var(--border)",
      "&:hover, &:focus-visible": {
        color: "var(--accent)",
        borderColor: "var(--accent)",
        background: "var(--selection)",
      },
    },
    width: 310,
    padding: "16px 24px",
    fontSize: stageSize({ base: 21, limit: 30, screenMin: 15 }),
    letterSpacing: ".2em",
    textAlign: "left",
    background: "var(--accent)",
    color: "var(--text-inverse)",
    border: 0,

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
  "img:first-of-type": { transform: "translate(-35%, -3%) rotate(-23deg)" },
  "img:nth-of-type(2)": { transform: "translate(32%, -6%) rotate(16deg)" },
});

export function MainMenu({
  onStart,
  onLan,
  auto,
  resume,
  records,
}: {
  onLan: () => void;
  onStart: () => void;
  auto?: Snapshot;
  resume: () => void;
  records: () => void;
}) {
  const { t } = useTranslation();
  return (
    <MenuScene>
      <h1>{copy(t, "menu.brand")}</h1>
      <p>{copy(t, "menu.brandEn")}</p>
      {auto && (
        <motion.button
          aria-label={copy(t, "match.continue")}
          type="button"
          onClick={resume}
          whileHover={{ x: 6 }}
        >
          <ButtonIcon icon={Play} size="menu" />
          {copy(t, "match.continue")}
          <small>
            <Summary snapshot={auto} />
          </small>
          <span data-key-slot="" />
        </motion.button>
      )}
      <motion.button
        data-secondary={auto ? true : undefined}
        type="button"
        onClick={onStart}
        whileHover={{ x: 6 }}
      >
        <ButtonIcon icon={Swords} size="menu" />
        {copy(t, "menu.newMatch")}
        <span data-key-slot="" />
      </motion.button>
      <motion.button data-secondary type="button" onClick={onLan}>
        <ButtonIcon icon={Network} size="menu" />
        {copy(t, "lan.title")}
        <span data-key-slot="" />
      </motion.button>
      <motion.button
        data-secondary
        type="button"
        onClick={records}
        whileHover={{ x: 6 }}
      >
        <ButtonIcon icon={History} size="menu" />
        {copy(t, "records.title")}
        <span data-key-slot="" />
      </motion.button>
    </MenuScene>
  );
}
export function MenuScene({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  return (
    <section data-region="menu" css={scene}>
      <motion.div
        initial={{ opacity: 0, x: -12 }}
        animate={{ opacity: 1, x: 0 }}
      >
        {children}
        <div
          data-menu-hints=""
          css={{
            height: 28,
            display: "flex",
            alignItems: "center",
            color: "var(--text-muted)",
          }}
        />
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
            <FourPointStar />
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
