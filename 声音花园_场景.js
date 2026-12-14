/* 场景、花位和声学配色使用同一套配置；不改变基频估计本身。 */
(() => {
  const definitions = {
    "old-gate": {
      name: "二校门", background: "assets/campus/old-gate-digital.png",
      paletteName: "暖金 · 珊瑚 · 兰粉",
      colors: ["#ffdf49", "#ffac42", "#ff7156", "#ff539c", "#ff7ad7", "#ee91ff"],
      accent: ["#fff8d5", "#fff0ff"], minTop: 447, sizeRange: [36, 46],
      slots: [[135,650],[417,650],[700,650],[983,650],[1265,650],[276,788],[559,788],[841,788],[1124,788]]
    },
    "west-gate": {
      name: "西门", background: "assets/campus/west-gate-digital.png",
      paletteName: "柠金 · 橙红 · 玫粉",
      colors: ["#ffeb52", "#ffba42", "#ff873c", "#ff526a", "#ff60ac", "#ff8cdd"],
      accent: ["#fffbe1", "#ffedf7"], minTop: 447, sizeRange: [36, 46],
      slots: [[135,650],[417,650],[700,650],[983,650],[1265,650],[276,788],[559,788],[841,788],[1124,788]]
    },
    "new-civil": {
      name: "新土木馆", background: "assets/campus/new-civil-digital.png",
      paletteName: "琥珀 · 朱红 · 洋红",
      colors: ["#ffd537", "#ff9a35", "#ff594b", "#ff467e", "#f94dc2", "#df79ff"],
      accent: ["#fff5ce", "#fdebff"], minTop: 580, sizeRange: [34, 40],
      slots: [[145,788],[365,780],[585,790],[805,780],[1025,790],[1245,780]]
    }
  };
  const id = new URLSearchParams(location.search).get("location");
  const active = definitions[id] ? { id, ...definitions[id], bloomScale:2.35, stemRatio:1.18, layoutVersion:"voice-blooms-v4" } : null;
  const hexRgb = hex => [1,3,5].map(at => parseInt(hex.slice(at,at+2),16));
  const mix = (a,b,t) => a.map((v,i) => Math.round(v*(1-t)+b[i]*t));
  const clamp = (v,a=0,b=1) => Math.max(a,Math.min(b,v));
  function normalized(pitch) {
    return Number.isFinite(pitch) && pitch > 0 ? clamp(Math.log(pitch/70)/Math.log(1200/70)) : null;
  }
  function sample(palette,t) {
    const at=clamp(t)*(palette.length-1), lo=Math.floor(at), hi=Math.min(palette.length-1,lo+1);
    return mix(hexRgb(palette[lo]),hexRgb(palette[hi]),at-lo);
  }
  function colorsFor(p25,p75,median,scene=active) {
    if (!scene) return null;
    const low=normalized(p25) ?? .3, high=normalized(p75) ?? .6, mid=normalized(median) ?? .5;
    return {
      rgb: sample(scene.colors,low), flowRgb: sample(scene.colors,clamp(high+.12)),
      accentRgb: mix(hexRgb(scene.accent[0]),hexRgb(scene.accent[1]),mid),
      sceneId: scene.id, paletteName: scene.paletteName, mappingVersion: "campus-contrast-v2"
    };
  }
  function visualSize(item,scene=active) {
    const t=clamp((item.size-54)/105);
    const depth=.88+.12*clamp((item.y-660)/128);
    return (scene.sizeRange[0]+(scene.sizeRange[1]-scene.sizeRange[0])*t)*depth;
  }
  function scopedKey(key) { return active ? `${key}:campus:${active.id}` : key; }
  const api={ active, definitions, colorsFor, visualSize, scopedKey, normalized,
    maxPlants: active ? active.slots.length : 9 };
  window.soundGardenScene=Object.freeze(api);
})();
