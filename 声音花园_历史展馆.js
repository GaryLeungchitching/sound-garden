/* 本机花园快照：全景、命名、创作者名单和图片下载。 */
(() => {
  const DB_NAME = window.soundGardenScene.scopedKey("sound-garden-gallery");
  const STORE = "gardens";
  const WIDTH = 3840;
  const HEIGHT = 2160;
  const nameOverlay = document.getElementById("galleryNameOverlay");
  const nameForm = document.getElementById("galleryNameForm");
  const nameInput = document.getElementById("galleryNameInput");
  const nameError = document.getElementById("galleryNameError");
  const nameCancel = document.getElementById("galleryNameCancel");
  const nameSubmit = document.getElementById("galleryNameSubmit");
  const grid = document.getElementById("galleryGrid");
  const count = document.getElementById("galleryCount");
  const detailOverlay = document.getElementById("galleryDetailOverlay");
  const detailTitle = document.getElementById("galleryDetailTitle");
  const detailMeta = document.getElementById("galleryDetailMeta");
  const detailImage = document.getElementById("galleryDetailImage");
  const detailCreators = document.getElementById("galleryCreators");
  const detailCreatorSection = document.getElementById("galleryCreatorSection");
  const detailClose = document.getElementById("galleryDetailClose");
  const downloadButton = document.getElementById("downloadGardenImage");
  let database = null;
  let gardens = [];
  let activeGarden = null;
  let detailUrl = null;
  let gridUrls = [];
  let returnFocus = null;
  let pendingSnapshot = null;

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error("NO_INDEXED_DB"));
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("GALLERY_OPEN_FAILED"));
    });
  }

  function readGardens() {
    return new Promise((resolve, reject) => {
      const request = database.transaction(STORE, "readonly").objectStore(STORE).getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("GALLERY_READ_FAILED"));
    });
  }

  function storeGarden(garden) {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, "readwrite");
      const request = transaction.objectStore(STORE).add(garden);
      let id = null;
      request.onsuccess = () => { id = request.result; };
      transaction.oncomplete = () => resolve(id);
      transaction.onerror = () => reject(transaction.error || new Error("GALLERY_WRITE_FAILED"));
      transaction.onabort = () => reject(transaction.error || new Error("GALLERY_WRITE_ABORTED"));
    });
  }

  function dateText(date) {
    return new Date(date).toLocaleString("zh-CN", { hour12: false });
  }

  function snapshotCredit(garden) {
    if (garden.preview) return "花色预览";
    return garden.creators.length ? `${garden.creators.length} 位创作者` : "校园风景";
  }

  function revokeGridUrls() {
    gridUrls.forEach(url => URL.revokeObjectURL(url));
    gridUrls = [];
  }

  function renderGallery() {
    revokeGridUrls();
    count.textContent = `${gardens.length} 张`;
    if (!gardens.length) {
      const empty = document.createElement("p");
      empty.className = "gallery-empty";
      empty.textContent = "保存一张画面，在这里回看。";
      grid.replaceChildren(empty);
      return;
    }
    const cards = gardens.map(garden => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "gallery-item";
      button.setAttribute("aria-label", `查看${garden.title}的全景`);
      const thumbnail = document.createElement("img");
      const url = URL.createObjectURL(garden.image);
      gridUrls.push(url);
      thumbnail.src = url;
      thumbnail.alt = "";
      const body = document.createElement("span");
      body.className = "gallery-item-body";
      const title = document.createElement("strong");
      title.textContent = garden.title;
      const meta = document.createElement("small");
      meta.textContent = `${dateText(garden.createdAt)} · ${snapshotCredit(garden)}`;
      body.append(title, meta);
      button.append(thumbnail, body);
      button.addEventListener("click", () => openDetail(garden));
      return button;
    });
    grid.replaceChildren(...cards);
  }

  function closeDetail() {
    detailOverlay.hidden = true;
    detailImage.removeAttribute("src");
    if (detailUrl) URL.revokeObjectURL(detailUrl);
    detailUrl = null;
    activeGarden = null;
    if (returnFocus?.isConnected) returnFocus.focus();
  }

  function openDetail(garden, focusAfterClose = document.activeElement) {
    returnFocus = focusAfterClose;
    if (detailUrl) URL.revokeObjectURL(detailUrl);
    activeGarden = garden;
    detailUrl = URL.createObjectURL(garden.image);
    detailTitle.textContent = garden.title;
    detailMeta.textContent = `${dateText(garden.createdAt)} · ${snapshotCredit(garden)}`;
    detailImage.src = detailUrl;
    detailImage.alt = `${garden.title}的花园全景`;
    detailCreatorSection.hidden = !garden.creators.length;
    detailCreators.replaceChildren(...garden.creators.map(creator => {
      const item = document.createElement("li");
      item.textContent = creator.name;
      return item;
    }));
    detailOverlay.hidden = false;
    detailClose.focus();
  }

  function closeName() {
    pendingSnapshot = null;
    nameOverlay.hidden = true;
    if (returnFocus?.isConnected) returnFocus.focus();
  }

  function loadImage(source) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(`IMAGE_LOAD_FAILED: ${source}`));
      image.src = source;
    });
  }

  function rgb(values) { return `rgb(${values.map(value => Math.max(0, Math.min(255, Math.round(value)))).join(" ")})`; }

  function tintedFlower(photo, main, flow, formId, profile) {
    if (window.soundGardenScene.active) {
      const texture=window.soundGardenVisuals.texture(formId,main,flow,profile);
      if (texture) return texture.canvas;
    }
    const layer = document.createElement("canvas");
    layer.width = layer.height = 256;
    const context = layer.getContext("2d");
    context.drawImage(photo, 0, 0, 256, 256);
    const tint = context.createLinearGradient(30, 240, 220, 20);
    tint.addColorStop(0, rgb(main));
    tint.addColorStop(.52, rgb(flow));
    tint.addColorStop(1, rgb(main));
    context.globalCompositeOperation = "multiply";
    context.globalAlpha = .83;
    context.fillStyle = tint;
    context.fillRect(0, 0, 256, 256);
    context.globalCompositeOperation = "destination-in";
    context.globalAlpha = 1;
    context.drawImage(photo, 0, 0, 256, 256);
    return layer;
  }

  function paintFlower(context, flower, stem, blossoms) {
    const scale = flower.size / 100;
    const variation = [...flower.id].reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 0);
    const form = window.soundGardenForm(flower.flowerForm);
    const blossom = blossoms[form.id];
    context.save();
    context.translate(30 + flower.x * 2.7, flower.y * 2.7);
    context.scale(scale * 2.7, scale * 2.7);
    const shadow = context.createRadialGradient(-2, 2, 2, -2, 2, 43);
    shadow.addColorStop(0, "rgba(5,28,30,.5)");
    shadow.addColorStop(1, "rgba(5,28,30,0)");
    context.fillStyle = shadow;
    context.beginPath();
    context.ellipse(-2, 2, 41, 12, 0, 0, Math.PI * 2);
    context.fill();
    if (window.soundGardenScene.active) {
      context.fillStyle="rgba(16,24,36,.8)";
      context.strokeStyle=rgb(flower.rgb);
      context.lineWidth=1.7;
      context.shadowColor=rgb(flower.rgb);
      context.shadowBlur=4;
      context.beginPath();
      context.ellipse(0,1,34,8,0,0,Math.PI*2);
      context.fill(); context.stroke();
      context.setLineDash([14,8]);
      context.lineWidth=1.4;
      context.beginPath(); context.ellipse(0,1,63,16,0,0,Math.PI*2); context.stroke();
      context.setLineDash([]);
      context.beginPath(); context.moveTo(-96,1); context.lineTo(-74,1); context.moveTo(74,1); context.lineTo(96,1);
      context.moveTo(0,-24); context.lineTo(0,-33); context.moveTo(0,18); context.lineTo(0,22); context.stroke();
      context.shadowBlur=0;
    }
    context.save();
    if (variation % 2) context.scale(-1, 1);
    const stemHeight=form.stemHeight*(flower.stemRatio || 1);
    context.drawImage(stem, -37, -stemHeight, 74, stemHeight);
    context.restore();
    context.translate(0, form.bloomY*(flower.stemRatio || 1));
    context.rotate((variation % (form.turn * 2 + 1) - form.turn) * Math.PI / 180);
    context.scale(flower.bloomScale || 1,flower.bloomScale || 1);
    if (window.soundGardenScene.active) {
      const glow=context.createRadialGradient(0,0,0,0,0,93);
      glow.addColorStop(0,`rgba(${flower.accentRgb.join(",")},.429)`);
      glow.addColorStop(.55,`rgba(${flower.rgb.join(",")},.169)`);
      glow.addColorStop(1,`rgba(${flower.flowRgb.join(",")},0)`);
      context.fillStyle=glow;
      context.beginPath();context.arc(0,0,93,0,Math.PI*2);context.fill();
    }
    context.shadowColor = "rgba(5,13,34,.90)";
    context.shadowBlur = 13;
    context.shadowOffsetY = 4;
    context.drawImage(tintedFlower(blossom, flower.rgb, flower.flowRgb, form.id, flower.veinProfile), -88, -88, 176, 176);
    context.shadowBlur = 12;
    context.shadowColor = rgb(flower.accentRgb);
    context.shadowOffsetY = 0;
    context.fillStyle = rgb(flower.accentRgb);
    context.beginPath();
    const cores = form.id === "bells" ? [[-43, 24], [0, 46], [43, 24]] : [[0, form.id === "cup" ? -9 : 0]];
    cores.forEach(([x, y]) => { context.beginPath(); context.arc(x, y, form.id === "bells" ? 4 : 6, 0, Math.PI * 2); context.fill(); });
    context.restore();
  }

  async function capturePanorama(state) {
    const image = document.createElement("canvas");
    image.width = WIDTH;
    image.height = HEIGHT;
    const context = image.getContext("2d", { alpha: false });
    context.fillStyle="#0a1420";
    context.fillRect(0,0,WIDTH,HEIGHT);
    if (!state.campusScene || !window.soundGardenDepth?.paintPanorama(context,state)) {
      await paintFlatPanorama(context,state);
    }
    return new Promise((resolve, reject) => {
      try { image.toBlob(blob => blob ? resolve(blob) : reject(new Error("IMAGE_EXPORT_FAILED")), "image/jpeg", .92); }
      catch (error) { reject(error); }
    });
  }

  async function paintFlatPanorama(context,state) {
    const {flowers} = state;
    const background = await loadImage(state.background);
    // 校园 SVG 与背景共用 1400×800 坐标，全景保持相同的裁切和花位。
    const targetWidth=state.campusScene ? 3780 : WIDTH;
    const fit = Math.max(targetWidth / background.width, HEIGHT / background.height);
    const sourceWidth = targetWidth / fit;
    const sourceHeight = HEIGHT / fit;
    context.drawImage(background, (background.width - sourceWidth) / 2, (background.height - sourceHeight) / 2,
      sourceWidth, sourceHeight, (WIDTH-targetWidth)/2, 0, targetWidth, HEIGHT);
    if(state.campusScene) {
      const floor=context.createLinearGradient(0,480*2.7,0,HEIGHT);
      floor.addColorStop(0,"rgba(9,19,39,0)"); floor.addColorStop(1,"rgba(9,19,39,.50)");
      context.fillStyle=floor; context.fillRect(30,480*2.7,3780,320*2.7);
    }
    if (flowers.length) {
      const forms = [...new Set(flowers.map(flower => flower.flowerForm))];
      const [stem, flowerImages] = await Promise.all([
        loadImage("assets/bioglass-stem.png"),
        Promise.all(forms.map(id => loadImage(window.soundGardenForm(id).asset))),
        window.soundGardenVisuals.ready
      ]);
      const blossoms = Object.fromEntries(forms.map((id, index) => [id, flowerImages[index]]));
      flowers.slice().sort((a, b) => a.y - b.y).forEach(flower => paintFlower(context, flower, stem, blossoms));
    }
  }

  async function saveNamedGarden(event) {
    event.preventDefault();
    if (!pendingSnapshot || nameSubmit.disabled) return;
    const title = nameInput.value.trim().replace(/\s+/g, " ").slice(0, 60);
    if (!title) { nameError.textContent = "请填写名称。"; nameError.hidden = false; nameInput.focus(); return; }
    const state = pendingSnapshot;
    nameSubmit.disabled = true;
    nameCancel.disabled = true;
    nameSubmit.textContent = "保存中…";
    nameError.hidden = true;
    try {
      await galleryReady;
      if (!database) throw new Error("NO_INDEXED_DB");
      const image = await capturePanorama(state);
      const creators = (state.preview ? [] : state.flowers).map(flower => ({ name: flower.name, recordedAt: flower.createdAt }))
        .sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));
      const garden = { title, createdAt: state.createdAt, creators, image, preview: state.preview,
        sceneId:state.sceneId, sceneName:state.sceneName, mappingVersion:state.campusScene ? "campus-contrast-v2" : "legacy" };
      garden.id = await storeGarden(garden);
      gardens.unshift(garden);
      pendingSnapshot = null;
      nameOverlay.hidden = true;
      window.gardenBridge.openGallery();
      openDetail(garden, grid.querySelector(".gallery-item") || document.getElementById("galleryTab"));
    } catch (error) {
      nameError.textContent = location.protocol === "file:"
        ? "请从「启动声音花园.bat」进入，再保存画面。"
        : "保存失败。请检查存储空间后重试。";
      nameError.hidden = false;
      console.warn("声音花园：展馆保存失败", error);
    } finally {
      nameSubmit.disabled = false;
      nameCancel.disabled = false;
      nameSubmit.textContent = "保存到展馆";
    }
  }

  window.addEventListener("garden:request-archive", () => {
    if (!nameOverlay.hidden) return;
    const now = new Date();
    const state = window.gardenBridge.currentGarden();
    pendingSnapshot = { ...state, createdAt: now.toISOString() };
    returnFocus = document.activeElement;
    const time = now.toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
    nameInput.value = `${state.sceneName}${state.preview ? "预览" : ""} · ${time}`;
    nameError.hidden = true;
    nameOverlay.hidden = false;
    nameInput.focus();
    nameInput.select();
  });
  window.addEventListener("garden:gallery-view", renderGallery);
  nameForm.addEventListener("submit", event => { void saveNamedGarden(event); });
  nameCancel.addEventListener("click", closeName);
  detailClose.addEventListener("click", closeDetail);
  detailOverlay.addEventListener("click", event => { if (event.target === detailOverlay) closeDetail(); });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    if (!detailOverlay.hidden) closeDetail();
    else if (!nameOverlay.hidden && !nameSubmit.disabled) closeName();
  });
  downloadButton.addEventListener("click", () => {
    if (!activeGarden) return;
    const link = document.createElement("a");
    const url = URL.createObjectURL(activeGarden.image);
    link.href = url;
    link.download = `${activeGarden.title.replace(/[\\/:*?"<>|]/g, "_") || "声音花园"}.jpg`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  window.addEventListener("pagehide", () => { revokeGridUrls(); if (detailUrl) URL.revokeObjectURL(detailUrl); if (database) database.close(); });

  const galleryReady = (async () => {
    try {
      database = await openDatabase();
      gardens = (await readGardens()).sort((a, b) => b.id - a.id);
      renderGallery();
    } catch (error) {
      database = null;
      console.warn("声音花园：无法读取展馆", error);
      const empty = document.createElement("p");
      empty.className = "gallery-empty";
      empty.textContent = "展馆无法打开。请检查浏览器的存储设置。";
      grid.replaceChildren(empty);
    }
  })();
  if (location.protocol === "file:") {
    const note = document.createElement("p");
    note.className = "gallery-file-note";
    note.textContent = "保存画面，请从「启动声音花园.bat」进入。";
    document.querySelector(".gallery-header").append(note);
  }
})();
