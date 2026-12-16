import type {
  Continuation,
  DslCheckpoint,
  DslResults,
  DslRun,
  DslWait,
} from "./types";

export class ReplayMismatch extends Error {
  constructor(skill: string, position: number) {
    super(`技能 ${skill} 的第 ${position + 1} 个操作与记录不一致`);
  }
}

function matches<K extends keyof DslResults>(
  entry: DslCheckpoint,
  kind: K,
  key: string,
): entry is DslCheckpoint<K> {
  return entry.kind === kind && entry.key === key;
}

function checkpoint<K extends keyof DslResults>(kind: K) {
  return (key: string, value: DslResults[K]) => ({ kind, key, value });
}

const entries: {
  [K in keyof DslResults]: (
    key: string,
    value: DslResults[K],
  ) => DslCheckpoint<K>;
} = {
  living: checkpoint("living"),
  cards: checkpoint("cards"),
  count: checkpoint("count"),
  card: checkpoint("card"),
  fighter: checkpoint("fighter"),
  distance: checkpoint("distance"),
  range: checkpoint("range"),
  activations: checkpoint("activations"),
  selected: checkpoint("selected"),
  playDamage: checkpoint("playDamage"),
  targets: checkpoint("targets"),
  canPlay: checkpoint("canPlay"),
  responses: checkpoint("responses"),
  conversions: checkpoint("conversions"),
  visibility: checkpoint("visibility"),
  hidden: checkpoint("hidden"),
  preview: checkpoint("preview"),
  discard: checkpoint("discard"),
  duel: checkpoint("duel"),
  command: checkpoint("command"),
  settle: checkpoint("settle"),
  payment: checkpoint("payment"),
  answer: checkpoint("answer"),
  judgment: checkpoint("judgment"),
  damage: checkpoint("damage"),
};

// 恢复只追加本次返回值，旧快照与正在解释的局面互不共享可变记录。
export function resume<K extends DslWait>(
  { kind, key, run }: Continuation<K>,
  value: NoInfer<DslResults[K]>,
): DslRun {
  return { ...run, history: [...run.history, entries[kind](key, value)] };
}

export class Journal {
  private cursor = 0;
  private readonly pause = Symbol("等待结算");
  constructor(readonly run?: DslRun) {}

  suspend(): never {
    throw this.pause;
  }
  interrupted(reason: unknown) {
    return reason === this.pause;
  }

  finish() {
    if (this.run && this.cursor !== this.run.history.length)
      throw new ReplayMismatch(this.run.skill, this.cursor);
  }

  step<K extends keyof DslResults>(
    kind: K,
    args: readonly unknown[],
    execute: (key: string) => NoInfer<DslResults[K]>,
  ): DslResults[K] {
    if (!this.run) return execute("");
    const key = JSON.stringify(args);
    const index = this.cursor++;
    const previous = this.run.history[index];
    if (previous) {
      if (!matches(previous, kind, key))
        throw new ReplayMismatch(this.run.skill, index);
      return structuredClone(previous.value);
    }
    const value = execute(key);
    this.run.history.push(entries[kind](key, structuredClone(value)));
    return value;
  }
}
