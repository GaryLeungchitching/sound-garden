const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{spawn}=require('node:child_process');
const bundle='C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1130-87-0_26.1130.87.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/';
const {chromium}=require(bundle+'playwright'),sharp=require(bundle+'sharp');
const root=path.resolve(__dirname,'../..');
const file=p=>path.resolve(__dirname,p);
const ff='C:/Users/31508/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0.2-full_build/bin/ffmpeg.exe';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.wav':'audio/wav','.mp3':'audio/mpeg'};
const server=http.createServer((req,res)=>{
  const name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname.slice(1));
  const src=path.resolve(root,name);
  if(!src.startsWith(root+path.sep)||!fs.existsSync(src)||!fs.statSync(src).isFile()||!mime[path.extname(src)]) {res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',mime[path.extname(src)]);
  if(name==='声音花园_立体画面.js'){
    let js=fs.readFileSync(src,'utf8').replace('function schedule() {','function schedule() { if (window.manualFrame) return;');
    js=js.replace('window.soundGardenDepth=Object.freeze({paintPanorama});', [
      'window.soundGardenDepth=Object.freeze({paintPanorama});',
      'window.frameAtSecond=(tm)=>{',
      '  window.manualFrame=true; cancelAnimationFrame(frame); frame=0; entry=0; busy=false;',
      '  if(sizeDirty) fit();',
      '  if(dirty)sync();',
      '  clock=3+tm; if(flash)flash.born=3;',
      '  for(const f of flowers.values())f.born=3;',
      '  paint(0,false,.033333);',
      '};'
    ].join('\n'));
    return res.end(js);
  }
  fs.createReadStream(src).pipe(res);
});
async function save(name,buf){
  fs.writeFileSync(file(name+'.png'),buf);
  await sharp(buf).resize(864).jpeg({quality:91}).toFile(file(name+'-preview.jpg'));
  console.log(name,buf.length);
}
async function main(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port+'/';
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
  const speaking=process.argv.includes('speak');
  const video=speaking||process.argv.includes('movie');
  try{
    const p=await browser.newPage({viewport:{width:1920,height:1080}});
    p.on('pageerror',e=>console.log('ERR',e.message));
    p.on('console',msg=>{if(msg.type()==='warning'||msg.type()==='error')console.log(msg.type(),msg.text().slice(0,140))});
    await p.addInitScript(()=>{if(navigator.mediaDevices) navigator.mediaDevices.getUserMedia=()=>Promise.reject(new Error('Recording disabled'));});
    await p.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
    const shot=async name=>save(name,await p.screenshot({type:'png',caret:'hide'}));
    if(!video){
      await p.goto(base+'index.html');
      await p.addStyleTag({content:'.map-surface{max-height:calc(100svh - 188px)!important}.map-caption{font-size:17px!important}'});
      await p.evaluate(()=>document.fonts.ready);
      await p.evaluate(()=>Promise.all([...document.images].map(img=>{img.loading='eager';return img.decode()})));
      await p.waitForTimeout(550);
      await shot('map');
      await p.hover('.location-card[data-location=old-gate]');
      await p.waitForTimeout(440);
      await shot('map-selected');
      if (process.argv.includes('map'))return;
    }
    await p.goto(base+'声音花园_音量条原型.html?location=old-gate#enter');
    await p.waitForFunction(()=>typeof window.frameAtSecond==='function' && document.querySelector('.has-depth'),{},{timeout:25000});
    await p.evaluate(async()=>{
      await document.fonts.ready;
      await window.soundGardenVisuals.ready;
      await archiveReady;
      if(!document.getElementById('canvasIntro').hidden) document.getElementById('enterGardenButton').click();
    });
    await p.waitForFunction(()=>document.getElementById('canvasIntro').hidden);
    await p.waitForTimeout(850);
    await p.evaluate(()=>window.frameAtSecond(0));
    if(!video)await shot('ready');
    await p.evaluate(()=>{
      document.getElementById('gardenRecordButton').click();
      document.querySelector('[name=flowerForm][value=cup]').click();
      document.getElementById('creatorNameInput').value='小清';
      document.activeElement.blur();
    });
    await p.waitForTimeout(260);
    if(!video)await shot('choose');
    await p.evaluate(()=>{
      closeCreatorEntry();
      setCaptureProgress(62);
      setStatus('listening','正在录制 · 5 秒','说一句话，或哼一小段。');
      window.dispatchEvent(new CustomEvent('garden:level',{detail:78}));
    });
    await p.waitForTimeout(340);
    if(!video)await shot('speak');
    if(speaking){
      // Use the exact timeline voice clip (18.56 s in the full mix).
      const data=fs.readFileSync(file('../talk.npy'));
      if(!data.subarray(0,120).toString('ascii').includes('<f4')) throw Error('unexpected clip format');
      const dataStart=10+data.readUInt16LE(8);
      const speech=new Float32Array(data.buffer.slice(data.byteOffset+dataStart,data.byteOffset+data.byteLength));
      await p.addStyleTag({content:'.sidebar-progress span,.sidebar-orb{transition:none!important}'});
      const enc=spawn(ff,['-v','error','-y','-f','image2pipe','-vcodec','mjpeg','-r','30','-i','-','-an','-c:v','libx264','-pix_fmt','yuv420p','-crf','13','-preset','fast','-movflags','+faststart',file('speak.mp4')],{windowsHide:true,stdio:['pipe','ignore','inherit']});
      const done=new Promise((r,j)=>enc.on('close',c=>c?j(new Error('ffmpeg '+c)):r()));
      let level=0;
      for(let n=0;n<66;n++){
        for(let sub=0;sub<2;sub++){
          const stop=(n*2+sub+1)*800-Math.round(.06*48000);
          let sum=0;
          for(let i=stop-4096;i<stop;i++)sum+=(speech[i]||0)**2;
          level+=.28*(Math.min(100,Math.round(Math.sqrt(sum/4096)*720))-level);
        }
        await p.evaluate(([n,level])=>{
          setCaptureProgress(100*n/65);
          window.dispatchEvent(new CustomEvent('garden:level',{detail:level}));
        },[n,Math.round(level)]);
        const buf=await p.screenshot({type:'jpeg',quality:98});
        if([0,15,25,38,60,65].includes(n)){
          console.log('frame',n,Math.round(level));
          await sharp(buf).resize(864).jpeg({quality:89}).toFile(file('speak-'+n+'.jpg'));
        }
        if(!enc.stdin.write(buf))await new Promise(r=>enc.stdin.once('drain',r));
      }
      enc.stdin.end();await done;
      return;
    }
    const voice=process.argv.includes('xiaoyi')?'talk2_Xiaoyi.mp3':'talk_Xiaoxiao.mp3';
    const result=await p.evaluate(async voice=>{
      const clip=await (await fetch('film/voice/'+voice)).arrayBuffer();
      const decoded=await new OfflineAudioContext(1,48000,48000).decodeAudioData(clip);
      const mono=makeMonoSamples(decoded);
      const fixed=new Float32Array(decoded.sampleRate*5);
      const gain=0.14/Math.sqrt(mono.reduce((s,v)=>s+v*v,0)/mono.length);
      for(let j=0;j<mono.length&&j<fixed.length;j++)fixed[j]=Math.min(1,Math.max(-1,mono[j]*gain));
      const points=await analyzeRecordedAudio(fixed,decoded.sampleRate);
      const summary=summarizePoints(points);
      const session={id:'exhibit-demo',name:'小清',createdAt:'2026-12-14T09:00:00Z',flowerForm:'cup',sceneId:'old-gate',durationSec:5,sampleRate:decoded.sampleRate,audioBlob:createWavBlob(fixed,decoded.sampleRate),points,summary,persisted:true};
      const slots=window.soundGardenScene.active.slots;
      [slots[0],slots[2]]=[slots[2],slots[0]]; // isolate the centre flower for a match cut
      setCaptureProgress(100);
      setStatus('idle','录音已存档','');
      window.dispatchEvent(new CustomEvent('garden:added',{detail:session}));
      document.getElementById('bloomFocusReset').click();
      return {voice,summary,pos:window.gardenBridge.currentGarden().flowers.map(f=>[f.x,f.y])};
    },voice);
    console.log(result);
    await p.waitForTimeout(290);
    await p.evaluate(()=>window.frameAtSecond(3));
    if(!video)await shot('result');
    if(video){
      const enc=spawn(ff,['-v','error','-y','-f','image2pipe','-vcodec','mjpeg','-r','30','-i','-','-an','-c:v','libx264','-pix_fmt','yuv420p','-crf','13','-preset','fast','-movflags','+faststart',file('bloom.mp4')],{windowsHide:true,stdio:['pipe','ignore','inherit']});
      const done=new Promise((r,j)=>enc.on('close',c=>c?j(new Error('ffmpeg '+c)):r()));
      for(let n=0;n<90;n++){
        await p.evaluate(n=>window.frameAtSecond(n/30),n);
        const buf=await p.screenshot({type:'jpeg',quality:98});
        if([0,15,25,38,60,89].includes(n)){
          console.log('frame',n);
          await sharp(buf).resize(864).jpeg({quality:89}).toFile(file('bloom-'+n+'.jpg'));
        }
        if(!enc.stdin.write(buf))await new Promise(r=>enc.stdin.once('drain',r));
      }
      enc.stdin.end();await done;
    }
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
