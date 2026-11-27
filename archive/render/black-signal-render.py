from pathlib import Path
import os, subprocess as sp, math, wave
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter,ImageOps
P=Path(__file__).parent; W,H=1184,666; FPS=30; D=5.8; REVEAL=3.1
F='/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'; S='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; E='/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf'
def font(path,sz): return ImageFont.truetype(path,sz)
M=font(F,13); XS=font(F,10); L=font(F,19); BIG=font(E,123); TITLE=font(S,49)
gold=(249,187,87); bone=(245,230,199); muted=(150,150,143); dark=(9,10,12)
rng=np.random.default_rng(719); stars=rng.uniform(0,1,(190,4)); xyz=rng.uniform(-1,1,(260,3)); a=np.linspace(0,2*np.pi,181); X,Y=np.meshgrid(np.linspace(-1,1,W,dtype=np.float32),np.linspace(-1,1,H,dtype=np.float32)); vign=np.clip(1-(X**2+Y**2)*.25,.36,1)
raw=Image.open(P.parents[1]/'studies/star-citizen/assets/display/ship-full-a-full-a-rsi-28.jpg').convert('RGB'); off=ImageOps.fit(raw,(W,H),Image.Resampling.LANCZOS,centering=(.55,.46)); photo=np.asarray(off,dtype=np.float32)
def smooth(x): x=np.clip(x,0,1);return x*x*(3-2*x)
def text(d,x,y,s,f,c,anchor=None): d.text((x,y),s,font=f,fill=c,anchor=anchor)
def hud(im,phase,t):
 d=ImageDraw.Draw(im); ink=gold if phase>=2 else muted
 for x,y,sx,sy in [(38,35,1,1),(W-39,35,-1,1),(38,H-39,1,-1),(W-39,H-39,-1,-1)]:
  d.line([(x+sx*22,y),(x,y),(x,y+sy*16)],fill=ink,width=1)
 text(d,56,48,'ORBITAL WISH   /   SIGNAL INTERCEPT',M,bone);text(d,W-56,48,'CH. 05  /  DEEP SPACE',M,ink,'ra');
 text(d,W-56,H-64,f'T+ {t:04.2f}',M,ink,'ra')
 for j in range(29):
  c=ink if j/29<t/D else (49,49,48); x=W-57-j*6;d.line((x,H-47,x,H-42-(j%5==0)*3),fill=c)

