from pathlib import Path
import sys, math, wave, subprocess as sp
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageEnhance,ImageOps,ImageFilter
import aperture as A
P=Path(__file__).parent; W,H=A.W,A.H; FPS=24; D=8.5; T=3.75
C=A.C; sm=C.sm
BG=Image.open(P/'plates/cockpit.png').convert('RGB').resize((W,H)); BG=ImageEnhance.Brightness(BG).enhance(.67)
cyan=(155,232,245); cream=(244,239,216); gold=(255,189,77); muted=(121,159,173); navy=(8,16,26)
M=A.M; L=A.L; S=A.S; F=A.F
font=lambda size:A.font(S,size)
def tx(d,x,y,s,f=M,c=cream,a=None):d.text((x,y),s,font=f,fill=c,anchor=a)
pts=[(363,177),(382,145),(404,120),(423,119),(430,145),(448,168),(485,155),(519,143),(539,166),(603,126),(662,116),(712,107),(748,102),(750,66),(755,106),(803,107),(849,117),(887,128),(959,168),(987,148),(1020,149),(1050,165),(1059,145),(1081,135),(1083,118),(1110,124),(1132,149),(1142,193),(1131,221),(1138,249),(1125,284),(1103,292),(1124,337),(1128,376),(1105,412),(1064,407),(1046,392),(1020,417),(1013,443),(974,474),(868,528),(804,552),(719,558),(618,532),(532,482),(485,442),(476,408),(461,385),(433,409),(400,415),(377,372),(379,332),(394,292),(373,271),(363,236),(372,211)]
ship0=C.ship.convert('RGBA'); alpha=Image.new('L',ship0.size);ImageDraw.Draw(alpha).polygon(pts,fill=255);ship0.putalpha(alpha.filter(ImageFilter.GaussianBlur(3)));ship0=ship0.crop((343,62,1152,565)); ship0=ImageEnhance.Brightness(ship0).enhance(1.20)
photo=ImageOps.fit(C.ship,(W,H),centering=(.5,.42));photo=ImageEnhance.Brightness(photo).enhance(1.18)

def rings(d,t,err,depth,amplitude,ink):
 for j in range(10,-1,-1):
  z=j*.36+1.0-depth
  if z<.25:continue
  r=145/z; cy=325+18*math.sin(j*.66+t*1.3)*min(1,abs(err)*2); cx=640+err*j*13
  for k in range(2):
   points=[]
   for i in range(129):
    a=i/128*math.tau; f=(8 if k==0 else 8+err*11); q=r*(1+amplitude*.20*math.sin(f*a+t*(5+2*k)+j*.82+k*err*3.7));
    x=cx+q*math.cos(a); y=cy+q*(.61+.16*math.sin(t*.8+j*.1))*math.sin(a)+q*.15*math.cos(a)
    points.append((x,y))
   amt=max(.13,min(1,.84/z)); base=ink if k else cyan
   col=tuple(int(c*amt) for c in base)
   d.line(points,fill=col,width=3 if z<1.3 else 1)

def opening(t):
 if t>3.56:return Image.new('RGB',(W,H),(4,8,14))
 im=BG.copy();d=ImageDraw.Draw(im)
 hz=float(np.interp(t,[0,.52,1.1,1.57,1.84,2.03,2.25,2.63],[12.8,12.8,16.1,19.5,18.1,18.4,18.4,18.4])); locked=t>=2.03
 dep=0 if t<2.55 else (t-2.55)**1.8*4.7; pick=t>3.03; ink=gold if pick else (183,250,220) if locked else (240,172,101)
 rings(d,t,(hz-18.4)/9,dep,.25 if locked else .82,ink)
 d.ellipse((632,318,648,334),outline=ink,width=2)
 for x,y,sx,sy in [(143,102,1,1),(1137,102,-1,1),(143,589,1,-1),(1137,589,-1,-1)]:C.corner(d,x,y,sx,sy,ink)
 tx(d,165,124,'STANTON / CIVIL RELAY 07',L,cyan);tx(d,1114,124,'NAV  /  SIGNATURE SCAN',M,cyan,'ra')
 tx(d,166,468,'CLASS V  /  CONTACT UNKNOWN' if pick else 'CARRIER LOCKED' if locked else 'TUNE TO RELAY CARRIER',L,ink)
 if t<2.58:
  x,y=165,523;d.line((x,y,x+386,y),fill=muted)
  for j in range(31): d.line((x+j*13,y-4,x+j*13,y+(10 if j%5==0 else 4)),fill=muted)
  marker=x+(hz-12)*43;d.polygon([(marker,y-3),(marker-6,y-16),(marker+6,y-16)],fill=ink);tx(d,166,553,'RELEASE TO SEND PING' if locked else 'DRAG  ◄   %.1f kHz   ►'%hz,M,ink)
 tx(d,1113,553,'PING AUTHORIZED' if locked else 'RX  /  REF + LIVE',M,ink,'ra')
 return im

