import type { Page } from "@playwright/test";

export async function enableControls(page: Page, hints = "auto") {
  await page.addInitScript((value) => {
    localStorage.setItem("control-keyboard", "true");
    localStorage.setItem("control-gamepad", "true");
    localStorage.setItem("control-hints", value);
  }, hints);
}

export async function controller(page: Page, device: "keyboard" | "gamepad") {
  await enableControls(page);
  await page.addInitScript(() => {
    let connected = true;
    window.addEventListener("connection", (event) => {
      connected = (event as CustomEvent).detail;
      if (!connected) window.dispatchEvent(new Event("gamepaddisconnected"));
    });
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false }));
    Object.defineProperty(navigator, "getGamepads", {
      value: () => [
        {
          mapping: "standard",
          index: 0,
          connected,
          buttons,
          axes: [0, 0],
        },
      ],
    });
    window.addEventListener("padButton", (e) => {
      const { index, pressed } = (e as CustomEvent).detail;
      const button = buttons[index];
      if (!button) throw new Error(`无效手柄按键 ${index}`);
      button.pressed = pressed;
    });
  });

  let ready = false;
  async function key(code: string, index: number) {
    if (device === "keyboard") return page.keyboard.press(code);
    if (!ready) {
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      ready = true;
    }
    for (const pressed of [true, false])
      await page.evaluate(
        async (detail) => {
          window.dispatchEvent(new CustomEvent("padButton", { detail }));
          await new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          );
        },
        { index, pressed },
      );
  }

  return key;
}
