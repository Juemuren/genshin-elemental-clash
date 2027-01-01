import { Pause, Play, RotateCcw, StepBack, StepForward } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { text } from "../../../shared/i18n/translator";
import { useControls } from "../../../shared/input/controls";
import { useCommands } from "../../../shared/input/scene";
import { choiceField } from "../../../shared/styles/choiceField";
import { stageSize } from "../../../shared/styles/mixins";
import symbols from "../../../shared/symbols.json";
import { IconButton } from "../../../shared/ui/Button";
import { Choice } from "../../../shared/ui/Choice";
import { useMatch } from "..";
import { tableControls } from "../controls";
export function Playback() {
  const controls = tableControls(useMatch());
  if (controls.kind !== "replay") return null;
  return <Player {...controls} />;
}
function Player({
  playback,
  seek,
}: Extract<ReturnType<typeof tableControls>, { kind: "replay" }>) {
  const { t } = useTranslation();
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  useEffect(() => {
    if (!playing) return;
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
  useCommands(true, {
    scene: "playback",
    hints: [
      [["prev", "next"], text(t, "app.input.region.action")],
      [["left"], text(t, "history.replay.previous.action")],
      [["right"], text(t, "history.replay.next.action")],
      [["up", "down"], text(t, "app.input.speed.action")],
      [
        ["pick"],
        text(
          t,
          playing
            ? "history.replay.pause.action"
            : "history.replay.play.action",
        ),
      ],
      [["back"], text(t, "shared.back.action")],
    ],
    run: (key) => {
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
        fontSize: stageSize({ base: 13, limit: 20 }),
        "button:where(:not([data-icon-button]))": { padding: "4px 6px" },
        ...choiceField({
          backgroundColor: "var(--panel)",
          color: "var(--text)",
        }),
        input: { width: 86, accentColor: "var(--accent)" },
      }}
    >
      {playback.failedAt !== undefined && (
        <span role="alert">
          {text(t, "history.replay.step.error", { step: playback.failedAt })}
        </span>
      )}
      <IconButton
        icon={RotateCcw}
        label={text(t, "history.replay.restart.action")}
        onClick={() => {
          seek(0);
          setPlaying(true);
        }}
      />
      <IconButton
        hint="left"
        icon={StepBack}
        label={text(t, "history.replay.previous.action")}
        disabled={!index}
        onClick={() => step(index - 1)}
      />
      <IconButton
        hint="pick"
        icon={playing ? Pause : Play}
        label={text(
          t,
          playing
            ? "history.replay.pause.action"
            : "history.replay.play.action",
        )}
        variant="primary"
        disabled={index === total}
        onClick={() => setPlaying(!playing)}
      />
      <IconButton
        hint="right"
        icon={StepForward}
        label={text(t, "history.replay.next.action")}
        disabled={index === total}
        onClick={() => step(index + 1)}
      />
      <input
        type="range"
        min={0}
        max={total}
        value={index}
        aria-label={text(t, "history.replay.progress.label")}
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
        label={text(t, "history.replay.speed.label")}
        value={speed}
        options={speeds.map((n) => [n, `${n}${symbols.multiplier}`] as const)}
        onChange={setSpeed}
      />
      <span
        data-hint-area=""
        css={{ display: "flex", "&:empty": { display: "none" } }}
      />
    </div>
  );
}
