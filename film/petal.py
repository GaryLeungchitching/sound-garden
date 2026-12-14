import numpy as np
from math import pi
def geometry():
 # High-resolution version of the four-tier rosette from 声音花园_立体花朵.js
 n,m=105,40
 collections=[]; tris=[]
 for k,(count,length,width,rise) in enumerate([(10,.98,.362,.07),(9,.796,.313,.225),(7,.56,.27,.32),(6,.325,.155,.395)]):
  for i in range(count):
   r=np.arange(n*m).reshape(n,m)[:-1,:-1].reshape(-1)+len(collections)*n*m
   tris.append(np.stack([r,r+m,r+1,r+1,r+m,r+m+1],1))
   u,v=np.mgrid[0:1:complex(n),-1:1:complex(m)].reshape(2,-1)
   collections.append(np.stack([u,v,u*0+k,u*0+i,u*0+2*pi*(i+k*.46)/count,u*0+length,u*0+width,u*0+rise],1))
 return np.concatenate(collections).astype('f'),np.concatenate(tris).astype('i')
vs=r"""
#version 330
in vec4 attr;
in vec4 param;
uniform float tm,opening,rot,tilt,scale;
uniform vec2 origin;
out vec3 local;
out vec3 world;
out vec3 normal;
out float ix;
const float pi=3.14159265;
vec3 petal(float t,float s){
  t=clamp(t,.0001,.9999);
  float i=attr.w, tier=attr.z;
  float spread=pow(max(.00001,sin(pi*pow(t,1.36))),.59);
  float w=param.z*s*(.016+spread);
  float r=(.037+t*.963)*param.y*(1.+.045*sin(i*7.7))-.04*s*s*t;
  float theta=rot+param.x+t*.29;
  float z=param.w*pow(t,.67)+.175*sin(pi*t)-.117*t*t+.135*s*s*spread+.064*sin(i*34.)*t;
  float op=smoothstep(.029*tier,.85+.048*tier,opening+.032*sin(i*35.+tm));
  float fold=(1.-op)*1.19;
  float orig=r;
  r=r*cos(fold)-z*sin(fold)*.35;
  z=z*cos(fold)+orig*sin(fold)+.038*sin(7.*s+i*4.5+tm)*pow(t,3.)+.061*pow(t,5.)*cos(2.8*s+tm*.9+i);
  w*=.45+.55*op;
  vec3 p=vec3(r*cos(theta)-w*sin(theta),r*sin(theta)+w*cos(theta),z);
  p.yz=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*p.yz;
  return p;
}
void main(){
 float u=attr.x,v=attr.y;
 vec3 p=petal(u,v);
 normal=normalize(cross(petal(u+.002,v)-petal(u-.002,v),petal(u,v+.002)-petal(u,v-.002)));
 float proj=3.8/(3.8-p.z);
 vec2 px=origin+scale*p.xy*proj;
 gl_Position=vec4(px/vec2(960.,540.),-p.z*.41,1.);
 local=attr.xyz;
 world=p; ix=attr.w;
}
"""
fs=r"""
#version 330
in vec3 local,world,normal;
in float ix;
out vec4 frag;
uniform float tm,sweep;
uniform vec3 tone,tone2;
uniform sampler2D analysis;
float sat(float a){return clamp(a,0.,1.);}
void main(){
 float u=local.x,v=local.y,k=local.z;
 vec3 n=normalize(normal);
 vec3 V=normalize(vec3(0.,0.,3.8)-world);
 if(dot(n,V)<0.)n=-n;
 float N=sat(dot(n,V));
 vec3 R=reflect(-V,n);
 float spe=pow(sat(dot(R,normalize(vec3(-.57,.61,.6)))),24.);
 float edge=pow(1.-N,2.7);
 float light=sat(.5+.5*dot(n,normalize(vec3(-.5,.74,.26))));
 float back=sat(.5+.5*dot(n,normalize(vec3(.9,-.8,.3))));
 float env=dot(R,normalize(vec3(.4,.8,-.37)));
 float spec=exp(-abs(env-.25)*25.)+.65*exp(-abs(env+.5)*65.);
 float fil=sin(dot(R,vec3(1.2,3.0,2.1))+.45*tm);
 vec3 irid=.52+.48*cos(vec3(1.4,2.5,4.1)+4.6*fil+1.8*world.z+v*.8);
 float shadow=1.-.36*exp(-3.*u);
 float line=min(1.-abs(v),(1.-u)*4.6);
 float aa=max(.0016,fwidth(line));
 float outline=1.-smoothstep(.001,.001+aa*1.25,line);
 float rim=exp(-abs(line)*16.);
 vec2 a=texture(analysis,vec2(.016+u*.968,.5)).rg;
 float bend=v-(a.g-.5)*.22*sin(u*3.14159)-.04*sin(u*6.+ix)*u;
 float q= bend*(4.1+u*1.6)+.2*sin(u*4.+bend*1.8);
 float q2=fract(q+.5)-.5;
 float ribs=exp(-abs(q2)*64./(.45+a.r*2.1));
 float fine=pow(.5+.5*cos(q*31.415926+.3*sin(u*34.)),9.);
 float spine=exp(-abs(bend)*110.);
 float travel=exp(-pow((u-sweep)*9.,2.));
 float moving=exp(-abs(fract(u*1.22+floor(q+.5)*.185+ix*.4-tm*.59)-.5)*41.);
 float glass=pow(.5+.5*cos(6.8*env+2.*v+ix+tm*.47),5.);
 vec3 hue=mix(tone,tone2,smoothstep(.14,1.,u)*.9+.03*k);
 vec3 highlight=mix(vec3(1.,.77,.52),vec3(.8,.88,1.),.5+.5*sin(1.7*ix+u*4.+tm*.42));
 vec3 col=(pow(hue,vec3(1.64))*(.23+.78*light+.27*glass+.12*k)+vec3(.004,.006,.04))*shadow;
 col+=irid*(.06+.24*glass+.24*edge)*(.3+u*.75);
 col+=vec3(.46,.58,1.)*(edge*.4+back*back*.09);
 col+=highlight*(spe*.8+spec*.34+edge*.17+rim*.35);
 col+=mix(hue,highlight,.5)*(.6+travel*2.)*(ribs*(.13+a.r*.54)+fine*.056+spine*.62);
 col+=highlight*(.85*outline+1.38*moving*ribs+travel*(.08+.3*rim));
 col+=vec3(1.,.53,.15)*exp(-u*6.)*(.65+.14*k);
 frag=vec4(col,1.);
}
"""
