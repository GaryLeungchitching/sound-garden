"use strict";

const startButton = document.getElementById("startButton");
const stopButton = document.getElementById("stopButton");
const statusRow = document.getElementById("statusRow");
const statusText = document.getElementById("statusText");
const message = document.getElementById("message");
const levelFill = document.getElementById("levelFill");
const levelMeter = document.getElementById("levelMeter");
const levelValue = document.getElementById("levelValue");
const orbLabel = document.getElementById("orbLabel");
const soundOrb = document.getElementById("soundOrb");
const frequencyValue = document.getElementById("frequencyValue");
const captureProgress = document.getElementById("captureProgress");
const captureProgressFill = document.getElementById("captureProgressFill");
const bandMeters = ["lowBand", "midBand", "highBand"].map(id => document.getElementById(id));
const bandFills = ["lowBandFill", "midBandFill", "highBandFill"].map(id => document.getElementById(id));
const recordCount = document.getElementById("recordCount");
const recordStatus = document.getElementById("recordStatus");
const archiveList = document.getElementById("archiveList");
const recordsBody = document.getElementById("recordsBody");
const loudnessChart = document.getElementById("loudnessChart");
const frequencyChart = document.getElementById("frequencyChart");
const flowerSwatch = document.getElementById("flowerSwatch");
const flowerMapping = document.getElementById("flowerMapping");
const mainColorChip = document.getElementById("mainColorChip");
const flowColorChip = document.getElementById("flowColorChip");
const accentColorChip = document.getElementById("accentColorChip");
const recordingPlayer = document.getElementById("recordingPlayer");
const storageNote = document.getElementById("storageNote");
const downloadArchiveButton = document.getElementById("downloadArchiveButton");
const importArchiveButton = document.getElementById("importArchiveButton");
const importArchiveInput = document.getElementById("importArchiveInput");
const downloadAudioButton = document.getElementById("downloadAudioButton");
const downloadButton = document.getElementById("downloadButton");
const downloadChartButton = document.getElementById("downloadChartButton");
const clearButton = document.getElementById("clearButton");
const clearAllButton = document.getElementById("clearAllButton");
const creatorEntry = document.getElementById("creatorEntry");
const creatorEntryForm = document.getElementById("creatorEntryForm");
const creatorNameInput = document.getElementById("creatorNameInput");
const creatorEntryCancel = document.getElementById("creatorEntryCancel");
const creatorEntryError = document.getElementById("creatorEntryError");

const GARDEN_FONT = window.getComputedStyle?.(document.documentElement).getPropertyValue("--garden-font").trim() || "system-ui, sans-serif";
const CAPTURE_MS = 5000;
const ANALYSIS_STEP_SECONDS = 0.02;
const LIVE_PITCH_INTERVAL_MS = 100;
const DB_NAME = window.soundGardenScene.scopedKey("sound-garden-archive");
const DB_STORE = "sessions";

let microphoneStream = null;
let audioContext = null;
let analyser = null;
let samples = null;
let spectrum = null;
let mediaRecorder = null;
let captureTimeout = 0;
let animationId = 0;
let requestId = 0;
let captureState = "idle";
let captureStartedAt = 0;
let displayedLevel = 0;
let nextLivePitchAt = 0;
let captureCreatorName = "";
let captureFlowerForm = "";
let creatorReturnFocus = null;
const pitchHistory = [];

let archiveDb = null;
let sessions = [];
let selectedSessionId = null;
let playerSessionId = null;
let playbackUrl = null;

function setStatus(state, title, detail, isError = false) {
  statusRow.dataset.state = state;
  statusText.textContent = title;
  message.textContent = detail;
  message.dataset.kind = isError ? "error" : "info";
  window.dispatchEvent(new CustomEvent("garden:status", { detail: { state, title, message: detail } }));
}

function showError(error) {
  if (error?.message === "INSECURE_CONTEXT") return "此地址无法录音。请从「启动声音花园.bat」进入。";
  if (error?.message === "MICROPHONE_UNAVAILABLE") return "请用「启动声音花园.bat」，在 Edge 或 Chrome 录音。";
  if (error && (error.name === "NotAllowedError" || error.name === "PermissionDeniedError")) {
    return "请在浏览器的权限设置中开启麦克风。";
  }
  if (error && error.name === "NotFoundError") return "未找到麦克风。请检查连接。";
  if (error && (error.name === "NotReadableError" || error.name === "TrackStartError")) {
    return "麦克风不可用。关闭占用麦克风的应用后重试。";
  }
  if (error && error.name === "SecurityError") {
    return "请从「启动声音花园.bat」进入，并检查麦克风权限。";
  }
  if (error && error.name === "TypeError") return "录音处理失败。请刷新后重试。";
  if (error && error.message === "NO_AUDIO_CONTEXT") return "请更新浏览器，再分析声音。";
  if (error && error.message === "NO_MEDIA_RECORDER") return "请更新浏览器，再录音。";
  if (error && error.message === "NO_FLOAT_AUDIO") return "请更新浏览器，再采集声音。";
  if (error && error.message === "EMPTY_RECORDING") return "没有录到声音。请检查麦克风。";
  return "请检查麦克风，再试一次。";
}

function setCaptureProgress(percent) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  captureProgressFill.style.width = `${value}%`;
  captureProgress.setAttribute("aria-valuenow", String(value));
  window.dispatchEvent(new CustomEvent("garden:progress", { detail: value }));
}

function setBands(values) {
  for (let index = 0; index < bandMeters.length; index += 1) {
    bandFills[index].style.width = `${values[index]}%`;
    bandMeters[index].setAttribute("aria-valuenow", String(values[index]));
  }
}

function resetFrequency() {
  frequencyValue.textContent = "—";
  setBands([0, 0, 0]);
  pitchHistory.length = 0;
}

function resetMeter() {
  displayedLevel = 0;
  levelFill.style.width = "0%";
  levelMeter.setAttribute("aria-valuenow", "0");
  levelValue.textContent = "0%";
  orbLabel.textContent = "声音强弱";
  soundOrb.style.setProperty("--orb-scale", "1");
  soundOrb.dataset.active = "false";
  resetFrequency();
}

function releaseLiveAudio(keepMicrophone = false) {
  clearTimeout(captureTimeout);
  captureTimeout = 0;
  if (animationId) cancelAnimationFrame(animationId);
  animationId = 0;
  if (microphoneStream && !keepMicrophone) {
    for (const track of microphoneStream.getTracks()) track.stop();
    microphoneStream = null;
  }
  analyser = null;
  samples = null;
  spectrum = null;
}

