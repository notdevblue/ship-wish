from pathlib import Path
import importlib.util, subprocess as sp, math, wave
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageOps,ImageFilter
P=Path(__file__).parent

def module(name,path):
 s=importlib.util.spec_from_file_location(name,path);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
C=module('carrier',P/'render.py'); B=module('signal',P.parent/'black-signal-render.py')
W,H=C.W,C.H; FPS=30; D=11.6; R=5.63; NAME=7.23
on=(246,195,108); ice=(224,236,230); low=(127,154,156)
F='/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'; S='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def font(q,n):return ImageFont.truetype(q,n)
M=font(F,14); L=font(F,22); HUGE=font(S,154); NI=font(S,132); NUM=font(S,286)
def tx(d,x,y,s,f=M,c=ice,a=None):d.text((x,y),s,font=f,fill=c,anchor=a)
X,Y=C.xg,C.yg

def hull(u, detail=False):
 # Pan between separate framings of the existing ship art; no substituted ship model.
 iw,ih=C.ship.size
 if detail:
  v=float(C.sm(u/1.1)); hh=round(ih*(.46+.13*v)); cx=iw*(.53-.09*v); cy=ih*(.55+.015*v)
 else:
  v=float(C.sm(u/.9)); hh=round(ih*(.96+.04*v)); cx=iw*(.49+.015*v); cy=ih*.51
 ww=round(hh*W/H); image=C.ship.crop((int(cx-ww/2),int(cy-hh/2),int(cx+ww/2),int(cy+hh/2))).resize((W,H),Image.Resampling.BICUBIC)
 return np.asarray(image,dtype=np.float32)

def render(t):
 if t<3:
  im=C.dial(t);d=ImageDraw.Draw(im)
  if t>=2.28: tx(d,872,471,'JUMP APERTURE ARMED',M,C.cyan)
  return im
 if t<5.18:
  q=(t-3)/2.18; k=1.131+1.773*(.67*q+.33*q*q)
  im=B.shot(k).resize((W,H),Image.Resampling.LANCZOS)
  d=ImageDraw.Draw(im);d.rectangle((49,41,750,74),fill=(9,10,12));tx(d,59,51,'ORBITAL WISH     /     QUANTUM APERTURE',M)
  if 4.04<t<4.19:
   im=Image.blend(im,Image.new('RGB',(W,H),(123,86,32)),.16*math.sin(math.pi*(t-4.04)/.15))
  return im
 if t<R:
  im=Image.new('RGB',(W,H),(5,7,9)); d=ImageDraw.Draw(im)
  if t<5.40: tx(d,63,643,'CLASS V   /   IDENTITY SEALED',M,on)
  return im
 if t<6.78:
  u=t-R; px=hull(u,True); off=(-.95+2.3*min(1,u/.68)); shutter=C.sm((off-X-.21*Y)/.18)
  back=(.11+.77*shutter)*(.9+.16*(1-Y)); seam=np.exp(-((X+.21*Y-off)/.061)**2)*math.exp(-u*1.6)
  pix=px*back[...,None]+seam[...,None]*np.array([216,154,54],dtype=np.float32)
  im=Image.fromarray(np.uint8(np.clip(pix,0,255)));d=ImageDraw.Draw(im)
  tx(d,65,59,'05  /  CAPITAL SIGNAL',L,on);tx(d,65,89,'VISUAL CONTACT ESTABLISHED',M,ice)
  return im
 u=t-6.78; pix=hull(u); lower=1-.72*C.sm((Y-.12)/.72); side=1-.28*C.sm((-X-.15)/.78); tint=(.91+.11*math.exp(-u*6));
 im=Image.fromarray(np.uint8(np.clip(pix*(lower*side*tint)[...,None]+np.array([5,7,9]),0,255)))
 overlay=Image.new('RGBA',(W,H)); d=ImageDraw.Draw(overlay)
 for x,y,sx,sy in [(40,42,1,1),(1238,42,-1,1),(40,680,1,-1),(1238,680,-1,-1)]: d.line([(x+sx*26,y),(x,y),(x,y+sy*16)],fill=(*on,185),width=1)
 tx(d,61,61,'ORBITAL WISH  /  VISUAL IDENTIFICATION',M,ice);tx(d,1217,61,'AEGIS DYNAMICS',M,ice,'ra')
 if t>=NAME:
  n=t-NAME; a=int(255*C.sm(n/.21)); v=int(105*C.sm(n/.36)); dy=int(24*(1-C.sm(n/.28)))
  tx(d,1214,365,'05',NUM,(*on,v),'ra')
  d.line((62,462+dy,223,462+dy),fill=(*on,a),width=3)
  tx(d,63,477+dy,'LIMITED PICKUP   /   CAPITAL FRIGATE',L,(*on,a))
  tx(d,52,490+dy,'IDRIS-P',NI,(*ice,a))
  tx(d,64,653,'ACQUISITION CONFIRMED',M,(*ice,a))
  if n>.53:
   for j in range(5):
    z=(n-.53-j*.095)/.18
    if z<=0:continue
    sx=1090+j*26; sy=647; ra=9+7*(1-C.sm(z)); pts=[]
    for k in range(10):
     th=k*math.pi/5-math.pi/2; r=ra if k%2==0 else ra*.43; pts.append((sx+r*math.cos(th),sy+r*math.sin(th)))
    d.polygon(pts,fill=(*on,int(255*C.sm(z))))
 return Image.alpha_composite(im.convert('RGBA'),overlay).convert('RGB')

