"""Animated insert shots for the 40 second cut. A separate LCD plane carries the site."""
import numpy as np
import visuals as v, sequence as film, light
from visuals import ctx,gl,put,S,base,W,H
from sequence import src,ps,screen,title,wash,ff,stamp
from pathlib import Path
import subprocess as sp

def project(points):
    # World corners of the LCD projected through the taking lens. Return the
    # inverse projection so a video may be played on the display surface.
    matrix=[];values=[]
    for (x,y),(u,b) in zip(points,[(0,0),(1,0),(1,1),(0,1)]):
        matrix+=[[x,y,1,0,0,0,-x*u,-y*u],[0,0,0,x,y,1,-x*b,-y*b]]
        values+=[u,b]
    return np.r_[np.linalg.solve(matrix,values),1.].reshape(3,3)
corners=np.array([[722,88],[1591,36],[1572,534],[704,498]],float)/[1672,941]
proj=project(corners)
normal=np.array([[0.,0.],[1.,0.],[1.,1.],[0.,1.]])
clip=light.common+"""
uniform mat3 studio, display;
uniform sampler2D photograph, monitor;
uniform float speech, load, shade;
uniform int which;
vec2 uvFor(mat3 m,vec2 v){
 vec3 r=m*vec3(v,1.);
 return r.xy/r.z;
}
float sdf(vec2 u){vec2 a=min(u,1.-u);return min(a.x,a.y);}
float burst(float d,float age,float radius){
 return exp(-abs(d-radius-age*440.)*.148)*S(0.,.075,age)*(1.-S(.08,.52,age));
}
vec3 closeup(vec2 z,bool green){
 // Composited macro. In the camera space the plunger moves on the normal
 // of the acrylic plate. Its black socket stays fixed at tabletop level.
 vec2 dim=vec2(1672.,941.);
 vec2 xy=z*dim;
 vec2 C=green?vec2(823.,378.):vec2(831.,283.);
 vec2 R=green?vec2(222.,87.):vec2(126.,124.);
 float when=green?17.50:16.14;
 float age=T-when;
 float travel=S(-.17,.012,age)-S(.091,.305,age);
 vec2 offset=vec2(.15,green?29.:9.)*travel;
 vec2 drop=xy-offset;
 vec2 rd=(drop-C)/R;
 vec2 keyfoot=vec2(0,green?88.:20.);
 float socket=length((xy-C-keyfoot)/R);
 vec3 bed=texture(photograph,z).rgb;
 vec3 plunger=texture(photograph,drop/dim).rgb;
 float tip=green?(1.-S(777.,790.,drop.x))*(1.-S(422.,436.,drop.y)):S(914.,928.,drop.x)*S(280.,301.,drop.y);
 float hand=tip*S(.004,.092,plunger.r-plunger.b);
 float key=(1.-S(.986,1.014,length(rd)))*S(-.15,.05,plunger.b-plunger.r);
 float wall=(1.-S(.985,1.,socket))*S(-.05,.05,rd.y);
 float onSkin=green?(1.-S(770.,781.,xy.x))*(1.-S(418.,430.,xy.y)):S(908.,926.,xy.x)*S(277.,300.,xy.y);
 onSkin*=S(.02,.09,bed.r-bed.b);
 float ring=length((xy-C)/R);
 wall*=S(.082,.15,green?plunger.g-plunger.r:plunger.b-plunger.r);
 float body=max(max(key,wall),hand);
 if(green){
  // The grip, cosmetic edge and crown share a rigid contact plane.
  float palm=1.-S(0.,24.,drop.x-(206.-.51*(drop.y-478.)));
  float armY=312.+.158*max(0.,drop.x-229.);
  float upper=(1.-S(armY-47.,armY-9.,drop.y))*(1.-S(692.,773.,drop.x));
  float top=(1.-S(.98,1.52,abs(rd.x)))*(1.-S(0.,.22,rd.y));
  float side=(1.-S(.975,1.00,socket))*S(-.14,.07,rd.y);
  body=max(body,max(max(palm,upper),max(top,side)));
  body*=S(30.,79.,xy.y)*(1.-S(411.,445.,drop.y)*S(217.,255.,drop.x)*(1.-S(553.,588.,drop.x)));
 }else{
  float cuff=S(1057.,1158.,drop.x)*S(552.,741.,drop.y);
  float cap=(1.-S(.99,1.15,abs(rd.x)))*(1.-S(-.13,.08,rd.y))*S(76.,128.,drop.y);
  body=max(body,max(cap,cuff));
  body=max(body,onSkin);
  vec3 rim=texture(photograph,z+vec2(0.,.005)).rgb;
  body=max(body,S(903.,925.,xy.x)*S(253.,278.,xy.y)*S(.02,.08,rim.r-rim.b));
  body=max(body,S(875.,921.,drop.x)*S(224.,270.,drop.y)*(1.-S(979.,1024.,drop.x))*(1.-S(352.,410.,drop.y)));
 }
 vec3 col=mix(bed,plunger,body);
 float r=length((xy-C-keyfoot)*vec2(1.,R.x/R.y));
 vec3 tone=green?vec3(.31,1.,.88):vec3(.29,.69,1.);
 col+=tone*burst(r,age,green?236.:135.)*.73*(1.-hand);
 col+=tone*.22*travel*glow(length(rd)*.56)*(1.-hand);
 col+=tone*.23*exp(-abs(age)*8.)*exp(-abs(socket-1.)*3.)*(1.-hand);
 return col;
}
void main(){
 vec2 q=vec2(uv.x,1.-uv.y);
 vec2 z=uvFor(studio,q);
 vec3 col;
 if(which>=2){
  col=closeup(z,which==3);
 }else{
  col=texture(photograph,z).rgb;
  vec2 u=uvFor(display,z);
  float screen=sdf(u);
  if(screen>-.001){
    vec3 pixel=texture(monitor,u).rgb;
    vec3 desk=.953*pixel+vec3(.011,.015,.029);
    desk+=.026*exp(-5.*length(u-vec2(.16,.0)));
    desk*=.87+.13*S(.000,.014,screen);
    col=mix(col,mix(desk,pixel,load),S(-.0009,.0011,screen));
  }
  if(which==1){
   // Speech energy transmitted from the physical mic into the responding screen.
   vec2 pixel=z*vec2(1672.,941.);
   vec2 from=pixel-vec2(523.,410.);
   float u=from.x/179.;
   float profile=S(0.,.094,u)*(1.-S(.92,1.,u));
   float dy=from.y-(-62.*u+11.*sin(u*3.14));
   vec3 dye=mix(vec3(.27,.96,1.),vec3(.93,.82,.99),clamp(u,0.,1.));
   vec3 a=vec3(0.);
   for(int i=0;i<5;i++){
    float f=float(i)-2.;
    float y=(sin(19.*u-10.*T+.15*f)+.39*cos(28.*u-13.*T)+.13*f)*(.35+14.*speech)*sin(PI*u);
    float d=abs(dy-y);
    a+=dye*(.44*glow(d*1.14)+.066*glow(d*.19));
   }
   col+=a*profile*shade;
   col+=dye*.19*shade*glow(abs(dy)*.05)*profile;
  }
 }
 col*=1.-(.095*(1.-load))*dot(q-.5,q-.5);
 if(which==1) col*=1.-.82*S(.65,.957,q.y)*shade;
 col+=.003*(hash(gl_FragCoord.xy+T)-.5);
 frag=vec4(col,1.);
}
"""
shader,filmplane=v.quad(clip)
def sendmatrix(name,mat):
    shader[name].write(np.asarray(mat.T,dtype='f4').tobytes())
