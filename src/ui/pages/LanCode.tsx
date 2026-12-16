import styled from "@emotion/styled";
import jsQR from "jsqr";
import { ScanLine } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, ButtonIcon, CloseButton } from "../components/Button";
import { copy } from "../i18n";

const Modal = styled.dialog({
  position: "fixed",
  inset: "50% auto auto 50%",
  transform: "translate(-50%, -50%)",
  margin: 0,
  padding: 16,
  background: "var(--panel)",
  color: "var(--text)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  "::backdrop": { background: "rgba(0,0,0,.72)" },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  "video,svg[role=img]": {
    display: "block",
    width: "min(508px, calc(100vmin - 160px))",
    height: "auto",
  },
  video: { aspectRatio: "1", objectFit: "cover", background: "black" },
  footer: { marginTop: 12, textAlign: "center" },
  p: { maxWidth: 380, padding: 16 },
});

function Camera({ onCode }: { onCode: (text: string) => void }) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const node = video.current;
    if (!node) return;
    let disposed = false;
    let stream: MediaStream | undefined;
    let timer: number;
    function stop() {
      clearTimeout(timer);
      for (const track of stream?.getTracks() ?? []) track.stop();
    }
    async function start() {
      if (!node) return;
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1600 } },
        audio: false,
      });
      if (disposed) return stop();
      node.srcObject = stream;
      await node.play();
      if (disposed) return;
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error();
      function read() {
        if (!context || !node || disposed) return;
        const side = Math.min(node.videoWidth, node.videoHeight);
        if (side) {
          const size = Math.min(side, 1080);
          canvas.width = canvas.height = size;
          context.drawImage(
            node,
            (node.videoWidth - side) / 2,
            (node.videoHeight - side) / 2,
            side,
            side,
            0,
            0,
            size,
            size,
          );
          const result = jsQR(
            context.getImageData(0, 0, size, size).data,
            size,
            size,
            { inversionAttempts: "dontInvert" },
          );
          if (result) {
            stop();
            onCode(result.data);
            return;
          }
        }
        timer = window.setTimeout(read, 180);
      }
      read();
    }
    start().catch(() => {
      stop();
      if (!disposed) setFailed(true);
    });
    return () => {
      disposed = true;
      stop();
      node.srcObject = null;
    };
  }, [onCode]);
  return failed ? (
    <p role="alert">{copy(t, "lan.cameraError")}</p>
  ) : (
    <video ref={video} muted playsInline />
  );
}

export function LanCode({
  value,
  host,
  close,
  scan,
  connect,
  onCode,
}: {
  value?: string;
  host: boolean;
  close: () => void;
  scan: () => void;
  connect: () => void;
  onCode: (text: string) => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const title = copy(
    t,
    value ? (host ? "lan.offer" : "lan.answer") : "lan.scan",
  );
  return (
    <Modal ref={ref} aria-label={title} onCancel={close}>
      <header>
        <strong>{title}</strong>
        <CloseButton label={copy(t, "lan.close")} onClick={close} />
      </header>
      {value ? (
        <>
          <QRCodeSVG
            role="img"
            title={title}
            size={508}
            marginSize={4}
            value={value}
          />
          {!host && (
            <footer>
              <Button type="button" onClick={connect}>
                {copy(t, "lan.connectGuest")}
              </Button>
            </footer>
          )}
          {host && (
            <footer>
              <Button type="button" onClick={scan}>
                <ButtonIcon icon={ScanLine} />
                {copy(t, "lan.scanAnswer")}
              </Button>
            </footer>
          )}
        </>
      ) : (
        <Camera onCode={onCode} />
      )}
    </Modal>
  );
}
