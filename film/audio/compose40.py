"""声生未来 — 'First day' / original 40s soundtrack.

120 BPM, D-flat. No samples or recorded material. All timbres are synthesized.
Usage: python compose40.py [gain_db]
"""
from pathlib import Path
import wave, sys
import numpy as np

out = Path(__file__).resolve().parent
rng = np.random.default_rng(2160)
rate = 48000
N = rate * 40
cue = 0
tau = 2*np.pi
sin = np.sin
exp = np.exp
f = lambda midi: 440*2**((midi-69)/12)
sec = lambda dur:np.arange(round(dur*rate),dtype=np.float64)/rate
tracks = {k:np.zeros((N,2),np.float32) for k in ('chord','keys','sub','drums','spark','air','delay','room','hall')}

def amp(a):
    return 10**(a/20)
def ease(q):
    return .5-.5*np.cos(np.pi*np.clip(q,0,1))
def gate(t,attack=.006,release=.02):
    return ease(t/attack)*ease((t[-1]-t)/release)
def put(k,at,x,level=1,pan=0,room=0,hall=0,delay=0):
    i=round((cue+at)*rate); j=min(i+len(x),N)
    if j<=0 or i>=N:return
    sl=slice(max(i,0),j); x=x[max(0,-i):j-i]*level
    if x.ndim==1:x=x[:,None]*np.sqrt([[1-pan,1+pan]])
    for key,g in ((k,1),('room',room),('hall',hall),('delay',delay)):
        if g:tracks[key][sl] += (g*x).astype(np.float32)

def noise(t,low,high,order=2):
    n=len(t)
    F=np.fft.rfftfreq(n,1/rate)
    spectrum=np.fft.rfft(rng.normal(size=n))/(1+(F/high)**(order*2))**.5
    spectrum/=np.sqrt(1+(low/(F+1e-3))**(order*2))
    y=np.fft.irfft(spectrum,n=n)
    return y/(y.std()+1e-10)

def keys(at,note,level,pan=0,dur=2,voice='felt',echo=0,rev=False):
    t=sec(dur)
    hz=f(note)
    bend=1-(.0012*exp(-18*t)+.00008*exp(-2*t))
    ph=tau*hz*t*bend
    if voice=='felt':
        partials=[(1,1,1.65),(2.00052,.36,1.07),(3.001,.18,.54),(4.006,.067,.32),(5.014,.04,.24),(6.02,.045,.18),(7.044,.01,.14)]
        y=sum(w*exp(-t*(d*(hz/310)**.32))*sin(ph*c+.12*d+(.1 if c==1 else .45)) for c,w,inv in partials for d in [1/inv])
        y+=.31*sin(1.00154*ph-.4)*exp(-2.2*t)
        y+=.06*noise(t,350,3400)*exp(-t/.013)
        y+=.10*sin(ph*.5)*exp(-t/.04)
        y*=gate(t,.006,.29)
    elif voice=='glass':
        y=(sin(ph+.85*sin(ph*2.002)*exp(-26*t))+.20*sin(ph*2.004+.3)+.12*sin(ph*3.004+.9)*exp(-3*t))*exp(-2.7*t)
        y+=(.14*sin(ph*3.99)+.09*sin(ph*5.4))*exp(-22*t)
        y*=gate(t,.008,.12)
    elif voice=='velvet':
        y=(sin(ph+.64*sin(ph+1)*exp(-26*t))+.15*sin(ph*2.007+.6))*exp(-12.8*t)+.09*sin(ph*3.02)*exp(-38*t)
        y+=.017*noise(t,2200,7800)*exp(-67*t)
        y*=gate(t,.004,.026)
    if rev:y=y[::-1]
    put('keys',at,y,level,pan,.12,.34 if voice=='felt' else .39,echo)

def group(at,notes,level=.06,span=.07,dur=2):
    for i,n in enumerate(notes):
        keys(at+span*i/(len(notes)-1),n,level*(.83+.27*rng.random()),-.33+.64*i/(len(notes)-1),dur)

def pad(at,notes,level,dur,att=.48,rel=.88):
    t=sec(dur)
    y=np.zeros((len(t),2))
    for n in notes:
        for det,p in [(-.004,-.82),(.003,.75),(.0003,0)]:
            start=rng.uniform(0,tau)
            ph=tau*f(n)*t*(1+det)+start+.44*sin(tau*(.35+rng.random()*.4)*t+start)
            glow=(.57+.31*sin(t*1.86+start)+.12*sin(t*4.4+start*.3))
            a=sin(ph)+.24*sin(2*ph+.4)
            a+=(.18*sin(3*ph)+.125*sin(4*ph+.18)+.075*sin(5*ph))*glow
            a+=.042*(sin(6*ph)+sin(7*ph))*glow**2
            y+=a[:,None]*np.sqrt([[1-p,1+p]])*(.7+.3*glow[:,None])
    y*=gate(t,att,rel)[:,None]
    put('chord',at,y,level/np.sqrt(len(notes)*3),hall=.27)

