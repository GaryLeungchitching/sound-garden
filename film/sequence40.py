"""40s master edit. The original timeline and sound mix remain independent."""
from pathlib import Path
import sys,subprocess as sp
from PIL import Image
import numpy as np
import visuals as v, sequence as film, light, exhibit
from visuals import S,put,ctx,gl,base,read
from sequence import title, wash,stamp,src,ff
# Let the waveform breathe with the second spoken sentence too, before it becomes a seed.
intro40=light.field.replace('float tail=(1.-S(2.42,3.06,T));','''float tail=1.-S(2.42,2.91,T);
  if(T>2.651){
    float late=texture(speech,vec2(clamp((T-2.825)/1.881,.0,1.),.5)).r;
    env=late*.63;
    tail=.31*(1.-S(2.65,2.90,T))+.52*S(2.82,3.08,T)*(1.-S(4.13,4.68,T));
  }''').replace('T<4.85','T<5.85').replace('3.62,4.32','4.62,5.32').replace('T>3.55&&T<14.','T>4.55&&T<15.').replace('3.59,4.2,T','4.59,5.2,T').replace('4.85,5.64,T','5.85,6.64,T').replace('T-4.02','T-5.02').replace('S(4.2,5.2,T)','S(5.2,6.2,T)').replace('S(4.,5.,T)','S(5.,6.,T)').replace('S(4.,6.,T)','S(5.,7.,T)').replace('S(3.8,5.4,T)','S(4.8,6.4,T)')
narr=np.load(base/'fleeting.npy')
a=np.array([s.std() for s in np.array_split(narr,96)])
after=ctx.texture((96,1),1,((a/a.max())**.66).astype('f').tobytes(),dtype='f4')
after.repeat_x=False
secondprog,secondquad=v.quad(intro40.replace('#define T time','uniform float voiceTime;\n#define T voiceTime'))
realprog,realquad,realtrack=v.fs,v.drawbg,v.track
def opening(frame):
    t=frame/30.
    film.t=t
    put(secondprog,voiceTime=t)
    v.fs,v.drawbg=secondprog,secondquad
    v.track=realtrack if t<=2.651 else after
    v.render(t if t<=4.13 else 4.13)
    v.fs,v.drawbg,v.track=realprog,realquad,realtrack
    title('2026   清华 · 二校门',960,255,40,.04,2.73,bold=False,space=4,color=(.81,.85,.94),rise=7)
    title('今天，是我第一次走进清华。',960,826,56,.19,2.74,bold=False,space=1)
    if t<.15:wash(1.-S(0.,.15,t))
    title('声音，',732,405,94,2.69,4.99,fade=.24,space=-2)
    title('转瞬即逝。',1098,405,94,3.47,4.99,fade=.25,space=-2)
    return v.final
def garden(frame):
    film.t=t=frame/30.
    if t<24.30:
        film.imageScene(3,src('captures/west-gate.png'),1.+.08*(t-23.7))
    elif t<24.90:
        film.imageScene(3,src('captures/new-civil.png'),1.+.08*(t-24.3))
    else:
        f=frame-747
        q=S(24.9,26.4,t)
        film.imageScene(3,film.movie.frame(min(89,int(f*89/62))),1.0+.32*(1.-q),(.5,.5+.095*(1.-q)))
    title('一人，一朵花。',960,940,75,22.94,24.88,fade=.20)
    title('我们，一座花园。',960,922,78,24.93,27.,fade=.21,out=.17)
    wash(.86*S(26.73,27.,t))
    return v.final
