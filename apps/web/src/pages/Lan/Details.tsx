import { ClipboardPaste, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { validAddress } from "../../features/session/multiplayer";
import { copy } from "../../game/messages";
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
  const sendKey = host ? "lan.exchange.offer" : "lan.exchange.answer";
  const receiveKey = host
    ? "lan.exchange.receiveAnswer"
    : "lan.exchange.receiveOffer";
  const label = copy(t, manual ? receiveKey : sendKey);
  const transfer = room.modal === "transfer";
  let title: string;
  if (transfer) {
    title = copy(t, "lan.exchange.transfer");
  } else if (settings) {
    title = copy(t, "lan.settings.title");
  } else {
    title = label;
  }
  const hints = {
    manual: copy(t, "lan.help.manualPaste"),
    text: copy(t, "lan.help.manualCopy"),
    settings: room.canOverride ? copy(t, "lan.help.addressHint") : undefined,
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
          <p>{copy(t, "lan.exchange.privacy")}</p>
          <S.Actions data-region="actions" data-hint-area="compact">
            {room.output && (
              <Button type="button" onClick={() => room.setModal("text")}>
                <Copy />
                {copy(t, "lan.exchange.manualCopy")}
              </Button>
            )}
            {room.status === "ready" && (
              <Button type="button" onClick={room.openManual}>
                <ClipboardPaste />
                {copy(t, "lan.exchange.manualPaste")}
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
          <p role="alert">{copy(t, "lan.exchange.invalid")}</p>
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
            {copy(t, "lan.settings.address")}
            <input
              value={ip}
              maxLength={15}
              placeholder="192.168.1.20"
              autoComplete="off"
              onChange={(e) => change(e.target.value)}
            />
          </label>
          {!valid ? (
            <p role="alert">{copy(t, "lan.settings.badAddress")}</p>
          ) : (
            ip.trim() && <p>{copy(t, "lan.settings.shareAddress")}</p>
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
          {copy(t, "common.done")}
        </Button>
      </PanelFooter>
    </>
  );
}
