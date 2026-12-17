import numpy as np, scipy.signal as ss, wave, sys
SR=48000; D=19.5; N=int(SR*D)
L=np.zeros(N); R=np.zeros(N)
rng=np.random.default_rng(5)
def add(sig,t0,g=1.0,pan=0.0):
    i=int(t0*SR); n=min(len(sig),N-i)
    if n<=0: return
    l=np.cos((pan+1)*np.pi/4); r=np.sin((pan+1)*np.pi/4)
    L[i:i+n]+=sig[:n]*g*l*1.414; R[i:i+n]+=sig[:n]*g*r*1.414
def tt(d): return np.arange(int(d*SR))/SR
def lp(x,f,o=2): b,a=ss.butter(o,f/(SR/2),'low'); return ss.lfilter(b,a,x)
def hp(x,f,o=2): b,a=ss.butter(o,f/(SR/2),'high'); return ss.lfilter(b,a,x)
def bp(x,f1,f2,o=2): b,a=ss.butter(o,[f1/(SR/2),f2/(SR/2)],'band'); return ss.lfilter(b,a,x)
def taiko(g=1.0,f0=62,f1=44,dec=0.55):
    t=tt(1.2); f=f1+(f0-f1)*np.exp(-t*18); ph=2*np.pi*np.cumsum(f)/SR
    body=np.sin(ph)*np.exp(-t/dec)
    skin=lp(rng.standard_normal(len(t)),900)*np.exp(-t*40)*0.6
    click=bp(rng.standard_normal(len(t)),1500,4000)*np.exp(-t*220)*0.25
    return (body+skin+click)*g
def ka(): t=tt(0.12); return (bp(rng.standard_normal(len(t)),1800,5200)*np.exp(-t*90)*0.6+np.sin(2*np.pi*1150*t)*np.exp(-t*70)*0.4)
def shime(): t=tt(0.2); return np.sin(2*np.pi*380*t)*np.exp(-t*28)*0.5+bp(rng.standard_normal(len(t)),800,3000)*np.exp(-t*60)*0.3
def saw(f,d): t=tt(d); return 2*((t*f)%1.0)-1
def note(f,d,g=1.0,cut=1800,a=0.005,r=0.08):
    x=saw(f,d)+0.6*saw(f*1.005,d); x=lp(x,cut)
    t=tt(d); env=np.minimum(1,t/a)*np.minimum(1,(d-t)/r).clip(0,1); return x*env*g
def bell(f,d=1.6,g=1.0):
    t=tt(d); return (np.sin(2*np.pi*f*t)+0.45*np.sin(2*np.pi*f*2.76*t)*np.exp(-t*3)+0.25*np.sin(2*np.pi*f*5.4*t)*np.exp(-t*6))*np.exp(-t*2.2)*g
def pad(fs,d,g=1.0,cut=1400,att=0.6,rel=0.8):
    t=tt(d); x=sum(saw(f,d)+saw(f*1.004,d)+saw(f*0.996,d) for f in fs); x=lp(x,cut,2)
    env=np.minimum(1,t/att)*np.clip((d-t)/rel,0,1); return x*env*g/len(fs)
def sweep_noise(d,f0,f1,g=1.0,curve=2.0):
    n=int(d*SR); x=rng.standard_normal(n); y=np.zeros(n); s=0.0; y2=np.zeros(n); s2=0.0
    for i in range(n):
        u=(i/n)**curve; fc=f0*(f1/f0)**u; a=1-np.exp(-2*np.pi*fc/SR)
        s+=a*(x[i]-s); y[i]=s
    y=hp(y,f0*0.5); return y*g
def crash(d=2.5): t=tt(d); return hp(rng.standard_normal(len(t)),5000)*np.exp(-t*1.6)*0.5
def mtof(m): return 440*2**((m-69)/12)
BEAT=0.5
# ---- intro: paper + ink whoosh
add(bp(rng.standard_normal(int(0.25*SR)),1500,6000)*np.exp(-tt(0.25)*14)*0.35,0.05,1,-0.3)
w=sweep_noise(1.2,250,9000,1.0,1.6); w*=np.linspace(0.2,1,len(w))**1.5; add(w,0.12,0.55,0.0)
t=tt(1.25); add(np.sin(2*np.pi*np.cumsum(120+700*(t/1.25)**2)/SR)*(t/1.25)**2*0.12,0.05)
add(taiko(1.3,70,42,0.7),1.3); add(crash(1.5),1.3,0.25)
# ---- groove section A (minor) 1.3 - 8.8
minor_bass=[50,50,53,53,55,55,57,55]  # D F G A (MIDI D3=50)
for k in range(int((8.8-1.3)/BEAT)):
    t0=1.3+k*BEAT
    if k%2==0: add(taiko(1.0),t0,1,-0.1)
    else: add(taiko(0.55,75,55,0.3),t0,1,0.15)
    add(ka(),t0+BEAT/2,0.35,0.5)
    if t0>4.3:
        for q in range(4): add(shime(),t0+q*BEAT/4,0.12+0.05*(q==2),-0.45)
    bar=int(k/4)%len(minor_bass)
    for e in range(2): add(note(mtof(minor_bass[bar]-12),BEAT/2*0.9,0.22,900),t0+e*BEAT/2,1,0)
    if t0>3.3: add(note(mtof(minor_bass[bar]+12+(7 if e else 0)),0.12,0.08,2600),t0+BEAT*0.75,1,0.35)
