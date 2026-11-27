import math, os, subprocess as sp, wave
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageOps,ImageFilter
P=Path(__file__).parent; W,H=1280,720; FPS=30; N=210
plate=Image.open(P/'plates/receiver.png').convert('RGB').resize((W,H),Image.Resampling.LANCZOS)
ship=Image.open(P.parents[2]/'studies/star-citizen/assets/display/ship-full-a-full-a-rsi-28.jpg').convert('RGB')
S='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; M='/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'; E='/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf'
def f(path,sz):return ImageFont.truetype(path,sz)
small=f(M,14); micro=f(M,11); label=f(M,19); title=f(S,35); hero=f(E,118)
white=(229,234,222); dim=(135,151,142); gold=(249,196,100); cyan=(170,225,204); base=(8,14,14)
rel=3.00; gold_at=3.76; reveal=4.70
xg,yg=np.meshgrid(np.linspace(-1,1,W,dtype=np.float32),np.linspace(-1,1,H,dtype=np.float32)); noise=np.random.default_rng(123).random((H,W),dtype=np.float32)
def clip(x):return np.clip(x,0,1)
def sm(x):x=clip(x);return x*x*(3-2*x)
def lerp(a,b,u):return a+(b-a)*u
def polar(cx,cy,r,a):a=math.radians(a);return (cx+r*math.cos(a),cy+r*math.sin(a))
def txt(d,p,s,ft=small,c=white,anchor=None): d.text(p,s,fill=c,font=ft,anchor=anchor)
def waveform(d,x,y,w,amp,t,coh,col):
 p=[]
 for j in range(w):
  u=j/w; v=.4*math.sin(u*55-t*11)+.36*math.sin(u*91+t*7) + .13*math.sin(u*251+t*31)
  v=lerp(v,math.sin(u*32-t*5)*math.exp(-((u-.54)*4)**2),coh)
  p.append((x+j,y+amp*v))
 d.line(p,fill=col,width=1)
def corner(d,x,y,sx,sy,col):d.line([(x+sx*23,y),(x,y),(x,y+sy*15)],fill=col,width=2)
def dial(t):
 im=plate.copy(); d=ImageDraw.Draw(im); cx,cy=440,345; r=186
 angle=np.interp(t,[0,.43,.72,1.30,1.57,1.89,2.28,2.55,3],[132,132,168,227,269,253,259,260,260]); locked=t>=2.28; active=t>=.43
 coh=1 if locked else max(0,1-abs(260-angle)/116); ink=cyan if locked else white
 d.rectangle((164,92,720,632),fill=(12,19,19)); d.rectangle((164,92,720,632),outline=(60,75,70),width=1)
 for xx in range(184,709,25):d.line((xx,106,xx,619),fill=(22,31,30))
 for yy in range(113,628,25):d.line((176,yy,709,yy),fill=(22,31,30))
 for rad,col in [(192,(90,108,99)),(176,(43,62,56)),(143,(67,85,76)),(112,(40,58,55))]:d.ellipse((cx-rad,cy-rad,cx+rad,cy+rad),outline=col,width=1)
 for j in range(90):
  a=j*4; d.line((polar(cx,cy,r-(13 if j%5==0 else 6),a),polar(cx,cy,r,a)),fill=(119,135,125) if j%5==0 else (65,83,76),width=1)
 d.arc((cx-164,cy-164,cx+164,cy+164),250,270,fill=cyan,width=4); d.arc((cx-155,cy-155,cx+155,cy+155),angle-14,angle+14,fill=ink,width=6)
 d.line((polar(cx,cy,143,angle),polar(cx,cy,174,angle)),fill=ink,width=2)
 d.line((cx-100,cy,cx+100,cy),fill=(51,79,68));waveform(d,cx-101,cy,202,26,t,coh,ink)
 txt(d,(cx,cy-61),'CARRIER PHASE',micro,dim,'mm');txt(d,(cx,cy+65),'PHASE LOCKED' if locked else 'SEARCHING',label,ink,'mm')
 d.rectangle((845,118,1179,590),fill=(15,19,18),outline=(73,82,75),width=1); txt(d,(870,153),'ORBITAL WISH  /  RX-07',small,dim)
 txt(d,(870,208),'CARRIER',title);txt(d,(870,246),'LOCK',title)
 d.line((870,315,1155,315),fill=(70,85,77));txt(d,(870,335),'ALIGNMENT',small,dim);txt(d,(1150,335),f'{round(100*coh):02d}%',label,ink,'ra')
 for k in range(20):d.rectangle((872+k*14,381,881+k*14,394),fill=ink if k<round(coh*20) else (42,53,49))
 txt(d,(870,441),'RELEASE TO DECODE' if locked else 'DRAG TO TUNE',small,ink);txt(d,(870,548),'BYPASS  /  REVEAL DIRECTLY',micro,dim)
 if active:
  px,py=polar(cx,cy,157,angle); rr=15 if locked else 11; d.ellipse((px-rr,py-rr,px+rr,py+rr),outline=ink,width=2);d.ellipse((px-3,py-3,px+3,py+3),fill=ink)
  if .45<t<.73: d.ellipse((px-27,py-27,px+27,py+27),outline=(91,125,108),width=1)
 if 2.28<t<2.43: im=Image.blend(im,Image.new('RGB',im.size,(123,159,141)),.10*(1-(t-2.28)/.15))
 return im

