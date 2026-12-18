import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as z from "zod";
import { create } from "zustand";
import { modeTemplates } from "../../data/modes";
import { stories } from "../../data/stories";
import { characters } from "../content/characters";
import { actionSchema } from "../engine/types";
import { runTask } from "../infrastructure/tasks";
import { useMatch } from "./match";
import { replay, type Snapshot, snapshotVersion } from "./record";
import { botTypes } from "./room";
import { completeLevel, readProgress, storyConfig } from "./story";

const index = z.int().nonnegative();
const character = z.string().refine((name) => Object.hasOwn(characters, name));
const setup = z.strictObject({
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

export async function decodeSave(text: string): Promise<Snapshot> {
  const data = JSON.parse(text);
  if (data?.version !== snapshotVersion) throw new Error("不支持的存档版本");
  const record = recordSchema.parse(data.record);
  const { mode, setup, bots } = record.config;
  const definition = modeTemplates.get(mode);
  if (!definition) throw new Error("未知模式");
  const { 划分, 控制分配, 人数 } = definition.阵营;
  const count = setup.座位.length;
  if ("按关卡" in 划分) {
    const level = stories.find((s) => s.编号 === setup.关卡);
    if (!level || canonical(record.config) !== canonical(storyConfig(level)))
      throw new Error("关卡配置无效");
  }
  const expected =
    "座次" in 划分 ? 划分.座次.length : (setup.玩家人数 ?? count);
  const fixed = definition.开始.选角.filter(
    (rule) => "固定角色" in rule,
  ).length;
  if (
    count + fixed !== expected ||
    (!("按关卡" in 划分) &&
      !控制分配 &&
      (count < 人数[0] || count > 人数[1])) ||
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
  if (canonical([state, events]) !== canonical([data.state, data.events]))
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
const newId = () => crypto.getRandomValues(new Uint32Array(4)).join("-");
type Problem =
  | "isolatedAuto"
  | "isolatedRecords"
  | "settingFailed"
  | "readFailed"
  | "deleteFailed"
  | "autoFailed"
  | "manualFailed"
  | "replayFailed"
  | "isolateFailed";
type Issue = { kind: Problem; full?: boolean; backup?: Snapshot };

export class SaveStorage extends Context.Service<
  SaveStorage,
  () => Pick<Storage, "getItem" | "setItem" | "removeItem">
>()("clash/SaveStorage") {}
const browserStorage = Layer.succeed(SaveStorage, () => localStorage);
class StorageFailure extends Error {
  readonly _tag = "StorageFailure";
  constructor(
    readonly operation: "readFailed" | "isolateFailed",
    cause: unknown,
  ) {
    super(operation, { cause });
  }
}
function read<A>(operation: () => A) {
  return Effect.try({
    try: operation,
    catch: (cause) => new StorageFailure("readFailed", cause),
  });
}
export const loadSaves = Effect.gen(function* () {
  const entries: Entry[] = [];
  const unreadable: Unreadable[] = [];
  let completed: string[] = [];
  let error: Issue | undefined;
  const open = yield* SaveStorage;
  const scan = Effect.gen(function* () {
    const storage = yield* read(open);
    completed = yield* read(() => readProgress(storage));
    for (const key of yield* read(() => Object.keys(storage))) {
      if (!key.startsWith(prefix) && !key.startsWith(isolated)) continue;
      const raw = yield* read(() => storage.getItem(key));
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
          Effect.try({
            try: () => {
              const backup =
                isolated + (id === auto ? "auto:" : "record:") + newId();
              storage.setItem(backup, raw);
              storage.removeItem(key);
              return backup;
            },
            catch: (cause) => new StorageFailure("isolateFailed", cause),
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
  if (result._tag === "Failure") error = { kind: result.failure.operation };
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
      localStorage.setItem(key, JSON.stringify(entry));
      set({
        entries: [
          entry,
          ...get().entries.filter((e) => e.id !== entry.id),
        ].sort((a, b) => b.time - a.time),
        error: undefined,
      });
      return true;
    } catch (reason) {
      const kind =
        entry.id === auto
          ? "autoFailed"
          : entry.snapshot.state.result
            ? "replayFailed"
            : "manualFailed";
      set({
        error: {
          kind,
          backup: entry.snapshot,
          full:
            reason instanceof DOMException &&
            reason.name === "QuotaExceededError",
        },
      });
      return false;
    }
  }
  function erase(key: string) {
    try {
      localStorage.removeItem(key);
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
    save(snapshot, id = newId(), name) {
      const existing = get().entries.find((e) => e.id === id);
      return persist({
        id,
        time: Date.now(),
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
  useSaves.setState(await runTask(Effect.provide(loadSaves, browserStorage)));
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
    if (!snapshot) return;
    autoSave(snapshot);
    const { mode, setup } = snapshot.record.config;
    const id = setup.关卡;
    if (
      mode === "故事模式" &&
      id &&
      snapshot.state.result === "victory" &&
      !useSaves.getState().completed.includes(id)
    ) {
      useSaves.setState((s) => ({ completed: [...s.completed, id] }));
      try {
        completeLevel(id);
      } catch {
        useSaves.setState({ error: { kind: "settingFailed" } });
      }
    }
  });
}