# drums of liberation-ish fill 7.8-8.8 + riser
for i,tm in enumerate([7.8,8.05,8.3,8.425,8.55,8.675]): add(taiko(0.9+0.08*i,66,46,0.35),tm,1,(-1)**i*0.2)
r=sweep_noise(1.3,400,12000,1.0,2.5); r*=np.linspace(0,1,len(r))**2; add(r,7.7,0.5)
t=tt(1.3); add(np.sin(2*np.pi*np.cumsum(220*2**(2*t/1.3))/SR)*(t/1.3)**2*0.1,7.7)
# ---- 9.0 reveal shimmer (major)
add(taiko(1.6,64,38,0.9),8.98); add(crash(3.0),8.98,0.45)
for i,m in enumerate([74,78,81,86,90,93,98]): add(bell(mtof(m),1.8,0.16),9.0+i*0.07,1,(i%3-1)*0.5)
add(pad([mtof(62),mtof(66),mtof(69),mtof(74)],6.6,0.35,2200,0.4,1.2),9.0)
sh=hp(rng.standard_normal(int(1.6*SR)),7000)*np.exp(-tt(1.6)*2.5)*0.15; add(sh,9.0,1,0.4); add(sh[::-1].copy()*0.0,9.0)
# ---- groove section B (major) 10.6 - 18.5
major_bass=[50,50,54,54,55,55,57,57]  # D F# G A
for k in range(int((18.5-10.6)/BEAT)):
    t0=10.6+k*BEAT
    mist=11.9<t0<13.1
    g=0.55 if mist else 1.0
    if k%2==0: add(taiko(1.0*g),t0,1,-0.1)
    else: add(taiko(0.55*g,75,55,0.3),t0,1,0.15)
    add(ka(),t0+BEAT/2,0.35*g,0.5)
    if not mist:
        for q in range(4): add(shime(),t0+q*BEAT/4,0.12+0.05*(q==2),-0.45)
    bar=int(k/4)%len(major_bass)
    for e in range(2): add(note(mtof(major_bass[bar]-12),BEAT/2*0.9,0.22*g,900),t0+e*BEAT/2)
    add(note(mtof(major_bass[bar]+24),0.1,0.06*g,3000),t0+BEAT*0.75,1,0.35)
add(pad([mtof(62),mtof(67),mtof(71),mtof(74)],3.0,0.3,1600,0.8,1.0),12.0)  # dreamy mist pad
for i,m in enumerate([86,90,93,90,98]): add(bell(mtof(m),1.6,0.08),12.0+i*0.22,1,(i%2-0.5))
add(pad([mtof(62),mtof(66),mtof(69)],5.0,0.25,1800,1.0,0.5),13.5)
# build 15.8-18.5: accelerating taiko roll
tm=15.8; gap=0.25
while tm<18.45:
    add(taiko(0.5+0.5*(tm-15.8)/2.7,72,50,0.25),tm,1,0.25*np.sin(tm*7)); tm+=gap; gap=max(0.0625,gap*0.93)
r=sweep_noise(1.5,300,10000,1.0,2.2); r*=np.linspace(0,1,len(r))**2; add(r,17.0,0.4)
# ---- 18.5 heroic resolve
add(taiko(1.8,66,36,1.0),18.5); add(crash(1.2),18.5,0.4)
for f in [50-12,50,57,62,66,69,74]: add(note(mtof(f),1.0,0.12,3200,0.01,0.6),18.5,1,0)
for i,m in enumerate([86,90,93,98]): add(bell(mtof(m),1.0,0.1),18.55+i*0.05)
# master: gentle fade end, soft clip
fade=np.ones(N); n=int(0.35*SR); fade[-n:]=np.linspace(1,0,n)**1.5
fadein=np.ones(N); m=int(0.02*SR); fadein[:m]=np.linspace(0,1,m)
L*=fade*fadein; R*=fade*fadein
mx=max(np.abs(L).max(),np.abs(R).max()); L/=mx; R/=mx
L=np.tanh(L*1.3)/np.tanh(1.3); R=np.tanh(R*1.3)/np.tanh(1.3)
st=(np.stack([L,R],1)*0.8*32767).astype(np.int16)
with wave.open(sys.argv[1],'wb') as wf: wf.setnchannels(2); wf.setsampwidth(2); wf.setframerate(SR); wf.writeframes(st.tobytes())
print('ok', N/SR)
