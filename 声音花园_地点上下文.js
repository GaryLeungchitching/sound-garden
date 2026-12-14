"use strict";
(() => {
  const localNotice=document.getElementById("localFileNotice");
  if(localNotice) localNotice.hidden=location.protocol!=="file:";
  const requested = new URLSearchParams(location.search).get("location");
  const point = window.soundGardenCampus.locations.find(p => p.id === requested);
  if (point) {
    const scene = window.soundGardenScene.active;
    document.body.dataset.campusScene = point.id;
    document.title = `声音花园 · ${point.name}`;
    document.getElementById("gardenBrandName").textContent = `声音花园 · ${point.name}`;
    document.querySelector(".canvas-kicker").textContent = `${point.name} · 2160`;
    const background = document.getElementById("gardenBackground");
    background.setAttribute("href", scene.background);
    background.removeAttribute("hidden");
    document.getElementById("gardenCanvas").setAttribute("aria-label", `${point.name}花园`);
    document.getElementById("gardenCanvas").setAttribute("role", "group");
    document.querySelector(".history-title").textContent = `${point.name} · 录音档案`;
    document.querySelector(".gallery-header h1").textContent = `${point.name} · 花园展馆`;
    document.getElementById("scenePreviewButton").hidden = false;
  }
})();