function requestNamedCapture() {
  if (captureState !== "idle" || !creatorEntry.hidden) return;
  creatorReturnFocus = document.activeElement;
  creatorNameInput.value = "";
  creatorEntry.querySelectorAll('input[name="flowerForm"]').forEach(input => { input.checked = false; });
  creatorEntryError.hidden = true;
  creatorEntry.hidden = false;
  creatorEntry.querySelector('input[name="flowerForm"]').focus();
}

function closeCreatorEntry() {
  creatorEntry.hidden = true;
  if (creatorReturnFocus && typeof creatorReturnFocus.focus === "function") creatorReturnFocus.focus();
}

creatorEntryForm.addEventListener("submit", event => {
  event.preventDefault();
  const selectedForm = creatorEntry.querySelector('input[name="flowerForm"]:checked');
  if (!selectedForm) { creatorEntryError.textContent = "请选择花型。"; creatorEntryError.hidden = false; creatorEntry.querySelector('input[name="flowerForm"]').focus(); return; }
  const name = creatorNameInput.value.trim().replace(/\s+/g, " ").slice(0, 40);
  if (!name) { creatorEntryError.textContent = "请留下你的名字。"; creatorEntryError.hidden = false; creatorNameInput.focus(); return; }
  captureCreatorName = name;
  captureFlowerForm = selectedForm.value;
  closeCreatorEntry();
  window.dispatchEvent(new Event("garden:arm-sound"));
  void startCapture();
});
creatorEntryCancel.addEventListener("click", closeCreatorEntry);
creatorEntry.addEventListener("keydown", event => {
  if (event.key === "Escape") { event.preventDefault(); closeCreatorEntry(); }
});

function closeAudioContext() {
  const context = audioContext;
  audioContext = null;
  if (context && context.state !== "closed") context.close().catch(() => {});
}

function resetButtons() {
  startButton.disabled = false;
  startButton.textContent = "录制 5 秒";
  stopButton.disabled = true;
}

function discardRecorder() {
  if (!mediaRecorder) return;
  mediaRecorder.onstop = null;
  mediaRecorder.ondataavailable = null;
  mediaRecorder.onerror = null;
  if (mediaRecorder.state !== "inactive") mediaRecorder.stop();
  mediaRecorder = null;
}

function failCapture(error) {
  console.error("声音花园：录音流程失败",error);
  requestId += 1;
  captureState = "idle";
  captureCreatorName = "";
  captureFlowerForm = "";
  discardRecorder();
  releaseLiveAudio();
  closeAudioContext();
  resetMeter();
  setCaptureProgress(0);
  resetButtons();
  setStatus("error", "录音未完成", showError(error), true);
  renderHistory();
}

async function startCapture() {
  if (captureState !== "idle") return;
  recordingPlayer.pause();
  window.soundGardenReplay?.clear();
  const thisRequest = ++requestId;
  captureState = "requesting";
  startButton.disabled = true;
  stopButton.disabled = false;
  setCaptureProgress(0);
  const heldMicrophone = microphoneStream && microphoneStream.getAudioTracks().some(track => track.readyState === "live");
  setStatus("waiting", heldMicrophone ? "准备录音" : "等待麦克风授权", heldMicrophone ? "即将录制五秒。" : "请允许麦克风。");

  try {
    if (window.isSecureContext === false) throw new Error("INSECURE_CONTEXT");
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
      throw new Error("MICROPHONE_UNAVAILABLE");
    }
    if (!window.MediaRecorder) throw new Error("NO_MEDIA_RECORDER");
    const stream = heldMicrophone ? microphoneStream : await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false
    });
    if (thisRequest !== requestId) {
      if (!heldMicrophone) for (const track of stream.getTracks()) track.stop();
      return;
    }
    microphoneStream = stream;

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error("NO_AUDIO_CONTEXT");
    audioContext = new AudioContextClass();
    if (audioContext.state === "suspended") await audioContext.resume();
    if (thisRequest !== requestId) return;

    analyser = audioContext.createAnalyser();
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = 0.8;
    if (typeof analyser.getFloatTimeDomainData !== "function") throw new Error("NO_FLOAT_AUDIO");
    audioContext.createMediaStreamSource(stream).connect(analyser);
    samples = new Float32Array(analyser.fftSize);
    spectrum = new Float32Array(analyser.frequencyBinCount);

    const options = window.MediaRecorder.isTypeSupported &&
      window.MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? { mimeType: "audio/webm;codecs=opus" } : undefined;
    const recorder = options ? new MediaRecorder(stream, options) : new MediaRecorder(stream);
    const chunks = [];
    const createdAt = new Date().toISOString();
    recorder.ondataavailable = event => {
      if (event.data && event.data.size > 0) chunks.push(event.data);
    };
    recorder.onerror = event => {
      if (thisRequest === requestId) failCapture(event.error || new Error("RECORDER_ERROR"));
    };
    recorder.onstop = () => {
      if (thisRequest !== requestId) return;
      if (captureState !== "processing") {
        failCapture(new Error("EMPTY_RECORDING"));
        return;
      }
      void completeCapture(thisRequest, chunks, recorder.mimeType, createdAt);
    };
    mediaRecorder = recorder;
    resetMeter();
    recorder.start();
    captureState = "recording";
    captureStartedAt = performance.now();
    nextLivePitchAt = captureStartedAt;
    startButton.textContent = "正在录制";
    setStatus("listening", "正在录制 · 5 秒", "说一句话，或哼一小段。");
    captureTimeout = setTimeout(() => finishRecording(thisRequest), CAPTURE_MS);
    drawLevel(thisRequest);
    renderHistory();
  } catch (error) {
    if (thisRequest === requestId) failCapture(error);
  }
}

function finishRecording(thisRequest) {
  if (thisRequest !== requestId || captureState !== "recording") return;
  captureState = "processing";
  setCaptureProgress(100);
  stopButton.disabled = true;
  if (mediaRecorder && mediaRecorder.state !== "inactive") mediaRecorder.stop();
  releaseLiveAudio(true);
  resetMeter();
  setStatus("waiting", "正在分析录音", "");
  renderHistory();
}

function cancelCapture() {
  if (captureState !== "recording" && captureState !== "requesting") return;
  requestId += 1;
  captureState = "idle";
  captureCreatorName = "";
  captureFlowerForm = "";
  discardRecorder();
  releaseLiveAudio(true);
  closeAudioContext();
  resetMeter();
  setCaptureProgress(0);
  resetButtons();
  setStatus("idle", "录音已取消", "");
  renderHistory();
}

