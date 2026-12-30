import type { GameEvent, State } from "../types";

export interface PreviewChange {
  readonly path: string;
  readonly before: unknown;
  readonly after: unknown;
}
export interface ActionPreview {
  readonly accepted: boolean;
  readonly state: State;
  readonly events: readonly GameEvent[];
  readonly changes: readonly PreviewChange[];
  readonly error?: string;
}
export interface ActionDispatcher {
  dispatch(
    state: State,
    input: unknown,
    seat?: number,
  ): Promise<
    | { ok: true; state: State; events: GameEvent[] }
    | {
        ok: false;
        state: State;
        events: never[];
        error: { kind: string };
      }
  >;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
function isCardList(value: unknown[]): value is { id: number }[] {
  return (
    value.length > 0 && value.every((item) => isRecord(item) && "id" in item)
  );
}
function diff(
  before: unknown,
  after: unknown,
  path: string,
  changes: PreviewChange[],
): void {
  if (JSON.stringify(before) === JSON.stringify(after)) return;
  if (Array.isArray(before) && Array.isArray(after)) {
    if (isCardList(before) || isCardList(after)) {
      changes.push({
        path,
        before: before.map((item) => (isCardList([item]) ? item.id : item)),
        after: after.map((item) => (isCardList([item]) ? item.id : item)),
      });
      return;
    }
    const length = Math.max(before.length, after.length);
    for (let index = 0; index < length; index++)
      diff(before[index], after[index], `${path}[${index}]`, changes);
    return;
  }
  if (isRecord(before) && isRecord(after)) {
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)]))
      diff(before[key], after[key], path ? `${path}.${key}` : key, changes);
    return;
  }
  changes.push({ path, before, after });
}

// 在独立副本上执行一次提交，返回预计状态、事件和有差异的字段。
export async function previewAction(
  engine: ActionDispatcher,
  state: State,
  input: unknown,
  seat = 0,
): Promise<ActionPreview> {
  const before = structuredClone(state);
  const result = await engine.dispatch(before, input, seat);
  if (!result.ok)
    return {
      accepted: false,
      state: structuredClone(state),
      events: [],
      changes: [],
      error: result.error.kind,
    };
  const changes: PreviewChange[] = [];
  diff(state, result.state, "", changes);
  return {
    accepted: true,
    state: result.state,
    events: result.events,
    changes,
  };
}
