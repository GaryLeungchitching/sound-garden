import * as THREE from "./assets/three-0.170.0/three.module.min.js";
import {point} from "./声音花园_空间模型.js?v=concert-1";
import {gust} from "./声音花园_风与声.js";

const {sin, cos, PI, pow} = Math;
const turn = PI*2;
const v = (x,y,z) => new THREE.Vector3(x,y,z);
const color = rgb => new THREE.Vector3(...rgb).multiplyScalar(1/255);
const smooth = THREE.MathUtils.smoothstep;

// 一朵花的全部曲面合为一个网格。uv.x 从瓣根到瓣尖，uv.y 横穿花瓣。
// 原有的 32 段声纹分别决定瓣脉沿途的粗细、亮度和弯曲。
function petals(form,bins) {
  const positions=[],indices=[],uv=[],signature=[];
  function patch(n,m,layer,shape) {
    const start=positions.length/3;
    for(let i=0;i<=n;i++) {
      const t=i/n;
      const bin=bins?.[Math.round(t*(bins.length-1))];
      for(let j=0;j<=m;j++) {
        const s=j*2/m-1;
        positions.push(...shape(t,s));
        uv.push(t,s);
        signature.push(bin?.[0] ?? .34,bin?.[1] ?? 0,layer);
        if(i && j) {
          const k=start+i*(m+1)+j;
          indices.push(k-m-2,k-1,k,k-m-2,k,k-m-1);
        }
      }
    }
  }
  const star=form==="star";
  if (form==="bells") {
    for (const side of [-1,0,1]) {
      const y=side ? .53 : .32;
      for(let i=0;i<7;i++) {
        patch(31,8,i%2*.32,(t,s)=>{
          const a=turn*(i+s*.58)/7;
          const r=.023+.218*pow(sin(t*2.44),.7)+.143*pow(t,5)-s*s*.044*t;
          return [side*(.475+.136*t)+r*cos(a),y-.85*t+.118*t*t*s*s-.04*sin(a),r*sin(a)+.038];
        });
      }
    }
  } else if (form==="cup") {
    for(let tier=0;tier<2;tier++) {
      for(let i=0;i<8;i++) patch(31,10,tier*.74,(t,s)=>{
        const a=(i+tier*.5)*turn/8;
        const r=(.055+.77*pow(t,.63)+.07*sin(t*PI))*(1-.38*tier);
        const w=s*(.038+.351*pow(sin(t*PI),.58));
        const z=r-.12*s*s*sin(t*PI);
        return [z*cos(a)-w*sin(a),-.59+1.39*t+.145*cos(2*a)*t-.11*s*s*t+.18*tier*t,z*sin(a)+w*cos(a)];
      });
    }
  } else {
    const tiers=star ? [[9,1,.196,.08],[9,.75,.147,.24],[6,.47,.102,.34]] :
      [[10,.98,.362,.07],[9,.796,.313,.225],[7,.56,.27,.32],[6,.325,.155,.395]];
    tiers.forEach(([count,length,width,rise],tier)=>{
      for(let i=0;i<count;i++) {
        const a=turn*(i+.46*tier)/count;
        patch(31,10,tier/3,(t,s)=>{
          const spread=star?pow(sin(PI*pow(t,.75)),1.06):pow(sin(PI*pow(t,1.36)),.58);
          const w=width*s*(.013+spread);
          const r=(.037+t*.963)*length*(1+.045*sin(i*7.7))-.04*s*s*t;
          const theta=a+t*(star ? .121 : .29);
          const z=rise*pow(t,.67)+.175*sin(PI*t)-.117*t*t+.135*s*s*spread+.064*sin(i*34)*t;
          return [r*cos(theta)-w*sin(theta),r*sin(theta)+w*cos(theta),z];
        });
      }
    });
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute("signature",new THREE.Float32BufferAttribute(signature,3));
  g.computeVertexNormals();
  return g;
}

const petalVertex=`
  attribute vec3 signature;
  varying vec2 st;
  varying vec3 face,eye,voice;
  uniform float opening,mode;
  uniform vec2 flutter;
  uniform float historyLevel[9];
  varying float wave;
  void main(){
    st=uv; voice=signature;
    vec3 p=position;
    if(mode<.5){
      // 从收拢的花苞向外翻开，保留每层花瓣不同的曲率。
      float folded=(1.-opening)*uv.x;
      p.xy*=1.-.78*folded;
      p.z+=folded*.62;
    }else p.xz*=.35+.65*opening;
    float travel=uv.x*8.;
    int k=min(7,int(travel));
    wave=mix(historyLevel[k],historyLevel[k+1],travel-float(k));
    // 保持瓣根贴着花托，卷动和细颤只传到薄的瓣缘。
    float flex=uv.x*uv.x*opening;
    p.x+=flex*(flutter.x+flutter.y*p.y);
    p.z+=flex*(flutter.y+flutter.x*p.x)*.85;
    face=normalMatrix*normalize(normal+vec3(-flex*flutter.x,flex*flutter.y,0.));
    vec4 at=modelViewMatrix*vec4(p,1.);
    eye=-at.xyz;
    gl_Position=projectionMatrix*at;
  }
`;
const petalColor=`
  uniform vec3 mainTint,flowTint,ice;
  uniform float energy,beat;
  varying float wave;
  varying vec2 st;
  varying vec3 face,eye,voice;
  void main(){
    float t=st.x, s=abs(st.y);
    vec3 n=normalize(face), view=normalize(eye);
    if(dot(n,view)<0.) n=-n;
    float rim=pow(1.-max(0.,dot(n,view)),2.6);
    float diffuse=.5+.5*dot(n,normalize(vec3(-.63,.76,.25)));
    float shine=pow(max(dot(n,normalize(view+vec3(-.48,.69,.29))),0.),33.);
    float edge=smoothstep(.91,1.,s)+smoothstep(.935,1.,t);
    float bend=st.y-voice.y*.34*sin(t*3.14159);
    float width=.02+voice.x*.093;
    float rib=abs(fract(bend*(2.4+1.5*t)+.5)-.5);
    float veins=(1.-smoothstep(width,width+max(.035,fwidth(rib)),rib))*(.16+voice.x*.71);
    float spine=exp(-abs(bend)*28.);
    float thread=pow(.5+.5*cos(bend*84.+t*2.),4.)*.031;
    vec3 tint=mix(mainTint,flowTint,smoothstep(.1,1.,t)*.86+.08*voice.z);
    vec3 saturated=pow(tint,vec3(1.54));
    float lit=clamp(1.21*diffuse-.31*s+.16*voice.z,.0,1.);
    vec3 col=mix(saturated*.5,saturated*1.13,lit);
    col+=tint*(.10+.16*t)+vec3(.016,.008,.051);
    col*=1.-.25*exp(-abs(s-.79)*10.);
    float caustic=pow(.5+.5*cos(dot(n,vec3(9.,4.,3.5))+energy*1.3),9.);
    col=mix(col,ice,clamp(.73*exp(-t*5.)+edge*.89+rim*.39+shine*.67+thread+.22*veins+.19*spine,0.,1.));
    col+=ice*(caustic*.105+energy*(1.-t)*.075+beat*.21);
    float filament=smoothstep(.78,.99,cos(6.28318*rim+10.*bend))*.19;
    col+=ice*wave*(veins*.83+spine*.8+edge*.24+filament+.24*exp(-t*3.));
    gl_FragColor=vec4(col,.971+.028*rim);
  }
`;

// 半透明的光晕和脚下的反光在空间中独立绘制，不接管网页的点击。
function lightPlane(uniforms,floor) {
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:`varying vec2 xy; void main(){
      xy=uv*2.-1.;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`
      varying vec2 xy;
      uniform vec3 mainTint,flowTint,ice;
      uniform float energy,beat,voiceLight,playPhase;
      void main(){
        float r=length(xy);
        if(r>1.) discard;
        `+(floor ? `
          float ring=exp(-abs(r-.31)*103.)+.62*exp(-abs(r-.415)*110.);
          float streak=exp(-abs(xy.x)*7.5-abs(xy.y)*1.55);
          float pool=exp(-r*r*5.8);
          float ripple=fract(.5*playPhase-r*2.);
          float echo=pow(max(0.,1.-abs(ripple-.5)*7.),2.)*(1.-smoothstep(.48,.96,r));
          vec3 col=mix(mainTint,flowTint,.55+.44*xy.x);
          col=mix(col,vec3(.018,.034,.084),.91*(1.-smoothstep(.20,.285,r)));
          col+=ice*(ring+streak*.74+beat*.52);
          col+=voiceLight*(ice*(echo+ring)+mainTint*.48);
          gl_FragColor=vec4(col,clamp((pool*.78+ring+streak*.42)*(1.+beat)+echo*voiceLight,0.,1.));
        ` : `
          vec3 tint=mix(flowTint,mainTint,.5+xy.x*.43);
          float halo=exp(-r*r*2.6)*(1.-smoothstep(.72,1.,r));
          gl_FragColor=vec4(tint*(.38+energy*.24+beat*.48+voiceLight*.58),halo*.80);
        `)+`
      }`
  }));
  mesh.renderOrder=floor ? 1 : 2;
  return mesh;
}

// 在真实地坪上投影，阴影轴由弯曲后花托坐标和入射光方向共同决定。
function contactShadow(uniforms) {
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(3.6,3.6),new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`varying vec2 xy; void main(){
      xy=position.xy;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`
      varying vec2 xy;
      uniform vec2 castTip;
      uniform float opening;
      void main(){
        float along=clamp(dot(xy,castTip)/max(.0001,dot(castTip,castTip)),0.,1.);
        float dist=length(xy-along*castTip);
        float stem=exp(-dist*dist/(.003+.018*along));
        vec2 offset=(xy-castTip)*vec2(1.23,1.85);
        float crown=exp(-dot(offset,offset)*2.3);
        float contact=exp(-dot(xy,xy)*16.);
        float alpha=contact*.56+opening*(stem*.49+crown*.51);
        gl_FragColor=vec4(.008,.025,.072,min(.83,alpha)*(1.-smoothstep(1.4,1.8,length(xy))));
      }`
  }));
  mesh.rotation.x=-PI/2;
  mesh.position.y=.011;
  return mesh;
}

