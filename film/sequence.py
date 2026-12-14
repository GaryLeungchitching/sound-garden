import visuals as v, light, numpy as np,sys,subprocess as sp
from PIL import Image,ImageDraw,ImageFont
from functools import lru_cache
from math import sin,cos,pi
from pathlib import Path
from visuals import ctx,put,S,gl,base,read,W,H
ff=str(next(Path.home().glob('AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_*/ffmpeg-*/bin/ffmpeg.exe')))
shot=light.common+"""
uniform sampler2D pic,second,mask;
uniform float mixVal,zoom;
uniform vec2 focus;
uniform int mode;
vec3 sparks(vec2 p){
 vec3 o=vec3(0.);
 for(int i=0;i<3;i++){
  float j=float(i);
  vec2 pos=p*(7.+j*4.)+vec2(sin(T*1.2+j)*.27,-T*(.37+j*.04));
  vec2 cell=floor(pos);
  float theta=hash(cell)*14.;
  vec2 d=fract(pos)-.17-.66*vec2(hash(cell+2.),hash(cell-1.));
  float r=length(d);
  o+=(.6+.41*cos(1.73*T+theta))*exp(-r*(40.+j*28.))*(.6*w+.7*warm)*(.9-hash(cell+5.)*.7);
 }
 return o;
}
void main(){
 vec2 q=vec2(uv.x,1.-uv.y);
 vec2 p=(q-.5)*vec2(1.77778,1.);
 vec2 x=focus+p*vec2(1.,zoom)/vec2(zoom,zoom);
 vec3 col;
 if(mode==1){
  vec2 z=focus+p*vec2(.9903,.89)/zoom;
  col=texture(pic,z).rgb;
  vec2 c=(z-vec2(.531,.748))*vec2(.899,1.);
  float m=T-14.04;
  col+=pulse(c,m*.43,390.)*glow(m*3.)*vec3(.25,.85,1.)*.86;
  col+=.12*glow(length(c)*19.)*vec3(.25,1.,.6);
  col*=mix(.79,1.06,S(.1,.62,q.y));
 }else if(mode==2){
  vec2 z=(q-.5)/zoom+focus;
  col=texture(pic,z).rgb;
  float k=length((z-vec2(.503,.537))*vec2(1.777,1.));
  col+=warm*(pulse(vec2(k,0.),(T-15.)*.49,253.)*.55+exp(-k*11.)*.26);
  col*=.97;
 }else if(mode==3){
  vec2 z=(q-.5)/zoom+focus;
  col=texture(pic,z).rgb;
  col*=1.-.76*S(.63,.98,q.y);
 }else if(mode==4){
  vec2 z=(q-.5)*vec2(.8333,1.)/zoom+.5;
  vec3 lakeCol=texture(pic,z).rgb;
  col=lakeCol*(.73+.21*S(.29,.73,q.y));
  col+=.36*sparks(p);
  float m=T-20.;
  float phase=S(.06,1.52,m);
  vec3 st=vec3(0.);
  float lengthp=length(p);
  float theta=atan(p.y,p.x);
  float id=floor((theta+PI)*93.);
  float seed=hash(vec2(id,5.));
  float d=fract(6.*phase+seed*7.);
  float radial=glow(abs(lengthp-(.08+.95*d))*(53.-45.*phase));
  st+=glow(abs(fract(theta*93.)-.5)*7.)*radial*seed*.9;
  col+=st*(.7*blue+.3*w)*sin(PI*phase);
  col+=glow(abs(T-21.46)*10.)*vec3(.24,.35,.54)*glow(lengthp*3.);
 }else{
  vec2 z=(q-.5)*vec2(.91,1.)/zoom+focus;
  col=texture(pic,z).rgb;
  vec2 c=(z-vec2(.5,.78))*vec2(1.96,1.);
  float d=length(c);
  col+=(pulse(vec2(d,0.),(T-21.9)*.26,120.)*.38+glow(d*6.)*.35)*(1.-S(22.,23.7,T))*warm;
  col+=.78*sparks(p)*S(.07,.53,q.y);
  col*=1.-.82*S(.64,.99,q.y);
  col*=1.-.62*(1.-S(.01,.26,q.y));
 }
 col*=1.-.145*dot(p,p);
 col+=.006*(hash(gl_FragCoord.xy+sin(T))-.5);
 frag=vec4(col,1.);
}
"""
ps,screen=v.quad(shot)
def textureOf(im):
 src=im.convert('RGBA')
 tx=ctx.texture(src.size,4,src.tobytes())
 tx.repeat_x=tx.repeat_y=False
 return tx
@lru_cache(None)
def src(name):
 return textureOf(Image.open(base/name))
