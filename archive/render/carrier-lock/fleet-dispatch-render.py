from pathlib import Path
import math, wave, subprocess as sp
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageEnhance,ImageFilter
import frequency as src
P=Path(__file__).parent; G=P/'plates'; W,H=1280,720; FPS=30; N=234
DOOR=1.75; CLASS=2.67; CONTACT=3.73; WIDE=4.43; NAME=5.03; BADGE=5.63
ink=(10,23,35); white=(238,244,236); blue=(126,224,246); gold=(255,201,116)
F='/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'; S='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; T='/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf'
def font(n,p=S):return ImageFont.truetype(p,n)
M=font(15,F); SMALL=font(12,F); BIG=font(126,T); L=font(25,F)
def text(d,xy,s,f=M,c=white,a=None):d.text(xy,s,font=f,fill=c,anchor=a)
def sm(x):x=np.clip(x,0,1);return x*x*(3-2*x)
def plate(name):return Image.open(G/name).convert('RGB').resize((W,H),Image.Resampling.LANCZOS)
console=plate('dispatch-console.png'); bay=plate('hangar.png')
ship=src.C.ship; masked=src.ship0; X,Y=src.A.X,src.A.Y
door_crop=bay.crop((401,171,880,466)); dust=np.random.default_rng(33).uniform(0,1,(64,4))
def zoom(im,z,cx=.5,cy=.5):
 w,h=im.size;u=int(w/z);v=int(h/z);x=min(w-u,max(0,int(cx*w-u/2)));y=min(h-v,max(0,int(cy*h-v/2)));return im.crop((x,y,x+u,y+v)).resize((w,h),Image.Resampling.BICUBIC)
def paste(im,asset,w,x,y):
 w=int(w);h=round(w*asset.height/asset.width);a=asset.resize((w,h),Image.Resampling.LANCZOS);im.paste(a,(int(x-w/2),int(y-h/2)),a)
def draw_frame(t):
 if t<DOOR:
  u=float(sm((t-.18)/1.12)); im=zoom(console,1+.075*u,.54,.64);d=ImageDraw.Draw(im)
  text(d,(480,106),'A S O P   /   F L E E T   D I S P A T C H',M,blue)
  d.line((473,132,1106,132),fill=(95,141,158));text(d,(455,177),'TRANSFER AUTHORIZATION',font(28),(215,235,240))
  text(d,(438,218),'SLIDE TO REQUEST  >>>' if u<.98 else 'AUTHORIZATION ACCEPTED',L,blue)
  d.polygon([(425,280),(1073,309),(1073,335),(421,303)],fill=(25,47,64)); x=int(425+648*u)
  d.polygon([(425,280),(x,280+29*u),(x-1,303+32*u),(421,303)],fill=(139,221,236));d.line((x,273+29*u,x,312+29*u),fill=white,width=3)
  return im
 if t<CONTACT:
  u=t-DOOR; v=float(sm((t-2.1)/1.57)); grade=t>=CLASS; g=gold if grade else blue
  im=bay.copy(); layer=Image.new('RGB',door_crop.size,(5,12,22)); dr=ImageDraw.Draw(layer); delta=int(v*230)
  # Warm leakage grows with physical door travel; moving panels occlude it.
  for a,b,_,k in dust:
   dr.point((a*478,b*294),fill=tuple(round(c*(.14+.35*k)) for c in g))
  dr.line((239,0,239,295),fill=g,width=max(1,round(4*(1-v))))
  layer.paste(door_crop.crop((0,0,239,295)),(-delta,0)); layer.paste(door_crop.crop((240,0,479,295)),(239+delta,0)); im.paste(layer,(401,171))
  d=ImageDraw.Draw(im)
  for j,(a,b,phase,k) in enumerate(dust):
   if t<2.14:break
   xx=640+(a-.5)*(330+310*v); yy=173+(b*388)-((phase+u*.11)%1)*86; f=(.27+k*.73)*v
   d.line((xx,yy,xx+(a-.5)*16*v,yy+4+12*v),fill=tuple(round(i*f) for i in g),width=1)
  if grade:
   d.rounded_rectangle((48,42,316,109),radius=2,fill=(13,23,31));text(d,(63,53),'PRIORITY CLEARANCE',M,gold);text(d,(63,76),'★★★★★  /  CLASS V',L,white)
  im=zoom(im,1+v*.14,.50,.44)
  if t>3.48:im=Image.blend(im,Image.new('RGB',im.size,(8,11,19)),float(sm((t-3.48)/.16)))
  return im
 if t<WIDE:
  u=t-CONTACT; p=src.A.hull(u*.95,True); o=-.86+u*2.3
  stripe=np.exp(-((X-.26*Y-o)/.083)**2)*.78
  reveal=.18+.62*sm((o-X+.26*Y)/.38)
  a=p*reveal[...,None]+stripe[...,None]*np.array([105,165,175]);im=Image.fromarray(np.uint8(np.clip(a,0,255)));d=ImageDraw.Draw(im)
  d.line((63,629,182,629),fill=blue,width=2);text(d,(63,642),'BAY CAMERA  /  OPTICAL CONTACT',M,white)
  return im
 u=t-WIDE;r=float(sm(u/.53));im=Image.new('RGB',(W,H),ink);d=ImageDraw.Draw(im)
 # An ivory launch placard rolls up, leaving the cool upper bay as a contrasting field.
 h=round(195*r);d.rectangle((0,H-h,W,H),fill=(224,230,215));d.rectangle((0,H-h-7,W,H-h),fill=blue)
 for j in range(17):
  x=60+j*72;d.line((x,105,x,530),fill=(19,43,58));
 for j in range(9):d.line((57,110+j*53,1224,110+j*53),fill=(19,43,58))
 d.arc((473,-60,1194,635),185,319,fill=(57,116,133),width=3); d.arc((549,-23,1117,559),152,285,fill=(40,86,105),width=1)
 text(d,(64,54),'TRANSFER  //  STANTON FLEET DISPATCH',M,blue)
 if u>.04:
  p=float(sm((u-.04)/.54));paste(im,masked,831+90*(1-p),799+(1-p)*415,352+(1-p)*34)
 d=ImageDraw.Draw(im)
 if t>=NAME:
  n=float(sm((t-NAME)/.225)); shift=int((1-n)*52); text(d,(64+shift,538),'Idris-P',BIG,ink)
  d.line((65,681,537,681),fill=(89,111,113),width=1)
 if t>=BADGE:
  d.rectangle((51,454,288,491),fill=(233,182,98));text(d,(65,464),'LIMITED ACQUISITION',M,ink)
  text(d,(754,604),'AEGIS DYNAMICS / CAPITAL FRIGATE',M,ink)
  for j in range(5):
   if t>=BADGE+j*.048:text(d,(756+j*39,635),'★',font(30),ink)
  text(d,(1210,680),'TRANSFER COMPLETE',SMALL,ink,'ra')
 return im

