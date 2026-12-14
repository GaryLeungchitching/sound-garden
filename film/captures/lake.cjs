const fs=require('fs'),path=require('path');
const bundle='C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1130-87-0_26.1130.87.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/';
const {chromium}=require(bundle+'playwright'), sharp=require(bundle+'sharp');
const html=fs.readFileSync('声音花园_音量条原型.html','utf8');
const icon=html.match(/<svg class="bloom-symbol"[\s\S]*?<\/svg>/)[0].replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768" ');
async function render(){
 await sharp(Buffer.from(icon)).png().toFile(__dirname+'/mark.png');
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
 const page=await browser.newPage();
 await page.setContent('<div id="storyCampusFilm"><div class="story-film-screen"><canvas id="storyCampusCanvas" width="1280" height="600"></canvas></div><span id="storyCampusFrame"></span><button id="storyCampusPlayback"></button></div>');
 const code=fs.readFileSync('声音花园_未来演示.js','utf8').replace('  paintLandscape();','  paintLandscape(); window.drawWaterFrame=(t)=>{render(t);return canvas.toDataURL("image/jpeg",.985).split(",")[1]};return;');
 await page.addScriptTag({content:code});
 for(let i=0;i<72;i++){
 const img=await page.evaluate((t)=>window.drawWaterFrame(t),9.9+i/71*6.05);
 fs.writeFileSync(__dirname+'/lake'+i+'.jpg',Buffer.from(img,'base64'));
 }
 }finally{await browser.close();}
}render().catch(e=>{console.error(e);process.exitCode=1});
