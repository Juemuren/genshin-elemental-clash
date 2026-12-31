import { History, Network, Play, Swords } from "lucide-react";
import { motion } from "motion/react";
import { useTranslation } from "react-i18next";
import { Summary } from "../../features/saves/Summary";
import { MenuScene } from "../../game/presentation/MenuScene";
import type { Snapshot } from "../../game/record";
import { text } from "../../shared/i18n/translator";
import { ButtonIcon } from "../../shared/ui/Button";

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
      <h1>{text(t, "app.name")}</h1>
      <p>{text(t, "app.english.name")}</p>
      {auto && (
        <motion.button
          aria-label={text(t, "history.save.resume.action")}
          type="button"
          onClick={resume}
          whileHover={{ x: 6 }}
        >
          <ButtonIcon icon={Play} size="menu" />
          {text(t, "history.save.resume.action")}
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
        {text(t, "navigation.openSetup.action")}
        <span data-key-slot="" />
      </motion.button>
      <motion.button data-secondary type="button" onClick={onLan}>
        <ButtonIcon icon={Network} size="menu" />
        {text(t, "navigation.openMultiplayer.action")}
        <span data-key-slot="" />
      </motion.button>
      <motion.button
        data-secondary
        type="button"
        onClick={records}
        whileHover={{ x: 6 }}
      >
        <ButtonIcon icon={History} size="menu" />
        {text(t, "navigation.openHistory.action")}
        <span data-key-slot="" />
      </motion.button>
    </MenuScene>
  );
}