sendmatrix('display',proj)
class Projection:
    def __init__(self,name):
        self.path=base/name
        self.frame=-1;self.reader=None
        self.tex=ctx.texture((W,H),3)
        self.tex.repeat_x=self.tex.repeat_y=False
    def read(self,i):
        if not self.reader or i<self.frame:
            if self.reader:self.reader.kill()
            self.frame=-1
            self.reader=sp.Popen([ff,'-v','error','-i',str(self.path),'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=sp.PIPE)
        while self.frame<i:
            b=self.reader.stdout.read(W*H*3)
            if len(b)!=W*H*3:raise Exception((self.path,i,len(b)))
            self.frame+=1
            if self.frame==i:self.tex.write(b)
        return self.tex
    def stop(self):
        if self.reader:
            if self.reader.poll() is None:self.reader.terminate()
            self.reader.wait()
            self.reader=None
record=Projection('display/speak.mp4')
bloom=Projection('display/bloom.mp4')
voice=np.load(base/'talk.npy')
levels=np.array([s.std() for s in np.array_split(voice,60)])
levels=(levels/levels.max())**.64
def shot(t,which,video=None,zoom=1.,centre=(.5,.5),take=0.,black=0):
    v.final.use()
    ctx.disable(gl.DEPTH_TEST|gl.BLEND)
    still=src(('expo_wide.png','expo_wide.png','expo_button.png','expo_green.png')[which])
    if video is None:video=still
    pts=(normal-.5)/zoom+centre
    if take:
        # Reframe smoothly on the four corners of the monitor.
        pts=pts+(corners-pts)*take
    sendmatrix('studio',np.linalg.inv(project(pts)))
    still.use(0);video.use(1)
    lv=np.interp(t,18.56+np.arange(len(levels))*.0325,levels,left=0,right=0)
    put(shader,photograph=0,monitor=1,which=which,time=t,speech=lv,load=take,shade=black)
    filmplane.render(vertices=3)
def insert(frame):
    t=frame/30.;film.t=t
    if frame<476:
        p=S(14.85,16.14,t)
        shot(t,0,src('display/map.png'),1.014+.058*p,(.5+.028*p,.499-.027*p))
        wash(.26*(1-S(15,15.16,t)),(.96,.84,1.))
    elif frame<500:
        p=S(15.74,16.83,t)
        shot(t,2,zoom=1.135-.113*p,centre=(.5,.478+.021*p))
    elif frame<534:
        p=S(16.55,17.89,t)
        shot(t,3,zoom=1.023+.153*p,centre=(.5,.50-.021*p))
    elif frame<555:
        p=S(17.77,18.64,t)
        film.imageScene(3,src('display/choose.png'),1.54+.229*p,(.5,.50))
    elif frame<621:
        p=S(18.38,20.77,t)
        shot(t,1,record.read(frame-555),1.105-.081*p,(.545-.036*p,.461+.03*p),
             take=S(20.05,21.36,t),black=S(18.46,18.77,t)*(1.-S(20.3,20.66,t)))
        title('你好，未来的清华。',960,933,64,18.52,20.66,bold=False,fade=.21,out=.20,space=2)
    else:
        n=frame-621
        tx=bloom.read(min(n,89))
        if t<21.37:
            shot(t,0,tx,1.024,(.509,.491),take=S(20.05,21.36,t))
        else:
            q=S(21.49,23.74,t)
            film.imageScene(3,tx,1.+.57*q,(.5-.091*q,.5+.125*q))
            title('一人，一朵花。',960,940,75,22.94,24.88,fade=.20)
    return v.final