function stemGroup(form,flip,leaves) {
  const group=new THREE.Group();
  const stemGlass=new THREE.MeshPhongMaterial({color:0x177578,specular:0xe8ffff,shininess:36,emissive:0x062c37});
  const glint=new THREE.MeshBasicMaterial({color:0xadfff3});
  function tube(list,r,material,parent=group) {
    const path=new THREE.CatmullRomCurve3(list);
    parent.add(new THREE.Mesh(new THREE.TubeGeometry(path,18,r,7,false),material));
  }
  const tip=form==="cup" ? .59 : 1;
  const spine=[v(0,0,0),v(.048*flip,.30*tip,.017),v(-.04*flip,.66*tip,.016),v(0,tip,0)];
  tube(spine,.043,stemGlass);
  tube(spine.map(p=>p.clone().add(v(-.01,0,.041))),.011,glint);
  if(form==="bells") {
    for(const side of [-1,0,1]) tube([v(0,.98,0),v(.15*side,1.52,0),v(.40*side,1.63,.012),v(.475*side,side?1.53:1.32,0)],.022,stemGlass);
  }
  // 叶片向两侧卷起，中央有一条凸起的中肋。
  for(const sign of [-1,1]) {
    const coords=[],indices=[],rib=[];
    const h=sign*flip===1 ? .124 : .045;
    for(let i=0;i<=18;i++) {
      const t=i/18,w=.15*sin(PI*t);
      const x=sign*.545*t, y=h+.48*t+.11*sin(PI*t);
      rib.push(v(x,y,.06*t));
      for(const s of [-1,0,1]) coords.push(x-w*s*.5*sign,y+w*s*.78-.055*s*s*sin(t*PI),.06*t+w*s);
      if(i>0) for(let j=0;j<2;j++) {
        const k=i*3+j;
        indices.push(k-3,k-2,k,k-2,k+1,k);
      }
    }
    const leaf=new THREE.BufferGeometry();
    leaf.setAttribute("position",new THREE.Float32BufferAttribute(coords,3));
    leaf.setIndex(indices);
    leaf.computeVertexNormals();
    const leafPivot=new THREE.Group();
    leafPivot.position.y=h;
    leaf.translate(0,-h,0);
    leafPivot.add(new THREE.Mesh(leaf,new THREE.MeshPhongMaterial({color:0x25a896,emissive:0x074048,specular:0xaaffef,side:THREE.DoubleSide})));
    tube(rib.map(p=>p.add(v(0,-h,0))),.009,glint,leafPivot);
    group.add(leafPivot);
    leaves.push(leafPivot);
  }
  return group;
}