def art(scale):
 iw,ih=ship.size; hh=round(ih/scale); ww=round(hh*W/H); cx=iw*.51; cy=ih*.50
 return np.asarray(ship.crop((round(cx-ww/2),round(cy-hh/2),round(cx+ww/2),round(cy+hh/2))).resize((W,H),Image.Resampling.BICUBIC),dtype=np.float32)
close=art(1.51); wide=art(1.0)
def decoder(t):
 d0=t-rel; ready=t>=gold_at; ink=gold if ready else cyan
 shade=np.exp(-((yg-.04)*2.1)**2)*(.072+.065*sm(d0/.84))
 sweep=math.sin(d0*5)*.26-.03; band=np.exp(-((yg-sweep)/.039)**2)
 vals=close*(shade+band*.25)[...,None]+band[...,None]*np.array([19,18,12],dtype=np.float32)
 vals*=((1-.26*(np.fmod(np.arange(H),4)==0))[:,None])[...,None]; vals+=noise[...,None]*6
 im=Image.fromarray(np.uint8(np.clip(vals,0,255)));d=ImageDraw.Draw(im)
 for x,y,sx,sy in [(48,50,1,1),(1231,50,-1,1),(48,668,1,-1),(1231,668,-1,-1)]:corner(d,x,y,sx,sy,ink)
 txt(d,(70,72),'RX-07 / DECODING RETURN',small,white);txt(d,(1207,72),'IDENTITY SEALED',small,ink,'ra')
 d.line((72,567,1207,567),fill=(76,85,72));waveform(d,71,566,1136,18,t,.94,ink)
 txt(d,(72,595),'CLASS V  /  FIVE STAR' if ready else 'SIGNATURE ANALYSIS',label,ink)
 if t>4.45: im=Image.blend(im,Image.new('RGB',im.size,(6,8,9)),float(sm((t-4.45)/.14)))
 return im

def final(t):
 u=t-reveal; x=(xg+.26*yg); gap=lerp(.022,1.57,float(sm(u/.42))); mask=sm((gap-abs(x))/.12)
 flare=np.exp(-((abs(x)-gap)/.047)**2)*math.exp(-u*4)
 lum=np.clip(.95-.19*yg-.15*xg*xg-.38*sm((yg-.20)/.80),.48,1.27)
 pix=wide*lum[...,None]*mask[...,None]+flare[...,None]*np.array([132,94,47],dtype=np.float32)+3
 im=Image.fromarray(np.uint8(np.clip(pix,0,255)));d=ImageDraw.Draw(im)
 if u>.46:
  txt(d,(61,53),'ORBITAL WISH  /  CONTACT CONFIRMED',small,white)
  d.line((62,491,186,491),fill=gold,width=2);txt(d,(62,508),'05   /   LIMITED PICKUP',label,gold);txt(d,(53,518),'Idris-P',hero,white);txt(d,(64,655),'AEGIS DYNAMICS   /   CAPITAL FRIGATE',small,white)
  txt(d,(1213,648),'ACQUISITION COMPLETE',small,gold,'ra')
 return im

def frame(t):return dial(t) if t<rel else decoder(t) if t<reveal else final(t)