function estimateFundamentalFrequency(waveform, sampleRate) {
  // 先降采样，再用 YIN 差分与累积均值归一化；保留抛物线亚采样精度。
  const stride = Math.max(1, Math.floor(sampleRate / 12000));
  const reduced = new Float32Array(Math.floor(waveform.length / stride));
  for (let index = 0; index < reduced.length; index += 1) {
    let sum = 0;
    for (let offset = 0; offset < stride; offset += 1) sum += waveform[index * stride + offset];
    reduced[index] = sum / stride;
  }
  const reducedRate = sampleRate / stride;
  const minLag = Math.max(2, Math.floor(reducedRate / 1200));
  const maxLag = Math.min(Math.floor(reducedRate / 70), reduced.length - 768);
  if (maxLag <= minLag) return null;
  const windowLength = Math.min(768, reduced.length - maxLag);
  const start = Math.floor((reduced.length - windowLength - maxLag) / 2);
  const normalizedDifference = new Float32Array(maxLag + 1);
  let cumulativeDifference = 0;
  for (let lag = 1; lag <= maxLag; lag += 1) {
    let difference = 0;
    for (let index = 0; index < windowLength; index += 1) {
      const delta = reduced[start + index] - reduced[start + index + lag];
      difference += delta * delta;
    }
    cumulativeDifference += difference;
    normalizedDifference[lag] = cumulativeDifference > 0
      ? difference * lag / cumulativeDifference : 1;
  }
  let chosenLag = -1;
  let lowestLag = -1;
  let lowestValue = Infinity;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    const value = normalizedDifference[lag];
    if (value < lowestValue) {
      lowestValue = value;
      lowestLag = lag;
    }
    if (value < 0.12) {
      while (lag < maxLag && normalizedDifference[lag + 1] < normalizedDifference[lag]) lag += 1;
      chosenLag = lag;
      break;
    }
  }
  if (chosenLag < 0 && lowestValue < 0.16) chosenLag = lowestLag;
  if (chosenLag < 0) return null;
  const before = normalizedDifference[chosenLag - 1];
  const center = normalizedDifference[chosenLag];
  const after = normalizedDifference[chosenLag + 1];
  const denominator = 2 * (before - 2 * center + after);
  const correction = Number.isFinite(denominator) && Math.abs(denominator) > 1e-10
    ? Math.max(-1, Math.min(1, (before - after) / denominator)) : 0;
  const hertz = reducedRate / (chosenLag + correction);
  return hertz >= 69.5 && hertz <= 1210 ? Math.max(70, Math.min(1200, hertz)) : null;
}

function stabilizeLivePitch(hertz) {
  if (hertz === null) {
    pitchHistory.length = 0;
    return null;
  }
  pitchHistory.push(hertz);
  if (pitchHistory.length > 3) pitchHistory.shift();
  const ordered = pitchHistory.slice().sort((left, right) => left - right);
  return Math.round(ordered[Math.floor(ordered.length / 2)]);
}

function updateLiveFrequency(rms) {
  if (rms < 0.006 || !spectrum || !audioContext) {
    resetFrequency();
    return;
  }
  const hertz = stabilizeLivePitch(estimateFundamentalFrequency(samples, audioContext.sampleRate));
  frequencyValue.textContent = hertz === null ? "—" : hertz.toLocaleString("zh-CN");
  analyser.getFloatFrequencyData(spectrum);
  const hertzPerBin = audioContext.sampleRate / analyser.fftSize;
  const bandPower = [0, 0, 0];
  const bandCounts = [0, 0, 0];
  for (let bin = Math.ceil(80 / hertzPerBin); bin <= Math.min(spectrum.length - 1, Math.floor(4000 / hertzPerBin)); bin += 1) {
    const decibels = spectrum[bin];
    if (!Number.isFinite(decibels)) continue;
    const frequency = bin * hertzPerBin;
    const band = frequency < 300 ? 0 : frequency < 1200 ? 1 : 2;
    bandPower[band] += Math.pow(10, decibels / 10);
    bandCounts[band] += 1;
  }
  const averagePower = bandPower.map((power, index) => bandCounts[index] ? power / bandCounts[index] : 0);
  const maximumPower = Math.max(...averagePower);
  setBands(averagePower.map(power => maximumPower > 0 ? Math.round(100 * Math.sqrt(power / maximumPower)) : 0));
}

function drawLevel(thisRequest) {
  if (thisRequest !== requestId || captureState !== "recording" || !analyser || !samples) return;
  analyser.getFloatTimeDomainData(samples);
  let sumSquares = 0;
  for (let index = 0; index < samples.length; index += 1) sumSquares += samples[index] * samples[index];
  const rms = Math.sqrt(sumSquares / samples.length);
  const targetLevel = Math.min(100, Math.round(rms * 720));
  displayedLevel += (targetLevel - displayedLevel) * 0.28;
  const level = Math.round(displayedLevel);
  levelFill.style.width = `${level}%`;
  levelMeter.setAttribute("aria-valuenow", String(level));
  levelValue.textContent = `${level}%`;
  window.dispatchEvent(new CustomEvent("garden:level", { detail: level }));
  soundOrb.style.setProperty("--orb-scale", String(1 + level / 380));
  soundOrb.dataset.active = "true";
  orbLabel.textContent = level < 8 ? "等待声音" : level < 48 ? "听见声音" : "声音更强";
  const now = performance.now();
  setCaptureProgress((now - captureStartedAt) * 100 / CAPTURE_MS);
  if (now >= nextLivePitchAt) {
    updateLiveFrequency(rms);
    nextLivePitchAt = now + LIVE_PITCH_INTERVAL_MS;
  }
  animationId = requestAnimationFrame(() => drawLevel(thisRequest));
}

function makeMonoSamples(buffer) {
  const length = Math.min(buffer.length, Math.floor(buffer.sampleRate * CAPTURE_MS / 1000));
  const mono = new Float32Array(length);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index));
  for (let index = 0; index < length; index += 1) {
    let value = 0;
    for (const channel of channels) value += channel[index];
    mono[index] = value / channels.length;
  }
  return mono;
}

function createWavBlob(mono, sampleRate) {
  const view = new DataView(new ArrayBuffer(44 + mono.length * 2));
  const writeText = (offset, value) => {
    for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index));
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + mono.length * 2, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, mono.length * 2, true);
  for (let index = 0; index < mono.length; index += 1) {
    const value = Math.max(-1, Math.min(1, mono[index]));
    view.setInt16(44 + index * 2, value < 0 ? Math.round(value * 32768) : Math.round(value * 32767), true);
  }
  return new Blob([view.buffer], { type: "audio/wav" });
}

