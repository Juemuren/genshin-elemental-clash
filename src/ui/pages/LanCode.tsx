import jsQR from "jsqr";
import { ScanLine } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, ButtonIcon, CloseButton } from "../components/Button";
import { copy } from "../i18n";

import { Modal } from "./Lan/codeStyles";
import { decodeQr, encodeQr } from "./Lan/qr";

function Codes({ value, title }: { value: string; title: string }) {
  const { t } = useTranslation();
  const [code, setCode] = useState<string>();
  useEffect(() => {
    let active = true;
    void encodeQr(value).then((text) => {
      if (active) setCode(text);
    });
    return () => {
      active = false;
    };
  }, [value]);
  if (code === undefined) return null;
  if (!code) return <p role="alert">{copy(t, "lan.qrTooLarge")}</p>;
  return (
    <QRCodeSVG
      role="img"
      title={title}
      size={680}
      marginSize={4}
      value={code}
    />
  );
}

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
        if (node.videoWidth && node.videoHeight) {
          const scale = Math.min(
            1,
            1600 / Math.max(node.videoWidth, node.videoHeight),
          );
          const width = Math.round(node.videoWidth * scale),
            height = Math.round(node.videoHeight * scale);
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }
          context.drawImage(node, 0, 0, width, height);
          const result = jsQR(
            context.getImageData(0, 0, width, height).data,
            width,
            height,
            { inversionAttempts: "dontInvert" },
          );
          if (result) {
            stop();
            void decodeQr(result.data)
              .catch(() => "")
              .then((code) => {
                if (!disposed) onCode(code);
              });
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
    <>
      <video ref={video} muted playsInline />
      <output>{copy(t, "lan.aim")}</output>
    </>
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
    <Modal data-show={!!value} ref={ref} aria-label={title} onCancel={close}>
      <header>
        <strong>{title}</strong>
        <CloseButton label={copy(t, "lan.close")} onClick={close} />
      </header>
      {value ? (
        <>
          <Codes key={value} value={value} title={title} />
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
