/* 一台浏览器上的共创画布。录音档案由声音分析脚本管理。 */
(() => {
  const SCENE = window.soundGardenScene.active;
  const STORAGE_KEY = window.soundGardenScene.scopedKey("sound-garden-canvas-v1");
  const FULL_KEY = window.soundGardenScene.scopedKey("sound-garden-canvas-full-v2");
  const MAX_PLANTS = window.soundGardenScene.maxPlants;
  const canvas = document.getElementById("gardenPlants");
  const gardenCanvas = document.getElementById("gardenCanvas");
  const canvasWrap = document.querySelector(".garden-canvas-wrap");
  const ownerCard = document.getElementById("flowerOwnerCard");
  const concertButton = document.getElementById("gardenConcert");
  const focusLayer = document.getElementById("flowerFocus");
  const focusNote = document.getElementById("bloomFocusNote");
  let focusTimer=null, cameraFrame=null;
  let selectedPlant=null;
  let captureBusy=false;
  const intro = document.getElementById("canvasIntro");
  const enterButton = document.getElementById("enterGardenButton");
  const count = document.getElementById("gardenCount");
  const pages = Object.fromEntries(["garden", "data", "gallery", "story", "film"].map(name => [name, {
    view: document.getElementById(`${name}View`),
    tab: document.getElementById(`${name}Tab`)
  }]));
  const gardenView = pages.garden.view;
  document.getElementById("campusHome")?.addEventListener("click", event => {
    if (!SCENE || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    try { sessionStorage.setItem("garden-return", SCENE.id); } catch { /* 正常返回地图 */ }
  });
  const recordButton = document.getElementById("gardenRecordButton");
  const cancelButton = document.getElementById("gardenCancelButton");
  const resetButton = document.getElementById("resetGardenButton");
  const archiveButton = document.getElementById("archiveGardenButton");
  const status = document.getElementById("sidebarStatus");
  const detail = document.getElementById("sidebarDetail");
  const progress = document.getElementById("sidebarProgress");
  const progressFill = document.getElementById("sidebarProgressFill");
  const level = document.getElementById("sidebarLevel");
  const orb = document.querySelector(".sidebar-orb");
  const sessionsById = new Map();
  let placements = [];
  let initialized = false;
  let canvasFull = false;
  let bloomAudioContext = null;
  let bloomOutput = null;
  let previewMode = false;
  const previewButton = document.getElementById("scenePreviewButton");
  const previewSessions = new Map();
  const previewPlacements = SCENE ? SCENE.slots.map(([x,y],index) => {
    const id=`preview-${index}`;
    const pitch=Math.round(70*Math.pow(1200/70,index/Math.max(1,SCENE.slots.length-1)));
    const form=Object.keys(window.soundGardenForms)[index%4];
    previewSessions.set(id,{id,name:`模拟 · ${pitch} Hz`,previewPitch:pitch,createdAt:new Date().toISOString(),flowerForm:form,
      summary:{...window.soundGardenScene.colorsFor(pitch,pitch,pitch),flowerSize:105+index%3*16}});
    return {id,x,y,form,size:105+index%3*16};
  }) : [];
  const previewLabel = document.createElement("span");
  previewLabel.className = "scene-preview-label";
  previewLabel.textContent = "花色预览";
  previewLabel.hidden = true;
  if (SCENE) canvasWrap.append(previewLabel);

  function armBloomSound() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    try {
      if (!bloomAudioContext || bloomAudioContext.state === "closed") bloomAudioContext = new AudioContextClass();
      if (bloomAudioContext.state === "suspended") void bloomAudioContext.resume().catch(() => {});
    } catch (error) { console.warn("声音花园：开花音效不可用", error); }
  }

  function playBloomSound(formId) {
    const context = bloomAudioContext;
    if (!context || context.state !== "running") return;
    const patterns = {
      rosette: { notes: [523.25, 659.25, 783.99], spacing: .09, wave: "sine", duration: 1.1 },
      star: { notes: [659.25, 987.77, 1318.51], spacing: .07, wave: "triangle", duration: .92 },
      cup: { notes: [392, 523.25, 783.99], spacing: .15, wave: "sine", duration: 1.3 },
      bells: { notes: [1046.5, 830.61, 659.25], spacing: .19, wave: "sine", duration: 1.38 }
    };
    const pattern = patterns[window.soundGardenForm(formId).id];
    const now = context.currentTime + 1.02;
    const master = context.createGain();
    bloomOutput?.disconnect();
    bloomOutput = master;
    master.gain.setValueAtTime(.0001, now);
    master.gain.exponentialRampToValueAtTime(.16, now + .12);
    master.gain.exponentialRampToValueAtTime(.0001, now + pattern.duration + .08);
    master.connect(context.destination);
    pattern.notes.forEach((frequency, index) => {
      const start = now + index * pattern.spacing;
      const tone = context.createOscillator();
      const voice = context.createGain();
      tone.type = index === 1 ? "triangle" : pattern.wave;
      tone.frequency.setValueAtTime(frequency * .82, start);
      tone.frequency.exponentialRampToValueAtTime(frequency, start + .22);
      voice.gain.setValueAtTime(.0001, start);
      voice.gain.exponentialRampToValueAtTime(index === 1 ? .23 : .31, start + .08);
      voice.gain.exponentialRampToValueAtTime(.0001, now + pattern.duration);
      tone.connect(voice).connect(master);
      tone.start(start);
      tone.stop(now + pattern.duration + .01);
    });
  }

  function hideOwnerCard() {
    window.soundGardenConcert?.stop();
    ownerCard.hidden = true;
    window.soundGardenReplay?.clear();
    selectedPlant?.classList.remove("is-playing");
    selectedPlant=null;
  }

  function stopFocus() {
    window.clearTimeout(focusTimer);
    if(cameraFrame!==null) window.cancelAnimationFrame(cameraFrame);
    cameraFrame=null;
    gardenCanvas.setAttribute("viewBox","0 0 1400 800");
    focusLayer.innerHTML="";
    focusNote.hidden=true;
  }

  function focusFlower(item) {
    stopFocus();
    const crown=head(item), radius=crown.radius+16;
    focusLayer.innerHTML=`<g class="bloom-locator" transform="translate(${crown.x} ${crown.y})"><circle r="${radius}"/><path d="M${-radius-12} -16 v-18 h18 M${radius+12} -16 v-18 h-18 M${-radius-12} 16 v18 h18 M${radius+12} 16 v18 h-18"/></g>`;
    focusNote.hidden=false;
    if(SCENE && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const target=[Math.max(0,Math.min(280,item.x-560)),160,1120,640];
      const origin=[0,0,1400,800];
      let start=null;
      const frame=now=>{
        if(start===null) start=now;
        const elapsed=now-start;
        const progress=elapsed<850 ? Math.min(1,elapsed/850) : elapsed<3900 ? 1 : Math.max(0,1-(elapsed-3900)/750);
        const eased=progress*progress*(3-2*progress);
        gardenCanvas.setAttribute("viewBox",origin.map((v,i)=>v+(target[i]-v)*eased).join(" "));
        if(elapsed<4650) cameraFrame=window.requestAnimationFrame(frame);
        else cameraFrame=null;
      };
      cameraFrame=window.requestAnimationFrame(frame);
    }
    focusTimer=window.setTimeout(stopFocus,5200);
  }

  function showOwnerCard(plant, clientX, clientY, autoplay=false) {
    if(captureBusy) return;
    const session = (previewMode ? previewSessions : sessionsById).get(decodeURIComponent(plant.dataset.sessionId));
    if (!session) return;
    hideOwnerCard();
    bloomOutput?.disconnect();
    selectedPlant=plant;
    window.soundGardenCard.fill(session, previewMode);
    const bounds = canvasWrap.getBoundingClientRect();
    ownerCard.hidden = false;
    window.soundGardenReplay?.open(session,autoplay);
    const w=ownerCard.offsetWidth, h=ownerCard.offsetHeight;
    const x=clientX-bounds.left, y=clientY-bounds.top;
    const gap=Math.min(148,bounds.width*.125);
    const side=x+w+gap+10<bounds.width ? x+gap : x-w-gap;
    ownerCard.style.left = Math.max(8, Math.min(side, bounds.width-w-8)) + "px";
    ownerCard.style.top = Math.max(8, Math.min(y-h*.85, bounds.height-h-8)) + "px";
  }

  enterButton.addEventListener("click", () => {
    armBloomSound();
    window.soundGardenEntrySound?.play();
    window.soundGardenMusic?.prepare(bloomAudioContext);
    enterButton.disabled = true;
    intro.classList.add("is-leaving");
    window.setTimeout(() => {
      intro.hidden = true;
      gardenView.classList.add("is-entered");
      recordButton.focus();
    }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1850);
  });

  function showPage(which) {
    hideOwnerCard();
    stopFocus();
    document.getElementById("recordingPlayer")?.pause();
    if (which !== "film") document.getElementById("conceptFilmPlayer")?.pause();
    for (const [name, {view, tab}] of Object.entries(pages)) {
      if (!view || !tab) continue;
      const active = name === which;
      view.hidden = !active;
      tab.classList.toggle("is-active", active);
      if (active) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    }
    window.scrollTo?.(0, 0);
    if (which === "data" && typeof window.renderHistory === "function") requestAnimationFrame(window.renderHistory);
    if (which === "gallery") window.dispatchEvent(new Event("garden:gallery-view"));
  }

  function save() {
    // 地图只需要画布上的花色，不复制姓名、录音或分析数据。
    const saved = placements.map(item => ({...item, rgb:sessionsById.get(String(item.id))?.summary.rgb}));
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); localStorage.setItem(FULL_KEY, canvasFull ? "1" : "0"); }
    catch (error) { console.warn("声音花园：画布位置未能保存", error); }
  }

  function readSaved() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) return null;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(item => item && (typeof item.id === "number" || typeof item.id === "string") &&
        Number.isFinite(item.x) && item.x >= 60 && item.x <= 1340 &&
        Number.isFinite(item.y) && item.y >= 250 && item.y <= (SCENE ? 792 : 750) &&
        Number.isFinite(item.size) && item.size >= 50 && item.size <= 165);
    } catch (error) { return null; }
  }

  function visualSize(item) {
    if (SCENE) return window.soundGardenScene.visualSize(item);
    // 保留响度之间的相对尺寸；整体缩小，让草地容纳更多人的花。
    return item.size * .58 * (.88 + (item.y - 395) / 345 * .14);
  }

  function bounds(item) {
    const size = visualSize(item);
    if (SCENE) {
      const crown=head(item);
      const form=window.soundGardenForm(item.form);
      return {left:crown.x-crown.radius,right:crown.x+crown.radius,
        top:Math.min(crown.y-crown.radius,item.y-size*form.stemHeight*SCENE.stemRatio/100),bottom:item.y+8};
    }
    const halfWidth = size * .9 + 14;
    return { left: item.x - halfWidth, right: item.x + halfWidth,
      top: item.y - size * 3.05 - 12, bottom: item.y + 8 };
  }

  function head(item) {
    const size = visualSize(item);
    const form = window.soundGardenForm(item.form);
    return { x: item.x, y: item.y + size * form.bloomY * (SCENE?.stemRatio || 1) / 100,
      radius: size * form.headRadius * (SCENE?.bloomScale || 1) + 9 };
  }

  function stemTouchesHead(stem, flowerHead) {
    const stemTop = stem.y - visualSize(stem) * window.soundGardenForm(stem.form).stemHeight * (SCENE?.stemRatio || 1) / 100;
    const radius=flowerHead.radius*(SCENE ? .58 : 1);
    return Math.abs(stem.x - flowerHead.x) < radius + 7 &&
      flowerHead.y + radius > stemTop && flowerHead.y - radius < stem.y;
  }

  function free(candidate) {
    const a = bounds(candidate);
    if (a.left < 24 || a.right > 1376 || a.top < (SCENE ? SCENE.minTop : 20) || a.bottom > (SCENE ? 798 : 780)) return false;
    if (!SCENE && candidate.y < 540 && ((candidate.x > 150 && candidate.x < 450) ||
      (candidate.x > 1050 && candidate.x < 1280))) return false;
    const flowerHead = head(candidate);
    // 留出雕塑与喷泉前的视线，避免花冠遮住公共空间设施。
    if (!SCENE && [{ x: 190, y: 310, radius: 63 }, { x: 1280, y: 320, radius: 75 }]
      .some(landmark => Math.hypot(flowerHead.x - landmark.x, flowerHead.y - landmark.y) < flowerHead.radius + landmark.radius)) return false;
    return placements.every(item => {
      const otherHead = head(item);
      const distance = Math.hypot(flowerHead.x - otherHead.x, flowerHead.y - otherHead.y);
      // 大花冠允许外围花瓣轻微错叠，花心保持分离，细花茎避开其他花心。
      const separation=SCENE ? (flowerHead.radius+otherHead.radius)*.77+6 : flowerHead.radius+otherHead.radius+10;
      return distance > separation &&
        !stemTouchesHead(candidate, otherHead) && !stemTouchesHead(item, flowerHead) &&
        Math.hypot(candidate.x - item.x, candidate.y - item.y) > 28;
    });
  }

  function choosePosition(id, size, formId) {
    if (SCENE) {
      for (const [x,y] of SCENE.slots) {
        if (placements.some(item => item.x===x && item.y===y)) continue;
        const candidate={id,size,form:window.soundGardenForm(formId).id,x,y,layoutVersion:SCENE.layoutVersion};
        if (free(candidate)) return candidate;
      }
      return null;
    }
    // 随机候选加密集搜索；每次只固定新花，不移动已有植物。
    for (let attempt = 0; attempt < 900; attempt += 1) {
      const candidate = { id, size, form: window.soundGardenForm(formId).id,
        x: 70 + Math.random() * 1260, y: 395 + Math.random() * 345 };
      if (free(candidate)) return candidate;
    }
    return null;
  }

  function rgb(values) {
    return `rgb(${values.map(value => Math.max(0, Math.min(255, Math.round(value)))).join(" ")})`;
  }

  function plantMarkup(item, session, animate) {
    const safeId = String(item.id).replace(/[^a-zA-Z0-9_-]/g, "_");
    const variation = [...String(item.id)].reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 0);
    const form = window.soundGardenForm(session.flowerForm);
    const stemHeight=form.stemHeight*(SCENE?.stemRatio || 1);
    const bloomY=form.bloomY*(SCENE?.stemRatio || 1);
    const bloomScale=SCENE?.bloomScale || 1;
    const flowerTurn = variation % (form.turn * 2 + 1) - form.turn;
    const mirror = variation % 2 ? -1 : 1;
    const main = rgb(session.summary.rgb);
    const flow = rgb(session.summary.flowRgb);
    const accent = rgb(session.summary.accentRgb);
    const gradient = `flower_${safeId}`;
    const texture=SCENE && window.soundGardenVisuals.texture(form.id,session.summary.rgb,session.summary.flowRgb,window.soundGardenVeins?.profile(session.points));
    const cores = form.id === "bells"
      ? [[-43, 24], [0, 46], [43, 24]].map(([x, y]) => `<circle class="plant-core" cx="${x}" cy="${y}" r="4" fill="${accent}" fill-opacity=".68"/>`).join("")
      : `<circle class="plant-core" cx="0" cy="${form.id === "cup" ? -9 : 0}" r="6" fill="${accent}" fill-opacity=".73"/>`;
    return `<g class="plant form-${form.id} ${animate ? "is-new" : ""}" style="--plant-glow:${main}" data-session-id="${encodeURIComponent(String(item.id))}" role="button" tabindex="0" aria-label="${previewMode ? '看花色' : '回听录音'} · ${form.name}" transform="translate(${item.x.toFixed(1)} ${item.y.toFixed(1)}) scale(${(visualSize(item) / 100).toFixed(3)})">
      <defs>
        <linearGradient id="${gradient}_tint" x1="0" y1="1" x2="1" y2="0"><stop stop-color="${main}"/><stop offset=".52" stop-color="${flow}"/><stop offset="1" stop-color="${main}"/></linearGradient>
        <radialGradient id="${gradient}_glow"><stop stop-color="${accent}" stop-opacity=".66"/><stop offset=".55" stop-color="${main}" stop-opacity=".26"/><stop offset="1" stop-color="${flow}" stop-opacity="0"/></radialGradient>
        <radialGradient id="${gradient}_shadow"><stop stop-color="#071d1c" stop-opacity=".58"/><stop offset="1" stop-color="#071d1c" stop-opacity="0"/></radialGradient>
        <linearGradient id="${gradient}_rootFade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="white"/><stop offset=".86" stop-color="white"/><stop offset="1" stop-color="black"/></linearGradient>
        <mask id="${gradient}_rootMask" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="-38" y="-${stemHeight + 1}" width="76" height="${stemHeight + 1}"><rect x="-38" y="-${stemHeight + 1}" width="76" height="${stemHeight + 1}" fill="url(#${gradient}_rootFade)"/></mask>
        <mask id="${gradient}_alpha" style="mask-type:alpha" maskUnits="userSpaceOnUse" x="-90" y="-90" width="180" height="180"><image href="${form.asset}" x="-88" y="-88" width="176" height="176"/></mask>
      </defs>
      <ellipse class="plant-ground-shadow" cx="-2" cy="2" rx="39" ry="11" fill="url(#${gradient}_shadow)"/>
      ${SCENE ? '<ellipse class="plant-emitter" cx="0" cy="1" rx="34" ry="8"/>' : ''}
      ${SCENE ? '<ellipse class="plant-ground-ring" cx="0" cy="1" rx="63" ry="16"/><path class="plant-ground-trace" d="M-96 1 h22 m148 0 h22 M0 -24 v-9 M0 18 v4"/>' : ''}
      <image class="plant-stem-photo" href="assets/bioglass-stem.png" x="-37" y="-${stemHeight}" width="74" height="${stemHeight}" transform="scale(${mirror} 1)" mask="url(#${gradient}_rootMask)"/>
      <g transform="translate(0 ${bloomY}) rotate(${flowerTurn})"><g transform="scale(${bloomScale})"><g class="plant-blossom">
        <circle cx="0" cy="0" r="93" fill="url(#${gradient}_glow)"/>
        <image class="plant-flower-photo" href="${texture ? texture.url : form.asset}" x="-88" y="-88" width="176" height="176"/>
        ${SCENE && texture ? '' : `<rect class="plant-flower-tint" x="-88" y="-88" width="176" height="176" fill="url(#${gradient}_tint)" mask="url(#${gradient}_alpha)" opacity=".83"/>`}
        ${cores}
      </g></g></g></g>`;
  }

  function updateConcertButton() {
    if (!SCENE || !window.soundGardenConcert) return;
    const empty = !previewMode && !placements.length;
    concertButton.hidden = false;
    concertButton.disabled = captureBusy || empty;
    concertButton.title = empty ? "种下第一朵花或预览花色后即可聆听" :
      previewMode ? "用模拟花色试听合奏" : "让每朵花的音高、响度和位置组成旋律";
  }

  concertButton.addEventListener("click", () => {
    const concert = window.soundGardenConcert;
    if (concert.active) { concert.stop(); return; }
    if (captureBusy || !document.getElementById("creatorEntry").hidden || !intro.hidden) return;
    const source = previewMode ? previewSessions : sessionsById;
    const voices = (previewMode ? previewPlacements : placements).flatMap(item => {
      const session = source.get(String(item.id));
      if (!session) return [];
      const { medianPitch, averageLevel, rgb } = session.summary;
      return [{ ...head(item), id:String(item.id), form:item.form, rgb,
        pitch:previewMode ? session.previewPitch : medianPitch,
        level:previewMode ? 55 : averageLevel }];
    });
    hideOwnerCard();
    stopFocus();
    armBloomSound();
    bloomOutput?.disconnect();
    concert.play(bloomAudioContext, voices, previewMode);
  });

  function render(animateId = null) {
    hideOwnerCard();
    stopFocus();
    const valid = previewMode ? previewPlacements : placements.filter(item => sessionsById.has(String(item.id)));
    const source = previewMode ? previewSessions : sessionsById;
    canvas.innerHTML = valid.slice().sort((a,b)=>a.y-b.y).map(item => plantMarkup(item, source.get(String(item.id)), String(item.id) === String(animateId))).join("");
    count.textContent = `${valid.length} / ${MAX_PLANTS} 朵`;
    previewLabel.hidden=!previewMode;
    previewButton.setAttribute("aria-pressed",String(previewMode));
    previewButton.textContent=previewMode ? "结束预览" : "预览花色";
    archiveButton.disabled = !initialized;
    updateConcertButton();
  }

  function addFlower(session, animate = true) {
    previewMode=false;
    sessionsById.set(String(session.id), session);
    if (placements.some(item => String(item.id) === String(session.id))) return false;
    const position = placements.length >= MAX_PLANTS ? null : choosePosition(session.id, session.summary.flowerSize, session.flowerForm);
    if (!position) {
      canvasFull = true;
      save();
      render();
      status.textContent = "花园已满";
      detail.textContent = "录音已保存。清空画布可继续种花。";
      return false;
    }
    placements.push(position);
    canvasFull = placements.length >= MAX_PLANTS;
    save();
    render(animate ? session.id : null);
    if(animate) focusFlower(position);
    if (canvasFull) { status.textContent = "花园已满"; detail.textContent = "保存此刻，或再种一园。"; }
    return true;
  }

  function initialize(archive) {
    const saved = readSaved();
    let wasFull = false;
    try { wasFull = localStorage.getItem(FULL_KEY) === "1"; } catch (error) { /* 本机存储不可用时仍可使用当前画布。 */ }
    sessionsById.clear();
    archive.forEach(session => sessionsById.set(String(session.id), session));
    if (!initialized) {
      // 旧版位置可能浮在天空，或与加长后的花茎重叠；尽量保留合适的原位。
      placements = [];
      if (saved !== null) saved.filter(item => sessionsById.has(String(item.id))).forEach(item => {
        if (placements.length >= MAX_PLANTS) return;
        const session = sessionsById.get(String(item.id));
        const updated = { ...item, size: session.summary.flowerSize, form: window.soundGardenForm(session.flowerForm).id };
        const currentLayout=!SCENE || (updated.layoutVersion===SCENE.layoutVersion && SCENE.slots.some(([x,y])=>x===updated.x && y===updated.y));
        const position = currentLayout && updated.y >= 395 && free(updated) ? updated : choosePosition(updated.id, updated.size, updated.form);
        if (position) placements.push(position);
      });
      if (saved === null) archive.slice().reverse().forEach(session => addFlower(session, false));
      initialized = true;
    }
    placements = placements.filter(item => sessionsById.has(String(item.id)));
    if (!archive.length) canvasFull = false;
    else if (saved !== null) canvasFull = placements.length >= MAX_PLANTS || (placements.length > 0 && wasFull);
    save();
    render();
  }

  for (const [name, {tab}] of Object.entries(pages)) {
    tab?.addEventListener("click", () => showPage(name));
  }
  document.getElementById("openConceptFilm")?.addEventListener("click", () => showPage("film"));
  archiveButton.addEventListener("click", () => {
    if (!archiveButton.disabled) window.dispatchEvent(new Event("garden:request-archive"));
  });
  window.gardenBridge = {
    // 渲染层只取响度和时间的副本，保留原有录音、播放和快照数据结构。
    levelTrack: id => (sessionsById.get(String(id))?.points || [])
      .filter(p=>Number.isFinite(p.seconds) && Number.isFinite(p.level))
      .map(p=>[p.seconds,p.level]).sort((a,b)=>a[0]-b[0]),
    currentGarden: () => ({
      full: canvasFull,
      preview: previewMode,
      sceneId: SCENE?.id || "legacy", sceneName:SCENE?.name || "未来花园",
      background:SCENE?.background || "assets/future-city-commons-art-4k.jpg",
      campusScene:!!SCENE,
      flowers: (previewMode ? previewPlacements : placements).flatMap(item => {
        const session = (previewMode ? previewSessions : sessionsById).get(String(item.id));
        if (!session) return [];
        return [{ x: item.x, y: item.y, size: visualSize(item), id: String(item.id),
          bloomScale:SCENE?.bloomScale || 1,stemRatio:SCENE?.stemRatio || 1,
          name: session.name || "无署名", createdAt: session.createdAt, flowerForm: window.soundGardenForm(session.flowerForm).id,
          rgb: session.summary.rgb, flowRgb: session.summary.flowRgb, accentRgb: session.summary.accentRgb,
          veinProfile:window.soundGardenVeins?.profile(session.points) || null }];
      })
    }),
    openGallery: () => showPage("gallery")
  };
  recordButton.addEventListener("click", () => { previewMode=false; render(); window.requestNamedCapture(); });
  previewButton.addEventListener("click",()=>{
    if (!SCENE) return;
    previewMode=!previewMode;
    render();
    status.textContent=previewMode ? "花色预览" : canvasFull ? "花园已满" : "等待录音";
    detail.textContent=previewMode ? "模拟花色" : "";
  });
  cancelButton.addEventListener("click", () => window.cancelCapture());
  resetButton.addEventListener("click", () => {
    if (placements.length && !window.confirm("清空这座花园？麦克风会关闭，录音与全景会保留。")) return;
    previewMode=false;
    placements = [];
    canvasFull = false;
    save();
    render();
    window.dispatchEvent(new Event("garden:reset"));
  });

  window.addEventListener("garden:archive", event => initialize(event.detail));
  enterButton.disabled = false;
  if (SCENE) window.soundGardenVisuals.ready.then(()=>render());
  window.addEventListener("garden:arm-sound", armBloomSound);
  window.addEventListener("garden:added", event => { if (addFlower(event.detail)) playBloomSound(event.detail.flowerForm); });
  window.addEventListener("garden:removed", event => {
    canvasFull = false;
    sessionsById.delete(String(event.detail));
    placements = placements.filter(item => String(item.id) !== String(event.detail));
    save();
    render();
  });
  window.addEventListener("garden:status", event => {
    const { state, title, message } = event.detail;
    if (!canvasFull || state !== "idle") { status.textContent = title; detail.textContent = message; }
    const busy = state === "waiting" || state === "listening";
    captureBusy=busy;
    if(busy) { bloomOutput?.disconnect(); hideOwnerCard(); stopFocus(); }
    updateConcertButton();
    const cancellable = state === "listening" || title === "等待麦克风授权";
    recordButton.disabled = busy;
    previewButton.disabled = busy;
    recordButton.textContent = busy ? "请稍候…" : "开始录音";
    cancelButton.hidden = !cancellable;
    if (!busy) { level.textContent = "0%"; orb.style.setProperty("--voice-scale", "1"); }
  });
  window.addEventListener("garden:progress", event => {
    progressFill.style.width = `${event.detail}%`;
    progress.setAttribute("aria-valuenow", String(event.detail));
  });
  window.addEventListener("garden:level", event => {
    level.textContent = `${event.detail}%`;
    orb.style.setProperty("--voice-scale", String(1 + event.detail / 280));
  });
  gardenCanvas.addEventListener("contextmenu", event => {
    const plant = event.target.closest(".plant");
    if (!plant) return;
    event.preventDefault();
    showOwnerCard(plant, event.clientX, event.clientY);
  });
  gardenCanvas.addEventListener("click", event => {
    const plant = event.target.closest(".plant");
    if (plant) showOwnerCard(plant, event.clientX, event.clientY, true);
    else hideOwnerCard();
  });
  gardenCanvas.addEventListener("keydown", event => {
    const plant = event.target.closest(".plant");
    if (!plant || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    const bounds = plant.getBoundingClientRect();
    showOwnerCard(plant, bounds.left + bounds.width / 2, bounds.top + bounds.height / 2, true);
    if(!ownerCard.hidden) document.getElementById("flowerReplayButton").disabled
      ? document.getElementById("flowerCardClose").focus() : document.getElementById("flowerReplayButton").focus();
  });
  document.getElementById("flowerCardClose").addEventListener("click",()=>{ const plant=selectedPlant; hideOwnerCard(); plant?.focus(); });
  document.getElementById("bloomFocusReset").addEventListener("click",stopFocus);
  window.addEventListener("garden:flower-playback",event=>selectedPlant?.classList.toggle("is-playing",event.detail));
  document.addEventListener("keydown", event => { if (event.key === "Escape") { const plant=selectedPlant; hideOwnerCard(); stopFocus(); plant?.focus(); } });
  window.addEventListener("pagehide", event => {
    if (!event.persisted && bloomAudioContext) void bloomAudioContext.close().catch(() => {});
  });
})();
