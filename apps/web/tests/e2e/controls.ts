import type { Page } from "@playwright/test";
export async function controller(page: Page, device: "keyboard" | "gamepad") {
  await page.addInitScript((device) => {
    localStorage.setItem(`control-${device}`, "true");
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false }));
    Object.defineProperty(navigator, "getGamepads", {
      value: () => [
        {
          mapping: "standard",
          index: 0,
          connected: true,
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
  }, device);

  async function key(code: string, index: number) {
    if (device === "keyboard") return page.keyboard.press(code);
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
