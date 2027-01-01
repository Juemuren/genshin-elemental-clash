import { create } from "zustand";

interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
type Status = "manual" | "pending" | "accepted" | "installed" | "failed";
const useOffer = create<Status | InstallEvent>(() => "manual");

interface RelatedAppsNavigator extends Navigator {
  getInstalledRelatedApps?: () => Promise<unknown[]>;
}

function standalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in navigator && navigator.standalone)
  );
}

async function relatedAppInstalled() {
  const api = (navigator as RelatedAppsNavigator).getInstalledRelatedApps;
  if (!api) return false;
  try {
    return (await api.call(navigator)).length > 0;
  } catch {
    return false;
  }
}

export function listenForInstall(signal: AbortSignal) {
  if (standalone()) {
    useOffer.setState("installed");
    return;
  }
  window.addEventListener(
    "beforeinstallprompt",
    (event) => {
      if (!("prompt" in event && "userChoice" in event)) return;
      event.preventDefault();
      useOffer.setState(event as InstallEvent, true);
    },
    { signal },
  );
  window.addEventListener(
    "appinstalled",
    () => useOffer.setState("installed"),
    { signal },
  );
  void relatedAppInstalled().then((installed) => {
    if (!signal.aborted && installed) useOffer.setState("installed");
  });
}

async function install() {
  const offer = useOffer.getState();
  if (typeof offer === "string") return;
  useOffer.setState("pending");
  function finish(status: Status) {
    if (useOffer.getState() === "pending") useOffer.setState(status);
  }
  try {
    await offer.prompt();
    const choice = await offer.userChoice;
    finish(choice.outcome === "accepted" ? "accepted" : "manual");
  } catch {
    finish("failed");
  }
}

export function useInstall() {
  const state = useOffer();
  return {
    status: typeof state === "string" ? state : ("ready" as const),
    install,
  };
}
