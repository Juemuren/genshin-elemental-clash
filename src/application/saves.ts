import * as z from "zod";
import { create } from "zustand";
import { modeTemplates } from "../../data/modes";
import { characters } from "../content/characters";
import { actionSchema } from "../engine/types";
import { useMatch } from "./match";
import { replay, type Snapshot } from "./record";
import { botTypes } from "./room";

const index = z.int().nonnegative();
const character = z.string().refine((name) => Object.hasOwn(characters, name));
const setup = z.strictObject({
  座位: z
    .array(
      z.strictObject({
        character,
        local: z.boolean(),
        role: z.string().optional(),
        deputy: character.optional(),
      }),
    )
    .min(1),
  玩家人数: index.optional(),
  亮将顺序: z.array(index).optional(),
  初始局面: z
    .strictObject({
      座位: z.array(
        z.strictObject({
          体力: index.optional(),
          手牌: z.array(z.string()).optional(),
        }),
      ),
      牌堆顶: z.array(z.string()).optional(),
    })
    .optional(),
});
const recordSchema = z.strictObject({
  config: z.strictObject({
    mode: z.string(),
    seed: z.uint32(),
    setup,
    bots: z.record(z.string().regex(/^\d+$/), z.enum(botTypes)).optional(),
  }),
  commands: z.array(
    z.discriminatedUnion("kind", [
      z.strictObject({
        kind: z.literal("action"),
        seat: index,
        action: actionSchema,
      }),
      z.strictObject({
        kind: z.literal("moveCard"),
        seat: index,
        zone: z.enum(["deck", "discard"]),
        id: index,
        target: z.union([
          z.literal("hand"),
          z.strictObject({ kind: z.enum(["insert", "swap"]), index }),
        ]),
      }),
    ]),
  ),
});

function canonical(value: unknown) {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        )
      : v,
  );
}

export function decodeSave(text: string): Snapshot {
  const data = JSON.parse(text);
  if (data?.version !== 1) throw new Error("不支持的存档版本");
  const record = recordSchema.parse(data.record);
  const { mode, setup, bots } = record.config;
  const definition = modeTemplates.get(mode);
  if (!definition) throw new Error("未知模式");
  const { 划分, 控制分配, 人数 } = definition.阵营;
  const count = setup.座位.length;
  const expected =
    "座次" in 划分 ? 划分.座次.length : (setup.玩家人数 ?? count);
  const fixed = definition.开始.选角.filter(
    (rule) => "固定角色" in rule,
  ).length;
  if (
    count + fixed !== expected ||
    (!控制分配 && (count < 人数[0] || count > 人数[1])) ||
    Object.keys(bots ?? {}).some((key) => Number(key) >= count)
  )
    throw new Error("座位配置无效");
  const events: Snapshot["events"] = [];
  let state: Snapshot["state"] | undefined;
  for (const step of replay(record)) {
    state = step.state;
    events.push(...step.events);
  }
  if (
    !state ||
    canonical([state, events]) !== canonical([data.state, data.events])
  )
    throw new Error("存档与指令不一致");
  return { version: 1, record, state, events };
}

export interface Entry {
  id: string;
  time: number;
  snapshot: Snapshot;
}
const prefix = "clash:records:";
const auto = "auto";
function load() {
  const entries: Entry[] = [];
  let error = false;
  try {
    for (const key of Object.keys(localStorage).filter((key) =>
      key.startsWith(prefix),
    )) {
      try {
        const item = JSON.parse(localStorage.getItem(key) ?? "");
        const snapshot = decodeSave(JSON.stringify(item.snapshot));
        if (!Number.isFinite(item.time)) throw new Error("存档时间无效");
        entries.push({
          id: key.slice(prefix.length),
          time: item.time,
          snapshot,
        });
      } catch {
        error = true;
      }
    }
  } catch {
    error = true;
  }
  return { entries: entries.sort((a, b) => b.time - a.time), error };
}
interface Saves {
  entries: Entry[];
  error: boolean;
  save: (snapshot: Snapshot, id?: string) => boolean;
  remove: (id: string) => boolean;
  dismiss: () => void;
}
export const useSaves = create<Saves>((set, get) => ({
  entries: [],
  error: false,
  dismiss: () => set({ error: false }),
  save(snapshot, id) {
    try {
      const key = id ?? crypto.getRandomValues(new Uint32Array(4)).join("-");
      const entry = { id: key, time: Date.now(), snapshot };
      localStorage.setItem(prefix + key, JSON.stringify(entry));
      set({ entries: [entry, ...get().entries.filter((e) => e.id !== key)] });
      return true;
    } catch {
      set({ error: true });
      return false;
    }
  },
  remove(id) {
    try {
      localStorage.removeItem(prefix + id);
      set({ entries: get().entries.filter((e) => e.id !== id) });
      return true;
    } catch {
      set({ error: true });
      return false;
    }
  },
}));
export function autoSave(snapshot: Snapshot) {
  const saves = useSaves.getState();
  if (!snapshot.state.result) return saves.save(snapshot, auto);
  return saves.save(snapshot) && saves.remove(auto);
}

export function trackMatches() {
  useSaves.setState(load());
  return useMatch.subscribe((current, previous) => {
    if (
      !current.game ||
      current.busy ||
      current.paused ||
      current.playback ||
      current.error
    )
      return;
    if (!previous.busy && previous.game === current.game) return;
    const snapshot = current.snapshot();
    if (snapshot) autoSave(snapshot);
  });
}