def shot(t):
 if t>=REVEAL:
  d=t-REVEAL; flare=math.exp(-d*9); sweep=np.exp(-((X-.6+d*1.5+Y*.19)/.17)**2)*math.exp(-d*1.55)
  grade=(.68+smooth(d/.7)*.43)*vign; base=photo*grade[...,None]; base+=sweep[...,None]*np.array([31,20,3],dtype=np.float32)
  base+=flare*np.exp(-((X-.48)**2*2+Y*Y*4))[...,None]*np.array([120,72,28],dtype=np.float32)
  shade=np.clip((Y-.08)*.76,0,.63);base*=1-shade[...,None]; im=Image.fromarray(np.uint8(np.clip(base,0,255))); hud(im,3,t)
  p=ImageDraw.Draw(im); p.line((61,418,190,418),fill=gold,width=2)
  if d>.22:
   text(p,60,437,'05  /  LIMITED PICKUP',L,gold); text(p,51,442,'Idris-P',BIG,bone)
   text(p,65,592,'AEGIS DYNAMICS    /    CAPITAL FRIGATE',M,bone)
   text(p,W-59,539,'ACQUIRED',M,gold,'ra')
  return im
 if t>2.91:
  return Image.new('RGB',(W,H),(4,4,5))
 im=Image.new('RGB',(W,H),dark); d=ImageDraw.Draw(im); g=Image.new('RGB',(W,H)); gd=ImageDraw.Draw(g)
 power=smooth((t-1.38)/.50); cx=W*.55+math.sin(t*3.3)*38; cy=H*.47+math.sin(t*2.0)*18
 for xx,yy,v,k in stars:
  sx=(xx*W+t*7*(k+.05))%W; sy=yy*H; col=int(23+v*v*66);d.point((sx,sy),fill=(col,col,col+9))
 # Annular planes have their own world depth. Projection and roll change every frame.
 if t<1.13:
  cy=H*.46; w=(.47+.48*smooth(t/1.06))*W
  d.rectangle((59,240,W-60,398),fill=(14,16,19),outline=(54,57,61)); d.line((59,319,W-60,319),fill=(53,60,66))
  for j in range(128):
   x=59+j*(W-120)/127; q=(j/127-.57); env=math.exp(-q*q*14); h=(6+env*(20+44*smooth(t/.94)))*(abs(math.sin(j*.71+t*19)*math.sin(j*.10-t*4))+.08)
   c=(217,225,220) if x<59+w*.66 else (65,72,79);d.line((x,319-h,x,319+h),fill=c,width=2)
  x=78+(t/1.13)*(W-145);d.line((x,240,x,398),fill=gold);gd.line((x,243,x,396),fill=(109,68,22),width=5)
  text(d,64,171,'UNKNOWN RETURN',TITLE,bone);text(d,65,217,'01  /  NARROWBAND LISTEN',M,muted);text(d,65,434,'SIGNATURE INCOMPLETE',L,bone)
 else:
  u=(t-1.13)/1.78; speed=1.3*u+u**4*12.7; roll=.23+u*.46; f=440
  def project(x,y,z):
   x0=x*math.cos(roll)-y*math.sin(roll); y0=x*math.sin(roll)+y*math.cos(roll)
   return np.column_stack((cx+f*x0/z,cy+f*y0/z))
  for k in range(24,0,-1):
   z=k*1.22-speed
   if z<.30: continue
   radius=1.65+(k%4)*.084; tilt=.21+u*.13
   coords=project(radius*np.cos(a),radius*np.sin(a)*.84,z+radius*np.sin(a)*tilt)
   bright=max(.08,min(1,3.9/z)); marker=(k%3==0); c=np.array([249,168,58] if power>.24 else [126,151,170]); c=tuple((c*bright*(.73+.27*power)*(1 if marker else .49)).astype(int));
   if marker:
    for i,j in [(4,49),(55,86),(93,138),(144,177)]:
     pts=[tuple(p) for p in coords[i:j]];d.line(pts,fill=c,width=2 if z>4 else 4);gd.line(pts,fill=c,width=9)
   else: d.line([tuple(p) for p in coords],fill=c,width=1)
  for qx,qy,qz in xyz:
   z=(qz*9-speed)%18+.23; q=project(np.array([qx*4]),np.array([qy*3]),np.array([z]))[0]
   if not (0<q[0]<W and 0<q[1]<H): continue
   v=min(1,2/z); tail=(q-[cx,cy])*(.022+u**5*.25)*v; c=int(27+150*v)
   d.line((q[0],q[1],q[0]-tail[0],q[1]-tail[1]),fill=(c,int(c*(.84-power*.18)),int(c*(.78-power*.33))))
  for r in (7,16,27): d.ellipse((cx-r,cy-r,cx+r,cy+r),outline=gold if power>.5 else muted)
  p0=170 if power>.5 else 120; gd.ellipse((cx-14,cy-14,cx+14,cy+14),fill=(p0,int(p0*.61),29))
  text(d,62,H-91,'02  /  CLASS V RETURN' if power>.57 else '02  /  PHASE MATCH',L,gold if power>.57 else bone)
  if power>.57: text(d,63,H-69,'RANK CONFIRMED    /    IDENTITY SEALED',M,muted)
 im=Image.fromarray(np.uint8(np.clip(np.asarray(im,dtype=np.float32)+np.asarray(g.filter(ImageFilter.GaussianBlur(11)),dtype=np.float32)*.63,0,255)));hud(im,int(power>.5)+1,t);return im

