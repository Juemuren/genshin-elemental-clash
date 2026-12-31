import { useEffect, useState } from "react";

export function useFullscreen() {
  const [active, setActive] = useState(() =>
    Boolean(document.fullscreenElement),
  );
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    function sync() {
      setActive(Boolean(document.fullscreenElement));
      setFailed(false);
    }
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  async function toggle() {
    setPending(true);
    setFailed(false);
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return {
    available: document.fullscreenEnabled,
    active,
    pending,
    failed,
    toggle,
  };
}
