from pathlib import Path
import sys,os,math
base=Path(__file__).resolve().parent
sys.path.insert(0,str(base/'lib'))
import moderngl as gl, numpy as np, petal,light
from PIL import Image
from math import pi,sin,cos
ctx=gl.create_standalone_context()
W,H=1920,1080
def tex(sz,fmt='f2'):
 t=ctx.texture(sz,4,dtype=fmt);t.repeat_x=t.repeat_y=False;return t
def quad(fs):
 p=ctx.program(vertex_shader=light.vquad,fragment_shader=fs)
 return p,ctx.vertex_array(p,[])
def put(p,**kv):
 for k,v in kv.items():
  if k in p:p[k].value=v
def plane(sz,dtype='f2'):
 c=tex(sz,dtype)
 return c,ctx.framebuffer([c])
fs,drawbg=quad(light.field)
bp,drawBlur=quad(light.blur)
post,drawPost=quad(light.post)
pet=ctx.program(vertex_shader=petal.vs,fragment_shader=petal.fs)
verts,inds=petal.geometry()
shape=ctx.vertex_array(pet,[(ctx.buffer(verts.tobytes()),'4f 4f','attr','param')],ctx.buffer(inds.tobytes()))
dp=ctx.program(vertex_shader=light.dustVs,fragment_shader=light.dustFs)
grains=ctx.vertex_array(dp,[(ctx.buffer(np.random.default_rng(2160).random((822,4)).astype('f').tobytes()),'4f','pos')])
hdr=ctx.framebuffer([ctx.renderbuffer((W,H),4,samples=4,dtype='f2')],ctx.depth_renderbuffer((W,H),samples=4))
source,main=plane((W,H))
t1,b1=plane((W//4,H//4));t2,b2=plane((W//4,H//4))
t3,b3=plane((W//12,H//12));t4,b4=plane((W//12,H//12))
ot,final=plane((W,H),'f1')
a=np.load(base/'intro.npy')
rms=np.array([np.std(s) for s in np.array_split(a,128)])
rms=(rms/rms.max())**.57
pitch=[]
for s in np.array_split(a,32):
 s=s[::4]
 corr=np.correlate(s,s,'full')[len(s)-1:]
 lag=np.argmax(corr[40:162])+40
 pitch.append((12000/lag-68)/240)
profile=np.array([rms.reshape(32,-1).mean(1),np.clip(pitch,.01,1.)]).T
track=ctx.texture((128,1),1,rms.astype('f').tobytes(),dtype='f4')
bins=ctx.texture((32,1),2,profile.astype('f').tobytes(),dtype='f4')
track.repeat_x=bins.repeat_x=False
def S(x,y,t):
 a=max(0,min(1,(t-x)/(y-x)));return a*a*(3.-2.*a)
def render(t):
 lv=.15+.85*S(7.37,8.64,t)
 hz=S(9.24,10.68,t)
 if t<7:
  q=S(4.13,5.85,t)
  org=(403*q,-10-34*q)
  scale=(451+24*sin(1.35*(t-4.5)))*S(4.16,5.67,t)
  rot=.34*(t-4.2)+.4*S(4.3,5.9,t)
  tilt=-.92+.52*S(4.2,6.65,t)
  opening=S(4.19,6.13,t)
  tone=(1.,.284,.122);tone2=(1.,.69,.98)
 elif t<11:
  org=(402.,-23.)
  scale=246+222*lv+18*sin((t-7)*1.2)
  tilt=-.54-.19*sin((t-7)*1.31)
  rot=.34-.237*(t-7)
  opening=1.
  palette=['ffdf49','ffac42','ff7156','ff539c','ff7ad7','ee91ff']
  def color(v):
   return tuple(np.interp(v,np.linspace(0,1,6),[int(c[i:i+2],16)/255. for c in palette]) for i in [0,2,4])
  tone=color(.10+.79*hz);tone2=color(.23+.79*hz)
 else:
  org=(535.+365*S(11,14.6,t),-55.+88*sin(t))
  scale=1210+201*(t-11.)
  tilt=.85-.48*S(11,14,t)
  rot=-.45-.19*(t-11.)
  opening=1.
  tone=(.91,.153,.34);tone2=(.59,.42,1.)
 if t>=26:org=(0.,0.)
 hdr.use();hdr.clear(0,0,0,1)
 ctx.disable(gl.DEPTH_TEST|gl.BLEND)
 track.use(0);put(fs,time=t,level=lv,frequency=hz,origin=org,speech=0)
 drawbg.render(vertices=3)
 if 4.14<t<14.:
  ctx.enable(gl.DEPTH_TEST)
  bins.use(0)
  put(pet,origin=org,scale=scale,rot=rot,tilt=tilt,opening=opening,tm=t,tone=tone,tone2=tone2,analysis=0,sweep=((t-11)*.49-.1 if t>=11 else ((t-5.4)*.64)%1.35-.19))
  shape.render()
  ctx.disable(gl.DEPTH_TEST)
  ctx.enable(gl.BLEND|gl.PROGRAM_POINT_SIZE)
  ctx.blend_func=gl.ONE,gl.ONE
  put(dp,origin=org,time=t,scale=scale)
  grains.render(gl.POINTS)
  ctx.disable(gl.BLEND)
 ctx.copy_framebuffer(main,hdr)
 for fb,ts,dx,dy in [(b1,source,4/W,0),(b2,t1,0,4/H),(b3,t2,16/W,0),(b4,t3,0,16/H)]:
  fb.use();ts.use(0);put(bp,pic=0,dir=(dx,dy));drawBlur.render(vertices=3)
 final.use()
 source.use(0);t2.use(1);t4.use(2)
 put(post,pic=0,halo=1,veil=2,time=t)
 drawPost.render(vertices=3)
 return final
def read(fb):
 return Image.frombytes('RGB',(W,H),fb.read(components=3,alignment=1),'raw','RGB',0,-1)
if __name__=='__main__':
 for t in [1.7,4.65,5.4,6.4,7.2,8.6,10.56,11.2,12.6,13.87]:
  im=read(render(t));im.resize((640,360)).save(base/f'look{t}.jpg',quality=92)
