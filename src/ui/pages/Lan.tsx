import styled from "@emotion/styled";
import jsQR from "jsqr";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { createRoom } from "../../application/lan/room";
import { useMatch } from "../../application/match";
import { Button } from "../components/Button";
import { copy } from "../i18n";

const Header = styled.header({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  padding: "0 24px",
  background: "var(--header)",
  color: "var(--accent)",
});
const Panel = styled.section({
  alignSelf: "center",
  justifySelf: "center",
  padding: "18px 24px",
  width: 930,
  background: "var(--panel)",
  border: "1px solid var(--border)",
  h2: { color: "var(--accent)", marginBottom: 20 },
  p: { marginBlock: 14 },
  button: { marginRight: 12, marginBlock: 6 },
  textarea: {
    width: "100%",
    height: 84,
    resize: "none",
    display: "block",
    marginBlock: 12,
    background: "var(--canvas)",
    color: "var(--text)",
    padding: 10,
    border: "1px solid var(--border)",
  },
  svg: { float: "right", marginLeft: 24 },
  article: { overflow: "hidden" },
  input: { display: "block", marginBlock: 12 },
});
async function scan(file: File) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  canvas.width = bitmap.width * scale;
  canvas.height = bitmap.height * scale;
  const context = canvas.getContext("2d");
  if (!context) throw new Error();
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const { data, width, height } = context.getImageData(
    0,
    0,
    canvas.width,
    canvas.height,
  );
  return jsQR(data, width, height)?.data;
}

export function Lan({ exit }: { exit: () => void }) {
  const { t } = useTranslation();
  const game = useMatch((s) => s.game);
  const busy = useMatch((s) => s.busy);
  const room = useRef<ReturnType<typeof createRoom> | undefined>(undefined);
  const [role, setRole] = useState<"host" | "guest">();
  const [output, setOutput] = useState("");
  const [input, setInput] = useState("");
  const [working, setWorking] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [choices, setChoices] = useState<string[]>();
  const [error, setError] = useState(false);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => () => room.current?.close(), []);
  async function begin(host: boolean) {
    setRole(host ? "host" : "guest");
    setWorking(true);
    try {
      const current = createRoom(host, setChoices, () => setError(true));
      room.current = current;
      if (host) setOutput(await current.offer());
    } catch {
      setError(true);
    } finally {
      setWorking(false);
    }
  }
  async function accept() {
    if (!room.current) return;
    setWorking(true);
    try {
      setOutput(await room.current.accept(input.trim()));
      setWaiting(true);
    } catch {
      setError(true);
    } finally {
      setWorking(false);
    }
  }
  async function read(file: File) {
    try {
      const code = await scan(file);
      if (!code) throw new Error();
      setInput(code);
      setInvalid(false);
    } catch {
      setInvalid(true);
    }
  }
  return (
    <>
      <Header>
        <strong>
          {copy(t, "lan.title")} · {copy(t, "lan.duel")}
        </strong>
        {busy && copy(t, "lan.pending")}
        <Button
          type="button"
          onClick={() => {
            if (game && !game.result && !window.confirm(copy(t, "lan.confirm")))
              return;
            room.current?.close();
            exit();
          }}
        >
          {copy(t, "lan.leave")}
        </Button>
      </Header>
      {!game && (
        <Panel>
          <h2>
            {copy(
              t,
              choices?.length
                ? "lan.pick"
                : role === "host"
                  ? "lan.create"
                  : role === "guest"
                    ? "lan.join"
                    : "lan.title",
            )}
          </h2>
          {error ? (
            <p role="alert">{copy(t, "lan.failed")}</p>
          ) : choices ? (
            choices.length ? (
              choices.map((name) => (
                <Button
                  type="button"
                  key={name}
                  onClick={() => room.current?.pick(name)}
                >
                  {name}
                </Button>
              ))
            ) : (
              <p>{copy(t, "lan.wait")}</p>
            )
          ) : !role ? (
            <>
              <p>{copy(t, "lan.hint")}</p>
              <Button
                type="button"
                variant="primary"
                onClick={() => begin(true)}
              >
                {copy(t, "lan.create")}
              </Button>
              <Button type="button" onClick={() => begin(false)}>
                {copy(t, "lan.join")}
              </Button>
            </>
          ) : (
            <>
              {output && output.length < 2000 && (
                <QRCodeSVG
                  title={copy(t, "lan.output")}
                  size={508}
                  marginSize={4}
                  value={output}
                />
              )}
              <article>
                {output && (
                  <>
                    <p>
                      {copy(t, role === "host" ? "lan.offer" : "lan.answer")}
                    </p>
                    <textarea
                      aria-label={copy(t, "lan.output")}
                      readOnly
                      value={output}
                      onFocus={(e) => e.target.select()}
                    />
                  </>
                )}
                {working || waiting ? (
                  <p>{copy(t, working ? "lan.working" : "lan.wait")}</p>
                ) : (
                  <>
                    <label>
                      {copy(
                        t,
                        role === "host"
                          ? "lan.receiveAnswer"
                          : "lan.receiveOffer",
                      )}
                      <textarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                      />
                    </label>
                    <label>
                      {copy(t, "lan.scan")}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void read(file);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {invalid && <p role="alert">{copy(t, "lan.invalid")}</p>}
                    <Button
                      type="button"
                      variant="primary"
                      disabled={!input.trim()}
                      onClick={accept}
                    >
                      {copy(t, role === "host" ? "lan.connect" : "lan.reply")}
                    </Button>
                  </>
                )}
              </article>
            </>
          )}
        </Panel>
      )}
    </>
  );
}
