import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { text } from "../../../shared/i18n/translator";
import { Panel, PanelScrollBody } from "../../../shared/ui/Panel";
export function LanMenu({
  resume,
  leave,
  confirm,
  requestLeave,
}: {
  resume: () => void;
  leave: () => void;
  confirm: boolean;
  requestLeave: () => void;
}) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <Panel
      layout={{ width: 360, height: "content", scroll: "body" }}
      ref={dialog}
      onClose={resume}
    >
      <PanelScrollBody>
        <div
          css={{
            display: "grid",
            gap: 12,
            button: {
              position: "relative",
              padding: 12,
              "@media (pointer: coarse)": { minHeight: 44 },
            },
          }}
        >
          {confirm && <p>{text(t, "multiplayer.room.leave.prompt")}</p>}
          <div data-menu-hints="" css={{ textAlign: "center" }} />
          <button type="button" data-cancel="" onClick={resume}>
            {confirm
              ? text(t, "shared.cancel.action")
              : text(t, "match.resume.action")}
            <span data-key-slot="" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirm) leave();
              else {
                requestLeave();
                dialog.current?.querySelector("button")?.focus();
              }
            }}
          >
            {text(t, "navigation.home.action")}
            <span data-key-slot="" />
          </button>
        </div>
      </PanelScrollBody>
    </Panel>
  );
}