async function analyzeRecordedAudio(mono, sampleRate) {
  const windowSize = 4096;
  if (mono.length < windowSize) throw new Error("EMPTY_RECORDING");
  const durationSec = mono.length / sampleRate;
  const count = Math.floor(durationSec / ANALYSIS_STEP_SECONDS) + 1;
  const points = [];
  for (let index = 0; index < count; index += 1) {
    const seconds = Math.min(index * ANALYSIS_STEP_SECONDS, durationSec);
    const center = Math.round(seconds * sampleRate);
    const start = Math.max(0, Math.min(mono.length - windowSize, center - windowSize / 2));
    const waveform = mono.subarray(start, start + windowSize);
    let sumSquares = 0;
    for (let sample = 0; sample < waveform.length; sample += 1) sumSquares += waveform[sample] * waveform[sample];
    const rms = Math.sqrt(sumSquares / waveform.length);
    const level = Math.min(100, Math.round(rms * 720));
    const pitch = rms >= 0.006 ? estimateFundamentalFrequency(waveform, sampleRate) : null;
    points.push({
      seconds: Number(seconds.toFixed(3)),
      level,
      rms: Number(rms.toFixed(5)),
      frequencyHz: pitch === null ? null : Math.round(pitch * 10) / 10
    });
    if (index % 12 === 11) await new Promise(resolve => setTimeout(resolve, 0));
  }
  // 相邻两点一致时修正单点倍频跳动；仅跨越至多 40 毫秒的有效发声漏检。
  const rawPitch = points.map(point => point.frequencyHz);
  for (let index = 1; index < points.length - 1; index += 1) {
    const before = rawPitch[index - 1], current = rawPitch[index], after = rawPitch[index + 1];
    if (before === null || current === null || after === null) continue;
    const neighborsAgree = Math.abs(before - after) / Math.max(before, after) < 0.12;
    if (neighborsAgree && (current < before * 0.72 || current > before * 1.38)) {
      points[index].frequencyHz = Math.round((before + after) * 5) / 10;
    }
  }
  for (let index = 1; index < points.length - 1;) {
    if (points[index].frequencyHz !== null) { index += 1; continue; }
    let end = index;
    while (end < points.length && points[end].frequencyHz === null) end += 1;
    const before = points[index - 1].frequencyHz;
    const after = end < points.length ? points[end].frequencyHz : null;
    if (end - index <= 2 && before !== null && after !== null &&
        Math.abs(before - after) / Math.max(before, after) < 0.12 &&
        points.slice(index, end).every(point => point.level >= 8)) {
      for (let gap = index; gap < end; gap += 1) {
        points[gap].frequencyHz = Math.round((before + (after - before) * (gap - index + 1) / (end - index + 1)) * 10) / 10;
      }
    }
    index = end;
  }
  return points;
}

function summarizePoints(points) {
  const audible = points.filter(point => point.level >= 8);
  const averageLevel = Math.round((audible.length ? audible : points).reduce((sum, point) => sum + point.level, 0) * 10 / (audible.length || points.length)) / 10;
  const peakLevel = Math.max(...points.map(point => point.level));
  const voiced = points.map(point => point.frequencyHz).filter(value => value !== null).sort((left, right) => left - right);
  const quantile = fraction => {
    if (!voiced.length) return null;
    const at = (voiced.length - 1) * fraction;
    const low = Math.floor(at);
    return Math.round(voiced[low] + (voiced[Math.ceil(at)] - voiced[low]) * (at - low));
  };
  const pitchP25 = quantile(0.25);
  const pitchP75 = quantile(0.75);
  const medianPitch = voiced.length ? voiced[Math.floor(voiced.length / 2)] : null;
  const pitchHue = pitch => pitch === null ? null : Math.round((190 + 240 * Math.log2(pitch / 70) / Math.log2(1200 / 70)) % 360);
  const hue = pitchHue(pitchP25);
  const flowHue = pitchHue(pitchP75);
  const medianHue = pitchHue(medianPitch);
  const flowerSize = Math.round(Math.min(159, 54 + averageLevel * 1.05) * 10) / 10;
  const rgb = hue === null ? [18, 228, 201] : hueToRgb(hue, 0.96, 0.55);
  const flowRgb = flowHue === null ? [174, 82, 255] : hueToRgb(flowHue, 0.95, 0.59);
  const accentRgb = medianHue === null ? [255, 137, 73] : hueToRgb((medianHue + 180) % 360, 0.98, 0.62);
  const adaptedColors = window.soundGardenScene.colorsFor(pitchP25, pitchP75, medianPitch);
  return { averageLevel, peakLevel, pitchP25, pitchP75, medianPitch, voicedPercent: Math.round(voiced.length * 100 / points.length), hue, flowHue, medianHue, rgb, flowRgb, accentRgb, flowerSize, ...adaptedColors };
}

function hueToRgb(hue, saturation, lightness) {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const sector = ((hue % 360) + 360) % 360 / 60;
  const next = chroma * (1 - Math.abs(sector % 2 - 1));
  const offset = lightness - chroma / 2;
  const channels = sector < 1 ? [chroma, next, 0] :
    sector < 2 ? [next, chroma, 0] :
    sector < 3 ? [0, chroma, next] :
    sector < 4 ? [0, next, chroma] :
    sector < 5 ? [next, 0, chroma] : [chroma, 0, next];
  return channels.map(value => Math.round((value + offset) * 255));
}

async function completeCapture(thisRequest, chunks, mimeType, createdAt) {
  try {
    const encoded = new Blob(chunks, { type: mimeType || "audio/webm" });
    if (!encoded.size || !audioContext) throw new Error("EMPTY_RECORDING");
    const decoded = await audioContext.decodeAudioData(await encoded.arrayBuffer());
    if (thisRequest !== requestId) return;
    const mono = makeMonoSamples(decoded);
    const points = await analyzeRecordedAudio(mono, decoded.sampleRate);
    if (thisRequest !== requestId) return;
    const session = {
      sceneId: window.soundGardenScene.active?.id || "legacy",
      createdAt,
      name: captureCreatorName,
      flowerForm: captureFlowerForm || "rosette",
      durationSec: Number((mono.length / decoded.sampleRate).toFixed(2)),
      sampleRate: decoded.sampleRate,
      audioBlob: createWavBlob(mono, decoded.sampleRate),
      points,
      summary: summarizePoints(points),
      persisted: false
    };
    await archiveReady;
    if (thisRequest !== requestId) return;
    await addSessionToArchive(session);
    captureState = "idle";
    captureCreatorName = "";
    captureFlowerForm = "";
    mediaRecorder = null;
    closeAudioContext();
    resetButtons();
    renderHistory();
    if (session.persisted) {
      setStatus("idle", "录音已存档", "");
    } else {
      setStatus("error", "录音未保存", "请在离开前下载完整存档。", true);
    }
  } catch (error) {
    if (thisRequest === requestId) failCapture(error);
  }
}

