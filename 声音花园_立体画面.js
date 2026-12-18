import * as THREE from "./assets/three-0.170.0/three.module.min.js";
import {campusModel,focal} from "./声音花园_空间模型.js?v=concert-1";
import {createBloom} from "./声音花园_立体花朵.js?v=concert-1";
import {followVoice} from "./声音花园_风与声.js";

// 只读画面的现有花位、录音状态和镜头。所有命中、回听和设备指令仍由原页面处理。
const campus = window.soundGardenScene?.active;
const svg = document.getElementById("gardenCanvas");
const plants = document.getElementById("gardenPlants");
const replay = document.getElementById("flowerAudio");
const garden = document.getElementById("gardenView");
const wrap = svg?.parentElement;
const quiet = matchMedia("(prefers-reduced-motion: reduce)");

function release(group) {
  const materials = new Set();
  group.traverse(obj => {
    obj.geometry?.dispose();
    if (obj.material) materials.add(obj.material);
    if (obj.isInstancedMesh) obj.dispose();
  });
  materials.forEach(material => material.dispose());
  group.removeFromParent();
}

async function start() {
  const canvas=document.createElement("canvas");
  canvas.className="garden-depth";
  canvas.setAttribute("aria-hidden","true");
  const context=canvas.getContext("webgl2",{alpha:false,antialias:true,powerPreference:"low-power"});
  if(!context) return;
  const renderer=new THREE.WebGLRenderer({canvas,context});
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0x142735);
  const camera=new THREE.PerspectiveCamera(2*Math.atan(400/focal)*180/Math.PI,1.75,10,6000);
  const flowers=new Map();
  const listener={center:new THREE.Vector3(),radius:0,level:0};
  const bindings=new AbortController();
  const options={signal:bindings.signal};
  let running=true, texture, model, resize, changes, visibility;
  let frame=0, last=0, clock=0, flash=null, entry=0, dirty=true, busy=false;
  let pxW=0,pxH=0, sizeDirty=true, signature="";
  function fallback(error) {
    if(!running) return;
    running=false;
    wrap.classList.remove("has-depth");
    canvas.remove();
    cancelAnimationFrame(frame);
    bindings.abort();
    resize?.disconnect();
    changes?.disconnect();
    visibility?.disconnect();
    delete window.soundGardenDepth;
    release(scene);
    texture?.dispose();
    renderer.dispose();
    console.warn("立体画面不可用，已保留原画布。",error);
  }
  canvas.addEventListener("webglcontextlost",fallback,options);
  let failedProgram=false;
  renderer.debug.onShaderError=(gl,program,vs,fs)=>{
    failedProgram=true;
    console.warn(gl.getProgramInfoLog(program),gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs));
  };

  function schedule() {
    if(!frame && running && !document.hidden && !garden.hidden) frame=requestAnimationFrame(render);
  }
  function sync() {
    const state=window.gardenBridge.currentGarden();
    const elements=new Map(Array.from(plants.children,p=>[decodeURIComponent(p.dataset.sessionId),p]));
    const keys=new Set(state.flowers.map(item=>item.id));
    for (const [id,flower] of flowers) if(!keys.has(id)) {
      release(flower.root);
      flowers.delete(id);
    }
    signature=JSON.stringify(state.flowers);
    flash=null;
    for(const item of state.flowers) {
      const node=elements.get(item.id);
      let flower=flowers.get(item.id);
      const key=JSON.stringify(item);
      if(flower?.key!==key) {
        if(flower) release(flower.root);
        flower=createBloom(item,model.ground);
        flower.key=key;
        flower.born=node?.classList.contains("is-new") && !quiet.matches ? clock : -Infinity;
        if(Number.isFinite(flower.born)) flash={...item,born:clock};
        scene.add(flower.root);
        flowers.set(item.id,flower);
      }
      flower.node=node;
      flower.track=state.preview ? [] : window.gardenBridge.levelTrack(item.id);
      flower.levels ??=new Float32Array(9);
    }
    dirty=false;
  }
  function fit() {
    const bounds=svg.getBoundingClientRect();
    const width=Math.min(bounds.width,bounds.height*1.75);
    if(width<1) return;
    const pixel=Math.min(devicePixelRatio||1,2,2100/width);
    pxW=Math.round(width*pixel);
    pxH=Math.round(pxW/1.75);
    canvas.style.width=width+"px";
    canvas.style.height=width/1.75+"px";
    renderer.setSize(pxW,pxH,false);
    sizeDirty=false;
  }
  function paint(now,panorama=false,dt=0) {
    const still=panorama || quiet.matches;
    const t=still ? 0 : clock;
    const box=panorama ? {x:0,y:0,width:1400,height:800} : svg.viewBox.baseVal;
    const arrival=still || busy ? 0 : entry===null ? 1 : entry ? 1-THREE.MathUtils.smoothstep(now-entry,0,2200) : 0;
    const sway=still ? 0 : 7.6*Math.sin(t*.31);
    const shift=sway-21*arrival;
    // 偏轴摄影机保持中景门楼稳定。前后景移动不同的距离，共用原聚焦框。
    camera.position.set(shift,arrival*7,-arrival*16-Math.sin(Math.PI*arrival)*24);
    const frameX=shift*1.46;
    camera.setViewOffset(1400,800,box.x-frameX,box.y+arrival*7,box.width,box.height);
    const age=flash ? t-flash.born : Infinity;
    const radius=!still && !busy && age>=.82 && age<4.65 ? (age-.82)*460 : -1;
    let listening=false;
    for(const flower of flowers.values()) {
      const playing=flower.node?.classList.contains("is-playing") && replay && !replay.paused && !replay.ended;
      const active=flower.node?.matches(":hover,:focus-visible");
      const live=!still;
      // 导出使用独立的静止姿态，不能改变回听中的亮度包络。
      if(!panorama) {
        if(!live || busy) flower.levels.fill(0);
        else followVoice(flower.levels,flower.track,playing ? replay.currentTime : null,dt);
      }
      // 距离与地面着色器的波前一致，沿根部传导，花冠略滞后并向新花倾斜。
      let light=live ? window.soundGardenConcert?.light(flower.id) || 0 : 0;
      let lean=0;
      if(radius>=0 && flower.id!==flash.id) {
        const dx=flash.x-flower.x, distance=Math.hypot(dx,2.45*(flash.y-flower.y));
        const delay=(radius-distance)/460;
        if(delay>0 && delay<1.2) {
          const damp=Math.exp(-delay*3.1), near=1-.56*Math.min(1,distance/1200);
          light=Math.max(light,(.65+.35*near)*damp*1.6);
          lean=dx/distance*near*Math.sin(delay*6.7)*Math.exp(-delay*2.2);
        }
      }
      flower.update(t,still?Infinity:t-flower.born,!panorama && active,shift,frameX,
        live ? flower.levels : null,live && playing ? replay.currentTime : null,light,lean);
      if(live && playing && !busy) {
        flower.head.getWorldPosition(listener.center);
        listener.radius=flower.root.scale.x;
        listener.level=flower.levels[0];
        listening=true;
      }
    }
    model.update(t,canvas.width/box.width,still?null:flash,age,radius,
      listening ? listener : null, still || busy ? null : Math.min(dt,.12));
    renderer.render(scene,camera);
    if(failedProgram || context.isContextLost()) throw new Error("WebGL rendering failed");
  }
  function render(now) {
    frame=0;
    if(!running || document.hidden || garden.hidden) return;
    try {
      // 待机时约 30 帧，入场和聚焦跟随屏幕刷新。等麦克风或录音时只按需重绘。
      const moving=(entry && now-entry<2200) || (flash && clock-flash.born<4.8);
      if(!dirty && !sizeDirty && !busy && !quiet.matches && !moving && last && now-last<31) {
        schedule();
        return;
      }
      if(sizeDirty) fit();
      if(!pxW || sizeDirty) return;
      if(dirty) sync();
      const dt=!busy && !quiet.matches && last ? Math.max(0,(now-last)*.001) : 0;
      clock+=Math.min(.12,dt);
      last=now;
      paint(now,false,dt);
      wrap.classList.add("has-depth");
      if(!busy && !quiet.matches) schedule();
    } catch (error) { fallback(error); }
  }
  // 全景采用同一模型的正面机位和完全开花状态。按保存时的快照核对，避免串图。
  function paintPanorama(ctx,state) {
    if(!running || !pxW || !wrap.classList.contains("has-depth") || state.sceneId!==campus.id ||
       JSON.stringify(state.flowers)!==signature || context.isContextLost()) return false;
    const width=Math.round(ctx.canvas.height*1.75),height=ctx.canvas.height;
    if(context.getParameter(context.MAX_RENDERBUFFER_SIZE)<width) return false;
    try {
      renderer.setSize(width,height,false);
      paint(performance.now(),true);
      ctx.drawImage(canvas,(ctx.canvas.width-width)/2,0,width,height);
      return true;
    } catch (error) {
      console.warn("全景将使用原画布保存。",error);
      return false;
    } finally {
      if(running) {
        renderer.setSize(pxW,pxH,false);
        schedule();
      }
    }
  }
  try {
    texture=await new THREE.TextureLoader().loadAsync(campus.background);
    if(!running) { texture.dispose(); return; }
    texture.wrapS=texture.wrapT=THREE.MirroredRepeatWrapping;
    model=campusModel(scene,campus.id,texture);
    const key=new THREE.DirectionalLight(0xfffaf2,2.4);
    key.position.set(-5,7,4);
    scene.add(key,new THREE.HemisphereLight(0xd9faff,0x673780,1.32));
    wrap.insertBefore(canvas,svg);
    changes=new MutationObserver(events=>{
      if(events.some(e=>e.type==="childList")) dirty=true;
      schedule();
    });
    changes.observe(plants,{childList:true,subtree:true,attributes:true,attributeFilter:["class"]});
    changes.observe(svg,{attributes:true,attributeFilter:["viewBox"]});
    resize=new ResizeObserver(()=>{ sizeDirty=true; schedule(); });
    resize.observe(svg);
    visibility=new MutationObserver(()=>{sizeDirty=true;last=0;schedule();});
    visibility.observe(garden,{attributes:true,attributeFilter:["hidden"]});
    document.addEventListener("visibilitychange",()=>{last=0;schedule();},options);
    quiet.addEventListener("change",()=>{last=0;schedule();},options);
    busy=["waiting","listening"].includes(document.getElementById("statusRow")?.dataset.state);
    window.addEventListener("garden:status",e=>{
      const next=["waiting","listening"].includes(e.detail.state);
      if(next!==busy) {busy=next;last=entry=0;schedule();}
    },options);
    document.getElementById("enterGardenButton")?.addEventListener("click",()=>{
      if(!busy) {entry=performance.now();schedule();}
    },options);
    const intro=document.getElementById("canvasIntro");
    if(intro && !intro.hidden) entry=intro.classList.contains("is-leaving") ? performance.now() : null;
    window.soundGardenDepth=Object.freeze({paintPanorama});
    schedule();
  } catch(error) {fallback(error);}
}
if(campus && svg && plants && garden && window.gardenBridge) {
  start().catch(error=>console.warn("已使用原画布。",error));
}
