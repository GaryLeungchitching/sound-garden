/* 画布、参数预览和展馆共用同一份纹理。旧花园继续使用原始染色方式。 */
(() => {
  const images=new Map(), textures=new Map(), unavailable=new Set();
  let textureError=null;
  let isReady=false;
  function load(source) {
    return new Promise((resolve,reject) => {
      const image=new Image();
      image.onload=()=>resolve(image);
      image.onerror=()=>reject(new Error(`花朵素材加载失败：${source}`));
      image.src=source;
    });
  }
  const ready=Promise.all(Object.values(window.soundGardenForms).map(async form => {
    images.set(form.id,await load(form.asset));
  })).then(()=>{isReady=true;}).catch(error=>{console.warn(error);});
  function texture(formId,main,flow,profile=null) {
    if(unavailable.has(formId)) return null;
    try { return buildTexture(formId,main,flow,profile); }
    catch(error) {
      // file:// 图片可能污染 canvas；花纹不可用不能中断录音、存档和开花。
      unavailable.add(formId);
      textureError=error;
      console.warn("声音花园：像素纹理不可用，改用兼容花色；录音仍可正常保存。",error);
      return null;
    }
  }
  function buildTexture(formId,main,flow,profile=null) {
    const photo=images.get(formId);
    if (!photo) return null;
    const key=`${formId}:${main.join(",")}:${flow.join(",")}:${JSON.stringify(profile)}`;
    if (textures.has(key)) return textures.get(key);
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=256;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    ctx.drawImage(photo,0,0,256,256);
    const frame=ctx.getImageData(0,0,256,256), pixels=frame.data;
    for(let y=0;y<256;y++) for(let x=0;x<256;x++) {
      const at=(y*256+x)*4;
      if (!pixels[at+3]) continue;
      const gray=(pixels[at]*.2126+pixels[at+1]*.7152+pixels[at+2]*.0722)/255;
      const diagonal=Math.max(0,Math.min(1,(x+(255-y))/510));
      const blend=Math.max(0,1-Math.abs(diagonal-.55)/.46);
      const detail=Math.max(0,Math.min(1,(gray-.35)/.60));
      const shade=.50+.50*detail;
      const highlight=Math.max(0,(gray-.70)/.30)*.74;
      for(let c=0;c<3;c++) {
        const target=main[c]*(1-blend*.7)+flow[c]*blend*.7;
        pixels[at+c]=Math.round(target*shade*(1-highlight)+255*highlight);
      }
      pixels[at+3]=Math.min(255,Math.round(pixels[at+3]*1.72));
    }
    ctx.putImageData(frame,0,0);
    if (profile?.version === 1 && profile.bins?.length === 32) {
      const veins=document.createElement("canvas");
      veins.width=veins.height=256;
      const pen=veins.getContext("2d");
      pen.lineCap="round";
      for(let spoke=0;spoke<9;spoke++) {
        const angle=spoke*Math.PI*2/9-Math.PI/2;
        for(let i=1;i<32;i++) {
          const [power,bend]=profile.bins[i], [previousPower,previousBend]=profile.bins[i-1];
          if(power<.06 || previousPower<.06) continue;
          const point=(index,curve) => {
            const r=19+index/31*99, a=angle+(curve ?? 0)*.24;
            return [128+Math.cos(a)*r,128+Math.sin(a)*r];
          };
          const from=point(i-1,previousBend), to=point(i,bend);
          pen.beginPath(); pen.moveTo(...from); pen.lineTo(...to);
          pen.strokeStyle=`rgba(30,15,38,${.25+power*.25})`;
          pen.lineWidth=1.7+power*1.7; pen.stroke();
          pen.strokeStyle=`rgba(255,250,224,${.28+power*.60})`;
          pen.lineWidth=.55+power*1.6; pen.stroke();
        }
      }
      pen.globalCompositeOperation="destination-in";
      pen.drawImage(canvas,0,0);
      ctx.drawImage(veins,0,0);
    }
    const result={canvas,url:canvas.toDataURL("image/png")};
    if(textures.size>=96)textures.delete(textures.keys().next().value);
    textures.set(key,result);
    return result;
  }
  window.soundGardenVisuals={ready,texture,get isReady(){return isReady;},get textureError(){return textureError;}};
})();
