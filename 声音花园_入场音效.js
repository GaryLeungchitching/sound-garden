/* 仅由“进入花园”的用户点击触发；音效文件和控制均在本机。 */
(() => {
  const player=document.getElementById("gardenEntryAudio");
  const toggle=document.getElementById("entrySoundToggle");
  const key="sound-garden-entry-sound";
  let enabled=true;
  try { enabled=localStorage.getItem(key)!=="off"; } catch { /* 使用本次页面默认值。 */ }
  player.volume=.48;
  function update(){
    toggle.setAttribute("aria-pressed",String(enabled));
    toggle.querySelector("span").textContent=enabled ? "音效开启" : "音效关闭";
    toggle.title=enabled ? "关闭音效" : "开启音效";
  }
  toggle.addEventListener("click",()=>{
    enabled=!enabled;
    try { localStorage.setItem(key,enabled?"on":"off"); } catch { /* 页面内继续可用。 */ }
    if(!enabled)player.pause();
    update();
  });
  function play(){
    if(!enabled)return;
    player.currentTime=0;
    const playing=player.play();
    if(playing && typeof playing.catch==="function")playing.catch(error=>{
      toggle.dataset.playback="unavailable";
      console.warn("声音花园：入场音效未能播放",error);
    });
  }
  player.addEventListener("playing",()=>{toggle.dataset.playback="playing";});
  player.addEventListener("ended",()=>{toggle.dataset.playback="ready";});
  window.addEventListener("pagehide",()=>player.pause());
  window.soundGardenEntrySound=Object.freeze({play});
  update();
})();
