/** @jsxImportSource @emotion/react */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "../../../application/match";
import { Button } from "../../components/Button";
import { copy } from "../../i18n";
export function Playback() {
  const { t } = useTranslation();
  const playback = useMatch((s) => s.playback);
  const seek = useMatch((s) => s.seek);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  useEffect(() => {
    if (!playing || !playback) return;
    const { index, total } = playback;
    if (index >= total || playback.failedAt !== undefined) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => seek(index + 1), 1000 / speed);
    return () => clearTimeout(timer);
  }, [playing, playback, seek, speed]);
  if (!playback) return null;
  const { index, total } = playback;
  function step(position: number) {
    setPlaying(false);
    seek(position);
  }
  return (
    <div
      css={{
        display: "flex",
        gap: 6,
        alignItems: "center",
        fontSize: 13,
        "button,select": { padding: "4px 8px" },
        select: { background: "var(--panel)", color: "var(--text)" },
        input: { width: 110, accentColor: "var(--accent)" },
      }}
    >
      {playback.failedAt !== undefined && (
        <span role="alert">
          {copy(t, "records.playbackError", { step: playback.failedAt })}
        </span>
      )}
      <Button
        type="button"
        onClick={() => {
          seek(0);
          setPlaying(true);
        }}
      >
        {copy(t, "records.restart")}
      </Button>
      <Button type="button" disabled={!index} onClick={() => step(index - 1)}>
        {copy(t, "records.prev")}
      </Button>
      <Button
        type="button"
        variant="primary"
        disabled={index === total}
        onClick={() => setPlaying(!playing)}
      >
        {copy(t, playing ? "records.pause" : "records.play")}
      </Button>
      <Button
        type="button"
        disabled={index === total}
        onClick={() => step(index + 1)}
      >
        {copy(t, "records.next")}
      </Button>
      <input
        type="range"
        min={0}
        max={total}
        value={index}
        aria-label={copy(t, "records.timeline")}
        onChange={(e) => step(e.target.valueAsNumber)}
      />
      <span>
        {index} / {total}
      </span>
      <select
        aria-label={copy(t, "records.speed")}
        value={speed}
        onChange={(e) => setSpeed(Number(e.target.value))}
      >
        {[0.5, 1, 2, 4].map((n) => (
          <option key={n} value={n}>
            {n}×
          </option>
        ))}
      </select>
    </div>
  );
}