def audio():
 sr=48000; n=round(D*sr); mix=np.zeros((n,2)); rr=np.random.default_rng(461)
 def stem(at,x,pan=0):
  i=round(at*sr); m=min(n-i,len(x)); mix[i:i+m,0]+=x[:m]*math.sqrt(.5*(1-pan)); mix[i:i+m,1]+=x[:m]*math.sqrt(.5*(1+pan))
 def time(length): return np.arange(round(sr*length))/sr
 def band(length,lo,hi):
  t=time(length); f=np.fft.rfftfreq(len(t),1/sr); hz=np.maximum(f,1); a=np.fft.rfft(rr.standard_normal(len(t)));a*=1/(1+(hz/hi)**6)/(1+(lo/hz)**6); x=np.fft.irfft(a,n=len(t));return x/(np.std(x)+1e-9)
 def sine(f,t):return np.sin(2*np.pi*f*t)
 def knock(at,pan,v):
  t=time(.24); x=.25*sine(90,t)*np.exp(-t*27)+.10*band(.24,800,6800)*np.exp(-t*70);stem(at,v*x*np.minimum(t/.002,1),pan)
 t=time(2.93); e=smooth(t/.3)*smooth((2.93-t)/.125); stem(0,e*(.084*sine(52,t)+.037*sine(103,t+.002*sine(1.7,t))));stem(0,e*.054*band(2.93,75,540),-.34)
 for j,at in enumerate([.13,.39,.72,1.15,1.42,1.67,1.88,2.07,2.24,2.39,2.52,2.63,2.72]):knock(at,(-1)**j*.57,.46+.49*at/2.72)
 t=time(1.76); e=smooth(t/1.26)*smooth((1.76-t)/.14);stem(1.15, e*(.092*np.sin(2*np.pi*(112*t+208*t**3))+.042*band(1.76,500,3200)),.25)
 t=time(2.7); env=smooth(t/.012)*np.exp(-t*2.5);stem(REVEAL,(.59*np.sin(2*np.pi*(41*t+3*(1-np.exp(-t*16))))+.16*sine(115,t))*env);stem(REVEAL,.19*band(2.7,90,5700)*np.exp(-t*9)*smooth(t/.009))
 for j,f in enumerate([130.81,196,261.63,311.13,392,523.25,587.33]):
  d=.011*j; t=time(2.7-d); e=smooth(t/.095)*np.exp(-t*.92)*smooth((2.7-d-t)/.36);x=np.zeros(len(t))
  for delta in [-.004,.002,.007]:x+=(sine(f*(1+delta),t+.00046*sine(4.4+j*.3,t))+.26*sine(2.001*f*(1+delta),t)+.10*sine(3.0*f,t))/3
  stem(REVEAL+d,x*e*(.116 if j<3 else .061),(-1)**j*(.24+.077*j));
  if j>2: stem(REVEAL+d+.093,x*e*.019,(-1)**(j+1)*.83)
 mix=np.tanh(mix*1.55)*.89
 with wave.open(str(P/'black-signal-mix.wav'),'wb') as f:f.setparams((2,2,sr,0,'NONE','not compressed')); f.writeframes(np.int16(np.clip(mix,-1,1)*32767).tobytes())

def main():
 audio(); out=P/'black-signal.mp4'
 cmd=['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-framerate',str(FPS),'-i','-','-i',str(P/'black-signal-mix.wav'),'-c:v','libx264','-preset','fast','-crf','19','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',str(out)]
 f=sp.Popen(cmd,stdin=sp.PIPE)
 for j in range(round(D*FPS)): f.stdin.write(shot(j/FPS).tobytes())
 f.stdin.close(); assert f.wait()==0
 board=Image.new('RGB',(1240,849),(13,14,16)); b=ImageDraw.Draw(board);text(b,26,23,'BLACK SIGNAL',font(S,36),bone); text(b,1214,38,'ORBITAL WISH / AUDIOVISUAL STUDY',M,muted,'ra')
 for i,(t,label) in enumerate([(.75,'01   /   LISTEN'),(1.56,'02   /   PHASE LOCK'),(2.72,'03   /   CLASS V'),(4.18,'04   /   IDRIS-P')]):
  x=26+(i%2)*602;y=81+(i//2)*373; board.paste(shot(t).resize((586,330),Image.Resampling.LANCZOS),(x,y));text(b,x,y+341,label,M,gold if i>=2 else muted)
 board.save(P/'black-signal-concept.jpg',quality=94)
if __name__=='__main__':main()
