import styled from "@emotion/styled";
import type { GameEvent } from "@gec/engine/types";
import { motion, useReducedMotion } from "motion/react";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Match } from "../../../features/session";
import { entity } from "../../../game/messages";
import { text } from "../../../shared/i18n/translator";
import { matchLayers, radius } from "../../../shared/styles/tokens";
import symbols from "../../../shared/symbols.json";
import { FourPointStar } from "../../../shared/ui/FourPointStar";
import { localPointer } from "../navigation/localPointer";

type Game = NonNullable<Match["game"]>;
type Position = { x: number; y: number };
type Cue = {
  from: Position;
  to: Position;
  label: ReactNode;
  color: string;
  delay: number;
};
const Layer = styled.div({
  position: "fixed",
  inset: 0,
  pointerEvents: "none",
  overflow: "hidden",
  zIndex: matchLayers.effects,
  "& > span": {
    position: "absolute",
    left: 0,
    top: 0,
    whiteSpace: "nowrap",
    fontSize: 16,
    fontWeight: 800,
    textShadow: "0 1px 4px #000,0 0 8px #000",
  },
  "& [data-back=true]": {
    width: 28,
    height: 40,
    border: "2px solid currentColor",
    borderRadius: radius.sm,
    background: "linear-gradient(135deg,#354563,#111c34)",
    boxShadow:
      "0 4px 10px #0006,inset 0 0 0 2px #172035,inset 0 0 0 3px #dfbf78",
    display: "grid",
    placeItems: "center",
  },
});
const gold = "#ffda87";
export function Effects({
  game,
  events,
}: {
  game: Game;
  events: readonly GameEvent[];
}) {
  const { t } = useTranslation();
  const layer = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const previous = useRef({ game, count: 0 });
  const nextId = useRef(0);
  const [active, setActive] = useState<(Cue & { id: number })[]>([]);
  useLayoutEffect(() => {
    const { game: before, count } = previous.current;
    previous.current = { game, count: events.length };
    if (reduced) {
      setActive([]);
      return;
    }
    function center(selector: string) {
      const rect = document.querySelector(selector)?.getBoundingClientRect();
      if (rect && layer.current)
        return localPointer(
          {
            clientX: rect.x + rect.width / 2,
            clientY: rect.y + rect.height / 2,
          },
          layer.current,
        );
    }
    const cues: Cue[] = [];
    const fighter = (seat: number) => center(`[data-fighter="${seat}"]`);
    const hand = (seat: number) =>
      seat === game.seat
        ? (center('[data-zone="hand"]') ?? fighter(seat))
        : fighter(seat);
    const lines = new Map<number, number>();
    function float(seat: number, label: ReactNode, color = gold) {
      const p = fighter(seat);
      if (!p) return;
      const line = lines.get(seat) ?? 0;
      lines.set(seat, line + 1);
      const x = Math.max(
        70,
        Math.min((layer.current?.offsetWidth ?? innerWidth) - 70, p.x),
      );
      const y = Math.max(65, p.y - 22) + (line % 3) * 23;
      cues.push({
        label,
        color,
        from: { x, y },
        to: { x, y: y - 36 },
        delay: Math.floor(line / 3) * 1.05 + (line % 3) * 0.1,
      });
    }
    function fly(from: Position | undefined, to: Position | undefined, n = 1) {
      if (!from || !to) return;
      for (let i = 0; i < Math.min(n, 4); i++)
        cues.push({ from, to, label: "", color: gold, delay: i * 0.075 });
    }
    game.fighters.forEach(({ fighter: current }, seat) => {
      const old = before.fighters[seat]?.fighter;
      if (!old) return;
      for (const key of ["hp", "ap", "sp"] as const) {
        const delta = current[key] - old[key];
        if (delta)
          float(
            seat,
            `${key.toUpperCase()} ${delta > 0 ? "+" : ""}${delta}`,
            delta < 0 ? "#ff9187" : "#87ffcc",
          );
      }
      for (const card of current.piles.装备区 ?? []) {
        if (old.piles.装备区?.some((c) => c.id === card.id)) continue;
        fly(
          hand(seat),
          seat === game.seat
            ? center(`[data-equipped="${card.id}"]`)
            : fighter(seat),
        );
      }
    });
    for (const { message: m, seats } of events.slice(count)) {
      const seat = seats?.[0];
      if (seat === undefined) continue;
      // 只监听需要播放界面特效的消息。
      switch (m.kind) {
        case "drew":
          fly(center('[data-zone="deck"]'), hand(seat), m.count);
          break;
        case "gainedCardsFrom":
          if (seats?.[1] !== undefined)
            fly(hand(seats[1]), hand(seat), m.count);
          break;
        case "discarded":
        case "autoDiscard":
        case "discardedCard":
          fly(
            hand(seat),
            center('[data-zone="discard"]'),
            "count" in m ? m.count : 1,
          );
          break;
        case "statusApplied":
        case "statusCleared":
          float(
            seat,
            (m.kind === "statusApplied" ? "+ " : `${symbols.minus} `) +
              entity(t, "statuses", m.status, "name"),
          );
          break;
        case "attached":
          float(
            seat,
            <>
              <FourPointStar /> {entity(t, "elements", m.element)}
            </>,
            "#99eaff",
          );
          break;
        case "reacted":
          float(
            seat,
            <>
              <FourPointStar outline />{" "}
              {entity(t, "reactions", m.reaction, "name")}{" "}
              <FourPointStar outline />
            </>,
            "#ffb779",
          );
          break;
        case "skillActivated":
          float(seat, entity(t, "skills", m.skill, "name"));
          break;
        case "phase":
          if (m.phase === "prepare")
            float(seat, text(t, "match.turn.start.title"));

          float(
            seat,
            text(t, "match.phase.label", {
              phase: entity(t, "phases", m.phase),
            }),
            "#fff2c8",
          );
          if (m.phase === "end") float(seat, text(t, "match.turn.end.title"));
          break;
      }
    }
    if (cues.length) {
      const added = cues.map((cue) => ({ ...cue, id: nextId.current++ }));
      setActive((old) => [...old, ...added]);
    }
  }, [game, events, reduced, t]);
  return (
    <Layer ref={layer} aria-hidden="true">
      {!reduced &&
        active.map(({ from, to, label, color, delay, id }) => (
          <motion.span
            key={id}
            data-back={!label}
            style={{ color }}
            initial={{
              x: from.x,
              y: from.y,
              opacity: 0,
              scale: 0.6,
              rotate: label ? 0 : -14,
            }}
            animate={{
              x: to.x,
              y: to.y,
              opacity: [0, 1, 1, 0],
              scale: [0.6, 1.12, 1, 0.9],
              rotate: 0,
            }}
            transformTemplate={(_, transform) =>
              `translate(-50%, -50%) ${transform}`
            }
            transition={{
              duration: label ? 1.05 : 0.55,
              delay,
              ease: "easeOut",
              times: [0, 0.15, 0.72, 1],
            }}
            onAnimationComplete={() => {
              setActive((old) => old.filter((item) => item.id !== id));
            }}
          >
            {label || <FourPointStar />}
          </motion.span>
        ))}
    </Layer>
  );
}