function openArchive() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error("NO_INDEXED_DB"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(DB_STORE)) request.result.createObjectStore(DB_STORE, { keyPath: "id", autoIncrement: true });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("STORAGE_OPEN_FAILED"));
  });
}

function getStoredSessions() {
  return new Promise((resolve, reject) => {
    const request = archiveDb.transaction(DB_STORE, "readonly").objectStore(DB_STORE).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("STORAGE_READ_FAILED"));
  });
}

function addStoredSession(session) {
  return new Promise((resolve, reject) => {
    const transaction = archiveDb.transaction(DB_STORE, "readwrite");
    const request = transaction.objectStore(DB_STORE).add(session);
    let id = null;
    request.onsuccess = () => { id = request.result; };
    transaction.oncomplete = () => resolve(id);
    transaction.onerror = () => reject(transaction.error || new Error("STORAGE_WRITE_FAILED"));
    transaction.onabort = () => reject(transaction.error || new Error("STORAGE_WRITE_ABORTED"));
  });
}

function deleteStoredSession(id) {
  return new Promise((resolve, reject) => {
    const transaction = archiveDb.transaction(DB_STORE, "readwrite");
    transaction.objectStore(DB_STORE).delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("STORAGE_DELETE_FAILED"));
    transaction.onabort = () => reject(transaction.error || new Error("STORAGE_DELETE_ABORTED"));
  });
}

function clearStoredSessions() {
  return new Promise((resolve, reject) => {
    const transaction = archiveDb.transaction(DB_STORE, "readwrite");
    transaction.objectStore(DB_STORE).clear();
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("STORAGE_CLEAR_FAILED"));
    transaction.onabort = () => reject(transaction.error || new Error("STORAGE_CLEAR_ABORTED"));
  });
}

async function addSessionToArchive(session) {
  try {
    if (!archiveDb) throw new Error("NO_LOCAL_STORAGE");
    session.persisted = true;
    session.id = await addStoredSession(session);
  } catch (storageError) {
    session.persisted = false;
    session.id = `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    console.warn("声音花园：本机存档失败", storageError);
  }
  sessions.unshift(session);
  selectedSessionId = session.id;
  renderHistory();
  window.dispatchEvent(new CustomEvent("garden:added", { detail: session }));
  return session.persisted;
}

async function initializeArchive() {
  try {
    archiveDb = await openArchive();
    archiveDb.onversionchange = () => {
      archiveDb.close();
      archiveDb = null;
      renderHistory();
    };
    sessions = (await getStoredSessions())
      .map(session => ({ ...session, name: session.name || "", flowerForm: window.soundGardenForm(session.flowerForm).id, summary: summarizePoints(session.points) }))
      .sort((left, right) => right.id - left.id);
    selectedSessionId = sessions.length ? sessions[0].id : null;
  } catch (error) {
    archiveDb = null;
    console.warn("声音花园：无法读取本机存档", error);
  }
  renderHistory();
  window.dispatchEvent(new CustomEvent("garden:archive", { detail: sessions }));
}

function selectedSession() {
  return sessions.find(session => session.id === selectedSessionId) || null;
}

function drawSmoothSegment(context, points) {
  if (!points.length) return;
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);
  if (points.length === 1) {
    context.stroke();
    return;
  }
  if (points.length === 2) {
    context.lineTo(points[1].x, points[1].y);
    context.stroke();
    return;
  }
  const differences = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    differences.push((points[index + 1].y - points[index].y) / (points[index + 1].x - points[index].x));
  }
  const slopes = [differences[0]];
  for (let index = 1; index < points.length - 1; index += 1) {
    const before = differences[index - 1];
    const after = differences[index];
    slopes.push(before * after > 0 ? 2 * before * after / (before + after) : 0);
  }
  slopes.push(differences[differences.length - 1]);
  for (let index = 0; index < differences.length; index += 1) {
    const difference = differences[index];
    if (difference === 0) {
      slopes[index] = 0;
      slopes[index + 1] = 0;
      continue;
    }
    const first = slopes[index] / difference;
    const second = slopes[index + 1] / difference;
    const size = Math.hypot(first, second);
    if (size > 3) {
      slopes[index] = 3 * first * difference / size;
      slopes[index + 1] = 3 * second * difference / size;
    }
  }
  for (let index = 0; index < differences.length; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    const distance = end.x - start.x;
    context.bezierCurveTo(
      start.x + distance / 3, start.y + slopes[index] * distance / 3,
      end.x - distance / 3, end.y - slopes[index + 1] * distance / 3,
      end.x, end.y
    );
  }
  context.stroke();
}

function chartRange(points, field) {
  const values = points.map(point => point[field]).filter(value => Number.isFinite(value));
  if (!values.length) return field === "level" ? { min: 0, max: 100 } : { min: 70, max: 500 };
  const lowest = Math.min(...values);
  const highest = Math.max(...values);
  const span = Math.max(highest - lowest, field === "level" ? 16 : 24);
  const step = field === "level" ? 5 : 10;
  const middle = (lowest + highest) / 2;
  const minimum = field === "level" ? 0 : 70;
  const maximum = field === "level" ? 100 : 1200;
  const min = Math.max(minimum, Math.floor((middle - span * .6) / step) * step);
  const max = Math.min(maximum, Math.ceil((middle + span * .6) / step) * step);
  return { min, max: Math.max(min + step, max) };
}

function drawHistoryChart(canvas, field, color) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const bounds = canvas.getBoundingClientRect();
  if (!bounds.width) return;
  const width = bounds.width;
  const height = bounds.height;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  const session = selectedSession();
  const visible = session ? session.points : [];
  const range = chartRange(visible, field);
  const left = 38;
  const right = width - 8;
  const top = 12;
  const bottom = height - 22;
  const chartHeight = bottom - top;
  const chartWidth = right - left;
  context.font = `10px ${GARDEN_FONT}`;
  context.textAlign = "right";
  context.fillStyle = "#617c84";
  context.strokeStyle = "#e0edec";
  context.lineWidth = 1;
  for (let fraction = 0; fraction <= 1; fraction += 0.5) {
    const y = bottom - fraction * chartHeight;
    context.beginPath();
    context.moveTo(left, y);
    context.lineTo(right, y);
    context.stroke();
    context.fillText(String(Math.round(range.min + (range.max - range.min) * fraction)), left - 6, y + 3);
  }
  if (!visible.length) {
    context.textAlign = "center";
    context.fillStyle = "#8aa6aa";
    context.fillText("录制完成后会显示整段曲线", width / 2, height / 2);
    return;
  }
  context.textAlign = "left";
  context.fillStyle = "#6b858b";
  context.fillText("0 秒", left, height - 5);
  context.textAlign = "right";
  context.fillText(`${session.durationSec.toFixed(1)} 秒`, right, height - 5);
  context.strokeStyle = color;
  context.lineWidth = 2.5;
  context.lineJoin = "round";
  context.lineCap = "round";
  const segments = [];
  let segment = [];
  let lastPoint = null;
  for (const item of visible) {
    if (item[field] === null) {
      if (segment.length) segments.push(segment);
      segment = [];
      continue;
    }
    const x = left + item.seconds * chartWidth / Math.max(session.durationSec, ANALYSIS_STEP_SECONDS);
    const normalized = (item[field] - range.min) / (range.max - range.min);
    const y = bottom - Math.max(0, Math.min(normalized, 1)) * chartHeight;
    const point = { x, y };
    segment.push(point);
    lastPoint = point;
  }
  if (segment.length) segments.push(segment);
  for (const points of segments) drawSmoothSegment(context, points);
  if (lastPoint) {
    context.beginPath();
    context.fillStyle = color;
    context.arc(lastPoint.x, lastPoint.y, 3, 0, Math.PI * 2);
    context.fill();
  }
}

function renderArchiveList() {
  if (!sessions.length) {
    const empty = document.createElement("p");
    empty.className = "archive-empty";
    empty.textContent = "暂无录音";
    archiveList.replaceChildren(empty);
    return;
  }
  const items = sessions.map((session, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "archive-item";
    button.setAttribute("aria-pressed", String(session.id === selectedSessionId));
    const title = document.createElement("strong");
    const recordedAt = new Date(session.createdAt).toLocaleString("zh-CN", { hour12: false });
    title.textContent = session.name ? `${session.name} · ${recordedAt}` : `${recordedAt} · 第 ${sessions.length - index} 段`;
    const detail = document.createElement("span");
    detail.textContent = `${window.soundGardenForm(session.flowerForm).name} · ${session.durationSec.toFixed(2)} 秒 · 响度 ${session.summary.averageLevel}% · 基频 ${session.summary.medianPitch === null ? "—" : `${session.summary.medianPitch} Hz`}${session.persisted ? "" : " · 未保存"}`;
    button.append(title, detail);
    button.addEventListener("click", () => {
      selectedSessionId = session.id;
      renderHistory();
    });
    return button;
  });
  archiveList.replaceChildren(...items);
}

function renderRecordTable() {
  const session = selectedSession();
  const recent = session ? session.points.slice(-15).reverse() : [];
  const rows = recent.map((item, index) => {
    const row = document.createElement("tr");
    const values = [
      `#${session.points.length - index}`,
      `${item.seconds.toFixed(2)} s`,
      `${item.level}%`,
      item.frequencyHz === null ? "—" : `${item.frequencyHz} Hz`
    ];
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }
    return row;
  });
  if (!rows.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.className = "records-empty";
    cell.colSpan = 4;
    cell.textContent = "暂无采样数据";
    row.appendChild(cell);
    rows.push(row);
  }
  recordsBody.replaceChildren(...rows);
}

