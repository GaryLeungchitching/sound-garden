import * as THREE from "./assets/three-0.170.0/three.module.min.js";

// 原画测点为 1672 × 941。以初始机位的投影作为纹理坐标，单独构造可遮挡的面、柱和地面。
export const focal = 1200;
export const point = (x, y, depth) => new THREE.Vector3((x - 700) * depth, (400 - y) * depth, -focal * depth);
const scale = 800 / 941;
const pos = (u, v, d) => point(700 + (u - 836) * scale, v * scale, d);
const {clamp, lerp, smoothstep} = THREE.MathUtils;

export function campusModel(scene, id, texture) {
  const civil = id === "new-civil", west = id === "west-gate";
  const [base, horizon] = civil ? [741, 515] : west ? [574, 411] : [616, 455];
  const road = y => (base - horizon) / Math.max(y - horizon, 1);
  const ground = y => road(y / scale);
  const positions = [], finish = [], tracks = [], dust = [];
  const time = {value: 0}, pulse = {value: -1}, origin = {value: new THREE.Vector2()}, ripple = {value:-1};
  const surface = (p, shade, glass) => {
    positions.push(p.x, p.y, p.z);
    finish.push(shade, glass);
  };
  function quad(a,b,c,d,shade=1,glass=0) {
    for (const p of [a,b,c,a,c,d]) surface(p,shade,glass);
  }
  // 轮廓面和有实际厚度的侧壁。背部向场景深处延伸，平移时可看到门洞内壁。
  function solid(outline,d,thickness,shade=1,glass=0) {
    const verts = outline.map(([x,y,z]) => pos(x,y,z ?? d));
    const indices = THREE.ShapeUtils.triangulateShape(outline.map(([x,y]) => new THREE.Vector2(x,y)), []);
    for (const tri of indices) for (const i of tri) surface(verts[i],shade,glass);
    if (!thickness) return;
    const back = verts.map(p => p.clone().add(new THREE.Vector3(0,0,-thickness*focal)));
    verts.forEach((p,i) => {
      const j = (i+1)%verts.length;
      quad(p,verts[j],back[j],back[i],.80*shade,glass*.4);
    });
  }
  function box(x,y,r,b,d,t=.04,shade=1,glass=0) {
    solid([[x,y],[r,y],[r,b],[x,b]],d,t,shade,glass);
  }
  function path(knots,seconds,color=0,rail=false) {
    const curve = new THREE.CatmullRomCurve3(knots.map(([x,y,z]) => pos(x,y,(z ?? road(y))-.006)));
    tracks.push({curve,seconds,color,rail});
  }
  // 连续的远景与近处地坪在建筑基脚处交接，保留门洞内的长景深。
  function depthAt(x,y) {
    if(y >= base) return road(y);
    let far = 3.45;
    const edge = Math.abs(x-836);
    if (civil) {
      far = lerp(1.25, 2.75, clamp(Math.abs(x-872)/760,0,1));
      far = lerp(far,3,smoothstep(x,1160,1200)*(1-smoothstep(x,1490,1530))*smoothstep(y,550,588));
    } else {
      const lateral = smoothstep(edge,368,519);
      far = lerp(far,lerp(1.52,.91,smoothstep(edge,510,800)),lateral);
      if (!west) far = lerp(far,.59,Math.max(smoothstep(edge,750,820),1-smoothstep(y,25,105)));
    }
    return lerp(far,1,smoothstep(y,base-48,base));
  }
  let last;
  for(let y=-40;y<=996;y+=8) {
    const row=[];
    for(let x=-76;x<=1750;x+=10) {
      const n=row.push(pos(x,y,depthAt(x,y)))-1;
      if(last && n) quad(last[n-1],last[n],row[n],row[n-1],1, y>=base ? 2 : 0);
    }
    last=row;
  }
  if(!civil && !west) {
    // 二校门。券顶、拱腹、两侧墙身和四根圆形柱身。
    function arch(cx,spring,r,half,top,d) {
      const profile = [[cx-half,top],[cx+half,top],[cx+half,615],[cx+r,615]];
      for(let i=0;i<=44;i++) {
        const a=Math.PI*i/44;
        profile.push([cx+r*Math.cos(a),spring-r*Math.sin(a)]);
      }
      profile.push([cx-r,615],[cx-half,615]);
      solid(profile,d,.104);
      // 从券口向里延伸一圈石材。斜光只落在券口、弧面和两侧内壁。
      const recess=p=>p.clone().add(new THREE.Vector3(0,0,-.117*focal));
      for(let i=0;i<44;i++) {
        const p=(j,w)=>pos(cx+(r+w)*Math.cos(j*Math.PI/44),spring-(r+w)*Math.sin(j*Math.PI/44),d-.011);
        const a=p(i,0),b=p(i+1,0);
        quad(a,b,p(i+1,10),p(i,10),1.015,-2);
        quad(a,b,recess(b),recess(a),.79,-2);
      }
      for(const sign of [-1,1]) {
        const at=(y,w)=>pos(cx+sign*(r+w),y,d-.011);
        const a=at(spring,0),b=at(611,0);
        quad(a,b,recess(b),recess(a),.82,-2);
        quad(a,b,at(611,4),at(spring,4),.99,-2);
      }
    }
    arch(841,410,80,196,234,1.017);
    arch(599,493,30,60,400,1.024);
    arch(1085,493,30,60,400,1.024);
    for (const x of [672,712,971,1010]) {
      const pole=(a,y)=>pos(x+15*Math.sin(a),y,1-.014*Math.cos(a));
      for(let i=-14;i<14;i++) {
        const a=i*Math.PI/28,b=(i+1)*Math.PI/28;
        quad(pole(a,305),pole(b,305),pole(b,515),pole(a,515),.971+.06*Math.cos(a+.42),.22);
      }
      box(x-19,289,x+19,305,.986,.035);
      box(x-18,510,x+18,519,.982,.034);
    }
    for(const x of [645,951]) {
      box(x,517,x+88,591,.986);
      box(x-5,590,x+92,615,.969);
      box(x-10,261,x+96,288,.979);
      box(x-14,194,x+103,240,.988);
      box(x+12,135,x+63,198,1.003);
    }
    box(724,162,959,235,1.012);
    box(606,210,1074,224,.978);
    for(const x of [489,1135]) {
      box(x,400,x+56,614,1.009);
      box(x-2,585,x+61,615,.983);
    }
    // 悬空环廊的内外缘、两侧声波屏。
    const rim=[[147,264,292],[244,173,265],[435,131,196],[665,84,144],[866,61,128],[1140,34,131],[1330,31,147],[1498,49,178],[1577,118,194]];
    rim.slice(1).forEach(([x,y,b],i) => {
      const [a,t,u]=rim[i];
      quad(pos(a,t,1.56),pos(x,y,1.56),pos(x,b,1.49),pos(a,u,1.49),1,1);
    });
    path(rim.slice(1,-1).map(([x,,b])=>[x,b-10,1.46]),7);
    for(let side=0;side<2;side++) {
      const screen = side ? [1650,1600,1537,1485,1447,1389,1344,1319,1302] : [66,149,201,248,302,333,360,374];
      const heights = side ? [380,351,376,394,416,451,474,494,505] : [354,310,360,395,430,461,479,500];
      for(let i=1;i<screen.length;i++) {
        const d=.71+.073*i;
        box(Math.min(screen[i-1],screen[i]),heights[i-1],Math.max(screen[i-1],screen[i]),570,d,.012,1,1);
      }
    }
    path([[776,941],[617,864],[345,782],[249,741],[346,698],[690,664],[470,643],[168,629],[338,593]],5.8);
    path([[1662,803],[1569,774],[1265,752],[1190,717],[1398,670]],4.1,1);
  } else if (west) {
    // 西门。门楣下的阶梯式转角、层层前出的石墩、翼墙和高架轨道。
    const jamb=[[742,316],[742,335],[735,335],[735,353],[728,353],[728,384],[723,384],[723,573]];
    solid([[673,170],[1014,166],[1014,573],...jamb.slice().reverse().map(([x,y])=>[1686-x,y]),...jamb,[673,573]],1.008,.145);
    box(683,154,1008,171,1.023);
    for (const [x,y,w] of [[432,266,82],[605,261,86],[996,252,94],[1193,254,100]]) {
      box(x+9,y,x+w-10,y+14,.995);
      box(x+4,y+12,x+w-4,384,.979);
      box(x,378,x+w,565,.969,.08,.99);
      box(x-3,556,x+w+4,574,.954);
    }
    box(624,211,705,565,.997);
    box(978,205,1065,567,.994);
    for (const x of [512,1091]) {
      box(x,304,x+104,385,1.032,.05);
      box(x,385,x+104,456,1.055,.048,.98);
      box(x,455,x+24,572,1.047,.061);
      box(x+80,455,x+104,572,1.047,.061);
    }
    for(const x of [407,1218]) box(x,538,x+76,576,.915);
    solid([[482,265],[643,229],[896,146],[1162,105],[1315,70],[1524,-8],[1508,10],[1336,89],[1165,130],[883,172],[630,247],[481,281]],1.83,.029,1,1);
    // 远处灯列在轨道前、门柱后，使用实际深度测试穿过门体的遮挡区。
    path([[494,271,1.78],[625,241,1.78],[755,201,1.78],[897,158,1.78],[1159,115,1.78],[1301,81,1.78],[1480,6,1.78]],7.1,0,true);
    for(const sign of [-1,1]) {
      const pane=(x,y,d)=>pos(836+x*sign,y,d);
      quad(pane(832,327,.66),pane(446,396,1.03),pane(500,558,1.02),pane(829,566,.66),1,1);
      quad(pane(853,-5,.78),pane(350,207,1.25),pane(660,245,1),pane(839,113,.78),1,1);
    }
    path([[683,940],[823,854],[1042,737],[880,682],[660,636],[771,596],[944,567]],4.7);
    path([[1670,682],[1285,655],[1022,631],[1055,605],[1174,596]],4,1);
  } else {
    // 新土木馆。围绕转角建立两张透视立面，再逐根布置遮阳翼板。
    function wall(x0,x1,y0,y1,b0,b1,d0,d1,count) {
      const at=(t,h,offset=0)=>pos(lerp(x0,x1,t),lerp(lerp(y0,y1,t),lerp(b0,b1,t),h),1/lerp(1/d0,1/d1,t)-offset);
      quad(at(0,0),at(1,0),at(1,1),at(0,1),.96,.6);
      for(let i=0;i<count;i++) {
        const t=i/count,s=t+.165/count;
        // 翼板根部固定，外缘随同一列的铰轴小幅转动。第三类表面标记外缘。
        const a=at(t,0), b=at(s,0,.039), c=at(s,1,.039), e=at(t,1);
        for(const p of [a,b,c,a,c,e]) surface(p,.82,p===b || p===c ? 3 : .22);
        quad(b,at(s+.045/count,0,.039),at(s+.045/count,1,.039),c,1.1,3);
      }
    }
    wall(34,565,563,375,703,704,2.04,1.35,28);
    wall(565,876,375,269,704,705,1.35,1.085,12);
    wall(876,1182,269,491,705,706,1.085,1.84,20);
    for(const [a,b,c] of [[375,269,490],[434,353,530],[494,433,565],[557,516,604]]) {
      solid([[568,a,1.30],[877,b,1.034],[877,b+13,1.034],[568,a+10,1.30]],0,.034,1.055);
      solid([[877,b,1.034],[1181,c,1.78],[1181,c+9,1.78],[877,b+13,1.034]],0,.034);
    }
    solid([[751,568],[877,551],[948,574],[948,703],[751,703]],1.041,.018,1,1);
    for(let i=0;i<6;i++) box(542-14*i,705+6*i,946+19*i,711+6*i,1.045-i*.009,.018);
    // 连廊玻璃单独标记，光带只在实际可见玻璃上出现，避开边框和桥下通道。
    solid([[1064,505,1.261],[1490,472,1.13],[1497,555,1.13],[1064,576,1.261]],0,.09,1,-1);
    solid([[1004,302,1.31],[1269,220,1.04],[1674,158,.86],[1674,228,.86],[1386,284,1],[1016,331,1.31]],0,.08,1,.93);
    solid([[0,348,1.33],[40,238,1.33],[598,39,.94],[912,139,1.12],[787,239,1.12],[699,213,1],[352,262,1.14]],0,.07,1,1);
    solid([[0,348,1.33],[351,262,1.14],[699,213,1],[787,239,1.12],[336,396,1.47],[163,409,1.46]],0,.04,.95,.45);
    solid([[747,86,1.31],[1077,16,1.01],[1505,62,1.25],[1331,145,1.34],[951,235,1.48],[912,140,1.34]],0,.071,1,1);
    for(const [x,y,a,b,w] of [[164,328,336,441,10],[279,291,347,432,12],[444,322,364,426,13],[787,244,912,140,7],[927,148,960,290,9],[1410,284,1465,404,9],[1524,261,1463,402,9],[1463,402,1510,513,13]]) {
      const n = Math.hypot(a-x,b-y), dx=(b-y)*w/n, dy=(x-a)*w/n;
      solid([[x-dx,y-dy],[x+dx,y+dy],[a+dx,b+dy],[a-dx,b-dy]],1.006,.04,1.03,.85);
    }
    path([[0,305,1.28],[204,222,1.12],[333,201,1.03],[489,125,.94],[560,77,.91]],4.8);
    path([[1065,546,1.24],[1272,528,1.14],[1481,506,1.08]],3.7,1);
    path([[1160,942],[1188,875],[1113,824],[877,794],[550,767],[198,748]],5.5);
  }

  if(!positions.every(Number.isFinite)) throw new Error("Invalid campus geometry: "+id);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute("finish",new THREE.Float32BufferAttribute(finish,2));
  const mesh=new THREE.Mesh(geo,new THREE.ShaderMaterial({
    uniforms:{plate:{value:texture},time,origin,pulse,ripple,base:{value:base}, isHall:{value:civil ? 1 : 0}},
    side:THREE.DoubleSide,
    vertexShader:`
      attribute vec2 finish;
      uniform float time,pulse;
      varying vec2 coating;
      varying vec3 world;
      void main(){
        world=position; coating=finish;
        vec3 moved=position;
        if(finish.y>2.5){
          float wave=position.x*.011-time*.82;
          float echo=pulse<0.?0.:sin(pulse*3.14-position.x*.009)*(1.-smoothstep(0.,3.,pulse));
          float angle=.032*sin(wave)+.052*echo;
          float arm=46.8;
          moved.x+=arm*sin(angle);
          moved.z-=arm*(1.-cos(angle));
          coating.y=.65+.3*sin(wave);
        }
        gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(moved,1.);
      }`,
    fragmentShader:`
      uniform sampler2D plate;
      uniform float base,time,pulse,isHall,ripple;
      uniform vec2 origin;
      varying vec2 coating;
      varying vec3 world;
      void main(){
        vec2 p=world.xy*(-1200./world.z)*vec2(1.,-1.)+vec2(700.,400.);
        vec2 px=(p-vec2(700.,0.))*941./800.+vec2(836.,0.);
        vec2 uv=px/vec2(1672.,941.);
        vec3 col=texture2D(plate,vec2(uv.x,1.-uv.y)).rgb*coating.x;
        if(coating.y<-1.5){
          float sunlight=mod(time*117.,1060.)+390.;
          float axis=px.x+.60*(px.y-402.)-sunlight;
          float inner=clamp((1.01-coating.x)*5.,0.,1.);
          float warmth=exp(-abs(axis)*.022)+.46*exp(-abs(axis-43.)*.13);
          col+=vec3(1.,.68,.28)*warmth*(.37+.28*inner);
          col*=1.-.095*exp(-abs(axis+58.)*.027);
        }else if(coating.y<-.95){
          float u=clamp((px.x-1064.)/429.,0.,1.);
          float h=(px.y-mix(505.,472.,u))/mix(71.,83.,u);
          float pane=13.*u;
          float windowMask=smoothstep(.035,.14,fract(pane))*(1.-smoothstep(.88,.97,fract(pane)))
            *smoothstep(.09,.21,h)*(1.-smoothstep(.73,.87,h));
          float pass=mod(time*3.8,24.)-3.;
          float flare=exp(-abs(floor(pane)-pass)*1.15);
          float streak=exp(-abs(pane+.68*h-pass-.76)*6.);
          col+=windowMask*(vec3(.25,.62,.94)*flare*.64+vec3(.92,1.,1.)*streak*.86);
        }else if(coating.y>1.5){
          float ground=smoothstep(base-14.,953.,px.y);
          col=mix(col,vec3(.022,.065,.132),.52*ground);
          float glint=sin(px.x*.041+time*.7+sin(px.y*.076+time*.4));
          col+=vec3(.025,.062,.08)*ground*pow(max(glint,0.),6.)*col.b;
          if(ripple>=0.){
            float delta=length((p-origin)*vec2(1.,2.45))-ripple;
            float edge=exp(-abs(delta)*.26)+.17*exp(-abs(delta)*.023);
            float afterglow=exp(-abs(delta+49.)*.11);
            col+=(vec3(.44,1.,.94)*edge+vec3(.92,.52,.22)*afterglow*.33)
              *(1.-smoothstep(650.,1520.,ripple))*.79;
          }
        }else if(coating.y>0.){
          vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
          float gloss=pow(1.-abs(dot(normal,normalize(cameraPosition-world))),2.);
          float band=fract((px.x+.42*px.y)*.00048-time*.074);
          float light=pow(max(0.,1.-abs(band-.5)*15.),2.);
          col+=vec3(.53,.87,1.)*coating.y*(.064*gloss+.135*light);
        }
        if(pulse>=0.){
          float r=length((p-origin)*vec2(.8,1.));
          float echo=exp(-abs(r-pulse*340.)*.025)*(1.-smoothstep(.6,3.1,pulse));
          col+=vec3(.18,.74,1.)*echo*(.085+abs(coating.y)*.085+isHall*.07);
        }
        gl_FragColor=vec4(col,1.);
      }`
  }));
  scene.add(mesh);
  // 稀疏悬浮微粒与沿实际空间轨迹前进的光点，共用一次绘制。
  let seed=137;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  for (let i=0;i<(west?46:civil?56:108);i++) dust.push({p:pos(60+random()*1550,240+random()*425,.48+random()*.34),phase:random()*6.28});
  // 近景萤火虫共享粒子绘制，每只保留四个渐隐的历史位置。
  const flies=Array.from({length:32},()=>{
    const y=438+random()*290;
    const home=point(45+random()*1310,y,Math.min(.24+random()*.31,ground(y)*.87));
    return {home,phase:random()*6.28,rate:.64+random()*.65,angle:random()*6.28,
      trail:Array.from({length:5},()=>home.clone())};
  });
  const size=dust.length+tracks.length*26+flies.length*5;
  const sparks=new THREE.BufferGeometry();
  const coords=new THREE.BufferAttribute(new Float32Array(size*3),3);
  const values=new THREE.BufferAttribute(new Float32Array(size*3),3);
  sparks.setAttribute("position",coords);
  sparks.setAttribute("power",values);
  const stars=new THREE.Points(sparks,new THREE.ShaderMaterial({
    transparent:true,depthTest:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{ratio:{value:1}},
    vertexShader:`
      attribute vec3 power;
      varying vec2 light;
      uniform float ratio;
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=power.x*ratio;
        light=power.yz;
      }`,
    fragmentShader:`
      varying vec2 light;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(mix(vec3(.21,.83,1.),vec3(1.,.76,.41),light.y),light.x*(exp(-32.*r*r)+.36*max(0.,1.-r)));
      }`
  }));
  stars.frustumCulled=false;
  scene.add(stars);
  const sample = new THREE.Vector3(), target=new THREE.Vector3();
  let gathering=0;
  return {ground, update(t,pixelRatio,flash,age,radius,listener,dt) {
    time.value=t;
    ripple.value=radius;
    pulse.value=flash && age<3.1 ? age : -1;
    if(flash) origin.value.set(flash.x,flash.y);
    stars.material.uniforms.ratio.value=pixelRatio;
    let k=0;
    for(const {p,phase} of dust) {
      const a=t*.53+phase;
      coords.setXYZ(k,p.x+Math.sin(a)*6,p.y+Math.cos(a*.7+phase)*9,p.z);
      values.setXYZ(k++,5+phase, .52+.42*Math.cos(a*2.4),phase>4 ? 0:1);
    }
    for(const {curve,seconds,color,rail} of tracks) for(let j=0;j<26;j++){
      const segment=Math.floor(j/6), lamp=j%6;
      const u=rail ? (t/seconds+1.065-segment*.028-lamp*.0023)%1 : (t/seconds+.45-j*.003)%1;
      curve.getPointAt(u,sample);
      coords.setXYZ(k,sample.x,sample.y,sample.z);
      const fade=Math.min(1,u*16,(1-u)*16);
      if(rail) {
        values.setXYZ(k++,j===0?36:lamp===0?19:10,(lamp===0?1.44:.68)*fade,segment===4?1:.16);
      } else values.setXYZ(k++,j===0?28:11,(1-j/26)*fade,color);
    }
    if(dt!==null) {
      const energy=listener?.level || 0;
      gathering=THREE.MathUtils.damp(gathering,listener ? 1 : 0,listener ? 4 : 2.1,dt);
      for(const fly of flies) {
        const {home,phase,rate,trail}=fly;
        const depth=-home.z/focal;
        const a=phase+t*rate;
        target.set(home.x+depth*(45*Math.sin(a)+17*Math.sin(2.2*a)),
          home.y+depth*(29*Math.cos(a*.86)+14*Math.sin(a*1.4)),home.z+depth*32*Math.cos(a*.67));
        if(listener) {
          fly.angle+=dt*rate*(1.5+energy*3.3);
          const r=listener.radius*(1.08+.51*rate+.24*Math.sin(2*a)+.38*energy);
          sample.set(Math.cos(fly.angle)*r,Math.sin(fly.angle)*r*.79+.26*r,
            .66*r*Math.sin(fly.angle+phase)).add(listener.center);
          target.lerp(sample,gathering);
        }
        const focus=clamp(1-Math.abs(depth-.35)*3,.32,1);
        const size=15+7*(1-focus)+8*gathering+energy*6;
        const power=(.81+.34*Math.sin(a*3.4)+gathering*.52+energy*.79)*focus;
        for(let j=0;j<trail.length;j++) {
          const p=trail[j];
          p.lerp(j ? trail[j-1] : target,1-Math.exp(-dt*(j ? 19 : listener ? 6*rate : 2.4*rate)));
          coords.setXYZ(k,p.x,p.y,p.z);
          values.setXYZ(k++,size*(1-j*.135),power*(j ? .32-j*.055 : 1),phase>3.3 ? .08 : .95);
        }
      }
    }
    sparks.setDrawRange(0,k);
    coords.needsUpdate=values.needsUpdate=true;
  }};
}
