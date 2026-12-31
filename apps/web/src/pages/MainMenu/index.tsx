import { History, Network, Play, Swords } from "lucide-react";
import { motion } from "motion/react";
import { useTranslation } from "react-i18next";
import { Summary } from "../../features/saves/Summary";
import { copy } from "../../game/messages";
import { MenuScene } from "../../game/presentation/MenuScene";
import type { Snapshot } from "../../game/record";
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