def audio():
 sr=48000;total=np.zeros((N*sr//FPS,2)); rng=np.random.default_rng(210)
 def time(d):return np.arange(round(d*sr))/sr
 def add(at,y,pan=0):
  i=round(at*sr);n=min(len(y),len(total)-i);total[i:i+n]+=y[:n,None]*np.sqrt((1+np.array([-pan,pan]))/2)
 def band(y,lo,hi):
  hz=np.maximum(1,np.fft.rfftfreq(len(y),1/sr));return np.fft.irfft(np.fft.rfft(y)/(1+(hz/hi)**6)/(1+(lo/hz)**6),n=len(y))
 def samp(name,lo,hi,speed=1):
  raw=sp.check_output(['ffmpeg','-v','error','-i',str(P/(name+'.wav')),'-ac','1','-ar',str(sr),'-f','f32le','-']); y=np.frombuffer(raw,dtype=np.float32)
  active=np.flatnonzero(abs(y)>max(abs(y))*.045);y=y[max(0,active[0]-100):];y=np.interp(np.arange(0,len(y),speed),np.arange(len(y)),y);y=band(y,lo,hi)
  y*=sm(np.arange(len(y))/90)*sm((len(y)-np.arange(len(y)))/420);return y/max(abs(y))
 t=time(3.58); h=band(rng.normal(size=len(t)),42,340); h/=np.std(h); env=sm(t/.20)*sm((3.55-t)/.5);add(0,(h*.022+np.sin(t*2*np.pi*52)*.033)*env,-.12)
 t=time(2.0); crackle=band(rng.normal(size=len(t)),850,5600);crackle/=np.std(crackle);env=sm(t/.1)*sm((1.98-t)/.40)*(0.72+.28*np.sin(t*32)**2);add(.44,crackle*env*.035,.28)
 rat=samp('rattle1',150,3800);add(.46,rat*.16,-.30);add(1.17,rat*.09,.21)
 for j,at in enumerate([.68,.89,1.14,1.38,1.61,1.86,2.09]):add(at,samp('lightclunk1',210,4200, .88+.065*(j%4))[:5200]*(.10+.008*j),-.40+j*.11)
 add(2.28,samp('clank1',90,6200)*.52,-.06);add(2.315,samp('lightclunk1',320,4000,1.16)*.17,.37)
 add(rel,samp('mechanical2',140,2900,.92)*.21,.19)
 add(gold_at,samp('lightclunk1',480,3600,1.34)*.16,-.10)
 t=time(1.14); q=band(rng.normal(size=len(t)),36,170);q/=np.std(q); add(3.28,(np.sin(2*np.pi*(68*t-14*t*t))*.075+q*.023)*sm(t/.26)*sm((1.11-t)/.23),-.08)
 add(reveal,samp('clank1',45,5300,.64)*.35,-.23)
 t=time(1.82);env=sm(t/.008)*np.exp(-t*4.4);add(reveal,(np.sin(2*np.pi*(45*t+2.4*(1-np.exp(-t*16))))*.60+np.sin(2*np.pi*103*t)*.14)*env)
 t=time(2.27)
 for j,(hz,g) in enumerate([(98,.061),(146.83,.053),(196,.05),(293.66,.038),(392,.027)]):
  ph=2*np.pi*hz*t;env=sm(t/(.20+j*.03))*np.exp(-t*.72)*sm((2.27-t)/.51); y=(np.sin(ph)+np.sin(ph*1.004)+.30*np.sin(ph*2.006)+.18*np.sin(ph*3+.8*np.sin(2*np.pi*3.8*t)))*env*g;add(reveal+.03,y,(-1)**j*(.20+.12*j))
 total=np.tanh(1.62*total)*.87
 with wave.open(str(P/'mix.wav'),'wb') as w:w.setparams((2,2,sr,0,'NONE','not compressed'));w.writeframes(np.int16(total*32767).tobytes())

def main():
 audio(); cmd=['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-i',str(P/'mix.wav'),'-c:v','libx264','-preset','fast','-crf','19','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',str(P/'carrier-lock.mp4')];enc=sp.Popen(cmd,stdin=sp.PIPE)
 for j in range(N):enc.stdin.write(frame(j/FPS).tobytes())
 enc.stdin.close();assert enc.wait()==0
 board=Image.new('RGB',(1330,871),(12,16,16));d=ImageDraw.Draw(board);txt(d,(25,19),'CARRIER LOCK',title);txt(d,(1303,41),'ORBITAL WISH   /   REVEAL STUDY',small,dim,'ra')
 for i,(at,name) in enumerate([(1.29,'01  /  DRAG'),(2.63,'02  /  LOCK — RELEASE'),(4.16,'03  /  CLASS V — IDENTITY SEALED'),(5.86,'04  /  CONTACT CONFIRMED')]):
  xx=25+(i%2)*650;yy=80+(i//2)*390; board.paste(frame(at).resize((630,354),Image.Resampling.LANCZOS),(xx,yy));txt(d,(xx,yy+362),name,small,gold if i>1 else cyan)
 board.save(P/'carrier-lock-concept.jpg',quality=94)
if __name__=='__main__':main()
