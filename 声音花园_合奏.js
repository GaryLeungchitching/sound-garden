/* 两段短曲共用同一个音频时钟。先按空间扫过，再按实际播种次序回答。 */
(() => {
  "use strict";
  if (!window.soundGardenScene.active) return;
  const button = document.getElementById("gardenConcert");
  const caption = document.getElementById("concertCaption");
  const light = document.getElementById("gardenConcertLight");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const scale = [48,50,52,55,57,60,62,64,67,69,72,74,76,79,81];
  const voices = {
    rosette: [[1,1,.94],[2,.28,.52],[3,.11,.37]],
    star: [[1,.82,.75],[2,.38,.65],[3.01,.18,.31],[4,.09,.2]],
    cup: [[1,1,1.32],[1.004,.32,1.2],[2,.13,.64]],
    bells: [[1,.73,1.36],[2.005,.38,.95],[3.99,.15,.51]]
  };
  let current = null, messageTimer;

  function scheduleNote(song, flower, at, reply) {
    const { context, master } = song;
    const pitched = Number.isFinite(flower.pitch) && flower.pitch > 0;
    const normalized = pitched ? Math.max(0, Math.min(1, Math.log2(flower.pitch / 70) / Math.log2(1200 / 70))) : 0;
    const midi = pitched ? scale[Math.round(normalized * (scale.length - 1))] : 48;
    // 未识别出稳定音高的录音作短促的木质节拍，不替它编造基频。
    const frequency = 440 * 2 ** ((midi - 69) / 12);
    const pan = context.createStereoPanner();
    pan.pan.value = (flower.x / 700 - 1) * .84;
    pan.connect(master);
    const strength = (.042 + .084 * Math.sqrt(flower.level / 100)) * (reply ? .81 : 1);
    for (const [ratio, weight, decay] of voices[flower.form]) {
      const tone = context.createOscillator(), amp = context.createGain();
      const length = pitched ? decay * (reply ? 1.22 : 1) : .15;
      tone.frequency.setValueAtTime(frequency * ratio, at);
      if (!pitched) tone.frequency.exponentialRampToValueAtTime(frequency * ratio * .49, at + length);
      amp.gain.setValueAtTime(0, at);
      amp.gain.linearRampToValueAtTime(strength * weight, at + .013);
      amp.gain.exponentialRampToValueAtTime(.0001, at + length);
      tone.connect(amp).connect(pan);
      tone.start(at);
      tone.stop(at + length + .01);
      song.nodes.push(tone);
    }
  }

  function stop() {
    clearTimeout(messageTimer);
    caption.hidden = true;
    const song = current;
    if (!song) return;
    current = null;
    cancelAnimationFrame(song.frame);
    song.master.disconnect();
    for (const osc of song.nodes) osc.stop();
    light.replaceChildren();
    button.setAttribute("aria-pressed","false");
    button.querySelector("span").textContent = "聆听花园";
    window.dispatchEvent(new Event("garden:concert"));
  }

  function illuminate(song) {
    if (current !== song) return;
    const t = song.context.currentTime - song.start;
    if (t >= song.end) { stop(); return; }
    if (!song.reply && t >= song.turn - .2) {
      song.reply = true;
      caption.textContent = song.label + "回响 · 播种顺序";
    }
    const x = song.first + (t - .5) * song.speed;
    song.beam.setAttribute("transform", "translate(" + x + " 0)");
    song.beam.style.opacity = still.matches ? 0 : Math.max(0,Math.min(1, t*4,(song.turn-.25-t)*4));
    for (const cue of song.cues) {
      const elapsed = t - cue.at;
      if (elapsed < 0 || cue.done) continue;
      const age = Math.min(1,elapsed / .87);
      cue.ring.style.opacity = (1 - age) ** 1.6;
      cue.ring.setAttribute("r", cue.radius * (still.matches ? 1 : .89 + age * .61));
      if (age === 1) cue.done = true;
    }
    song.frame = requestAnimationFrame(() => illuminate(song));
  }

  async function play(context, flowers, preview) {
    if (!flowers.length || current) return;
    const song = { context, nodes:[], cues:[], label:preview ? "预览 · " : "" };
    try {
      if (!context) throw new Error("没有可用的音频输出");
      song.master = context.createGain();
      current = song;
      button.setAttribute("aria-pressed","true");
      button.querySelector("span").textContent = "停止合奏";
      document.getElementById("gardenEntryAudio").pause();
      window.dispatchEvent(new Event("garden:concert"));
      if (context.state !== "running") await context.resume();
      if (song !== current) return;
      song.start = context.currentTime + .12;
      song.master.connect(context.destination);
      const row = [...flowers].sort((a,b) => a.x - b.x);
      song.first = row[0].x;
      const span = row.at(-1).x - song.first;
      song.speed = Math.max(330, span / Math.max(1,(row.length-1)*.52));
      song.turn = 1.5 + span / song.speed;
      song.end = song.turn + (flowers.length-1)*.45 + 1.7;
      light.innerHTML = `<defs><linearGradient id="scanBeam"><stop stop-color="#63ffef" stop-opacity="0"/>
        <stop offset="1" stop-color="#99fff4" stop-opacity=".25"/></linearGradient>
        <linearGradient id="scanEdge" gradientUnits="userSpaceOnUse" x1="0" y1="184" x2="0" y2="800">
          <stop stop-color="#aff" stop-opacity="0"/><stop offset=".55" stop-color="#deffff"/>
          <stop offset="1" stop-color="#aff" stop-opacity=".55"/>
        </linearGradient></defs>
        <g opacity="0"><path d="M0 184V800H-78V420Z" fill="url(#scanBeam)"/>
        <path d="M0 184V800" stroke="url(#scanEdge)" stroke-width="13" opacity=".22"/>
        <path d="M0 184V800" stroke="url(#scanEdge)" stroke-width="3"/>
        <path d="M-7 777L0 788L7 777" fill="none" stroke="#eaffff" stroke-width="3"/></g>`;
      song.beam = light.querySelector("g");
      function cue(flower, at, reply) {
        scheduleNote(song, flower, song.start + at, reply);
        const ring = document.createElementNS("http://www.w3.org/2000/svg","circle");
        ring.setAttribute("cx", flower.x);
        ring.setAttribute("cy", flower.y);
        ring.setAttribute("stroke", "rgb(" + flower.rgb.join(" ") + ")");
        ring.setAttribute("stroke-width","3");
        ring.setAttribute("fill","url(#gardenGlow)");
        ring.style.opacity = 0;
        light.append(ring);
        song.cues.push({at, ring, id:flower.id, radius:flower.radius});
      }
      row.forEach(f => cue(f, .5 + (f.x - song.first) / song.speed, false));
      flowers.forEach((f,i) => cue(f, song.turn + i*.45, true));
      caption.textContent = song.label + "序曲 · 从左到右";
      caption.hidden = false;
      illuminate(song);
    } catch (error) {
      if (current && current !== song) return;
      stop();
      console.warn("花园合奏未能播放", error);
      caption.textContent = "合奏未能播放，请重试";
      caption.hidden = false;
      messageTimer = setTimeout(stop, 3000);
    }
  }

  window.soundGardenConcert = Object.freeze({
    get active() { return !!current; }, play, stop,
    light(id) {
      if (!current) return 0;
      const t = current.context.currentTime - current.start;
      let power = 0;
      for (const cue of current.cues) {
        if (cue.id === id && t >= cue.at) power = Math.max(power, 1 - (t - cue.at) / .83);
      }
      return power;
    }
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  window.addEventListener("pagehide", stop);
  window.addEventListener("garden:arm-sound", stop);
})();
