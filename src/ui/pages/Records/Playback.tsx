import { Pause, Play, RotateCcw, StepBack, StepForward } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "../../../application/match";
import { IconButton } from "../../components/Button";
import { Choice } from "../../components/Choice";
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
        "button,[role=combobox]": { padding: "4px 8px" },
        "[role=combobox]": { background: "var(--panel)", color: "var(--text)" },
        input: { width: 110, accentColor: "var(--accent)" },
      }}
    >
      {playback.failedAt !== undefined && (
        <span role="alert">
          {copy(t, "playback.error", { step: playback.failedAt })}
        </span>
      )}
      <IconButton
        icon={RotateCcw}
        label={copy(t, "playback.restart")}
        type="button"
        onClick={() => {
          seek(0);
          setPlaying(true);
        }}
      />
      <IconButton
        icon={StepBack}
        label={copy(t, "playback.prev")}
        type="button"
        disabled={!index}
        onClick={() => step(index - 1)}
      />
      <IconButton
        icon={playing ? Pause : Play}
        label={copy(t, playing ? "match.pause" : "playback.play")}
        type="button"
        variant="primary"
        disabled={index === total}
        onClick={() => setPlaying(!playing)}
      />
      <IconButton
        icon={StepForward}
        label={copy(t, "playback.next")}
        type="button"
        disabled={index === total}
        onClick={() => step(index + 1)}
      />
      <input
        type="range"
        min={0}
        max={total}
        value={index}
        aria-label={copy(t, "playback.timeline")}
        onChange={(e) => step(e.target.valueAsNumber)}
      />
      <span>
        {index} / {total}
      </span>
      <Choice
        label={copy(t, "playback.speed")}
        value={speed}
        options={[0.5, 1, 2, 4].map((n) => [n, `${n}×`] as const)}
        onChange={setSpeed}
      />
    </div>
  );
}