vs="""
#version 330
uniform vec2 center,sz;
uniform float angle;
out vec2 uv;
void main(){
 uv=vec2((gl_VertexID&1),gl_VertexID>>1);
 vec2 p=(uv-.5)*sz;
 p=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p+center;
 gl_Position=vec4(p.x/960.-1.,1.-p.y/540.,0.,1.);
}
"""
fs="""
#version 330
uniform sampler2D image;
uniform float opacity,grad;
uniform vec3 tint;
in vec2 uv;
out vec4 frag;
void main(){
 vec4 p=texture(image,uv);
 vec3 col=mix(tint,mix(vec3(1.,.77,.46),vec3(1.,.49,.74),uv.x),grad);
 frag=vec4(col*p.rgb,p.a*opacity);
}
"""
pg=ctx.program(vertex_shader=vs,fragment_shader=fs)
box=ctx.vertex_array(pg,[])
@lru_cache(100)
def caption(txt,sz,bold,spacing,face):
 f='C:/Windows/Fonts/'+(face or ('msyhbd.ttc' if bold else 'msyh.ttc'))
 font=ImageFont.truetype(f,sz*2)
 adv=[font.getlength(c)+spacing*2 for c in txt]
 im=Image.new('RGBA',(int(sum(adv)+sz*3),int(sz*3.6)),(255,255,255,0))
 a=ImageDraw.Draw(im);x=sz/2
 for c,off in zip(txt,adv):
  a.text((x,sz*2.7),c,fill='white',font=font,anchor='ls');x+=off
 bb=im.getbbox()
 im=im.crop((max(0,bb[0]-4),max(0,bb[1]-4),bb[2]+4,bb[3]+4))
 return textureOf(im)
def stamp(tx,x,y,a,ratio=1,color=(1,1,1),grad=0,angle=0):
 if a<=.002:return
 tx.use(0);ctx.enable(gl.BLEND);ctx.blend_func=gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA
 put(pg,image=0,opacity=a,center=(x,y),sz=(tx.width*ratio,tx.height*ratio),grad=grad,tint=color,angle=angle)
 box.render(gl.TRIANGLE_STRIP,vertices=4);ctx.disable(gl.BLEND)
def title(txt,x,y,size,start,end,**opts):
 if t<start or t>=end:return
 r=opts.get('fade',.29);j=S(start,start+r,t)
 a=j*(1-S(end-opts.get('out',.2),end,t))*opts.get('alpha',1)
 tx=caption(txt,size,opts.get('bold',True),opts.get('space',0),opts.get('face',''))
 scale=.5*opts.get('scale',1)
 if opts.get('left'):x+=tx.width*scale*.5
 y+=opts.get('rise',18)*(1.-j)
 stamp(tx,x,y,a,scale,opts.get('color',(1.,1.,1.)),opts.get('grad',0))
def imageScene(mode,tx,zoom=1,focus=(.5,.5)):
 v.final.use();ctx.disable(gl.DEPTH_TEST|gl.BLEND);tx.use(0)
 put(ps,mode=mode,pic=0,zoom=zoom,focus=focus,time=t)
 screen.render(vertices=3)
white=textureOf(Image.new('RGBA',(1,1),'white'))
def wash(amp,col=(0.,0.,0.)):
 if amp>.001:stamp(white,960,540,amp,2000,col)
def anim(a,b,c,d):
 return S(a,b,t)*(1-S(c,d,t))
