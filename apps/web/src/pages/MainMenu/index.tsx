import { History, Network, Play, Swords } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { MenuScene } from "../../game/presentation/MenuScene";
import { text } from "../../shared/i18n/translator";
import { ButtonIcon } from "../../shared/ui/Button";

export function MainMenu({
  onStart,
  onLan,
  auto,
  records,
}: {
  onLan: () => void;
  onStart: () => void;
  auto?: { summary: ReactNode; resume: () => void };
  records: () => void;
}) {
  const { t } = useTranslation();
  return (
    <MenuScene>
      <h1>{text(t, "menu.name")}</h1>
      <p>{text(t, "menu.english.name")}</p>
      {auto && (
        <motion.button
          aria-label={text(t, "history.save.resume.action")}
          type="button"
          onClick={auto.resume}
          whileHover={{ x: 6 }}
        >
          <ButtonIcon icon={Play} size="menu" />
          {text(t, "history.save.resume.action")}
          <small>{auto.summary}</small>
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
        {text(t, "menu.openSetup.action")}
        <span data-key-slot="" />
      </motion.button>
      <motion.button data-secondary type="button" onClick={onLan}>
        <ButtonIcon icon={Network} size="menu" />
        {text(t, "menu.openMultiplayer.action")}
        <span data-key-slot="" />
      </motion.button>
      <motion.button
        data-secondary
        type="button"
        onClick={records}
        whileHover={{ x: 6 }}
      >
        <ButtonIcon icon={History} size="menu" />
        {text(t, "menu.openHistory.action")}
        <span data-key-slot="" />
      </motion.button>
    </MenuScene>
  );
}
