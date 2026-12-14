const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..'),code=name=>fs.readFileSync(path.join(root,name),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));

async function checkTextureFailure(stage) {
  let reads=0,exports=0;
  const failure=()=>{const e=new Error('Canvas has been tainted by cross-origin data');e.name='SecurityError';throw e;};
  const ctx={drawImage(){},getImageData(){reads++;if(stage==='read')failure();return {data:new Uint8ClampedArray(256*256*4)};},putImageData(){}};
  const window={soundGardenForms:{rosette:{id:'rosette',asset:'local-flower.png'}}};
  const scope={window,console:{warn(){}},Image:class{set src(v){queueMicrotask(()=>this.onload());}},
    document:{createElement(){return {getContext(){return ctx;},toDataURL(){exports++;failure();}};}}};
  vm.runInNewContext(code('声音花园_植物渲染.js'),scope);
  await window.soundGardenVisuals.ready;
  assert.equal(window.soundGardenVisuals.texture('rosette',[255,130,70],[255,80,150]),null);
  assert.equal(window.soundGardenVisuals.texture('rosette',[250,120,70],[255,80,150]),null);
  assert.equal(reads,1,'blocked texture is not retried on every UI refresh');
  assert.equal(exports,stage==='export'?1:0);
  assert.equal(window.soundGardenVisuals.textureError.name,'SecurityError');
}

function captureFixture({secure=true,media=true,rejectFirst=false}={}) {
  const elements=new Map(),events=[],stored=[],timers=new Map(),warnings=[];
  const pen=new Proxy({measureText(){return {width:40};}},{get:(t,k)=>t[k] || (()=>{})});
  function element(id) {
    if(!elements.has(id)) elements.set(id,{hidden:true,disabled:false,textContent:'',value:'',dataset:{},width:800,height:300,
      style:{setProperty(){},removeProperty(){}},classList:{toggle(){}},listeners:{},children:[],src:'',
      setAttribute(){},removeAttribute(){},addEventListener(k,fn){this.listeners[k]=fn;},pause(){},load(){},focus(){},
      append(){},appendChild(){},replaceChildren(...nodes){this.children=nodes;},querySelector(){return element(`${id}:img`);},querySelectorAll(){return [];},
      getBoundingClientRect(){return {width:800,height:300};},getContext(){return pen;}});
    return elements.get(id);
  }
  const db={objectStoreNames:{contains:()=>true},close(){},transaction(){
    const tx={objectStore(){return {getAll(){const req={};queueMicrotask(()=>{req.result=stored.slice();req.onsuccess();});return req;},
      add(session){const req={};queueMicrotask(()=>{req.result=stored.length+1;stored.push({...session,id:req.result});req.onsuccess();tx.oncomplete();});return req;}};}};
    return tx;
  }};
  const indexedDB={open(){const req={};queueMicrotask(()=>{req.result=db;req.onsuccess();});return req;}};
  const stream={getTracks:()=>[track],getAudioTracks:()=>[track]},track={readyState:'live',stop(){this.readyState='ended';}};
  let mediaRequests=0;
  class FakeRecorder {
    static isTypeSupported(){return true;}
    constructor(){this.state='inactive';this.mimeType='audio/webm';}
    start(){this.state='recording';}
    stop(){this.state='inactive';queueMicrotask(()=>{this.ondataavailable?.({data:new Blob(['encoded audio'])});this.onstop?.();});}
  }
  const mono=Float32Array.from({length:40000},(_,i)=>.08*Math.sin(2*Math.PI*220*i/8000));
  class FakeContext {
    constructor(){this.state='running';this.sampleRate=8000;}
    close(){this.state='closed';return Promise.resolve();}
    createAnalyser(){return {fftSize:4096,frequencyBinCount:2048,getFloatTimeDomainData(a){a.fill(.05);},getFloatFrequencyData(a){a.fill(-40);}};}
    createMediaStreamSource(){return {connect(){}};}
    async decodeAudioData(){return {length:mono.length,sampleRate:8000,numberOfChannels:1,getChannelData(){return mono;}};}
  }
  const window={isSecureContext:secure,indexedDB,MediaRecorder:FakeRecorder,AudioContext:FakeContext,devicePixelRatio:1,
    addEventListener(){},dispatchEvent(e){events.push(e);},soundGardenScene:{active:null,scopedKey:k=>k,colorsFor:()=>null},
    soundGardenForms:{rosette:{id:'rosette',asset:'local-flower.png',name:'簇瓣'}},soundGardenForm:()=>({id:'rosette',asset:'local-flower.png',name:'簇瓣'})};
  const scope={window,indexedDB,MediaRecorder:FakeRecorder,document:{getElementById:element,createElement:element,activeElement:null},
    navigator:media?{mediaDevices:{async getUserMedia(){mediaRequests++;if(rejectFirst && mediaRequests===1){const e=new Error('permission denied');e.name='NotAllowedError';throw e;}return stream;}}}:{},
    console:{error(...v){warnings.push(v);},warn(...v){warnings.push(v);}},Blob,URL,Date,Math,Uint8Array,Float32Array,DataView,ArrayBuffer,
    performance:{now:()=>0},requestAnimationFrame:()=>1,cancelAnimationFrame(){},
    setTimeout(fn,ms){if(!ms)queueMicrotask(fn);else timers.set(1,fn);return 1;},clearTimeout(){},
    CustomEvent:class{constructor(type,args){this.type=type;this.detail=args.detail;}},Event:class{constructor(type){this.type=type;}}};
  const context=vm.createContext(scope);
  vm.runInContext(code('声音花园_录音分析.js'),context);
  return {context,events,stored,element,window,warnings,get mediaRequests(){return mediaRequests;}};
}

