import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { advanced } from "../../application/ai/runtime";
import { type BotType, replaceAdvanced } from "../../application/room";
import { copy } from "../i18n";
import { Button } from "./Button";
import { Panel, PanelScrollBody } from "./Panel";

type Bots = Readonly<Record<number, BotType>>;

export function useBotConfirmation() {
  const [pending, setPending] = useState<{ proceed: () => void }>();
  function confirmBots(bots: Bots, proceed: (bots: Bots) => void) {
    if (
      !Object.values(bots).includes("advancedBot") ||
      advanced.state.getState().kind === "ready"
    )
      proceed(bots);
    else setPending({ proceed: () => proceed(replaceAdvanced(bots)) });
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
  const title = copy(t, "ai.confirmBasic");
  return (
    <Panel
      layout={{ width: 420, height: "content", scroll: "body" }}
      ref={dialog}
      aria-label={title}
      onClose={cancel}
    >
      <PanelScrollBody>
        <div css={{ display: "grid", gap: 12 }}>
          <p>{title}</p>
          <Button type="button" variant="primary" onClick={confirm}>
            {copy(t, "ai.useBasic")}
          </Button>
          <Button type="button" data-cancel="" onClick={cancel}>
            {copy(t, "common.cancel")}
          </Button>
        </div>
      </PanelScrollBody>
    </Panel>
  );
}
