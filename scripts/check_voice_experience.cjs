const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..');
const source=name=>fs.readFileSync(path.join(root,name),'utf8');
const context=vm.createContext({window:{}});
vm.runInContext(source('声音花园_声纹纹理.js'),context);
const profile=context.window.soundGardenVeins.profile;
const points=(level,pitch=220)=>Array.from({length:64},(_,i)=>({seconds:i*.02,level,frequencyHz:typeof pitch==='function'?pitch(i):pitch}));
assert.equal(profile(undefined),null);
assert.equal(profile([]),null);
assert.ok(profile(points(70)).bins.every(([power,bend])=>power===.7 && bend===0),'constant voice stays even and straight');
assert.ok(profile(points(20)).bins.every(([power])=>power===.2),'quiet voice is not normalized into a loud texture');
assert.ok(profile(points(70,null)).bins.every(([,bend])=>bend===null),'unvoiced sound never invents pitch');
assert.ok(profile(points(2,440)).bins.every(([,bend])=>bend===null),'near silence does not invent voiced texture');
const contour=profile(points(70,i=>i<32?110:440)).bins;
assert.ok(contour[0][1]<0 && contour[31][1]>0,'pitch changes curve below/above median');
assert.equal(JSON.stringify(profile(points(70))),JSON.stringify(profile(points(70))),'texture remains deterministic');
assert.ok(profile([{seconds:0,level:20,frequencyHz:null}]).bins.every(([a,b])=>Number.isFinite(a) && (b===null || Number.isFinite(b))));

const elements=new Map(),urls=[],revoked=[],events=[];
let sequence=0,willReject=false,delayPlay=null;
function element(id) {
  if(!elements.has(id)) elements.set(id,{paused:true,disabled:false,textContent:'',src:'',attrs:{},listeners:{},
    setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];if(k==='src')this.src='';},
    addEventListener(k,fn){this.listeners[k]=fn;},load(){},
    pause(){this.paused=true;this.listeners.pause?.();},
    play(){if(willReject)return Promise.reject(new Error('autoplay blocked'));this.paused=false;return delayPlay || Promise.resolve();}});
  return elements.get(id);
}
const window={dispatchEvent:e=>events.push(e),addEventListener(){}};
vm.runInNewContext(source('声音花园_花朵回听.js'),{window,Blob,CustomEvent:class{constructor(type,{detail}){this.type=type;this.detail=detail;}},
  URL:{createObjectURL:blob=>{const url=`blob:test-${++sequence}`;urls.push(url);return url;},revokeObjectURL:url=>revoked.push(url)},
  document:{getElementById:element,addEventListener(){}}});
const flush=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
  const player=window.soundGardenReplay,audio=element('flowerAudio'),button=element('flowerReplayButton'),note=element('flowerReplayNote');
  const a={id:1,audioBlob:new Blob(['RIFF test']),durationSec:5};
  player.open(a,true);await flush();
  assert.equal(audio.paused,false);assert.equal(button.attrs['aria-pressed'],'true');
  button.listeners.click();assert.equal(audio.paused,true);assert.equal(button.attrs['aria-pressed'],'false');
  button.listeners.click();await flush();assert.equal(audio.paused,false);
  player.open({...a,id:2},true);await flush();assert.ok(revoked.includes(urls[0]),'switching flowers releases old audio');
  audio.listeners.ended();assert.equal(button.attrs['aria-pressed'],'false');
  willReject=true;player.open(a,true);await flush();assert.match(note.textContent,/重试/);assert.equal(button.disabled,false);willReject=false;
  player.open({id:'preview-1'},true);assert.equal(button.disabled,true);assert.match(note.textContent,/模拟/);assert.equal(audio.src,'');
  let resolvePlay;delayPlay=new Promise(resolve=>{resolvePlay=resolve;});
  player.open(a,true);player.clear();resolvePlay();await flush();
  assert.equal(button.attrs['aria-pressed'],'false','closing during pending play must not resurrect playing state');
  assert.equal(audio.paused,true);assert.equal(revoked.length,urls.length,'all object URLs released');
  console.log('Passed voice contour, silence, replay/pause/switch/end/error, preview, and async-close checks.');
})().catch(error=>{console.error(error);process.exitCode=1;});
