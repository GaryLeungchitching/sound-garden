(() => {
  "use strict";
  if (location.origin !== "http://127.0.0.1:8765") return;
  const targets = { WEST_GATE: "west-gate", OLD_GATE: "old-gate", CIVIL_HALL: "new-civil" };
  let cursor = null;
  function handle(command) {
    const destination = targets[command];
    if (destination && document.getElementById("campusMap")) {
      if (!document.querySelector("dialog[open]")) location.href = window.soundGardenCampus.gardenUrl(destination);
      return;
    }
    const intro = document.getElementById("canvasIntro");
    const garden = document.getElementById("gardenView");
    if (!intro || !garden || garden.hidden ||
        document.querySelector('dialog[open], [role="dialog"]:not([hidden])')) return;

    if (!intro.hidden) {
      if (destination && destination === window.soundGardenScene?.active?.id) {
        document.getElementById("enterGardenButton")?.click();
      }
      return;
    }
    if (command === "PLANT") document.getElementById("gardenRecordButton")?.click();
  }
  async function poll() {
    try {
      const response = await fetch(`/api/buttons?after=${cursor === null ? -1 : cursor}`, { cache: "no-store" });
      if (!response.ok) throw new Error("button service unavailable");
      const data = await response.json();
      if (cursor !== null && data.cursor >= cursor) for (const event of data.events) handle(event.command);
      cursor = data.cursor;
    } catch (_) { cursor = null; }
    setTimeout(poll, 300);
  }
  poll();
})();