signature=light.common+"""
void main(){
 vec2 xy=(uv-.5)*vec2(1.7777778,1.);
 float d=length(xy-vec2(0,.12));
 float m=T-36.84;
 float phase=S(.0,1.46,m);
 vec3 col=vec3(.002,.005,.013);
 float energy=.4*S(33.,34.,T)+.55*exp(-abs(m-.43)*3.7)+.44*exp(-abs(m-1.36)*3.7);
 vec3 aqua=mix(vec3(.47,.94,.97),vec3(.54,.65,1.),uv.x);
 col+=glow(6.7*d)*aqua*energy*.26;
 col+=glow(6.7*length(xy-vec2(.35*phase-.14,-.1)))*vec3(.18,.26,.51)*energy*.147;
 float ring=glow(210.*abs(d-.064-m*.225))*glow(2.63*m)*S(-.01,.145,m);
 col+=aqua*ring*.36;
 for(int i=0;i<2;i++){
   float j=float(i);
   vec2 st=xy*(26.+j*38.)+vec2(.13*sin(T*.45),-.19*T*(1.+j));
   float lum=hash(floor(st));
   float r=length(fract(st)-.19-.62*vec2(hash(floor(st)+55.),hash(floor(st)-33.)));
   col+=exp(-r*(63.+45.*lum))*aqua*lum*lum*(.18+.11*sin(lum*61.+T*2.));
 }
 col+=.004*(hash(gl_FragCoord.xy+T)-.5);
 frag=vec4(col,1.);
}
"""
spg,markplane=v.quad(signature)
def close(frame):
    film.t=t=frame/30.
    v.final.use()
    ctx.disable(gl.DEPTH_TEST|gl.BLEND)
    put(spg,time=t);markplane.render(vertices=3)
    q=S(33.,33.89,t)
    m=S(36.53,37.40,t)
    stamp(src('captures/mark.png'),960,412.-54*m,1.-(1.-q)**3,.233+.097*(1.-q)+.038*m,angle=.69*(1.-q))
    title('让每一种声音，',960,619,76,33.40,36.95,fade=.39,out=.34,space=1.5)
    title('在未来相遇。',960,735,76,34.68,36.95,fade=.45,out=.34,space=1.5,color=(.68,.907,1.))
    # Weight the two pairs of syllables independently.
    for i,c in enumerate('声生未来'):
        when=(36.99,37.32,38.15,38.46)[i]
        amt=S(when,when+.41,t)
        x=960+(i-1.5)*(188+4*S(37.,39.55,t))
        title(c,x,617,175,when,40.53,fade=.4,rise=20,scale=.968+.032*amt)
    wash(S(39.44,40.,t))
    return v.final
def edit(frame):
    if frame<154:return opening(frame)
    if frame<450:return film.compose(frame-30)
    if frame<711:return exhibit.insert(frame)
    if frame<810:return garden(frame)
    if frame<990:return film.compose(frame-210)
    return close(frame)
def closehandles():
    exhibit.record.stop()
    exhibit.bloom.stop()
    if film.movie.reader:
        if film.movie.reader.poll() is None:film.movie.reader.terminate()
        film.movie.reader.wait()
def build():
    name=base/'picture40.mp4'
    cmd=[ff,'-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1920x1080','-r','30','-i','-','-vf','vflip,scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p','-an','-c:v','libx264','-preset','fast','-crf','15','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-threads','10',str(name)]
    with sp.Popen(cmd,stdin=sp.PIPE) as enc:
        for frame in range(1200):
            fb=edit(frame)
            enc.stdin.write(fb.read(components=3,alignment=1))
            if frame%90==0:print('Frame',frame,flush=True)
        enc.stdin.close()
        if enc.wait():raise RuntimeError('Encoding error')
    sp.run([ff,'-v','error','-y','-i',str(name),'-i',str(base/'mix40.wav'),'-map','0:v:0','-map','1:a:0','-c:v','copy','-af','alimiter=limit=0.855:level=false:latency=1:attack=5:release=100','-c:a','aac','-b:a','256k','-ar','48000','-movflags','+faststart','-metadata','title=声生未来','-metadata','comment=Sound in Bloom / 40s',str(base.parent/'声生未来_40秒宣传片.mp4')],check=True)
if __name__=='__main__':
    try:
        if 'build' in sys.argv:build()
        else:
            times=[2.38,3.26,3.95,4.5,4.92,5.17,5.94,7.29,23.63,24.54,25.38,26.4,34.36,35.74,37.78,39.3]
            for part in range(2):
                sheet=Image.new('RGB',(1120,1260))
                for j,tt in enumerate(times[part*8:part*8+8]):
                    im=read(edit(round(30*tt))).resize((560,315),Image.Resampling.LANCZOS)
                    sheet.paste(im,(560*(j%2),315*(j//2)))
                sheet.save(base/f'director{part}.jpg',quality=94)
    finally:closehandles()