def sub(at,n,level,dur=.65,soft=False):
    t=sec(dur)
    ph=tau*f(n)*t+.07*sin(8*t)+.37*(1-exp(-50*t))
    base=sin(ph)+.37*sin(2*ph+.17)+.16*sin(3*ph+.2)+.04*sin(4*ph-.2)
    y=np.tanh(base*1.17)*gate(t,.12 if soft else .019,.19 if soft else min(.108,dur*.35))
    y*=(.50+.50*exp(-t*2))
    put('sub',at,y,level)

def kick(at,level):
    t=sec(.46)
    ph=tau*(51.8*t+2.5*(1-exp(-t/.023))+.54*(1-exp(-t/.0028)))
    y=sin(ph)*exp(-9.8*t)+.38*sin(ph*1.99+.4)*exp(-21*t)
    y+=.090*noise(t,1300,5600)*exp(-t/.006)
    y=np.tanh(1.74*y)*gate(t,.0011,.14)
    put('drums',at,y,level)
def snap(at,level,pan=0):
    t=sec(.32)
    a=noise(t,760,5400)
    b=noise(t,280,1550)
    y=(a*.43 + b*.3)*(exp(-t/.055)+.33*exp(-t/.010))
    y+=.39*sin(tau*(214*t+.32*(1-exp(-70*t))))*exp(-35*t)
    for dt in [0,.0073,.0118,.020]:
        y+=np.where(t<dt,0,a*.49*exp(-(t-dt)/.0024))
    put('drums',at,y*gate(t,.001),level,pan,.35,.12)
def hat(at,level,pan=0,release=.02):
    t=sec(.28)
    y=(.32*noise(t,6200,14900,5)+.12*noise(t,3800,7400))*exp(-t/release)*gate(t,.0015)
    put('drums',at,y,level,pan,.28)
def button(at):
    for dt,g in [(0,.118),(.081,.065)]:
        t=sec(.137)
        y=(noise(t,300,3900)*.70+.14*noise(t,2300,11000))*exp(-t/.006)
        y+=sum(.48*sin(tau*hz*t*(1-.03*exp(-t/.002))) for hz in [280,523,708,1580])*exp(-t/.014)
        put('spark',at+dt,y*gate(t,.0006),g,-.18,.26)

def whoosh(at,dur,g,peak=.8,lo=170,hi=6800,p=0,spark=0):
    t=sec(dur); u=t/dur
    v=np.where(u<peak,ease(u/peak)**1.85,ease((1-u)/(1-peak))**2.0)
    y=np.zeros((len(t),2))
    for channel in range(2):
        y[:,channel]=(.6*noise(t,lo,lo*4)*v+.39*noise(t,lo*3,hi)*v**1.8+.19*noise(t,hi*.81,min(2*hi,17800))*v**4)
    if spark:y+=spark*(v**3*sin(tau*80*t))[:,None]
    y*=np.sqrt(np.column_stack([1+p*(1-2*u),1-p*(1-2*u)]))
    put('air',at,y*.82,g,hall=.45)

