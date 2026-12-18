(() => {
  "use strict";
  if (location.origin !== "http://127.0.0.1:8765") return;
  const targets = { WEST_GATE: "west-gate", OLD_GATE: "old-gate", CIVIL_HALL: "new-civil" };
  let cursor = null;
  function handle(command) {
    const destination = targets[command];
    if (destination && document.getElementById("campusMap")) {
      if (!document.querySelector("dialog[open]")) {
        document.querySelector(`.location-card[data-location="${destination}"]`)?.click();
      }
      return;
    }
    const intro = document.getElementById("canvasIntro");
    const garden = document.getElementById("gardenView");
    if (!intro || !garden || garden.hidden ||
        document.querySelector('dialog[open], [role="dialog"]:not([hidden]):not(#creatorEntry)')) return;

    const creatorEntry = document.getElementById("creatorEntry");
    if (creatorEntry && !creatorEntry.hidden) {
      if (command === "PLANT" && intro.hidden) {
        document.getElementById("creatorEntryForm")?.requestSubmit();
      }
      return;
    }

    // 同一地点键在开场页负责进入，在花园内负责返回。录音和存档时保留当前页面。
    const samePlace = destination && destination === window.soundGardenScene?.active?.id;
    if (!intro.hidden) {
      if (samePlace) document.getElementById("enterGardenButton")?.click();
      return;
    }
    const recordButton = document.getElementById("gardenRecordButton");
    if (!recordButton || recordButton.disabled) return;
    if (samePlace) document.getElementById("campusHome")?.click();
    if (command === "PLANT") recordButton.click();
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