export function createBloom(flower,ground) {
  const form=window.soundGardenForm(flower.flowerForm);
  const hash=[...String(flower.id)].reduce((value,c)=>(value*31+c.charCodeAt(0))>>>0,0);
  const d=ground(flower.y);
  const root=new THREE.Group(),head=new THREE.Group();
  root.position.copy(point(flower.x,flower.y,d));
  const anchorX=root.position.x;
  const radius=flower.size*flower.bloomScale*form.headRadius*.947;
  root.scale.setScalar(d*radius);
  const height=-form.bloomY*flower.stemRatio*flower.size/100/radius;
  const uniforms={
    mainTint:{value:color(flower.rgb)}, flowTint:{value:color(flower.flowRgb || flower.rgb)},
    ice:{value:color(flower.accentRgb || [255,250,221])}, energy:{value:1}, beat:{value:0},
    opening:{value:1},mode:{value:["cup","bells"].includes(form.id)?1:0},
    flutter:{value:new THREE.Vector2()},castTip:{value:new THREE.Vector2()},
    historyLevel:{value:new Float32Array(9)},voiceLight:{value:0},playPhase:{value:0}
  };
  const leaves=[],hearts=[],shaft=new THREE.Group(),shadow=contactShadow(uniforms);
  const stem=stemGroup(form.id,hash%2 ? 1:-1,leaves);
  const blossom=new THREE.Mesh(petals(form.id,flower.veinProfile?.bins),new THREE.ShaderMaterial({
    uniforms,vertexShader:petalVertex,fragmentShader:petalColor,transparent:true,side:THREE.DoubleSide
  }));
  blossom.renderOrder=3;
  const glow=lightPlane(uniforms,false);
  glow.scale.setScalar(1.28);
  glow.position.z=-.32;
  const pool=lightPlane(uniforms,true);
  pool.rotation.x=-PI/2;
  pool.scale.set(.98,1.18,1);
  pool.position.y=.022;
  head.add(blossom,glow);
  const centers = form.id==="bells"?[[-.61,-.30,.13],[0,-.5,.13],[.61,-.30,.13]] :
    [[0,form.id==="cup" ? .32 : 0,form.id==="cup"?0:.25]];
  const core=new THREE.MeshBasicMaterial({color:0xfff5b5});
  const gold=new THREE.MeshBasicMaterial({color:0xffbe3d});
  for(const [x,y,z] of centers) {
    const heart=new THREE.Mesh(new THREE.SphereGeometry(form.id==="bells" ? .078 : .133,16,10),core);
    heart.position.set(x,y,z);
    heart.renderOrder=4;
    hearts.push(heart);
    head.add(heart);
    const anthers=new THREE.InstancedMesh(new THREE.SphereGeometry(.024,6,4),gold,18);
    for(let j=0;j<18;j++) {
      const a=turn*j/18, r=(.154+.024*sin(a*5))*(form.id==="bells" ? .62 : 1);
      anthers.setMatrixAt(j,new THREE.Matrix4().makeTranslation(x+cos(a)*r,y+sin(a)*r,z+.064+.044*cos(a*3)));
    }
    head.add(anthers);
  }
  shaft.add(stem,head);
  root.add(shadow,pool,shaft);
  const angle=THREE.MathUtils.degToRad(hash%(2*form.turn+1)-form.turn);
  const phase=hash%271*.061;
  const neutral=new Float32Array(9);
  let phaseAtStop=0;
  return {root,head,id:flower.id,x:flower.x,y:flower.y,
    update(t,age,active,eyeX=0,frameX=0,levels=null,seconds=null,light=0,lean=0) {
    // 抵消侧移在不同纵深的投影差，花位、定位框和原有 SVG 热区始终同轴。
    root.position.x=anchorX+eyeX-frameX*d;
    const growth=smooth(age,0,.88);
    const opening=smooth(age,.42,1.65);
    const breath=.5+.5*sin(t*1.5+phase);
    uniforms.energy.value=breath;
    const gustAt=delay=>levels ? gust(t-delay,flower.x,d)*growth : 0;
    const stemWind=gustAt(0),leafWind=gustAt(.125),petalWind=gustAt(.245);
    const voice=levels?.[0] || 0;
    if(Number.isFinite(seconds)) phaseAtStop=seconds;
    uniforms.historyLevel.value=levels || neutral;
    uniforms.playPhase.value=levels ? phaseAtStop*3.2 : 0;
    uniforms.voiceLight.value=voice;
    uniforms.beat.value=Math.max(active ? .19 : 0,1-smooth(age,1.1,2.8),light);
    uniforms.opening.value=opening;
    // 整株以根为轴。茎先迎风，叶面翻转，花瓣再舒展，始终保留原点击范围。
    shaft.rotation.set(.032*stemWind,0,-.103*stemWind-.21*lean);
    for(let j=0;j<leaves.length;j++) {
      const side=j ? 1 : -1;
      leaves[j].rotation.set(leafWind*.19,side*leafWind*.23,-leafWind*.18+side*.044*petalWind);
    }
    uniforms.flutter.value.set(.044*petalWind,.035*petalWind*sin(7*t+phase));
    const y=height*growth, sx=-sin(shaft.rotation.z)*y, sy=cos(shaft.rotation.z)*y;
    uniforms.castTip.value.set(sx+.51*sy* cos(shaft.rotation.x),sy*(.49*cos(shaft.rotation.x)-sin(shaft.rotation.x)));
    stem.scale.y=height*Math.max(.001,growth);
    head.position.y=height*growth;
    head.scale.setScalar(Math.max(.001,opening*(1+.013*breath+.054*light)+.055*sin(opening*PI)));
    glow.scale.setScalar(1.28+.52*light);
    head.rotation.set((form.id==="cup" ? .32 : -.13)+petalWind*.072,
      (700-flower.x)*.00077+.082*sin(t*.66+phase)+.086*petalWind+.29*lean,
      angle+.024*sin(t*.88+phase)+.12*(stemWind-petalWind));
    pool.scale.x=.98+.11*uniforms.beat.value+.10*voice;
    core.color.setRGB(1,.8+.17*breath+.17*voice,.41+.32*breath+.51*voice);
    for(const heart of hearts) heart.scale.setScalar(1+voice*.52);
  }};
}
