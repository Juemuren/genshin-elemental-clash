import { Pause, Play, RotateCcw, StepBack, StepForward } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "../../../application/match";
import { IconButton } from "../../components/Button";
import { Choice } from "../../components/Choice";
import { useControls } from "../../hooks/controls";
import { useCommands } from "../../hooks/scene";
import { copy } from "../../i18n";
import { choiceField } from "../../styles/choiceField";
import { stageSize } from "../../styles/mixins";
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
  const { back } = useControls();
  const speeds = [0.5, 1, 2, 4];
  useCommands(!!playback, {
    scene: "playback",
    hints: [
      [["prev", "next"], copy(t, "control.region")],
      [["left"], copy(t, "playback.prev")],
      [["right"], copy(t, "playback.next")],
      [["up", "down"], copy(t, "control.speed")],
      [["pick"], copy(t, playing ? "match.pause" : "playback.play")],
      [["back"], copy(t, "common.back")],
    ],
    run: (key) => {
      if (!playback) return;
      if (key === "back") back();
      if (key === "pick") setPlaying(!playing);
      if (key === "left" || key === "right")
        step(
          Math.min(
            playback.total,
            Math.max(0, playback.index + (key === "left" ? -1 : 1)),
          ),
        );
      if (key === "up" || key === "down")
        setSpeed(
          speeds[speeds.indexOf(speed) + (key === "up" ? 1 : -1)] ?? speed,
        );
    },
  });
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
        gap: 5,
        alignItems: "center",
        fontSize: stageSize(13, 20),
        button: { padding: "4px 6px" },
        ...choiceField({
          backgroundColor: "var(--panel)",
          color: "var(--text)",
        }),
        "& [data-command-hints]": { whiteSpace: "nowrap" },
        input: { width: 86, accentColor: "var(--accent)" },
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
        data-hint-keys="left"
        icon={StepBack}
        label={copy(t, "playback.prev")}
        type="button"
        disabled={!index}
        onClick={() => step(index - 1)}
      />
      <IconButton
        data-hint-keys="pick"
        icon={playing ? Pause : Play}
        label={copy(t, playing ? "match.pause" : "playback.play")}
        type="button"
        variant="primary"
        disabled={index === total}
        onClick={() => setPlaying(!playing)}
      />
      <IconButton
        data-hint-keys="right"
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
      <span
        data-keys-only=""
        data-hint-keys="up"
        css={{ "&:empty": { display: "none" } }}
      />
      <Choice
        label={copy(t, "playback.speed")}
        value={speed}
        options={speeds.map((n) => [n, `${n}×`] as const)}
        onChange={setSpeed}
      />
      <span
        data-hint-area=""
        css={{ display: "flex", "&:empty": { display: "none" } }}
      />
    </div>
  );
}
