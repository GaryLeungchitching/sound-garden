const fs=require('fs'),path=require('path'),http=require('http'),{spawn}=require('child_process');
const bundle='C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1130-87-0_26.1130.87.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/';
const {chromium}=require(bundle+'playwright'),sharp=require(bundle+'sharp');
const root=path.resolve(__dirname,'../..');
const file=p=>path.resolve(__dirname,p);
const ff='C:/Users/31508/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0.2-full_build/bin/ffmpeg.exe';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.wav':'audio/wav'};
const server=http.createServer((req,res)=>{
  let name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname.slice(1));
  const src=path.resolve(root,name);
  if(!src.startsWith(root+path.sep)||!fs.existsSync(src)||!fs.statSync(src).isFile()||!mime[path.extname(src)]) {res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',mime[path.extname(src)]);
  if(name==='声音花园_立体画面.js'){
    // Only the playback clock and frame readback differ from the supplied renderer.
    let js=fs.readFileSync(src,'utf8').replace('function schedule() {','function schedule() { if (window.manualFrame) return;');
    js=js.replace('window.soundGardenDepth=Object.freeze({paintPanorama});',`
      window.soundGardenDepth=Object.freeze({paintPanorama});
      window.captureProjectFrame=(tm,still)=>{
        window.manualFrame=true;
        cancelAnimationFrame(frame);frame=0;
        entry=0;busy=false;flash=null;
        if(dirty)sync();
        if(canvas.width!==1920)renderer.setSize(1920,1097,false);
        clock=tm+3;
        const offsets=[0.43,0.25,-2.5,0.33,0.51,0.82,0.59,0.68,0.9];
        for(const [id,flower] of flowers){
          const delay=offsets[Number(id.split('-').pop())];
          flower.born=still ? -Infinity:3+delay;
          flower.root.visible=still||tm>=delay;
        }
        paint(0,still);
        const result=document.createElement('canvas');result.width=1920;result.height=1080;
        result.getContext('2d',{alpha:false}).drawImage(canvas,0,-12);
        return result.toDataURL(still?'image/png':'image/jpeg',.98).split(',')[1];
      };
    `);
    return res.end(js);
  }
  fs.createReadStream(src).pipe(res);
});
async function save(name,buf){
  fs.writeFileSync(file(name+'.png'),buf);
  await sharp(buf).resize(850).jpeg({quality:90}).toFile(file(name+'-preview.jpg'));
  console.log(name,buf.length);
}
async function main(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port+'/';
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage({viewport:{width:1920,height:1080}});
    p.on('pageerror',e=>console.log('ERR',e.message));
    p.on('console',msg=>{if(msg.type()==='warning'||msg.type()==='error')console.log(msg.type(),msg.text().slice(0,140))});
    const only=process.argv[2]||'all';
    if(only==='all'||only==='map'){
      await p.goto(base+'index.html');
      await p.addStyleTag({content:`
        body{margin:0!important;overflow:hidden!important;}
        .map-surface{position:fixed!important;inset:0!important;z-index:250!important;min-height:0!important;height:1080px!important;width:1920px!important;border:0!important;border-radius:0!important;max-height:none!important}
        .map-surface::before,.map-controls,.map-footer,.map-heading,.compass,.network-status{display:none!important}
        .map-marker{transform-origin:21px 21px!important;transform:translate(-21px,-21px) scale(2.1)!important}
        .pin-label{font-weight:600!important;border-color:var(--node-color)!important}
        .map-caption>a{position:fixed!important;right:34px;bottom:28px;z-index:280;font-size:16px;color:#95ccdf;opacity:.85}
      `});
      await p.evaluate(async()=>{
        const svg=document.getElementById('campusMap');
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        svg.setAttribute('viewBox','85 390 1080 607.5');
        const m=svg.getScreenCTM();
        for(const point of soundGardenCampus.locations){
          const pos=soundGardenCampus.project(point.longitude,point.latitude);
          const screen=new DOMPoint(pos.x,pos.y).matrixTransform(m);
          const a=document.querySelector('.map-marker[data-location="'+point.id+'"]');
          a.hidden=false;a.style.left=screen.x+'px';a.style.top=screen.y+'px';
        }
        document.querySelectorAll('.map-marker').forEach(a=>a.classList.add('is-active'));
        await document.fonts.ready;
      });
      await p.waitForTimeout(550);
      await save('map',await p.screenshot({type:'png'}));
    }
    if(only!=='map')for(const loc of (only==='video'?['old-gate']:['west-gate','new-civil','old-gate'])){
      await p.goto(base+'声音花园_音量条原型.html?location='+loc+'#enter');
      console.log(await p.evaluate(()=>({webgl:!!document.createElement('canvas').getContext('webgl2'),bridge:!!window.gardenBridge,loc:window.soundGardenScene?.active?.id,cap:typeof window.captureProjectFrame,doc:document.title,depth:!!window.soundGardenDepth})));
      await p.waitForFunction(()=>typeof window.captureProjectFrame==='function',{},{timeout:30000});
      await p.evaluate(async()=>{
        await window.soundGardenVisuals.ready;
        document.getElementById('scenePreviewButton').click();
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      });
      const grab=async(t,still)=>Buffer.from(await p.evaluate(({t,still})=>window.captureProjectFrame(t,still),{t,still}),'base64');
      if(only!=='video')await save(loc,await grab(3,true));
      if(loc==='old-gate'&&(only==='video'||only==='all')){
        const encoder=spawn(ff,['-loglevel','warning','-y','-f','image2pipe','-vcodec','mjpeg','-r','30','-i','-','-an','-vcodec','libx264','-pix_fmt','yuv420p','-crf','13','-preset','fast','-movflags','+faststart',file('old-gate-bloom.mp4')],{windowsHide:true,stdio:['pipe','ignore','pipe']});
        encoder.stderr.on('data',d=>{if(!d.toString().includes('deprecated pixel format'))console.log(d.toString().slice(0,160))});
        const done=new Promise((r,j)=>encoder.on('close',c=>c?j(new Error('ffmpeg '+c)):r()));
        for(let frame=0;frame<90;frame++){
          const buf=await grab(frame/30,false);
          if(frame%20===0)console.log('captured',frame);
          if([0,35,65,89].includes(frame))await sharp(buf).resize(720).jpeg({quality:85}).toFile(file('frame-'+frame+'.jpg'));
          if(!encoder.stdin.write(buf))await new Promise(r=>encoder.stdin.once('drain',r));
        }
        encoder.stdin.end();await done;
      }
    }
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
