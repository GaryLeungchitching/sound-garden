from pathlib import Path
import subprocess as sp, numpy as np, wave,sys
base=Path(__file__).resolve().parent
ff=str(next(Path.home().glob('AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_*/ffmpeg-*/bin/ffmpeg.exe')))
sr=48000
def raw(src,vfilter='anull',n=1):
 return np.frombuffer(sp.check_output([ff,'-v','error','-i',str(src),'-af',vfilter,'-ar',str(sr),'-ac',str(n),'-f','f32le','-']),dtype='<f4').copy()
def speak(clip,duration):
 v=base/'voice'/(clip+'.mp3')
 def read(speed):
  b=raw(v,f'highpass=f=72,equalizer=f=148:t=q:w=1.3:g=2.0,equalizer=f=2650:t=q:w=1.3:g=1.5,acompressor=threshold=0.085:ratio=2.0:attack=8:release=120,atempo={speed}')
  mask=np.where(abs(b)>.006)[0]
  return b[max(0,mask[0]-1800):mask[-1]+4000]
 b=read(1.0)
 speed=max(.99,len(b)/sr/duration)
 if speed>1.005:b=read(speed)
 b=b*(.127/np.sqrt(np.mean(b*b)))
 b=np.tanh(b*.98)
 b[:400]*=np.linspace(0,1,400)
 b[-1100:]*=np.linspace(1,0,1100)
 print(clip,'s',round(len(b)/sr,3),'speed',round(speed,2))
 return b
music=raw(base/'audio/score.wav','highpass=f=22,treble=f=2200:g=2.5',2).reshape(-1,2)
T=np.arange(len(music))/sr
voice=np.zeros_like(music)
duck=np.ones(len(music))
for pos,clip,dur,vol in [
 (.21,'intro_Yunxi',2.54,.94),(4.32,'if_Yunjian',2.36,1),(7.01,'level_Yunjian',1.83,1),(9.01,'pitch_Yunjian',1.82,1),
 (15.9,'one_Yunjian',1.74,1),(17.94,'us_Yunjian',1.88,1),
 (21.96,'intro_Yunxi',2.54,.93),(24.83,'reply_Xiaoxiao',.9,.98),(26.73,'tag_Yunjian',2.92,1)]:
 a=speak(clip,dur)
 if pos==.21:np.save(base/'intro.npy',a)
 p=int(pos*sr)
 a=a*vol
 voice[p:p+len(a)]+=a[:,None]
 for i,(delay,wet) in enumerate([(0.04,.042),(.089,.04),(.137,.026),(.208,.020),(.346,.012)]):
  idx=p+int(sr*delay)
  if pos==21.96:wet*=2.7
  voice[idx:idx+len(a),i%2]+=a[:len(voice[idx:idx+len(a)])]*wet
 duck=np.minimum(duck,np.interp(T,[pos-.20,pos,pos+len(a)/sr-.12,pos+len(a)/sr+.23],[1,.55,.55,1]))
mix=music*duck[:,None]*.92+voice
mix*=np.interp(T,[0,29.71,29.999],[1,1,0])[:,None]
print(np.max(abs(mix)))
with wave.open(str(base/'mix.wav'),'wb') as w:
 w.setnchannels(2);w.setframerate(sr);w.setsampwidth(2);w.writeframes((np.clip(mix,-.99,.99)*32000).astype('<i2').tobytes())
sp.run([ff,'-loglevel','error','-y','-i',str(base/'mix.wav'),'-ac','1','-b:a','64k',str(base/'mix.mp3')],check=True)