function renderHistory() {
  try { renderHistoryView(); return true; }
  catch(error) {
    // 已保存的声音不能因可视化刷新失败而被误报为麦克风故障。
    console.error("声音花园：声音解析画面刷新失败；录音档案保留",error);
    flowerMapping.textContent="解析画面暂不可用。请从「启动声音花园.bat」进入。";
    return false;
  }
}

function renderHistoryView() {
  const session = selectedSession();
  recordCount.textContent = String(sessions.length);
  recordStatus.textContent = captureState === "recording" ? "录音中" :
    captureState === "processing" ? "分析中" :
    session ? `${session.points.length} 个采样点` : "等待录制";
  renderArchiveList();
  drawHistoryChart(loudnessChart, "level", "#168e95");
  drawHistoryChart(frequencyChart, "frequencyHz", "#9476be");
  renderRecordTable();

  const hasSelection = !!session;
  downloadArchiveButton.disabled = !hasSelection;
  importArchiveButton.disabled = captureState !== "idle";
  downloadAudioButton.disabled = !hasSelection;
  downloadButton.disabled = !hasSelection;
  downloadChartButton.disabled = !hasSelection;
  clearButton.disabled = !hasSelection || captureState !== "idle";
  clearAllButton.disabled = !sessions.length || captureState !== "idle";
  if (playerSessionId !== (session ? session.id : null)) {
    recordingPlayer.pause();
    if (playbackUrl) URL.revokeObjectURL(playbackUrl);
    playbackUrl = session ? URL.createObjectURL(session.audioBlob) : null;
    if (playbackUrl) recordingPlayer.src = playbackUrl;
    else recordingPlayer.removeAttribute("src");
    recordingPlayer.load();
    playerSessionId = session ? session.id : null;
  }
  if (session) {
    const form = window.soundGardenForm(session.flowerForm);
    const texture = window.soundGardenScene.active && window.soundGardenVisuals.texture(form.id, session.summary.rgb, session.summary.flowRgb,window.soundGardenVeins?.profile(session.points));
    flowerSwatch.classList.toggle("is-texture-fallback",!texture);
    flowerSwatch.querySelector("img").src = texture ? texture.url : form.asset;
    flowerSwatch.style.setProperty("--flower-mask", `url("${form.asset}")`);
    flowerSwatch.style.setProperty("--flower-size", `${session.summary.flowerSize}px`);
    flowerSwatch.style.setProperty("--flower-color", `rgb(${session.summary.rgb.join(" ")})`);
    flowerSwatch.style.setProperty("--flower-flow", `rgb(${session.summary.flowRgb.join(" ")})`);
    mainColorChip.style.background = `rgb(${session.summary.rgb.join(" ")})`;
    flowColorChip.style.background = `rgb(${session.summary.flowRgb.join(" ")})`;
    accentColorChip.style.background = `rgb(${session.summary.accentRgb.join(" ")})`;
    const { averageLevel, medianPitch, rgb, flowRgb, accentRgb, paletteName } = session.summary;
    flowerMapping.textContent = `${form.name} · 响度 ${averageLevel}% · 基频 ${medianPitch == null ? "—" : `${medianPitch} Hz`}${paletteName ? ` · ${paletteName}` : ""}`;
    mainColorChip.parentElement.title = `主色 RGB(${rgb.join(", ")})`;
    flowColorChip.parentElement.title = `流光 RGB(${flowRgb.join(", ")})`;
    accentColorChip.parentElement.title = `强调 RGB(${accentRgb.join(", ")})`;
  } else {
    flowerSwatch.querySelector("img").src = window.soundGardenForms.rosette.asset;
    flowerSwatch.style.removeProperty("--flower-mask");
    flowerSwatch.style.setProperty("--flower-size", "62px");
    flowerSwatch.style.setProperty("--flower-color", "#5adccc");
    flowerSwatch.style.setProperty("--flower-flow", "#ae52ff");
    mainColorChip.style.background = "#5adccc";
    flowColorChip.style.background = "#c491f7";
    accentColorChip.style.background = "#ffb37b";
    flowerMapping.textContent = "响度 → 大小 · 音高 → 花色";
    for (const chip of [mainColorChip, flowColorChip, accentColorChip]) chip.parentElement.removeAttribute("title");
  }
  storageNote.textContent = !archiveDb || (session && !session.persisted)
    ? "存档不可用。请在离开前下载完整存档。"
    : "下载完整存档，备份录音和数据。";
}