(async()=>{
  await checkTextureFailure('read');await checkTextureFailure('export');
  const f=captureFixture();await flush();
  // Simulate the visual exception reported by local-file canvases, without changing the capture pipeline.
  vm.runInContext('renderHistoryView=()=>{const e=new Error("tainted canvas");e.name="SecurityError";throw e;}',f.context);
  await f.context.startCapture();assert.equal(vm.runInContext('captureState',f.context),'recording');
  f.context.finishRecording(vm.runInContext('requestId',f.context));
  const limit=Date.now()+10000;
  while(vm.runInContext('captureState',f.context)!=='idle' && Date.now()<limit)await flush();
  assert.equal(vm.runInContext('captureState',f.context),'idle');
  assert.equal(f.mediaRequests,1);assert.equal(f.stored.length,1,'recording commits even if its visual refresh throws');
  assert.equal(f.stored[0].audioBlob.type,'audio/wav');assert.ok(f.stored[0].points.length>=250);
  assert.ok(f.events.some(e=>e.type==='garden:added'),'saved recording still reaches flower rendering');
  const status=f.events.filter(e=>e.type==='garden:status').at(-1).detail;
  assert.equal(status.state,'idle');assert.match(status.title,/存档/);
  assert.ok(!status.message.includes('无法访问麦克风'));
  assert.ok(!f.context.showError({name:'TypeError'}).includes('当前无法访问麦克风'));
  const retry=captureFixture({rejectFirst:true});await flush();await retry.context.startCapture();
  assert.equal(vm.runInContext('captureState',retry.context),'idle');
  assert.equal(retry.element('startButton').disabled,false);
  assert.match(retry.events.filter(e=>e.type==='garden:status').at(-1).detail.message,/权限/);
  await retry.context.startCapture();
  assert.equal(retry.mediaRequests,2);assert.equal(vm.runInContext('captureState',retry.context),'recording','permission failure is retryable');
  retry.context.cancelCapture();
  for(const options of [{secure:false},{media:false}]) {
    const denied=captureFixture(options);await flush();await denied.context.startCapture();
    assert.equal(denied.mediaRequests,0);assert.equal(vm.runInContext('captureState',denied.context),'idle');
    assert.match(denied.events.filter(e=>e.type==='garden:status').at(-1).detail.message,/启动声音花园.bat/);
  }
  console.log('Passed canvas security fallbacks, 5-second PCM analysis/WAV archive/flower event despite render failure, and microphone environment/error checks.');
})().catch(e=>{console.error(e);process.exitCode=1;});
