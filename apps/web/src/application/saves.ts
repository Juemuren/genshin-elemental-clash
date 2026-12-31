import { characters } from "@gec/content/characters";
import { modeTemplates } from "@gec/data/modes";
import { stories } from "@gec/data/stories";
import { actionSchema } from "@gec/engine/types";
import * as Effect from "effect/Effect";
import * as z from "zod";
import { create } from "zustand";
import {
  browserStorage,
  currentTime,
  liveApp,
  nextId,
  Random,
  Storage,
  StorageFailure,
} from "../infrastructure/services";
import { runSync, runTask } from "../infrastructure/tasks";
import { matchStore } from "./match/store";
import { replay, type Snapshot, snapshotVersion } from "./record";
import { botTypes } from "./room";
import { completeLevel, readProgress, storyConfig } from "./story";

const index = z.int().nonnegative();
const character = z.string().refine((name) => Object.hasOwn(characters, name));
const setup = z.strictObject({
  训练手牌数: z.tuple([index, index]).optional(),
  关卡: z.string().optional(),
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
    bots: z
      .record(
        z.string().regex(/^\d+$/),
        z.preprocess(
          (type) => (type === "advancedBot" ? "llmBot" : type),
          z.enum(botTypes),
        ),
      )
      .optional(),
  }),
  commands: z.array(
    z.discriminatedUnion("kind", [
      z.strictObject({ kind: z.literal("takeover"), seat: index }),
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

function canonical(value: unknown, omitActivation = false) {
  return JSON.stringify(value, (key, v) => {
    if (omitActivation && key === "activationId") return undefined;
    return v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v).sort(([a], [b]) => {
            if (a < b) {
              return -1;
            }
            if (a > b) {
              return 1;
            }
            return 0;
          }),
        )
      : v;
  });
}

export async function decodeSave(text: string): Promise<Snapshot> {
  const data = JSON.parse(text);
  if (data?.version !== snapshotVersion) throw new Error("不支持的存档版本");
  const record = recordSchema.parse(data.record);
  const { mode, setup, bots } = record.config;
  const definition = modeTemplates.get(mode);
  if (!definition) throw new Error("未知模式");
  const { 划分, 控制分配, 人数 } = definition.阵营;
  const count = setup.座位.length;
  const usesLevels = definition.开始.方式 === "关卡";
  if (usesLevels) {
    const level = stories.find((s) => s.编号 === setup.关卡);
    if (
      !level ||
      canonical(record.config) !== canonical(storyConfig(mode, level))
    )
      throw new Error("关卡配置无效");
  }
  const expected =
    "座次" in 划分 ? 划分.座次.length : (setup.玩家人数 ?? count);
  const fixed = definition.开始.选角.filter(
    (rule) => "固定角色" in rule,
  ).length;
  if (
    count + fixed !== expected ||
    (!usesLevels && !控制分配 && (count < 人数[0] || count > 人数[1])) ||
    Object.keys(bots ?? {}).some((key) => Number(key) >= count)
  )
    throw new Error("座位配置无效");
  const events: Snapshot["events"] = [];
  let state: Snapshot["state"] | undefined;
  for await (const step of replay(record)) {
    state = step.state;
    events.push(...step.events);
  }
  if (!state) throw new Error("存档与指令不一致");
  const saved = canonical([data.state, data.events]);
  if (
    canonical([state, events]) !== saved &&
    canonical([state, events], true) !== saved
  )
    throw new Error("存档与指令不一致");
  return { version: snapshotVersion, record, state, events };
}

export interface Entry {
  id: string;
  time: number;
  snapshot: Snapshot;
  name?: string;
}
interface Unreadable {
  key: string;
  raw: string;
  auto: boolean;
}
const prefix = "clash:records:";
const isolated = "clash:unreadable:";
const auto = "auto";
function writeEntry(entry: Entry) {
  return Effect.flatMap(Storage, (storage) =>
    storage.setItem(prefix + entry.id, JSON.stringify(entry)),
  );
}
function deleteEntry(key: string) {
  return Effect.flatMap(Storage, (storage) => storage.removeItem(key));
}
type Problem =
  | "isolatedAuto"
  | "isolatedRecords"
  | "settingFailed"
  | "progressFailed"
  | "readFailed"
  | "deleteFailed"
  | "autoFailed"
  | "manualFailed"
  | "replayFailed"
  | "isolateFailed";
type Issue = { kind: Problem; full?: boolean; backup?: Snapshot };

export function storageIssue(kind: Problem, reason: unknown): Issue {
  const cause = reason instanceof StorageFailure ? reason.cause : reason;
  return {
    kind,
    full: cause instanceof DOMException && cause.name === "QuotaExceededError",
  };
}

export const loadSaves = Effect.gen(function* () {
  const entries: Entry[] = [];
  const unreadable: Unreadable[] = [];
  let completed: string[] = [];
  let error: Issue | undefined;
  const storage = yield* Storage;
  const scan = Effect.gen(function* () {
    completed = yield* readProgress;
    for (const key of yield* storage.keys) {
      if (!key.startsWith(prefix) && !key.startsWith(isolated)) continue;
      const raw = yield* storage.getItem(key);
      if (raw === null) continue;
      if (key.startsWith(isolated)) {
        unreadable.push({ key, raw, auto: key.startsWith(`${isolated}auto:`) });
        continue;
      }
      const id = key.slice(prefix.length);
      const decoded = yield* Effect.result(
        Effect.tryPromise({
          try: async () => {
            const item = JSON.parse(raw);
            const snapshot = await decodeSave(JSON.stringify(item.snapshot));
            if (!Number.isFinite(item.time)) throw new Error("存档时间无效");
            return {
              id,
              time: item.time,
              snapshot,
              name: typeof item.name === "string" ? item.name : undefined,
            };
          },
          catch: () => ({ kind: "invalidSave" as const }),
        }),
      );
      if (decoded._tag === "Success") entries.push(decoded.success);
      else {
        // 先保留原文，再释放原键。空间不足时保留原键，避免新局覆盖无法读取的自动存档。
        const moved = yield* Effect.result(
          Effect.gen(function* () {
            const random = yield* Random;
            const backup =
              isolated +
              (id === auto ? "auto:" : "record:") +
              random.uint32s(4).join("-");
            yield* storage.setItem(backup, raw);
            yield* storage.removeItem(key);
            return backup;
          }),
        );
        if (moved._tag === "Success") {
          const backup = moved.success;
          unreadable.push({ key: backup, raw, auto: id === auto });
          if (!error || error.kind === "isolatedRecords")
            error = { kind: id === auto ? "isolatedAuto" : "isolatedRecords" };
        } else {
          unreadable.push({ key, raw, auto: id === auto });
          error = { kind: "isolateFailed" };
        }
      }
    }
  });
  const result = yield* Effect.result(scan);
  if (result._tag === "Failure") error = { kind: "readFailed" };
  return {
    completed,
    entries: entries.sort((a, b) => b.time - a.time),
    unreadable,
    error,
  };
});
interface Saves {
  completed: string[];
  entries: Entry[];
  unreadable: Unreadable[];
  error?: Issue;
  save: (snapshot: Snapshot, id?: string, name?: string) => boolean;
  rename: (id: string, name: string) => boolean;
  remove: (id: string) => boolean;
  discardUnreadable: (key: string) => boolean;
  dismiss: () => void;
}
export const useSaves = create<Saves>((set, get) => {
  function persist(entry: Entry) {
    const key = prefix + entry.id;
    if (get().unreadable.some((item) => item.key === key)) {
      set({ error: { kind: "isolateFailed", backup: entry.snapshot } });
      return false;
    }
    try {
      runSync(Effect.provide(writeEntry(entry), liveApp));
      set({
        entries: [
          entry,
          ...get().entries.filter((e) => e.id !== entry.id),
        ].sort((a, b) => b.time - a.time),
        error: undefined,
      });
      return true;
    } catch (reason) {
      let kind: Problem;
      if (entry.id === auto) {
        kind = "autoFailed";
      } else if (entry.snapshot.state.result) {
        kind = "replayFailed";
      } else {
        kind = "manualFailed";
      }
      set({
        error: {
          ...storageIssue(kind, reason),
          backup: entry.snapshot,
        },
      });
      return false;
    }
  }
  function erase(key: string) {
    try {
      runSync(Effect.provide(deleteEntry(key), liveApp));
      return true;
    } catch {
      set({ error: { kind: "deleteFailed" } });
      return false;
    }
  }
  return {
    completed: [],
    entries: [],
    unreadable: [],
    dismiss: () => set({ error: undefined }),
    save(snapshot, id = nextId(), name) {
      const existing = get().entries.find((e) => e.id === id);
      return persist({
        id,
        time: currentTime(),
        snapshot,
        name: name?.trim() || existing?.name,
      });
    },
    rename(id, name) {
      const entry = get().entries.find((e) => e.id === id);
      if (!entry || entry.snapshot.state.result || id === auto) return false;
      return persist({ ...entry, name: name.trim() || undefined });
    },
    remove(id) {
      if (!get().entries.some((entry) => entry.id === id)) return true;
      if (!erase(prefix + id)) return false;
      set({
        entries: get().entries.filter((e) => e.id !== id),
        error: undefined,
      });
      return true;
    },
    discardUnreadable(key) {
      if (!get().unreadable.some((item) => item.key === key) || !erase(key))
        return false;
      set({
        unreadable: get().unreadable.filter((item) => item.key !== key),
        error: undefined,
      });
      return true;
    },
  };
});
export function autoSave(snapshot: Snapshot) {
  const saves = useSaves.getState();
  if (!snapshot.state.result) return saves.save(snapshot, auto);
  return saves.save(snapshot) && saves.remove(auto);
}

export async function trackMatches() {
  useSaves.setState(await runTask(Effect.provide(loadSaves, liveApp)));
  return matchStore.subscribe((current, previous) => {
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
    if (!snapshot) return;
    autoSave(snapshot);
    const { mode, setup } = snapshot.record.config;
    const id = setup.关卡;
    if (
      modeTemplates.get(mode)?.开始.方式 === "关卡" &&
      id &&
      snapshot.state.result === "victory" &&
      !useSaves.getState().completed.includes(id)
    ) {
      useSaves.setState((s) => ({ completed: [...s.completed, id] }));
      try {
        runSync(Effect.provide(completeLevel(id), browserStorage));
      } catch (reason) {
        useSaves.setState({ error: storageIssue("progressFailed", reason) });
      }
    }
  });
}