function formatTimestamp(date) {
  const two = value => String(value).padStart(2, "0");
  return `${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}_${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}`;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function fileStem(session) {
  const safeName = (session.name || "").replace(/[<>:"/\\|?*\x00-\x1F]/g, "_").trim().slice(0, 30);
  return `声音花园_${formatTimestamp(new Date(session.createdAt))}${safeName ? `_${safeName}` : ""}`;
}

function bytesToBase64(bytes) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 32768) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
  }
  return btoa(binary);
}

function base64ToBytes(encoded) {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function downloadArchive() {
  const session = selectedSession();
  if (!session) return;
  try {
    const audioWavBase64 = bytesToBase64(new Uint8Array(await session.audioBlob.arrayBuffer()));
    const packageData = {
      format: "sound-garden-session",
      version: 1,
      createdAt: session.createdAt,
      name: session.name || "",
      flowerForm: window.soundGardenForm(session.flowerForm).id,
      sceneId: session.sceneId || "legacy",
      mappingVersion: session.summary.mappingVersion || "legacy",
      durationSec: session.durationSec,
      sampleRate: session.sampleRate,
      audioWavBase64,
      points: session.points
    };
    downloadBlob(new Blob([JSON.stringify(packageData)], { type: "application/json" }), `${fileStem(session)}_完整存档.json`);
  } catch (error) {
    console.warn("声音花园：导出完整存档失败", error);
    setStatus("error", "导出失败", "请重试，或分别导出录音和数据。", true);
  }
}

function parseArchivePackage(data) {
  if (!data || data.format !== "sound-garden-session" || data.version !== 1) throw new Error("BAD_ARCHIVE");
  if (data.name !== undefined && (typeof data.name !== "string" || data.name.length > 40)) throw new Error("BAD_ARCHIVE");
  if (data.flowerForm !== undefined && !Object.hasOwn(window.soundGardenForms, data.flowerForm)) throw new Error("BAD_ARCHIVE");
  if (!Number.isFinite(Date.parse(data.createdAt))) throw new Error("BAD_ARCHIVE");
  if (!Number.isInteger(data.sampleRate) || data.sampleRate < 8000 || data.sampleRate > 192000) throw new Error("BAD_ARCHIVE");
  if (!Number.isFinite(data.durationSec) || data.durationSec < 0.1 || data.durationSec > 5.1) throw new Error("BAD_ARCHIVE");
  if (typeof data.audioWavBase64 !== "string" || data.audioWavBase64.length > 6000000) throw new Error("BAD_ARCHIVE");
  const bytes = base64ToBytes(data.audioWavBase64);
  if (bytes.length < 44 || bytes.length > 4000000) throw new Error("BAD_ARCHIVE");
  const fourChars = offset => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (fourChars(0) !== "RIFF" || fourChars(8) !== "WAVE" || fourChars(12) !== "fmt " || fourChars(36) !== "data" ||
      header.getUint16(20, true) !== 1 || header.getUint16(22, true) !== 1 || header.getUint16(34, true) !== 16 ||
      header.getUint32(24, true) !== data.sampleRate || header.getUint32(40, true) !== bytes.length - 44) {
    throw new Error("BAD_ARCHIVE");
  }
  const wavDuration = (bytes.length - 44) / 2 / data.sampleRate;
  if (Math.abs(wavDuration - data.durationSec) > 0.05) throw new Error("BAD_ARCHIVE");
  if (!Array.isArray(data.points) || data.points.length < 2 || data.points.length > 300) throw new Error("BAD_ARCHIVE");
  let previousSeconds = -1;
  const points = data.points.map(point => {
    if (!point || !Number.isFinite(point.seconds) || point.seconds <= previousSeconds || point.seconds < 0 || point.seconds > data.durationSec + 0.05 ||
        !Number.isFinite(point.level) || point.level < 0 || point.level > 100 ||
        !Number.isFinite(point.rms) || point.rms < 0 || point.rms > 2 ||
        (point.frequencyHz !== null && (!Number.isFinite(point.frequencyHz) || point.frequencyHz < 70 || point.frequencyHz > 1200))) {
      throw new Error("BAD_ARCHIVE");
    }
    previousSeconds = point.seconds;
    return { seconds: point.seconds, level: Math.round(point.level), rms: point.rms, frequencyHz: point.frequencyHz === null ? null : Math.round(point.frequencyHz * 10) / 10 };
  });
  return {
    createdAt: data.createdAt,
    sceneId: window.soundGardenScene.active?.id || "legacy",
    name: (data.name || "").trim(),
    flowerForm: data.flowerForm || "rosette",
    durationSec: Number(wavDuration.toFixed(2)),
    sampleRate: data.sampleRate,
    audioBlob: new Blob([bytes], { type: "audio/wav" }),
    points,
    summary: summarizePoints(points),
    persisted: false
  };
}

async function importArchive(file) {
  if (captureState !== "idle") return;
  try {
    if (file.size > 8000000) throw new Error("BAD_ARCHIVE");
    const data = JSON.parse(await file.text());
    const session = parseArchivePackage(data);
    await archiveReady;
    const persisted = await addSessionToArchive(session);
    if (persisted) setStatus("idle", "存档已导入", "");
    else setStatus("error", "已导入，未保存", "请保留原始存档。", true);
  } catch (error) {
    console.warn("声音花园：导入完整存档失败", error);
    setStatus("error", "导入失败", "请选择完整存档 JSON 文件。", true);
  }
}

function downloadAudio() {
  const session = selectedSession();
  if (session) downloadBlob(session.audioBlob, `${fileStem(session)}.wav`);
}

function downloadRecords() {
  const session = selectedSession();
  if (!session) return;
  const rows = [
    "名称,录制时间,本段秒数,相对响度百分比,基频估计Hz,RMS,有效段平均响度百分比,响度峰值百分比,基频P25Hz,基频中位数Hz,基频P75Hz,主色R,主色G,主色B,流光R,流光G,流光B,强调R,强调G,强调B,花朵尺寸",
    ...session.points.map(point => [
      `"${(session.name || "").replace(/"/g, '""')}"`,
      new Date(session.createdAt).toLocaleString("zh-CN", { hour12: false }),
      point.seconds.toFixed(3),
      point.level,
      point.frequencyHz === null ? "" : point.frequencyHz,
      point.rms,
      session.summary.averageLevel,
      session.summary.peakLevel,
      session.summary.pitchP25 === null ? "" : session.summary.pitchP25,
      session.summary.medianPitch === null ? "" : session.summary.medianPitch,
      session.summary.pitchP75 === null ? "" : session.summary.pitchP75,
      ...session.summary.rgb,
      ...session.summary.flowRgb,
      ...session.summary.accentRgb,
      session.summary.flowerSize
    ].join(","))
  ];
  downloadBlob(new Blob(["\uFEFF", rows.join("\r\n")], { type: "text/csv;charset=utf-8" }), `${fileStem(session)}_数据.csv`);
}

function downloadChart() {
  const session = selectedSession();
  if (!session) return;
  const canvas = document.createElement("canvas");
  canvas.width = 1100;
  canvas.height = 690;
  const context = canvas.getContext("2d");
  context.fillStyle = "#eaf3f2";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#123c49";
  context.font = `600 30px ${GARDEN_FONT}`;
  context.fillText("声音花园 · 五秒声音曲线", 50, 65);
  context.font = `18px ${GARDEN_FONT}`;
  context.fillText(`${session.name ? `${session.name} · ` : ""}${new Date(session.createdAt).toLocaleString("zh-CN", { hour12: false })} · ${session.durationSec.toFixed(2)} 秒`, 50, 100);
  context.fillText(`响度 ${session.summary.averageLevel}% → 花径 ${session.summary.flowerSize}`, 50, 140);
  context.fillText(`P25 ${session.summary.pitchP25 ?? "—"}Hz / 中位 ${session.summary.medianPitch ?? "—"}Hz / P75 ${session.summary.pitchP75 ?? "—"}Hz`, 50, 170);
  context.fillText(`主色 RGB(${session.summary.rgb.join(", ")})`, 690, 170);
  context.fillStyle = "#fff";
  context.fillRect(40, 205, 1020, 210);
  context.fillRect(40, 440, 1020, 210);
  context.fillStyle = "#155b65";
  context.font = `600 18px ${GARDEN_FONT}`;
  context.fillText("响度变化 · 相对值 0–100%", 55, 230);
  context.fillText("基频变化 · Hz", 55, 465);
  context.drawImage(loudnessChart, 55, 243, 990, 155);
  context.drawImage(frequencyChart, 55, 478, 990, 155);
  canvas.toBlob(blob => {
    if (blob) downloadBlob(blob, `${fileStem(session)}_曲线.png`);
  }, "image/png");
}

async function deleteSelectedSession() {
  const session = selectedSession();
  if (!session || !window.confirm("删除这段录音和对应的花朵？此操作无法撤销。")) return;
  try {
    if (session.persisted) {
      if (!archiveDb) throw new Error("STORAGE_UNAVAILABLE");
      await deleteStoredSession(session.id);
    }
    sessions = sessions.filter(item => item.id !== session.id);
    selectedSessionId = sessions.length ? sessions[0].id : null;
    renderHistory();
    window.dispatchEvent(new CustomEvent("garden:removed", { detail: session.id }));
    setStatus("idle", "录音已删除", "");
  } catch (error) {
    console.warn("声音花园：删除存档失败", error);
    setStatus("error", "删除失败", "请稍后重试。", true);
  }
}

async function deleteAllSessions() {
  if (!sessions.length || captureState !== "idle" ||
      !window.confirm(`删除全部 ${sessions.length} 段录音和对应的花朵？此操作无法撤销。`)) return;
  try {
    if (sessions.some(session => session.persisted)) {
      if (!archiveDb) throw new Error("STORAGE_UNAVAILABLE");
      await clearStoredSessions();
    }
    sessions = [];
    selectedSessionId = null;
    renderHistory();
    window.dispatchEvent(new CustomEvent("garden:archive", { detail: [] }));
    setStatus("idle", "录音已清空", "");
  } catch (error) {
    console.warn("声音花园：删除全部录音失败", error);
    setStatus("error", "删除失败", "请稍后重试。", true);
  }
}

startButton.addEventListener("click", requestNamedCapture);
stopButton.addEventListener("click", cancelCapture);
downloadArchiveButton.addEventListener("click", downloadArchive);
importArchiveButton.addEventListener("click", () => importArchiveInput.click());
importArchiveInput.addEventListener("change", event => {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (file) void importArchive(file);
});
downloadAudioButton.addEventListener("click", downloadAudio);
downloadButton.addEventListener("click", downloadRecords);
downloadChartButton.addEventListener("click", downloadChart);
clearButton.addEventListener("click", deleteSelectedSession);
clearAllButton.addEventListener("click", deleteAllSessions);
window.addEventListener("garden:reset", () => {
  requestId += 1;
  captureState = "idle";
  captureCreatorName = "";
  captureFlowerForm = "";
  discardRecorder();
  releaseLiveAudio();
  closeAudioContext();
  resetMeter();
  setCaptureProgress(0);
  resetButtons();
  renderHistory();
  setStatus("idle", "花园已清空", "录音与展馆作品已保留。");
});
window.addEventListener("resize", renderHistory);
window.addEventListener("pagehide", () => {
  requestId += 1;
  discardRecorder();
  releaseLiveAudio();
  closeAudioContext();
  if (playbackUrl) URL.revokeObjectURL(playbackUrl);
  if (archiveDb) archiveDb.close();
});
renderHistory();
const archiveReady = initializeArchive();
