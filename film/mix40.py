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
  filt='highpass=f=72,equalizer=f=148:t=q:w=1.3:g=2.0,equalizer=f=2650:t=q:w=1.3:g=1.5,acompressor=threshold=0.085:ratio=2.0:attack=8:release=120'
  if clip.startswith('logo'):
   filt='aresample=48000,asetrate=45500,aresample=48000,highpass=f=57,equalizer=f=122:t=q:w=1.0:g=3.6,equalizer=f=380:t=q:w=1.6:g=-1.6,equalizer=f=2450:t=q:w=1.2:g=2,acompressor=threshold=0.07:ratio=2.2:attack=6:release=115'
  b=raw(v,filt+f',atempo={speed}')
  mask=np.where(abs(b)>.006)[0]
  return b[max(0,mask[0]-1800):mask[-1]+4000]
 b=read(1.0)
 speed=.915 if clip.startswith('logo') else max(.99,len(b)/sr/duration)
 if abs(speed-1)>.015:b=read(speed)
 b=b*(.127/np.sqrt(np.mean(b*b)))
 b=np.tanh(b*.98)
 b[:400]*=np.linspace(0,1,400)
 b[-1100:]*=np.linspace(1,0,1100)
 print(clip,'s',round(len(b)/sr,3),'speed',round(speed,2))
 return b
music=raw(base/'audio/score40.wav','highpass=f=22,treble=f=2200:g=2.5',2).reshape(-1,2)
assert music.shape==(1920000,2)
T=np.arange(len(music))/sr
voice=np.zeros_like(music)
duck=np.ones(len(music))
for pos,clip,dur,vol in [
 (.21,'intro_Yunxi',2.54,.94),(2.825,'fleeting_Yunjian',1.91,1.0),(5.28,'if_Yunjian',2.36,1),
 (8.01,'level_Yunjian',1.83,1),(10.01,'pitch_Yunjian',1.82,1),
 (15.09,'press_Yunjian',2.76,1),(18.56,'talk_Xiaoxiao',2.15,.955),
 (22.96,'one_Yunjian',1.74,1),(24.94,'us_Yunjian',1.88,1),
 (28.96,'intro_Yunxi',2.54,.93),(31.83,'reply_Xiaoxiao',.9,.98),(33.66,'tag_Yunjian',2.92,1),
 (37.115,'logo4_Yunjian',2.29,1.075)]:
 a=speak(clip,dur)
 p=round(pos*sr)
 a=a*vol
 if clip.startswith('talk') or clip.startswith('fleeting') or clip.startswith('logo'):
  np.save(base/(clip.split('_')[0]+'.npy'),a)
 voice[p:p+len(a)]+=a[:,None]
 for i,(delay,wet) in enumerate([(0.04,.042),(.089,.04),(.137,.026),(.208,.020),(.346,.012)]):
  idx=p+int(sr*delay)
  if pos==28.96:wet*=2.7
  if clip.startswith('talk'):wet*=1.34
  if clip.startswith('logo'):wet*=1.9
  voice[idx:idx+len(a),i%2]+=a[:len(voice[idx:idx+len(a)])]*wet
 if clip.startswith('logo'):
  # A short, diffuse low-mid room tail for the last four syllables.
  rng=np.random.default_rng(2160)
  n=65536*4
  sec=np.arange(46080)/sr
  for ch in (0,1):
   ir=rng.normal(0.,1.,size=len(sec))*np.exp(-6.3*sec)*np.clip((sec-.045)/.035,0,1)
   ir=np.convolve(ir,np.hanning(14),'same')
   ir/=np.linalg.norm(ir)
   refl=np.fft.irfft(np.fft.rfft(ir,n)*np.fft.rfft(a,n),n)[:len(voice)-p]
   voice[p:,ch]+=refl*(.112*a.std()/refl.std())
 duck=np.minimum(duck,np.interp(T,[pos-.20,pos,pos+len(a)/sr-.12,pos+len(a)/sr+.23],[1,.61,.61,1]))
mix=music*duck[:,None]*.93+voice
mix*=np.interp(T,[0,39.72,39.999],[1,1,0])[:,None]
print('mix peak',np.max(abs(mix)))
with wave.open(str(base/'mix40.wav'),'wb') as w:
 w.setnchannels(2);w.setframerate(sr);w.setsampwidth(2);w.writeframes((np.clip(mix,-.99,.99)*32000).astype('<i2').tobytes())
sp.run([ff,'-loglevel','error','-y','-i',str(base/'mix40.wav'),'-ac','1','-b:a','72k',str(base/'mix40.mp3')],check=True)