def splash(at,notes,g,dt=.042,cycles=1):
    for i in range(cycles*len(notes)):
        n=notes[i%len(notes)]+12*(i//len(notes))
        keys(at+i*dt+rng.uniform(0,.009),n,g*exp(-.15*i),-.78+1.56*i/max(1,len(notes)*cycles-1),1.04,'glass',.2)

def bed(at,dur,level):
    t=sec(dur)
    y=np.zeros((len(t),2))
    for c in range(2):
        y[:,c]=noise(t,180,1550)*(.8+.2*sin(4*t+c))+.66*noise(t,1450,5000)*(.9+.1*sin(5.5*t+c))
    put('air',at,y*gate(t,.8,.96)[:,None],level)

# Inhale. A fifth and a distant piano harmonic over the air of the campus.
bed(-.35,6,.0016)
pad(-.54,[49,56,63,68],.022,6.19,1.08,1.86)
keys(.033,68,.019,.32,2.89,'felt')
keys(.067,77,.011,-.34,2.25,'glass',.16)
keys(2.59,75,.020,-.44,1.82,'felt',.17)
keys(2.79,73,.013,.35,1.78,'felt',.14)
keys(3.38,56,.007,.20,1.63,'felt')
cue=1
for n,pan in [(61,.12),(68,-.48),(80,.6)]:keys(2.9,n,.024,pan,1.098,'glass',rev=True)
whoosh(2.79,1.78,.016,.69,240,4550,.85)

# A two-note sonic logo blooms into the tonal field.
group(4.0,[49,56,65,73],.054,.038,2.66)
keys(4.002,80,.034,.05,1.54,'glass',.26)
pad(3.75,[49,56,61,65,68],.057,2.30,.52,.72)
sub(4,37,.128,1.39,True)
keys(4.75,75,.020,-.35,1.2,'glass',.21)
keys(5,77,.033,.45,1.16,'glass',.20)
whoosh(4.73,1.85,.025,.42,150,5700,.68)
group(5.50,[54,61,68,70],.049,.06,2.4)
pad(5.24,[49,54,58,61,68],.066,2.38,.5,.73)
sub(5.5,30,.135,1.38,True)
splash(5.50,[70,73,77,80,82],.032,.062)
for i,n in enumerate([61,65,68,70,73,77]):
    keys(6.25+i*.125,n,.037+i*.004,-.50+.18*i,.52,'velvet',.15)
whoosh(5.86,1.84,.039,.57,165,7200,-.6)

# 120 bpm. The initial five-pulse motif travels between the three flower studies.
chords=[
    (7,37,[49,56,60,65,68],[61,68,75,77,80]),
    (9,36,[48,51,56,63,67],[60,63,68,75,79]),
    (11,34,[46,53,56,61,65],[58,65,68,73,77]),
    (13,30,[49,54,58,61,68],[58,66,68,73,77]),
    (15,39,[51,58,61,65,66],[63,66,70,73,77]),
    (17,30,[49,54,58,61,68],[61,66,70,73,80]),
    (19,32,[49,53,56,61,68],[61,65,68,73,77])]
kicklist=[]
for b,(at,root,body,top) in enumerate(chords):
    cue=1 if b<4 else 7
    pad(at-.16,body,.069 if b<4 else .087,2.67,.43,.62)
    group(at,body[1:4],.035 if b<4 else .042,.029,1.45)
    # Irregular note lengths and a narrow melody at the centre keep room for the dialogue.
    for j,(offset,degree,v) in enumerate([(0,2,1),(.375,1,.60),(.62,0,.76),(.86,1,.51),(1.,3,.69),(1.25,2,.87),(1.625,1,.53),(1.75,0,.63)]):
        if b==3 and offset>=.85:continue
        if b==6 and offset>=.95:continue
        keys(at+offset+rng.uniform(.0005,.0045),top[degree],v*(.065 if b<4 else .077),sin(j*1.93+b*.97)*.48,.55,'velvet',.29)
    if b==3 or b==6: rhythm=[(0,.61,0),(.75,.22,12)]
    else:rhythm=[(.012,.66,0),(.754,.25,12),(1.023,.51,0),(1.629,.273,7 if b not in (1,5) else 12)]
    for dt,length,octv in rhythm:sub(at+dt,root+octv,.164 if octv==0 else .074,length)
    for dt in ([0,.749] if b in (3,6) else [0,1.0,1.748] if b in (1,4) else [0,1.0,.758] if b in (2,5) else [0,1.]):
        down=dt in (0,1)
        kick(at+dt,(.224 if b<4 else .261)*(1 if down else .52))
        kicklist.append((cue+at+dt,1 if down else .56))
    for dt in ([.503] if b in (3,6) else [.503,1.505]):
        snap(at+dt,.087 if b<4 else .108,.08)
    for j in range(16):
        if b in (3,6) and j>=8:break
        if j%4==2:hat(at+j*.125+.005,.074+.005*(b>3),-.31 if j%8==2 else .35,.036 if b>1 else .025)
        elif j%2==1 and (j in [3,7,13] or b in (4,5)):hat(at+j*.125+.011,.024+rng.random()*.014,rng.uniform(-.65,.65),.012)
    if b in (0,1,2):
        whoosh(at-.39,.89,.020,.45,485,9300,(-1)**b*.62)
        splash(at,[top[2],top[3],top[4]],.027,.075)
    if b>=4:
        whoosh(at-.33,1.22,.028,.28,330,8500,(-1)**b*.67)
        splash(at,top[1:]+[top[1]+12],.027,.039)

# Perfume of the melody, a four-note call and answer. 
for at,note,v,pan in [(7,77,1,-.4),(7.753,75,.68,.19),(8.255,73,.81,.36),(9,68,.98,-.26),(10.25,75,.9,.24),
       (11,73,.94,-.46),(11.754,77,.66,.22),(12.25,75,.83,.40),(13,70,.96,-.30),
       (15,77,.86,-.36),(15.75,78,.72,.38),(16.251,82,.85,.18),(16.75,80,.6,-.41),
       (17,77,1,.3),(17.75,75,.68,-.35),(18.25,73,.75,.38),(18.75,70,.68,.18),(19,68,.85,.31)]:
    cue=1 if at<14 else 7
    keys(at,note,v*.047,pan,1.55,'felt',.17)
    keys(at+.002,note+12,v*.010,-pan,1.13,'glass',.22)

# A three-bar bridge links the exhibit, map, physical key, new voice and bloom.
cue=0
whoosh(14.54,1.01,.026,.46,255,8200,.72)
sub(15.012,30,.155,.76)
keys(15.02,65,.051,-.32,1.56,'felt',.15)
keys(15.025,77,.025,.35,1.16,'glass',.19)
for t,n,v,p in [(15,70,.054,-.3),(15.25,68,.033,.31),(15.63,66,.042,0),(15.75,65,.041,.15)]:
    keys(t,n,v,p,.52,'velvet',.19)
pad(15.81,[48,51,56,63,67],.070,2.34,.49,.70)
group(16.006,[51,56,63],.041,.07,1.54)
sub(16.023,36,.155,.78)
sub(16.775,48,.079,.205)
sub(17.01,36,.117,.32)
for t,level in [(15,.177),(16,.212),(16.75,.111),(17,.152)]:
    kick(t,level)
    kicklist.append((t,.89))
for t in [15.5,16.5]:
    snap(t,.078,-.04)
for i in range(9):
    hat(15.005+.25*i,.051 if i%2 else .017,.19 if i%2 else -.27,.025)
whoosh(15.62,.89,.021,.46,370,7600,-.79)
splash(16,[68,75,79,82],.025,.048)
for t,n,v,p in [(16.375,68,.041,.20),(16.625,63,.048,-.22),(16.875,68,.041,.30),(17,75,.044,0)]:
    keys(t,n,v,p,.5,'velvet',.14)
button(17.5)
keys(17.594,73,.043,.04,.67,'velvet',.21)
keys(17.74,80,.036,.18,.72,'velvet',.23)
pad(17.58,[46,53,56,61,65],.036,3.8,.56,.81)
sub(17.87,34,.072,2.95,True)
keys(17.985,65,.025,-.28,2.32,'felt',.1)
keys(18.228,68,.020,.36,1.98,'felt',.13)
keys(19.57,73,.012,.19,1.58,'glass',.1)
bed(17.7,3.68,.00144)
whoosh(20.075,1.62,.032,.56,245,9700,-.76)
for t,n,pan in [(20.421,65,-.24),(20.555,68,.31),(20.70,73,.18)]:
    keys(t,n,.025,pan,21.006-t,'glass',rev=True)
# The flower opens. A harmonic gesture hands off to the montage.
group(21,[49,56,61,65],.047,.049,1.34)
pad(20.83,[49,56,61,65,68],.046,1.51,.31,.51)
sub(21.01,37,.149,.83,True)
splash(21,[73,77,80,85],.036,.076)
kick(21.002,.161)
kicklist.append((21,.9))
for h in range(4):
    hat(21.51+.125*h,.026+.009*h,.5-.32*h,.021)
cue=7
for at,notes in [(16,[73,77,82]),(18,[78,80,85])]:
    splash(at,notes,.021,.055)
    whoosh(at-.34,.82,.018,.40,500,9900,-.86)

# Years folding forward. The piano turns into a receding cloud.
sub(20.02,32,.13,1.60,True)
pad(19.79,[44,51,56,58,63],.066,2.63,.43,.72)
whoosh(19.58,2.56,.050,.65,125,8600,.92)
whoosh(20.36,1.73,.030,.55,330,12500,-.91)
for i,u in enumerate(np.linspace(.0,1,34)**.59):
    tick=20.00+u*1.436
    hat(tick,.018+.045*(1-u**1.9),-.83+u*1.66,.007)
    keys(tick,[56,61,63,68,70][i%5]+12*(i//11),.016*(1-.5*u),-.7+1.4*u,.229,'velvet',.166)
for n in [63,68,70,75]:
    keys(20.19,n,.026,rng.uniform(-.78,.75),1.237,'glass',rev=True)
kick(21.453,.127)
keys(21.48,80,.035,-.53,2.62,'glass',.25)
pad(21.3,[49,56,61,65],.021,4.64,.86,1.30)
bed(21.37,4.60,.00115)
keys(24.561,68,.023,-.5,1.65,'felt',.06)
keys(24.593,75,.010,.41,1.31,'felt')

# Resolve the first-day figure. The last transient lands on the brand.
whoosh(25.52,1.26,.015,.43,330,4400,.53)
pad(25.93,[49,56,61,63,65],.045,3.77,.43,2.19)
group(26.019,[49,56,65,68],.051,.040,2.82)
sub(26.019,37,.130,2.08,True)
keys(26.036,73,.041,-.05,2.12,'glass',.09)
keys(26.302,75,.023,.33,2,'glass',.07)
keys(26.555,80,.041,-.17,2.35,'glass',.09)
keys(26.558,65,.026,.08,2.71,'felt')
keys(28.27,85,.010,.43,1.5,'glass',.11)

# The final name is spoken. Only one muted octave, a low pedal and a breath remain.
cue=0
pad(35.63,[49,56,61,68],.019,3.81,.85,1.93)
whoosh(36.18,1.02,.008,.65,170,3150,-.57)
sub(36.826,37,.080,2.74,True)
keys(36.823,49,.028,-.06,2.76,'felt')
keys(36.852,68,.019,.16,2.67,'felt',.06)
keys(36.94,80,.009,-.32,1.55,'glass',.07)
keys(39.017,73,.012,.04,.86,'glass',.09)
T=sec(40)
duck=np.ones(N)
for at,g in kicklist:
    dt=T-at
    duck*=1-g*.36*(1-ease((dt-.025)/.19))*ease((dt+.011)/.012)
for k in ('sub','keys','chord'):tracks[k]*=duck[:,None]
delay=np.zeros_like(tracks['delay'])
for dt,g in [(.375,.79),(.625,.34),(.75,.26),(1.125,.13)]:
    n=round(dt*rate)
    delay[n:]+=g*tracks['delay'][:-n,::-1 if dt in (.375,1.125) else 1]
tracks['hall']+=delay*.38

# Early reflections, then two separate stereo, spectrally damped impulse responses.
def conv(x,ir):
    size=1<<(len(x)+len(ir)-2).bit_length()
    return np.fft.irfft(np.fft.rfft(x,n=size)*np.fft.rfft(ir,n=size),n=size)[:N]
def reverb(k,pre,rt,bright):
    wet=np.zeros((N,2))
    x=tracks[k]
    t=sec(rt)
    for j in (0,1):
        envelope=ease((t-pre)/.034)
        tail=(noise(t,240,bright,3)*exp(-t*10/rt)+1.4*noise(t,170,1800)*exp(-t*6.8/rt))*envelope
        tail*=.85/np.linalg.norm(tail)
        wet[:,j]=conv(.72*x[:,j]+.28*x[:,1-j],tail)
        for dt,g in [(.001,.23),(.011,.17),(.029,.12),(.038,.09)]:
            n=round((pre+dt+rng.random()*.003)*rate)
            wet[n:,j]+=g*x[:-n,1-j]
    return wet
room=reverb('room',.015,.68,7300)
hall=reverb('hall',.051,2.82,4700)
wet=room+.69*hall
total=sum(tracks[k] for k in ('drums','keys','air','sub','chord','spark'))+delay+wet
total*=np.interp(T,[0,.032,3.93,4.70,5.15,6.8,8,14.91,16.95,17.21,17.48,18.18,18.48,20.37,20.78,21.0,22,26.83,27.15,28.37,28.92,31.4,32.78,33.15,34.6,35.9,36.84,37.09,38.73,39.27,39.97,40],
                 [0,.88,.87,.74,.98,1,1,1,1,.85,1,1,.62,.62,.91,1,1,.98,.89,.78,.65,.65,.77,1,.91,.76,.93,.73,.65,.65,0,0])[:,None]
total*=amp(float(sys.argv[1]) if len(sys.argv)>1 else 0)
# Soft peak guard, action only at coincident transients
total=np.sign(total)*np.where(np.abs(total)<.53,np.abs(total),.53+.30*np.tanh((np.abs(total)-.53)/.30))
print('Peak',20*np.log10(np.max(abs(total))), 'RMS',20*np.log10(np.std(total)))
print('Per second RMS:',np.round(20*np.log10(np.std(total.reshape(40,-1),axis=1)),1))
def writefile(name,data):
    with wave.open(str(out/name),'wb') as w:
        w.setnchannels(2);w.setframerate(rate);w.setsampwidth(3)
        w.writeframes(np.round(np.clip(data,-.999999,.999999)*8388607).astype('<i4').view(np.uint8).reshape(-1,4)[:,:3].tobytes())
writefile('score40.wav',total)
