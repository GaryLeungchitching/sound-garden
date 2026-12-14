/* 画布回听独立于录音分析；始终只播放一段，关闭卡片/录音/离页即释放。 */
(() => {
  const audio=document.getElementById("flowerAudio");
  const button=document.getElementById("flowerReplayButton");
  const note=document.getElementById("flowerReplayNote");
  let url=null, available=false, revision=0;
  const label=playing => {
    button.textContent=playing ? "Ⅱ 暂停" : "▶ 播放录音";
    button.setAttribute("aria-pressed",String(playing));
  };
  function clear() {
    revision++;
    audio.pause(); audio.removeAttribute("src"); audio.load();
    if(url) URL.revokeObjectURL(url);
    url=null; available=false; button.disabled=true; label(false);
    note.textContent="";
    window.dispatchEvent(new CustomEvent("garden:flower-playback",{detail:false}));
  }
  async function play() {
    if(!available) return;
    const token=revision;
    document.getElementById("recordingPlayer")?.pause();
    document.getElementById("gardenEntryAudio")?.pause();
    try {
      await audio.play();
      if(token!==revision || audio.paused) return;
      label(true); note.textContent="正在播放";
      window.dispatchEvent(new CustomEvent("garden:flower-playback",{detail:true}));
    } catch(error) {
      if(token!==revision) return;
      label(false); note.textContent="播放失败。请重试。";
    }
  }
  function open(session,autoplay=false) {
    clear();
    available=session?.audioBlob instanceof Blob && session.audioBlob.size>0;
    button.disabled=!available;
    if(!available) { note.textContent=String(session?.id).startsWith("preview-") ? "模拟花色，无录音。" : "录音暂不可用。"; return; }
    url=URL.createObjectURL(session.audioBlob); audio.src=url;
    note.textContent=`录音 · ${Number(session.durationSec || 5).toFixed(1)} 秒`;
    if(autoplay) void play();
  }
  button.addEventListener("click",()=>{
    if(!audio.paused) {audio.pause(); label(false); note.textContent="已暂停";}
    else void play();
  });
  const ended=()=>{label(false); window.dispatchEvent(new CustomEvent("garden:flower-playback",{detail:false}));};
  audio.addEventListener("ended",()=>{ended(); note.textContent="播放完毕";});
  audio.addEventListener("pause",ended);
  audio.addEventListener("error",()=>{ended(); note.textContent="录音无法播放。可在「声音解析」重试。";});
  document.getElementById("recordingPlayer")?.addEventListener("play",clear);
  document.addEventListener("visibilitychange",()=>{if(document.hidden) clear();});
  window.addEventListener("pagehide",clear);
  window.soundGardenReplay=Object.freeze({open,clear});
})();
