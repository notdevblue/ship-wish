from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps, ImageEnhance
import math, random
P=Path(__file__).parent
ART=P.parents[1]/'studies/star-citizen/assets/display'
W,H=1440,810
G='#ebc88d'; WHT='#f4ede0'; DIM='#98a9b8'; BLUE='#a6d3ea'
mono='/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'
serif='/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf'
fonts={}
def f(size,face):
  if (size,face) not in fonts: fonts[size,face]=ImageFont.truetype(face,size)
  return fonts[size,face]
def label(d,xy,s,size=15,color=WHT,face=mono,anchor=None):d.text(xy,s,font=f(size,face),fill=color,anchor=anchor)
def overlay(im,render,blur=0):
  l=Image.new('RGBA',im.size); render(ImageDraw.Draw(l)); return Image.alpha_composite(im,l.filter(ImageFilter.GaussianBlur(blur)) if blur else l)
def header(im,no,time,phase,caption):
  d=ImageDraw.Draw(im);d.line((56,72,1384,72),fill='#3b4b55',width=1)
  label(d,(56,44),'ORBITAL  /  WISH',14);label(d,(W//2,44),f'{no}  /  {time}',13,DIM,anchor='mt')
  label(d,(1384,44),'SKIP  >' if no!='04' else 'ACQUISITION COMPLETE',13,DIM,anchor='rt')
  d.line((56,750,1384,750),fill='#3b4b55',width=1);label(d,(56,769),phase,14,G);label(d,(1384,769),caption,12,DIM,anchor='rt')
  return im
def ring(d,x,y,r,color,width=1):
  for i in range(4):d.arc((x-r,y-r,x+r,y+r),i*90+7,i*90+81,fill=color,width=width)
def dark(photo=.0):
  if photo:
    art=ImageOps.fit(Image.open(ART/'ship-full-a-full-a-rsi-28.jpg').convert('RGB'),(W,H),centering=(.50,.46));return Image.blend(Image.new('RGB',(W,H),'#090f17'),art,photo).convert('RGBA')
  b=Image.new('RGB',(W,H),'#070b13');return b.convert('RGBA')
def stars(im,seed,radial=False):
  rnd=random.Random(seed);d=ImageDraw.Draw(im);x0,y0=840,362
  for i in range(350 if radial else 160):
    x,y=rnd.randrange(12,W-12),rnd.randrange(84,730);dx,dy=x-x0,y-y0;dist=math.hypot(dx,dy)
    v=rnd.randrange(55,125)
    if radial:
      if dist<40:continue
      scale=rnd.uniform(.025,.32);c=(v+40,v+15,v-5);d.line((x,y,x+dx*scale,y+dy*scale),fill=c,width=1 if i%9 else 2)
    else:d.point((x,y),fill=(v,v+13,v+22))
# 01 / alignment: residual banner, machinery in foreground
im=dark(.19);stars(im,21); d=ImageDraw.Draw(im);x,y=850,365
for r,c in [(171,'#526879'),(230,'#384d5c'),(92,'#82846c')]:ring(d,x,y,r,c)
for a in range(0,360,5):
  t=math.radians(a); u,v=math.cos(t),math.sin(t); r=238; rr=r+(13 if a%30==0 else 4);d.line((x+u*r,y+v*r,x+u*rr,y+v*rr),fill='#536c7c')
d.arc((x-230,y-230,x+230,y+230),196,273,fill=BLUE,width=3);d.arc((x-171,y-171,x+171,y+171),14,91,fill=G,width=2)
for k in [-1,1]:d.line((x+k*20,y,x+k*47,y),fill=BLUE);d.line((x,y+k*20,x,y+k*47),fill=BLUE)
d.rectangle((x-5,y-5,x+5,y+5),outline=G);label(d,(100,328),'Quantum',64,WHT,serif);label(d,(104,411),'CALIBRATING  /  ALIGN TO TARGET',13,BLUE);d.line((105,455,441,455),fill='#536772');d.line((105,455,321,455),fill=G,width=3);label(d,(105,473),'NAV LOCK',12,DIM)
header(im,'01','0.35 s','QUANTUM ALIGNMENT','BANNER  >  NAV LOCK').convert('RGB').save(P/'wish-motion-01.jpg',quality=95)
# 02 / gold rarity signal, identity deliberately absent
im=dark();stars(im,27,True);x,y=840,362
for blur,radius in [(64,105),(30,52),(13,24)]:
  im=overlay(im,lambda d,r=radius:d.ellipse((x-r,y-r,x+r,y+r),fill=(238,160,61,140)),blur)
d=ImageDraw.Draw(im)
for r,c in [(70,'#e7b975'),(124,'#71532e'),(208,'#483b29')]:ring(d,x,y,r,c,2 if r==70 else 1)
d.line((365,y,1265,y),fill='#986e3d');d.line((x-100,y,x+100,y),fill=G,width=2);d.ellipse((x-7,y-7,x+7,y+7),fill='#fff1cc')
label(d,(100,309),'Gold signal',63,WHT,serif);label(d,(105,391),'5-STAR RETURN',15,G);label(d,(105,422),'VESSEL ID PENDING',13,DIM)
header(im,'02','0.95 s','RARITY DETECTED','TIER KNOWN  /  ID WITHHELD').convert('RGB').save(P/'wish-motion-02.jpg',quality=96)
# 03 / slit scan of authentic portrait
full=dark(.87);im=dark(.22); beam=Image.new('L',(W,H));bd=ImageDraw.Draw(beam);bd.polygon([(704,76),(887,76),(1175,749),(973,749)],fill=240);im.paste(full,(0,0),beam.filter(ImageFilter.GaussianBlur(22)))
im=overlay(im,lambda d:d.line((810,90,1092,726),fill=(250,193,112,130),width=5),11);d=ImageDraw.Draw(im);d.line((810,90,1092,726),fill='#b9a98d',width=1)
for x,y,k,m in [(350,154,1,1),(1150,154,-1,1),(350,660,1,-1),(1150,660,-1,-1)]:d.line((x+k*27,y,x,y,x,y+m*27),fill='#cdb280',width=2)
label(d,(100,435),'Hull scan',56,WHT,serif);label(d,(104,510),'DOCK APPROACH  /  ID SCAN',13,DIM)
header(im,'03','1.75 s','DOCK INBOUND','ORIGINAL SHIP ART  /  LIGHT PASS').convert('RGB').save(P/'wish-motion-03.jpg',quality=95)
# 04 / reveal then visible fixed summary strip
im=dark(.94)
im=overlay(im,lambda d:(d.rectangle((0,73,418,742),fill=(5,10,16,145)),d.rectangle((0,566,W,747),fill=(5,10,16,218))),42)
d=ImageDraw.Draw(im);label(d,(95,402),'LIMITED PICKUP',14,G);label(d,(88,432),'Idris-P',101,WHT,serif);label(d,(97,548),'AEGIS DYNAMICS  /  CAPITAL FRIGATE',13,BLUE)
for i in range(5):
 x=107+i*29;y=395;d.line((x,y,x+9,y),fill=G)
label(d,(96,625),'10-DRAW  /  ACQUISITION MANIFEST',14,DIM)
for i in range(10):
 x=96+i*71;c=G if i==5 else '#7595a9';d.rounded_rectangle((x,658,x+62,713),radius=3,outline=c,fill='#101e29');label(d,(x+31,686),f'{i+1:02}',13,c,anchor='mm')
d.rounded_rectangle((1135,656,1344,714),radius=4,fill='#e5bf80');label(d,(1239,685),'VIEW RESULTS  >',14,'#151922',anchor='mm')
header(im,'04','2.80 s','VESSEL IDENTIFIED','SHIP ART  ©  CLOUD IMPERIUM').convert('RGB').save(P/'wish-motion-04.jpg',quality=95)