garden=Path(base/'captures/old-gate-bloom.mp4')
class Movie:
 def __init__(self):self.start=-1;self.reader=None;self.tex=ctx.texture((W,H),3)
 def frame(self,i):
  if self.start<0 or i<self.start:
   if self.reader:self.reader.kill()
   self.reader=sp.Popen([ff,'-v','error','-i',str(garden),'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=sp.PIPE)
   self.start=0
  while self.start<=i:
   pack=self.reader.stdout.read(W*H*3)
   self.start+=1
  self.tex.write(pack)
  return self.tex
movie=Movie()
def compose(frame):
 global t
 t=frame/30.
 if t<14 or t>=26:
  v.render(t)
  if t<4.25:
   title('2026   清华 · 二校门',960,255,40,.04,2.73,bold=False,space=4,color=(.81,.85,.94),rise=7)
   title('今天，是我第一次走进清华。',960,826,56,.19,2.74,bold=False,space=1)
   title('声音，转瞬即逝。',960,405,94,2.66,4.11,fade=.24,space=-2)
  if 4.14<t<7:
   title('如果，',147,426,94,4.27,6.98,left=True)
   title('它能开花呢？',147,562,102,4.83,6.98,left=True,grad=1)
  if 7<=t<11:
   if t<9:head,verb,at='响度，','决定大小。',7
   else:head,verb,at='基频，','赋予色彩。',9
   title(head,159,345,98,at,at+1.985,left=True,fade=.18,out=.14)
   title(verb,159,472,106,at+.35,at+1.985,left=True,fade=.24,out=.14,grad=1 if at==9 else 0,color=(.72,.85,1.))
  if 11<=t<14:
   title('每一次起伏，',134,446,95,11.12,13.94,left=True)
   title('都有迹可循。',134,573,95,11.65,13.94,left=True)
  if t>=26:
   q=S(26.,26.83,t)
   logo=src('captures/mark.png')
   stamp(logo,960,339,1-(1-q)**3,.26+.13*(1-q),angle=.69*(1.-q))
   title('声生未来',960,559,143,26.19,30.08,space=6,fade=.49)
   title('让每一种声音，在未来相遇。',960,747,56,26.73,30.08,space=2,bold=False,color=(.84,.91,1.),fade=.5)
   wash(S(29.61,30.,t))
  if t<.15:wash(1.-S(0.,.15,t))
  if 13.84<t<14:wash(.27*S(13.84,14,t),(.96,.84,1.))
 elif t<15:
  q=S(14,14.87,t)
  imageScene(1,src('../声生未来_实体展示_无花灯版.png'),2.71-.89*q,(.526-.026*q,.747-.063*q))
  wash(.26*(1-S(14,14.14,t)),(.96,.84,1.))
 elif t<16:
  zoom=1.004+.045*(t-15.)+.63*S(15.68,16.09,t)
  imageScene(2,src('captures/map.png'),zoom,(.5,.5+.028*S(15.72,16.,t)))
  title('© OpenStreetMap contributors',1662,1026,23,15.,16.,bold=False,face='segoeui.ttf',fade=.05,out=.05,rise=0)
 elif t<20:
  if t<16.5:imageScene(3,src('captures/west-gate.png'),1.+.08*(t-16),(.5,.5))
  elif t<17:imageScene(3,src('captures/new-civil.png'),1.+.08*(t-16.5),(.5,.5))
  else:
   q=S(17,18.83,t)
   imageScene(3,movie.frame(frame-510),1.0+.41*(1-q),(.5,.5+.116*(1.-q)))
  title('一人，一朵花。',960,917,78,16,17.92,fade=.19,out=.13)
  title('我们，一座花园。',960,917,78,17.93,20,fade=.21,out=.17)
  wash(.86*S(19.73,20.,t))
 elif t<22:
  i=frame-600
  lake=textureOf(Image.open(base/f'captures/lake{i}.jpg'))
  imageScene(4,lake,1.13-.12*S(20,22.,t));lake.release()
  year=round(2026+134*S(20.21,21.43,t))
  title(str(year),960,307,243,20.,22.,face='segoeuib.ttf',space=-6,fade=.16,out=.15,scale=.92+.13*S(20,21.64,t))
  title('同一座门。跨越 134 年的相遇。',960,871,60,20.42,22.03,fade=.26,out=.2)
  wash(.28*(1.-S(20.,20.18,t)))
  wash(.46*S(21.8,22.,t),(1.,.76,.55))
 else:
  q=S(22,26.,t)
  imageScene(5,src('../声生未来_2160清华未来花园_二校门版.png'),1.19-.181*q,(.519-.019*q,.555-.055*q))
  title('2160   清华 · 二校门',960,104,40,22.,25.88,bold=False,space=4,fade=.22)
  title('今天，是我第一次走进清华。',960,923,58,22.,24.67,bold=False,fade=.22)
  title('我也是。',960,923,65,24.73,25.99,fade=.17)
  wash(.46*(1.-S(22,22.35,t)),(1.,.76,.55))
  wash(S(25.66,26.,t))
 return v.final
if __name__=='__main__':
 if len(sys.argv)>1 and sys.argv[1]=='build':
  name=base/'picture.mp4'
  cmd=[ff,'-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1920x1080','-r','30','-i','-','-vf','vflip,scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p','-an','-c:v','libx264','-preset','fast','-crf','15','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-threads','10',str(name)]
  with sp.Popen(cmd,stdin=sp.PIPE) as enc:
   for frame in range(900):
    f=compose(frame)
    enc.stdin.write(f.read(components=3,alignment=1))
    if frame%60==0:print('frame',frame,flush=True)
   enc.stdin.close()
   if enc.wait():raise RuntimeError("Encoding error")
 else:
  times=[.9,3.3,4.7,5.7,6.56,7.65,8.63,10.36,12.63,14.1,14.93,15.35,16.27,16.73,17.24,18.83,20.2,21.57,23.31,25.42,26.5,28.55]
  for k in range(0,len(times),8):
   sheet=Image.new('RGB',(1120,315*4))
   for j,tt in enumerate(times[k:k+8]):
    im=read(compose(round(tt*30))).resize((560,315),Image.Resampling.LANCZOS)
    sheet.paste(im,(560*(j%2),315*(j//2)))
   sheet.save(base/f'check{k}.jpg',quality=94)
