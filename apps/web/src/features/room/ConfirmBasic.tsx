import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { copy } from "../../game/messages";
import { type BotType, resolveBots } from "../../game/room";
import { spacing } from "../../shared/styles/tokens";
import { Button } from "../../shared/ui/Button";
import { Panel, PanelScrollBody } from "../../shared/ui/Panel";

type Bots = Readonly<Record<number, BotType>>;

export function useBotConfirmation() {
  const [pending, setPending] = useState<{ proceed: () => void }>();
  function confirmBots(
    mode: string,
    bots: Bots,
    proceed: (bots: Bots) => void,
  ) {
    const next = resolveBots(mode, bots);
    if (next === bots) proceed(bots);
    else setPending({ proceed: () => proceed(next) });
  }
  const confirmation = pending && (
    <ConfirmBasic
      cancel={() => setPending(undefined)}
      confirm={() => {
        setPending(undefined);
        pending.proceed();
      }}
    />
  );
  return { confirmBots, confirmation };
}

function ConfirmBasic({
  cancel,
  confirm,
}: {
  cancel: () => void;
  confirm: () => void;
}) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const title = copy(t, "settings.bots.confirmBasic");
  return (
    <Panel
      layout={{ width: 420, height: "content", scroll: "body" }}
      ref={dialog}
      aria-label={title}
      onClose={cancel}
    >
      <PanelScrollBody>
        <div css={{ display: "grid", gap: spacing.md }}>
          <p>{title}</p>
          <Button type="button" variant="primary" onClick={confirm}>
            {copy(t, "settings.bots.useBasic")}
          </Button>
          <Button type="button" data-cancel="" onClick={cancel}>
            {copy(t, "common.cancel")}
          </Button>
        </div>
      </PanelScrollBody>
    </Panel>
  );
}
