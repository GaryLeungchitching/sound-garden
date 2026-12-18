/* 卡片只读取当前录音。取本地单声道 PCM 的峰值绘图，音频仍由原回听播放器负责。 */
(() => {
  const el = id => document.getElementById(id);
  const card = el("flowerOwnerCard"), audio = el("flowerAudio");
  const progress = el("waveProgress"), path = el("voiceSamples");
  const scene = window.soundGardenScene.active;
  const prefix = {"west-gate":"WG", "old-gate":"OG", "new-civil":"NC"}[scene?.id] || "SG";
  const columns = 80;
  let revision = 0, frame = 0;
  // 窄屏让档案在画面下方展开，保留整片花丛的点击和回听动画。
  const compact = matchMedia("(max-width:760px)");
  const wrap = card.parentElement;
  function place() {
    if (compact.matches) wrap.after(card);
    else wrap.append(card);
  }
  compact.addEventListener("change", place);
  place();

  function draw(peaks) {
    const max = Math.max(.065, ...peaks);
    path.setAttribute("d", Array.from(peaks, (peak, i) => {
      const height = .55 + 17.7 * Math.sqrt(peak / max);
      return `M${i*3+1.5} ${(20-height).toFixed(2)}v${(2*height).toFixed(2)}`;
    }).join(""));
  }

  async function waveform(session, token) {
    const peaks = new Float32Array(columns);
    for (const p of session.points || []) {
      const i = Math.min(columns-1, Math.floor(p.seconds / session.durationSec * columns));
      peaks[i] = Math.max(peaks[i], p.level / 100);
    }
    draw(peaks);
    if (!session.audioBlob) return;
    try {
      const data = new DataView(await session.audioBlob.arrayBuffer());
      if (token !== revision || card.hidden || data.byteLength < 46) return;
      // 录制和导入时均使用 44 字节 WAV 头及 16 位小端样本。
      const count = (data.byteLength - 44) >> 1;
      peaks.fill(0);
      for (let i=0; i<count; i++) {
        const k = Math.floor(i * columns / count);
        peaks[k] = Math.max(peaks[k], Math.abs(data.getInt16(44 + i*2, true)) / 32768);
      }
      draw(peaks);
    } catch { /* 保留响度曲线 */ }
  }

  function follow() {
    cancelAnimationFrame(frame);
    const ratio = audio.duration > 0 ? audio.currentTime / audio.duration : 0;
    progress.setAttribute("width", 240 * Math.min(1, ratio));
    if (!audio.paused && !card.hidden) frame = requestAnimationFrame(follow);
  }
  for (const event of ["playing","pause","ended","seeked"]) audio.addEventListener(event, follow);

  window.soundGardenCard = {
    fill(session, preview) {
      const token = ++revision;
      const { rgb, medianPitch, averageLevel } = session.summary;
      card.style.setProperty("--voice-tint", "rgb(" + rgb.join(" ") + ")");
      el("flowerSerial").textContent = preview ? "花色预览" : !session.persisted ? "未存档" :
        prefix + "-" + String(session.id).padStart(3, "0");
      el("flowerOwnerName").textContent = preview ? "模拟花朵" : session.name || "无署名";
      el("flowerPlace").textContent = (scene?.name || "花园") + " · " + window.soundGardenForm(session.flowerForm).name;
      const date = new Date(session.createdAt);
      el("flowerOwnerTime").textContent = preview ? "" : date.toLocaleString("zh-CN", {
        year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", hour12:false
      });
      el("flowerDetails").hidden = preview;
      el("flowerReplayButton").hidden = preview;
      if (preview) return;
      el("flowerPitch").textContent = Number.isFinite(medianPitch) ? "基频 " + Math.round(medianPitch) + " Hz" : "无稳定基频";
      el("flowerLevel").textContent = "响度 " + Math.round(averageLevel) + "%";
      el("flowerDuration").textContent = session.durationSec.toFixed(2) + " 秒";
      progress.setAttribute("width", 0);
      waveform(session, token);
    }
  };
})();
