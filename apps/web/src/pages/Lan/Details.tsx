import { ClipboardPaste, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { validAddress } from "../../features/session/multiplayer";
import { text } from "../../shared/i18n/translator";
import { Button } from "../../shared/ui/Button";
import { Panel, PanelFooter, PanelScrollBody } from "../../shared/ui/Panel";
import { DialogHeader, exchangeLayout, type Session } from "./DialogHeader";
import * as S from "./styles";
export function Details({ room, host }: { room: Session; host: boolean }) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [ip, setIp] = useState(room.address);
  const manual = room.modal === "manual";
  const settings = room.modal === "settings";
  const sendKey = host
    ? "multiplayer.exchange.offer.title"
    : "multiplayer.exchange.answer.title";
  const receiveKey = host
    ? "multiplayer.exchange.answer.receive.title"
    : "multiplayer.exchange.offer.receive.title";
  const label = text(t, manual ? receiveKey : sendKey);
  const transfer = room.modal === "transfer";
  let title: string;
  if (transfer) {
    title = text(t, "multiplayer.exchange.manual.title");
  } else if (settings) {
    title = text(t, "multiplayer.connection.settings.title");
  } else {
    title = label;
  }
  const hints = {
    manual: text(t, "multiplayer.exchange.manualPaste.hint"),
    text: text(t, "multiplayer.exchange.manualCopy.hint"),
    settings: room.canOverride
      ? text(t, "multiplayer.lan.address.hint")
      : undefined,
  };
  const hint =
    room.modal === "manual" ||
    room.modal === "text" ||
    room.modal === "settings"
      ? hints[room.modal]
      : undefined;
  const close = () => room.setModal(undefined);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    field.current?.focus();
    field.current?.select();
    return () => node?.close();
  }, []);
  const renderDialog = () => {
    if (transfer) {
      return (
        <>
          <p>{text(t, "multiplayer.exchange.privacy.hint")}</p>
          <S.Actions data-region="actions" data-hint-area="compact">
            {room.output && (
              <Button type="button" onClick={() => room.setModal("text")}>
                <Copy />
                {text(t, "multiplayer.exchange.manualCopy.action")}
              </Button>
            )}
            {room.status === "ready" && (
              <Button type="button" onClick={room.openManual}>
                <ClipboardPaste />
                {text(t, "multiplayer.exchange.manualPaste.action")}
              </Button>
            )}
          </S.Actions>
        </>
      );
    }
    if (settings) {
      return <Settings room={room} ip={ip} change={setIp} close={close} />;
    }
    return (
      <>
        <textarea
          ref={field}
          spellCheck={false}
          aria-label={label}
          readOnly={!manual}
          defaultValue={manual ? "" : room.output}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            if (manual && e.target.value.trim())
              void room.accept(e.target.value);
          }}
        />
        {manual && room.invalid && (
          <p role="alert">{text(t, "multiplayer.exchange.invalid.error")}</p>
        )}
      </>
    );
  };
  return (
    <Panel
      layout={exchangeLayout}
      ref={dialog}
      aria-label={title}
      onCancel={close}
    >
      <PanelScrollBody>
        <S.DialogContent>
          <DialogHeader title={title} close={close} hint={hint} />
          {renderDialog()}
        </S.DialogContent>
      </PanelScrollBody>
    </Panel>
  );
}

function Settings({
  room,
  ip,
  change,
  close,
}: {
  room: Session;
  ip: string;
  change: (ip: string) => void;
  close: () => void;
}) {
  const { t } = useTranslation();
  const valid = !ip.trim() || validAddress(ip.trim());
  return (
    <>
      {room.canOverride && (
        <>
          <label>
            {text(t, "multiplayer.lan.address.label")}
            <input
              value={ip}
              maxLength={15}
              placeholder="192.168.1.20"
              autoComplete="off"
              onChange={(e) => change(e.target.value)}
            />
          </label>
          {!valid ? (
            <p role="alert">{text(t, "multiplayer.lan.address.error")}</p>
          ) : (
            ip.trim() && <p>{text(t, "multiplayer.lan.address.share.hint")}</p>
          )}
        </>
      )}
      <PanelFooter>
        <Button
          type="button"
          variant="primary"
          disabled={!valid}
          onClick={() => {
            if (room.address !== ip.trim()) room.updateAddress(ip.trim());
            close();
          }}
        >
          {text(t, "shared.done.action")}
        </Button>
      </PanelFooter>
    </>
  );
}