def audio():
 sr=48000; mix=np.zeros((N*sr//FPS,2));rng=np.random.default_rng(12)
 def tt(d):return np.arange(round(d*sr))/sr
 def add(at,a,v=1,pan=0):
  i=round(at*sr); n=min(len(mix)-i,len(a)); mix[i:i+n]+=a[:n,None]*v*np.sqrt((1+np.array([-pan,pan]))/2)
 def sample(name,speed=1):
  a=np.frombuffer(sp.check_output(['ffmpeg','-v','error','-i',str(P/(name+'.wav')),'-ac','1','-ar',str(sr),'-f','f32le','-']),dtype='<f4'); i=np.flatnonzero(abs(a)>abs(a).max()*.04)[0];a=a[max(0,i-100):]; a=np.interp(np.arange(0,len(a),speed),np.arange(len(a)),a);return a/max(abs(a))
 def noise(l,lo,hi):
  t=tt(l);w=np.maximum(1,np.fft.rfftfreq(len(t),1/sr)); q=np.fft.irfft(np.fft.rfft(rng.normal(size=len(t)))/(1+(w/hi)**6)/(1+(lo/w)**6),n=len(t));return q/np.std(q)
 def pulse(at,f,amp):
  t=tt(.81);y=(np.sin(2*np.pi*(f*t+2.3*(1-np.exp(-t*19))))+.28*np.sin(2*np.pi*f*2.1*t))*sm(t/.01)*np.exp(-t*7.5);add(at,y,amp)
 add(.36,sample('rattle1',.80),.18,-.26);add(1.29,sample('clank1'),.43,.06)
 t=tt(1.68); e=sm(t/.26)*sm((1.62-t)/.23);add(1.9,(noise(1.68,44,960)*.050+.043*np.sin(2*np.pi*(46*t+15*t*t)))*e,pan=-.24)
 add(2.12,sample('mechanical2',.67),.18,.25);add(CLASS,sample('lightclunk1',1.07),.21,.17)
 t=tt(.49);add(CONTACT,noise(.49,63,400)*sm(t/.025)*np.exp(-t*8),.064,-.27)
 t=tt(.31);add(WIDE,noise(.31,530,3300)*sm(t/.030)*np.exp(-t*13),.072,.19)
 pulse(NAME,48,.65);add(NAME,sample('clank1',.78),.26,.11)
 for j,(f,delay) in enumerate([(98,.09),(146.83,.13),(196,.18),(293.66,.30),(392,.46),(493.88,.61)]):
  t=tt(2.05); phase=2*np.pi*f*t; a=(np.sin(phase)+.67*np.sin(phase*1.004)+.26*np.sin(phase*2.005)+.10*np.sin(phase*3.016))*sm(t/(.078+.018*j))*np.exp(-t*1.55)*sm((2.05-t)/.32);add(NAME+delay,a,.076-.004*j,(-1)**j*.52)
 add(BADGE,sample('lightclunk1',1.36)[:6100],.14,-.23)
 with wave.open(str(P/'fleet-dispatch-mix.wav'),'wb') as f:f.setparams((2,2,sr,0,'NONE','not compressed'));f.writeframes(np.int16(.94*np.tanh(mix*1.13)*32767).tobytes())

def main():
 audio(); fn=P/'fleet-dispatch.mp4';cmd=['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-i',str(P/'fleet-dispatch-mix.wav'),'-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',str(fn)];e=sp.Popen(cmd,stdin=sp.PIPE)
 for i in range(N):e.stdin.write(draw_frame(i/FPS).tobytes())
 e.stdin.close();assert e.wait()==0
 board=Image.new('RGB',(1320,858),(12,23,34));d=ImageDraw.Draw(board);text(d,(25,23),'FLEET DISPATCH',font(34));text(d,(1295,39),'SHIP WISH / MOTION CONCEPT',M,blue,'ra')
 for i,(t,label) in enumerate([(.81,'01   /   AUTHORIZE TRANSFER'),(3.14,'02   /   CLASS V CLEARANCE'),(4.14,'03   /   OPTICAL CONTACT'),(6.1,'04   /   IDRIS-P')]):
  x=25+i%2*644;y=76+i//2*384;board.paste(draw_frame(t).resize((625,352),Image.Resampling.LANCZOS),(x,y));text(d,(x,y+356),label,M,blue if i<2 else white)
 board.save(P/'fleet-dispatch-board.jpg',quality=95)
if __name__=='__main__':main()
