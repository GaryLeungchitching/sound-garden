/* 三个场景共享一首 16 小节的原创循环。只计算当前地点，播放时无需逐帧合成。 */
(() => {
  "use strict";
  const scene = window.soundGardenScene.active;
  if (!scene) return;

  function renderLoop(context, id) {
    const { bpm, shimmer, steps } = {
      "west-gate": { bpm: 112, shimmer: .38, steps: [0, 3, 6, 10, 12] },
      "old-gate":  { bpm: 106, shimmer: .17, steps: [0, 4, 7, 12] },
      "new-civil": { bpm: 116, shimmer: .52, steps: [0, 3, 6, 8, 11, 14] }
    }[id];
    const rate = 22050, beat = 60 / bpm, tau = 2 * Math.PI;
    const length = Math.round(64 * beat * rate);
    const buffer = context.createBuffer(2, length, rate);
    const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
    const voices = new Map();

    // 先做短音样本，按音高复用。音尾与回声跨过末小节时绕回开头。
    function sample(kind, midi) {
      const key = kind + midi;
      if (voices.has(key)) return voices.get(key);
      const duration = { pad: 5.3, bass: 1.65, bell: 2, pluck: .76, kick: .36, hat: .12 }[kind] * beat;
      const wave = new Float32Array(Math.round(rate * duration));
      const omega = tau * 440 * 2 ** ((midi - 69) / 12);
      let seed = 2160, prev = 0;
      for (let i = 0; i < wave.length; i++) {
        const t = i / rate, u = i / wave.length, p = omega * t;
        let v;
        if (kind === "pad") {
          v = (.64 * Math.sin(p) + .36 * Math.sin(p * 1.003)) *
            Math.min(1, u * 5) * Math.min(1, (1 - u) * 3.7);
        } else if (kind === "bass") {
          v = (Math.sin(p) + .34 * Math.sin(2 * p) + .11 * Math.sin(3 * p)) * Math.exp(-3.2 * u);
        } else if (kind === "kick") {
          v = Math.sin(tau * (68 * t + 2.1 * (1 - Math.exp(-48 * t)))) * Math.exp(-5 * u);
        } else if (kind === "hat") {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const noise = seed / 2147483648 - 1;
          v = (noise - prev) * Math.exp(-6 * u);
          prev = noise;
        } else {
          const gloss = shimmer * Math.exp(-8 * u);
          v = (Math.sin(p + gloss * Math.sin(2.003 * p)) + .18 * Math.sin(2 * p)) *
            Math.exp((kind === "bell" ? -4.2 : -5.6) * u);
        }
        wave[i] = v * Math.min(1, t / (kind === "hat" ? .002 : .009), (duration - t) / .025);
      }
      voices.set(key, wave);
      return wave;
    }

    function note(at, kind, pitch, level, pan = 0) {
      const wave = sample(kind, pitch);
      let pos = Math.round(at * beat * rate) % length;
      const l = level * Math.sqrt(1 - pan), r = level * Math.sqrt(1 + pan);
      for (let i = 0; i < wave.length; i++) {
        left[pos] += wave[i] * l;
        right[pos] += wave[i] * r;
        if (++pos === length) pos = 0;
      }
    }

    // 低音、和弦与切分音。后八小节交换旋律的问答，尾句留白。
    const chords = [
      [36, 55, 59, 62, 64], [35, 55, 59, 62, 64], [45, 55, 60, 64, 67], [41, 53, 57, 60, 67],
      [38, 53, 57, 60, 64], [40, 55, 59, 62, 67], [41, 53, 57, 60, 64], [43, 55, 57, 60, 62]
    ];
    const phrases = [
      [[.5, 76], [1.25, 79], [2.5, 74]], [[.75, 71], [2, 74]],
      [[.5, 72], [1.25, 76], [2.5, 79]], [[.5, 76], [1.5, 72]],
      [[.75, 69], [2, 72], [2.75, 76]], [[1.5, 74]],
      [[.5, 72], [1.25, 69], [2.5, 67]], [[1, 69], [2, 74]]
    ];
    for (let bar = 0; bar < 16; bar++) {
      const start = bar * 4, [bass, ...chord] = chords[bar % 8];
      const sparse = bar === 7 || bar === 15;
      chord.forEach((pitch, i) => note(start + i * .014, "pad", pitch, .078, (i - 1.5) * .32));
      note(start, "bass", bass, .33);
      if (!sparse) note(start + 2.5, "bass", bass + (bar % 2 ? 12 : 0), .19);
      note(start, "kick", 0, .25);
      if (!sparse) note(start + 2, "kick", 0, .17);
      for (let j = 0; j < (sparse ? 2 : 4); j++) {
        note(start + j + .515, "hat", 0, j % 2 ? .067 : .045, j % 2 ? .26 : -.26);
      }
      if (!sparse) steps.forEach((step, i) => {
        const index = (i + (bar >= 8 ? 2 : 0)) % 4;
        note(start + step / 4, "pluck", chord[index], i % 2 ? .12 : .16, i % 2 ? .36 : -.36);
      });
      const phrase = phrases[bar < 8 ? bar : [2, 5, 0, 3, 6, 1, 4, 7][bar - 8]];
      for (const [offset, pitch] of phrase) {
        const at = start + offset + (id === "old-gate" ? .25 : 0);
        const pan = bar % 2 ? .18 : -.18;
        note(at, "bell", pitch, .205, pan);
        note(at + .75, "bell", pitch, .053, -pan * 3);
        note(at + 1.5, "bell", pitch, .022, pan * 3);
      }
    }
    return buffer;
  }

  const view = document.getElementById("gardenView");
  const intro = document.getElementById("canvasIntro");
  const form = document.getElementById("creatorEntry");
  const entry = document.getElementById("gardenEntryAudio");
  const replay = document.getElementById("flowerAudio");
  const toggle = document.getElementById("gardenMusicToggle");
  const key = "sound-garden-music";
  let context, gain, buffer, source, offset = 0, started = 0;
  let enabled = true, busy = false, blooming = false, away = false, bloomTimer;
  try { enabled = localStorage.getItem(key) !== "off"; } catch { /* 当前页面内可用 */ }

  function update() {
    if (!context || context.state === "closed") return;
    const blocked = enabled && context.state !== "running";
    const quiet = busy || blooming || window.soundGardenConcert?.active || !form.hidden || !entry.paused || !replay.paused ||
      away || document.hidden || view.hidden || !intro.hidden;
    const play = enabled && !blocked && !quiet;
    toggle.setAttribute("aria-pressed", String(enabled && !blocked));
    toggle.querySelector("span").textContent = blocked || !enabled ? "开启音乐" : quiet ? "音乐暂停" : "音乐开启";
    toggle.title = blocked || !enabled ? "点击开启背景音乐" : "关闭背景音乐";
    if (play && !source) {
      buffer ??= renderLoop(context, scene.id);
      source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      gain = context.createGain();
      source.connect(gain).connect(context.destination);
      started = context.currentTime;
      gain.gain.setValueAtTime(0, started);
      gain.gain.linearRampToValueAtTime(.12, started + 1.1);
      source.start(started, offset);
    } else if (!play && source) {
      const now = context.currentTime;
      const fade = busy || away || document.hidden || view.hidden || !replay.paused ? 0 : .18;
      offset = (offset + now - started + fade) % buffer.duration;
      gain.gain.cancelAndHoldAtTime(now);
      gain.gain.linearRampToValueAtTime(0, now + fade);
      source.stop(now + fade);
      source = null;
    }
  }

  function unlock() {
    if (enabled && context?.state === "suspended") void context.resume().catch(() => {});
  }
  toggle.addEventListener("click", () => {
    enabled = !enabled || context.state !== "running";
    try { localStorage.setItem(key, enabled ? "on" : "off"); } catch { /* 当前页面内可用 */ }
    unlock();
    update();
  });
  window.soundGardenMusic = {
    prepare(audioContext) {
      if (!audioContext) return;
      context = audioContext;
      if (document.getElementById("entrySoundToggle").getAttribute("aria-pressed") === "false") enabled = false;
      toggle.hidden = false;
      context.addEventListener("statechange", update);
      update();
    }
  };
  // 实体键触发的进入动作可能没有浏览器的播放权限。
  document.addEventListener("click", event => {
    if (event.isTrusted && !toggle.contains(event.target)) unlock();
  }, true);
  const observer = new MutationObserver(update);
  for (const el of [view, intro, form]) observer.observe(el, { attributes: true, attributeFilter: ["hidden"] });
  for (const el of [entry, replay]) {
    for (const event of ["play", "pause", "ended", "error"]) el.addEventListener(event, update);
  }
  window.addEventListener("garden:status", ({detail}) => {
    busy = detail.state === "waiting" || detail.state === "listening";
    update();
  });
  window.addEventListener("garden:added", () => {
    blooming = true;
    clearTimeout(bloomTimer);
    bloomTimer = setTimeout(() => { blooming = false; update(); }, 2500);
    update();
  });
  window.addEventListener("garden:concert", update);
  document.addEventListener("visibilitychange", update);
  window.addEventListener("pagehide", () => { away = true; update(); });
  window.addEventListener("pageshow", () => { away = false; update(); });
})();
