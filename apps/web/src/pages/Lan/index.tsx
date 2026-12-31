import {
  Activity,
  ArrowLeft,
  FileText,
  LogIn,
  Plus,
  Settings2,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import cardBack from "../../../../../assets/card-back.svg";
import { useMatch } from "../../features/session";
import { useRoom } from "../../features/session/multiplayer";
import { MenuScene } from "../../game/presentation/MenuScene";
import { text } from "../../shared/i18n/translator";
import { Button, ButtonIcon } from "../../shared/ui/Button";
import { Details } from "./Details";
import { Diagnostics } from "./Diagnostics";
import { Exchange } from "./Exchange";
import { LanCode } from "./LanCode";
import { RoomPanel } from "./Lobby";
import * as S from "./styles";

type Screen = "entry" | "host" | "guest";
export function Lan({
  screen,
  change,
  onDraftChange,
}: {
  onDraftChange: (active: boolean) => void;
  screen: Screen;
  change: (s: Screen) => void;
}) {
  const { t } = useTranslation();
  const [attempt, setAttempt] = useState(0);
  if (screen === "entry")
    return (
      <MenuScene>
        <h1>{text(t, "multiplayer.title")}</h1>
        <S.Entry>
          <motion.button
            type="button"
            whileHover={{ x: 6 }}
            onClick={() => change("host")}
          >
            <ButtonIcon icon={Plus} size="menu" />
            {text(t, "multiplayer.room.create.action")}
            <span data-key-slot="" />
          </motion.button>
          <motion.button
            data-secondary
            type="button"
            whileHover={{ x: 6 }}
            onClick={() => change("guest")}
          >
            <ButtonIcon icon={LogIn} size="menu" />
            {text(t, "multiplayer.room.join.action")}
            <span data-key-slot="" />
          </motion.button>
        </S.Entry>
      </MenuScene>
    );
  return (
    <Room
      key={screen + attempt}
      onDraftChange={onDraftChange}
      host={screen === "host"}
      back={() => change("entry")}
      retry={() => setAttempt((n) => n + 1)}
    />
  );
}
function Room({
  host,
  back,
  retry,
  onDraftChange,
}: {
  onDraftChange: (active: boolean) => void;
  host: boolean;
  back: () => void;
  retry: () => void;
}) {
  const { t } = useTranslation();
  const game = useMatch((s) => s.game);

  const room = useRoom(host);
  const [diagnose, setDiagnose] = useState(false);
  const { state, inviting, modal, setModal, output } = room;
  const drafting = !!state?.draft;
  useEffect(() => {
    onDraftChange(drafting);
    return () => onDraftChange(false);
  }, [drafting, onDraftChange]);
  const panel = state && !inviting;
  const lobby = (
    <RoomPanel room={room} back={back} diagnose={() => setDiagnose(true)} />
  );
  return (
    <>
      {panel
        ? lobby
        : !game && (
            <S.Scene>
              <S.Art aria-hidden="true">
                <img src={cardBack} alt="" />
                <img src={cardBack} alt="" />
              </S.Art>
              <S.Content>
                <nav data-region="connection" data-hint-area="compact">
                  <Button type="button" onClick={inviting ? room.cancel : back}>
                    <ButtonIcon icon={ArrowLeft} />
                    {inviting
                      ? text(t, "multiplayer.room.invitation.cancel.action")
                      : text(t, "shared.back.action")}
                  </Button>
                </nav>
                <Exchange
                  room={room}
                  host={host}
                  retry={inviting ? room.invite : retry}
                />
                <footer>
                  {(room.status === "ready" ||
                    (!host && room.status === "waiting")) && (
                    <>
                      <Button
                        type="button"
                        onClick={() => setModal("transfer")}
                      >
                        <ButtonIcon icon={FileText} />
                        {text(t, "multiplayer.exchange.manual.title")}
                      </Button>
                      {room.canOverride && (
                        <Button
                          type="button"
                          onClick={() => setModal("settings")}
                        >
                          <ButtonIcon icon={Settings2} />
                          {text(t, "multiplayer.connection.settings.title")}
                        </Button>
                      )}
                    </>
                  )}
                  <Button type="button" onClick={() => setDiagnose(true)}>
                    <ButtonIcon icon={Activity} />
                    {text(t, "multiplayer.diagnostics.title")}
                  </Button>
                </footer>
              </S.Content>
            </S.Scene>
          )}
      {!game && diagnose && (
        <Diagnostics
          allowConnect={!host && room.status === "waiting"}
          room={room}
          close={() => setDiagnose(false)}
        />
      )}
      {!game &&
        !panel &&
        room.status !== "failed" &&
        modal &&
        (modal === "show" || modal === "scan" ? (
          <LanCode
            host={host}
            value={modal === "show" ? output : undefined}
            close={() => setModal(undefined)}
            onCode={room.scanned}
          />
        ) : (
          <Details key={modal} room={room} host={host} />
        ))}
    </>
  );
}
