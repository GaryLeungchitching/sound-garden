"use strict";
(() => {
  const campus = window.soundGardenCampus;
  const svg = document.getElementById("campusMap");
  const surface = document.getElementById("mapSurface");
  const layer = document.getElementById("mapMarkers");
  const zoomIn = document.getElementById("zoomIn");
  const zoomOut = document.getElementById("zoomOut");
  const cards = [...document.querySelectorAll(".location-card")];
  const locations = campus.locations;
  const view = { x: 0, y: 0, width: campus.width, height: campus.height };
  let activeId = new URLSearchParams(location.search).get("location");
  const markers = locations.map(point => {
    const link = document.createElement("a");
    link.className = "map-marker";
    link.dataset.location = point.id;
    link.style.setProperty("--node-color",point.accent);
    link.href = campus.gardenUrl(point.id);
    link.setAttribute("aria-label", `进入${point.name}花园`);
    link.title = `${point.name} · ${point.position}`;
    // All labels come from the fixed local location definitions.
    link.innerHTML = `<span class="map-pin"><svg aria-hidden="true"><use href="#icon-flower"/></svg></span><span class="pin-label">${point.name}</span>`;
    layer.append(link);
    return { link, point, position: campus.project(point.longitude, point.latitude) };
  });

  // 旧版画布只保存花位。首次查看时按画布上的 ID 补读花色，清空过的画布保持为空。
  function oldColors(id, flowers) {
    return new Promise(resolve => {
      const request = indexedDB.open("sound-garden-archive:campus:" + id);
      request.onupgradeneeded = () => request.transaction.abort();
      request.onblocked = request.onerror = () => resolve(flowers);
      request.onsuccess = () => {
        const db = request.result;
        try {
          const tx = db.transaction("sessions", "readonly");
          for (const item of flowers) {
            const read = tx.objectStore("sessions").get(item.id);
            read.onsuccess = () => { item.rgb = read.result?.summary?.rgb; };
          }
          tx.oncomplete = tx.onabort = () => resolve(flowers);
        } catch { resolve(flowers); }
        finally { db.close(); }
      };
    });
  }
  const canvasPrefix = "sound-garden-canvas-v1:campus:";
  let revision = 0;
  async function paintFlowers() {
    const token = ++revision;
    const gardens = await Promise.all(markers.map(async ({point}) => {
      let items = [];
      try {
        const saved = JSON.parse(localStorage.getItem(canvasPrefix + point.id) || "[]");
        items = saved.filter(f => Number.isInteger(f?.id)).slice(0, point.id === "new-civil" ? 6 : 9);
        if (items.some(f => !f.rgb)) await oldColors(point.id, items);
      } catch { /* 浏览器禁用存储时仍保留地图入口 */ }
      return items;
    }));
    if (token !== revision) return;
    let total = 0;
    markers.forEach(({link,point}, i) => {
      const flowers = gardens[i];
      total += flowers.length;
      const copy = cards.find(card => card.dataset.location === point.id).querySelector(".location-copy");
      const info = copy.querySelector(".garden-tally") || document.createElement("span");
      info.className = "garden-tally";
      info.textContent = flowers.length ? `已种下 ${flowers.length} 朵` : "等待播种";
      copy.append(info);
      link.setAttribute("aria-label", `进入${point.name}花园，${info.textContent}`);
      const pin = link.querySelector(".map-pin");
      pin.querySelectorAll(".orbit-flower").forEach(node => node.remove());
      flowers.forEach(({rgb}, j) => {
        const dot = document.createElement("i");
        dot.className = "orbit-flower";
        dot.setAttribute("aria-hidden", "true");
        const color = Array.isArray(rgb) && rgb.length === 3 && rgb.every(Number.isFinite)
          ? "rgb(" + rgb.join(" ") + ")" : point.accent;
        dot.style.setProperty("--tint", color);
        // 右侧留给地名，光点依播种次序环绕坐标。
        dot.style.setProperty("--angle", (flowers.length === 1 ? -90 : 48 + j * 264 / (flowers.length - 1)) + "deg");
        dot.style.animationDelay = -j * .37 + "s";
        pin.append(dot);
      });
    });
    document.getElementById("campusFlowerTotal").textContent = `共 ${total} 朵声音花`;
  }
  paintFlowers();
  window.addEventListener("storage", e => { if (!e.key || e.key.startsWith(canvasPrefix)) paintFlowers(); });

  // 连线与地点使用同一地理投影；它表示作品关联，不修改道路与地标位置。
  const network=document.getElementById("campusNetwork");
  if(network) {
    const ns="http://www.w3.org/2000/svg";
    const route=["west-gate","old-gate","new-civil"].map(id=>markers.find(m=>m.point.id===id).position);
    const d=route.map((p,i)=>`${i?'L':'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
    for(const cls of ["network-halo","network-path"]){
      const line=document.createElementNS(ns,"path");line.setAttribute("d",d);line.setAttribute("class",cls);network.append(line);
    }
    markers.forEach(m=>{
      const ring=document.createElementNS(ns,"circle");ring.setAttribute("cx",m.position.x);ring.setAttribute("cy",m.position.y);ring.setAttribute("r","38");ring.setAttribute("class","network-orbit");ring.style.setProperty("--node-color",m.point.accent);network.append(ring);
    });
  }
  cards.forEach(card=>{const point=locations.find(p=>p.id===card.dataset.location);if(point)card.style.setProperty("--node-color",point.accent);});

  let departing = false;
  function highlight(id) {
    if (departing) return;
    activeId = id;
    for (const element of [...cards, ...markers.map(m => m.link)]) {
      element.classList.toggle("is-active", element.dataset.location === activeId);
    }
  }
  for (const element of [...cards, ...markers.map(m => m.link)]) {
    element.addEventListener("pointerenter", () => highlight(element.dataset.location));
    element.addEventListener("focus", () => highlight(element.dataset.location));
    element.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      if (departing) return;
      const flight = travel(element.dataset.location, false);
      departing = true;
      if (flight) setTimeout(() => location.assign(element.href), 620);
      else location.assign(element.href);
    });
  }
  if (locations.some(p => p.id === activeId)) highlight(activeId);

  const plane = document.getElementById("mapPlane");
  let flight = null;
  function travel(id, back) {
    const marker = markers.find(m => m.point.id === id);
    if (!marker || !plane.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    flight?.cancel();
    highlight(id);
    if (marker.link.hidden) {
      Object.assign(view, { x:0, y:0, width:campus.width, height:campus.height });
      render();
    }
    const x = parseFloat(marker.link.style.left), y = parseFloat(marker.link.style.top);
    if (!Number.isFinite(x + y)) return false;
    const dx = surface.clientWidth / 2 - x, dy = surface.clientHeight / 2 - y;
    plane.style.transformOrigin = x + "px " + y + "px";
    const near = `translate(${dx}px,${dy}px) scale(2.25)`;
    const pulse = document.createElement("i");
    pulse.className = "arrival-wave";
    marker.link.querySelector(".map-pin").append(pulse);
    pulse.animate([{transform:"scale(.55)",opacity:1},{transform:"scale(7)",opacity:0}],
      {duration:620,easing:"ease-out",direction:back ? "reverse" : "normal"}).onfinish = () => pulse.remove();
    const animation = plane.animate([
      { transform:"none", offset:0 }, { transform:"none", offset:.15 },
      { transform:near, offset:1 }
    ], { duration:620, direction:back ? "reverse" : "normal", easing:"cubic-bezier(.46,0,.4,1)", fill:back ? "none" : "forwards" });
    flight = animation;
    animation.onfinish = () => {
      if (back && flight === animation) { flight = null; updateMarkers(); }
    };
    return true;
  }
  function updateMarkers() {
    if (flight?.playState === "running") return;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const bounds = surface.getBoundingClientRect();
    for (const marker of markers) {
      const screen = new DOMPoint(marker.position.x, marker.position.y).matrixTransform(matrix);
      const x = screen.x - bounds.left - surface.clientLeft;
      const y = screen.y - bounds.top - surface.clientTop;
      marker.link.style.left = `${x}px`;
      marker.link.style.top = `${y}px`;
      marker.link.hidden = x < -15 || y < -15 || x > surface.clientWidth + 15 || y > surface.clientHeight + 15;
    }
    const pixelsPerMeter = Math.abs(matrix.a) * campus.height / (campus.north - campus.south) / 111320;
    const distance = view.width <= campus.width / 2.2 ? 100 : 200;
    document.getElementById("scaleDistance").textContent = `${distance} 米`;
    document.getElementById("scaleBar").style.width = `${distance * pixelsPerMeter}px`;
  }

  function render() {
    // Keep a portion of the campus visible even at the maximum pan distance.
    view.x = Math.max(-view.width * .25, Math.min(campus.width - view.width * .75, view.x));
    view.y = Math.max(-view.height * .25, Math.min(campus.height - view.height * .75, view.y));
    svg.setAttribute("viewBox", `${view.x} ${view.y} ${view.width} ${view.height}`);
    zoomIn.disabled = view.width <= campus.width / 3.99;
    zoomOut.disabled = view.width >= campus.width;
    updateMarkers();
  }

  function zoom(factor, anchor) {
    const nextWidth = Math.max(campus.width / 4, Math.min(campus.width, view.width * factor));
    const nextHeight = nextWidth * campus.height / campus.width;
    const center = anchor || { x: view.x + view.width / 2, y: view.y + view.height / 2 };
    view.x = center.x - (center.x - view.x) * nextWidth / view.width;
    view.y = center.y - (center.y - view.y) * nextHeight / view.height;
    view.width = nextWidth;
    view.height = nextHeight;
    render();
  }
  function toMap(x, y) {
    return new DOMPoint(x, y).matrixTransform(svg.getScreenCTM().inverse());
  }
  zoomIn.addEventListener("click", () => zoom(.8));
  zoomOut.addEventListener("click", () => zoom(1.25));
  document.getElementById("resetMap").addEventListener("click", () => {
    Object.assign(view, { x: 0, y: 0, width: campus.width, height: campus.height });
    render();
  });
  surface.addEventListener("wheel", event => {
    if (event.target.closest(".map-controls")) return;
    event.preventDefault();
    zoom(Math.exp(Math.max(-.25, Math.min(.25, event.deltaY * .002))), toMap(event.clientX, event.clientY));
  }, { passive: false });

  const pointers = new Map();
  let gesture = null;
  function startGesture() {
    const points = [...pointers.values()];
    if (!points.length) { gesture = null; return; }
    const center = points.length > 1 ? { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 } : points[0];
    gesture = {
      anchor: toMap(center.x, center.y), view: { ...view },
      distance: points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0,
      screenCenter: center
    };
  }
  surface.addEventListener("pointerdown", event => {
    if (event.button !== 0 || event.target.closest("a, button, .map-controls")) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    surface.setPointerCapture(event.pointerId);
    surface.classList.add("is-dragging");
    startGesture();
  });
  surface.addEventListener("pointermove", event => {
    if (!pointers.has(event.pointerId) || !gesture) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = [...pointers.values()];
    const center = points.length > 1 ? { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 } : points[0];
    const scale = Math.abs(svg.getScreenCTM().a);
    if (points.length > 1 && gesture.distance > 0) {
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      const ratio = gesture.distance / Math.max(1, distance);
      const width = Math.max(campus.width / 4, Math.min(campus.width, gesture.view.width * ratio));
      const relX = (gesture.anchor.x - gesture.view.x) / gesture.view.width;
      const relY = (gesture.anchor.y - gesture.view.y) / gesture.view.height;
      view.width = width;
      view.height = width * campus.height / campus.width;
      view.x = gesture.anchor.x - relX * view.width;
      view.y = gesture.anchor.y - relY * view.height;
    } else {
      view.x = gesture.view.x - (center.x - gesture.screenCenter.x) / scale;
      view.y = gesture.view.y - (center.y - gesture.screenCenter.y) / scale;
    }
    render();
  });
  function endPointer(event) {
    pointers.delete(event.pointerId);
    if (!pointers.size) surface.classList.remove("is-dragging");
    startGesture();
  }
  surface.addEventListener("pointerup", endPointer);
  surface.addEventListener("pointercancel", endPointer);
  surface.addEventListener("lostpointercapture", endPointer);
  new ResizeObserver(updateMarkers).observe(surface);
  window.addEventListener("pageshow", event => {
    if (event.persisted) {
      departing = false;
      flight?.cancel();
      flight = null;
      paintFlowers();
    }
    updateMarkers();
  });

  const dialog = document.getElementById("mapInfo");
  document.getElementById("openMapInfo").addEventListener("click", () => dialog.showModal());
  document.getElementById("closeMapInfo").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  render();
  try {
    const from = sessionStorage.getItem("garden-return");
    sessionStorage.removeItem("garden-return");
    if (from) travel(from, true);
  } catch { /* 正常显示全图 */ }
})();