def make_audio():
 sr=48000; mix=np.zeros((round(D*sr),2)); rng=np.random.default_rng(919)
 def read(p):
  with wave.open(str(p),'rb') as w: assert w.getframerate()==sr and w.getnchannels()==2;return np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').reshape(-1,2)/32768
 def add(at,x,gain=1):
  if x.ndim==1:x=np.column_stack((x,x))*.71
  j=round(at*sr); m=min(len(x),len(mix)-j);mix[j:j+m]+=gain*x[:m]
 carrier=read(P/'mix.wav'); black=read(P.parent/'black-signal-mix.wav')
 add(0,carrier[:round(3.5*sr)]*C.sm((3.5-np.arange(round(3.5*sr))/sr)/.15)[:,None],.96)
 seq=black[round(.88*sr):round(2.91*sr)];ts=np.arange(len(seq))/sr
 add(3.12,seq*(C.sm(ts/.25)*C.sm((ts[-1]-ts)/.20))[:,None],.78)
 add(R,carrier[round(4.70*sr):],1.02)
 def tone(at,length,freq,amp,attack,decay,pan=0):
  x=np.arange(round(length*sr))/sr; env=C.sm(x/attack)*np.exp(-x*decay)*C.sm((length-x)/.22)
  z=amp*env*(np.sin(2*np.pi*freq*x)+.20*np.sin(2*np.pi*freq*2.003*x)+.10*np.sin(2*np.pi*freq*3*x)); add(at,np.column_stack((z*math.sqrt((1-pan)/2),z*math.sqrt((1+pan)/2))))
 def hit(at, gain):
  t=np.arange(sr)/sr; x=(np.sin(2*np.pi*(43*t+2.1*(1-np.exp(-t*19))))+.23*np.sin(2*np.pi*101*t))*C.sm(t/.011)*np.exp(-t*8)*gain;add(at,x)
 hit(6.78,.34);hit(NAME,.55)
 for j,f in enumerate([82.41,123.47,164.81,246.94,329.63,369.99]):tone(NAME+.016*j,4.15-.08*j,f,.103 if j<3 else .065,.14+.04*j,.53,(-1)**j*.46)
 for j,f in enumerate([493.88,587.33,659.25,739.99,987.77]):tone(NAME+.53+.095*j,1.09,f,.047,.012,5,(-1)**j*.59)
 out=np.tanh(1.18*mix)*.97
 with wave.open(str(P/'aperture-mix.wav'),'wb') as w:w.setparams((2,2,sr,0,'NONE','not compressed'));w.writeframes(np.int16(out*32767).tobytes())

def main():
 make_audio();cmd=['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-i',str(P/'aperture-mix.wav'),'-c:v','libx264','-preset','fast','-crf','19','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',str(P/'quantum-lock.mp4')]; e=sp.Popen(cmd,stdin=sp.PIPE)
 for i in range(round(D*FPS)):e.stdin.write(render(i/FPS).tobytes())
 e.stdin.close();assert e.wait()==0
 board=Image.new('RGB',(1320,860),(12,16,18));d=ImageDraw.Draw(board);tx(d,24,24,'QUANTUM LOCK',font(S,36));tx(d,1295,42,'ORBITAL WISH / REVEAL STUDY',M,low,'ra')
 for i,(t,n) in enumerate([(2.64,'01   TUNE / LOCK'),(4.70,'02   JUMP / CLASS V'),(6.06,'03   FIRST CONTACT'),(9.0,'04   ACQUISITION CONFIRMED')]):
  x=24+i%2*645;y=79+i//2*388;board.paste(render(t).resize((627,353),Image.Resampling.LANCZOS),(x,y));tx(d,x,y+361,n,M,on if i else ice)
 board.save(P/'quantum-lock-concept.jpg',quality=93)
if __name__=='__main__':main()
