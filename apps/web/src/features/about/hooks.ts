import { useRef, useState } from "react";
import {
  type Build,
  buildLabel,
  currentBuild,
  differentBuild,
  requestLatestBuild,
} from "./update";

type UpdateState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "latest" }
  | { status: "available"; build: Build }
  | { status: "failed" };

export function useUpdate() {
  const [state, setState] = useState<UpdateState>({ status: "idle" });
  const attempts = useRef(0);
  const check = async () => {
    const attempt = ++attempts.current;
    setState({ status: "checking" });
    let next: UpdateState;
    try {
      const latest = await requestLatestBuild();
      next = differentBuild(latest, currentBuild)
        ? { status: "available", build: latest }
        : { status: "latest" };
    } catch {
      next = { status: "failed" };
    }
    if (attempts.current === attempt) setState(next);
  };
  const refresh = () => location.reload();
  return { state, current: buildLabel(currentBuild), check, refresh };
}