def paste(im, asset, width,cx,cy):
 w=int(width);h=round(w*asset.height/asset.width);q=asset.resize((w,h),Image.Resampling.LANCZOS);im.paste(q,(round(cx-w/2),round(cy-h/2)),q)
def stars(d,x,y,c,u):
 for j in range(5):
  z=min(1,max(0,(u-j*.105)/.15));
  if z:tx(d,x+j*44,y,'★',font(34),tuple(int(v*z) for v in c))

def result(k,t):
 u=t-T; p=float(sm(u/.55)); in2=float(sm((u-.77)/.30));
 if k=='A':
  im=Image.new('RGB',(W,H),(20,23,24));d=ImageDraw.Draw(im)
  d.polygon([(0,0),(890,0),(601,720),(0,720)],fill=(242,185,71));d.polygon([(945,0),(1060,0),(789,720),(682,720)],fill=(71,56,29))
  for j in range(-4,15):d.line((j*104,0,j*104-265,720),fill=(104,82,39),width=1)
  tx(d,63,65,'AEGIS DYNAMICS  /  SHIP REQUISITION',M,(26,25,23));tx(d,1164+int(210*(1-p)),165,'05',font(330),(120,95,49),'ra')
  paste(im,ship0,800,785+280*(1-p),353);d=ImageDraw.Draw(im)
  if in2:
   yy=465+int((1-in2)*55);d.polygon([(0,yy),(758,yy),(715,yy+177),(0,yy+177)],fill=(17,21,25));tx(d,60,yy+16,'LIMITED PICKUP  /  AEGIS DYNAMICS',L,gold);tx(d,54,yy+30,'IDRIS-P',font(115));stars(d,938,587,gold,u-1.05)
 elif k=='B':
  im=Image.new('RGB',(W,H),(14,24,36));d=ImageDraw.Draw(im)
  for x in range(0,W,34):d.line((x,0,x,H),fill=(26,43,57));
  for y in range(0,H,34):d.line((0,y,W,y),fill=(26,43,57));
  s=float(sm(u/.65)); xs=round(53+160*(1-s)); d.rounded_rectangle((xs,54,800+xs//4,669),radius=27,fill=(229,230,217),outline=(255,208,126),width=3)
  tx(d,xs+28,78,'FLEET ACQUISITION / 0005',L,(43,55,65));d.rectangle((xs+24,128,785,570),fill=(23,42,55));
  for r in (110,145,180):d.ellipse((425-r,347-r,425+r,347+r),outline=(78,113,122),width=2)
  paste(im,ship0,650*s+8,425,350);d=ImageDraw.Draw(im);tx(d,xs+26,590,'STANTON TRANSFER RECORD',M,(47,57,61));
  if in2:
   d.rectangle((848,139,1187,204),outline=gold,width=2);tx(d,1018,172,'PICKUP VERIFIED',L,gold,'mm');tx(d,844,239,'Idris-P',font(72));tx(d,849,331,'CAPITAL FRIGATE',L,cyan);stars(d,847,391,gold,u-1.12)
 else:
  if u<.64:
   arr=A.hull(u,True); gloss=np.exp(-((A.X+.21*A.Y+1-3.6*u)/.067)**2)
   im=Image.fromarray(np.uint8(np.clip(arr*(.23+.75*p)+gloss[...,None]*np.array([121,182,207]),0,255)))
   d=ImageDraw.Draw(im);tx(d,60,62,'VISUAL ACQUISITION / CAPTURE 01',L,cyan)
  else:
   im=photo.copy();shade=Image.new('RGBA',im.size);g=ImageDraw.Draw(shade)
   for y in range(720):g.line((0,y,W,y),fill=(6,10,21,int(201*max(0,(y-357)/363))))
   im=Image.alpha_composite(im.convert('RGBA'),shade).convert('RGB');d=ImageDraw.Draw(im)
   uu=u-.64; rr=47+uu*313
   if uu<1.23:
    for i in range(2):d.ellipse((640-rr-i*34,342-rr*.57-i*22,640+rr+i*34,342+rr*.57+i*22),outline=(98,182,202),width=2)
   if u>1.36:
    tx(d,68,503,'AEGIS DYNAMICS    /    LIMITED PICKUP',L,gold);tx(d,60,518,'Idris-P',C.hero);stars(d,935,615,gold,u-1.72)
   tx(d,65,62,'RELAY 07   /   CONTACT CONFIRMED',M,cyan)
 if u<.18: im=Image.blend(im,Image.new('RGB',im.size,(245,219,149)),.30*(1-u/.18))
 return im

def audio(k):
 sr=48000; n=round(D*sr); mix=np.zeros((n,2));
 def read(path):
  with wave.open(str(path),'rb') as f: assert f.getframerate()==sr;return np.frombuffer(f.readframes(f.getnframes()),dtype='<i2').reshape(-1,2)/32768
 def add(at,x,g=1):
  j=round(at*sr);m=min(len(x),n-j);mix[j:j+m]+=g*x[:m]
 a=read(P/'aperture-mix.wav'); add(0,a[:round(sr*2.47)],.93); add(2.51,a[round(3.34*sr):round(4.25*sr)],.89);add(T,a[round(5.63*sr):round(6.77*sr)],.87)
 off={'A':.78,'B':.96,'C':1.36}[k]; add(T+off,a[round(7.23*sr):],1.01)
 t=np.arange(sr//3)/sr; z=.19*np.sin(2*np.pi*(75*t+2*(1-np.exp(-24*t))))*np.minimum(t/.008,1)*np.exp(-t*20)
 if k=='B':add(T+.59,np.column_stack((z,z*.56)))
 elif k=='C':add(T+.64,np.column_stack((z*.73,z)))
 f=np.tanh(mix*1.16)*.94
 with wave.open(str(P/f'fleet-{k}.wav'),'wb') as w:w.setparams((2,2,sr,0,'NONE','not compressed'));w.writeframes(np.int16(f*32767).tobytes())

def run(k):
 audio(k);out=P/f'fleet-{k}.mp4';cmd=['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-framerate',str(FPS),'-i','-','-i',str(P/f'fleet-{k}.wav'),'-c:v','libx264','-threads','2','-preset','fast','-crf','19','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-movflags','+faststart',str(out)]; p=sp.Popen(cmd,stdin=sp.PIPE)
 for j in range(round(FPS*D)):
  t=j/FPS;p.stdin.write((opening(t) if t<T else result(k,t)).tobytes())
 p.stdin.close();assert p.wait()==0

def board():
 b=Image.new('RGB',(1320,859),(9,14,20));d=ImageDraw.Draw(b);tx(d,24,22,'STANTON RELAY / REVEAL CUTS',font(32));
 ims=[(opening(1.3),'00  /  COCKPIT TUNING'),(result('A',6.25),'A   /   AEGIS IMPACT'),(result('B',6.25),'B   /   FLEET RECORD'),(result('C',6.25),'C   /   FIRST CONTACT')]
 for j,(i,t) in enumerate(ims):
  x=24+j%2*644;y=72+j//2*386;b.paste(i.resize((626,352),Image.Resampling.LANCZOS),(x,y));tx(d,x,y+357,t,L,cyan if j==0 else gold)
 b.save(P/'fleet-reveal-comparison.jpg',quality=94)
if __name__=='__main__':
 if len(sys.argv)>1:run(sys.argv[1])
 else:board()
