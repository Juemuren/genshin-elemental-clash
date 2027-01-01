import { useLayoutEffect, useMemo, useRef, useState } from "react";

export function useCurrentScope(scope?: string) {
  const owner = useMemo(() => ({ scope }), [scope]);
  const active = useRef<typeof owner | undefined>(undefined);
  useLayoutEffect(() => {
    active.current = owner;
    return () => {
      active.current = undefined;
    };
  }, [owner]);
  return () => active.current === owner;
}

export function usePendingAction(scope?: string) {
  const [pending, setPending] = useState<{
    scope?: string;
    proceed: () => void;
  }>();
  const current = useRef<typeof pending>(undefined);
  const isCurrent = useCurrentScope(scope);
  useLayoutEffect(() => {
    setPending((previous) =>
      previous?.scope === scope ? previous : undefined,
    );
    return () => {
      current.current = undefined;
    };
  }, [scope]);

  function request(proceed: () => void) {
    if (!isCurrent()) return;
    current.current = { scope, proceed };
    setPending(current.current);
  }
  function cancel() {
    if (!pending || current.current !== pending) return;
    current.current = undefined;
    setPending(undefined);
  }
  function confirm(before?: () => boolean) {
    if (!pending || current.current !== pending) return "cancelled";
    if (before && !before()) return "failed";
    cancel();
    pending.proceed();
    return "completed";
  }
  return {
    request,
    cancel,
    confirm,
    pending: !!pending && pending.scope === scope,
  };
}
