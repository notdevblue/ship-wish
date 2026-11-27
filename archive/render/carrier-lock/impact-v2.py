import math, wave, subprocess as sp
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageEnhance
import frequency as F
P=Path(__file__).parent; W,H=F.W,F.H; FPS=30; N=217
REL=2.53; CONTACT=3.98; WIDE=4.51; TITLE=5.08; BADGE=5.46
C=F.C; A=F.A; sm=C.sm; tx=F.tx
cream=(255,244,211); gold=(248,178,59); ink=(13,17,23); cold=(150,211,222)
font=F.font; huge=font(156); sec=font(38); X,Y=A.X,A.Y

def state(t):
 if t<REL:return F.opening(t)
 if t<CONTACT:
  u=t-REL
  # Continue the same pair of wavefronts through the launch, with separate depth/speed.
  ref=2.56+u*.97
  im=F.BG.copy(); d=ImageDraw.Draw(im)
  grade=u>.84; c=gold if grade else cold
  F.rings(d,ref,0,min(.94,u/1.45)**1.72*2.67,.22+.19*u,c)
  tx(d,72,65,'STANTON / CIVIL RELAY 07',F.L,cold);tx(d,1208,65,'RETURN / CLASS V' if grade else 'ACTIVE PING / LISTEN',F.M,c,'ra')
  if grade: tx(d,74,626,'5★   /   IDENTITY SEALED',F.L,gold)
  if u>1.25:im=Image.blend(im,Image.new('RGB',im.size,(4,6,9)),float(sm((u-1.25)/.105)))
  return im
 if t<WIDE:
  u=t-CONTACT; art=A.hull(.22+u*.87,True); cut=-.99+3.85*u
  beam=np.exp(-((X+.42*Y-cut)/.104)**2)
  m=.17+.69*sm((cut-X-.42*Y)/.22)
  arr=art*m[...,None]+beam[...,None]*np.array([134,108,59],dtype=np.float32)
  im=Image.fromarray(np.uint8(np.clip(arr,0,255)));d=ImageDraw.Draw(im)
  d.line((48,57,180,57),fill=cold,width=2);tx(d,50,68,'OPTICAL CONTACT / 01',F.M,cold)
  return im
 u=t-WIDE; q=float(sm(u/.44)); xoff=int((1-q)*195)
 # Diagonal transition opens ahead of the profile; motion settles before title strike.
 im=Image.new('RGB',(W,H),ink);d=ImageDraw.Draw(im)
 gx=int(890*q);d.polygon([(0,0),(gx,0),(gx-290,H),(0,H)],fill=gold)
 d.polygon([(gx+19,0),(gx+102,0),(gx-188,H),(gx-268,H)],fill=(106,73,26))
 for j in range(12):
  x=j*72-110
  if x<gx-22:d.line((x,0,x-290,H),fill=(157,109,33),width=1)
 ghost=font(224); d.text((1230,76),'V',font=ghost,fill=(37,41,46),anchor='ra',stroke_width=2,stroke_fill=(89,72,51))
 if u>.065:
  qq=float(sm((u-.065)/.49)); start=1-qq
  F.paste(im,F.ship0,880+150*start,791+510*start,325+53*start)
 d=ImageDraw.Draw(im)
 if u>.32:tx(d,61,55,'AEGIS DYNAMICS  //  STANTON RELAY',F.M,ink)
 if t>=TITLE:
  z=t-TITLE; px=int(max(0,1-z/.16)*32); yy=488+px
  d.polygon([(0,yy),(782,yy),(708,yy+166),(0,yy+166)],fill=ink)
  d.polygon([(0,yy),(782,yy),(778,yy+6),(0,yy+6)],fill=cream if z<.095 else gold)
  tx(d,48,yy+16,'IDRIS-P',huge,cream)
 if t>=BADGE:
  d.polygon([(59,456),(303,456),(291,483),(59,483)],fill=ink);tx(d,73,461,'LIMITED PICKUP',F.M,cream)
  tx(d,64,677,'CAPITAL FRIGATE / ACQUISITION CONFIRMED',F.M,ink)
  for j in range(5):
   s=float(sm((t-BADGE-.047*j)/.16));
   if s>.04:tx(d,1001+j*40,608,'★',sec,tuple(round(k*s) for k in gold))
 return im

def make_mix():
 sr=48000; n=N*sr//FPS; mix=np.zeros((n,2)); rng=np.random.default_rng(774)
 def clip(at,w,vol=1,pan=0):
  if w.ndim==1:w=w[:,None]*np.sqrt((1+np.array([-pan,pan]))/2)
  st=round(at*sr);l=min(len(w),n-st);mix[st:st+l]+=w[:l]*vol
 def tt(d):return np.arange(round(d*sr))/sr
 def source(p):
  f=sp.check_output(['ffmpeg','-v','error','-i',str(P/p),'-ac','1','-ar',str(sr),'-f','f32le','-']);a=np.frombuffer(f,dtype=np.float32); ix=np.flatnonzero(abs(a)>abs(a).max()*.07)[0];a=a[max(0,ix-96):];return a/max(abs(a))
 def band(d,lo,hi):
  t=tt(d); x=rng.normal(size=len(t)); hz=np.maximum(1,np.fft.rfftfreq(len(x),1/sr));v=np.fft.irfft(np.fft.rfft(x)/(1+(hz/hi)**6)/(1+(lo/hz)**6),n=len(x)); return v/(np.std(v)+1e-7)
 def ring(at,d,f,g,pan,dec):
  t=tt(d); en=sm(t/.011)*sm((d-t)/.11)*np.exp(-t*dec);clip(at,en*(np.sin(t*f*math.tau)+.28*np.sin(t*f*2.017*math.tau))*g,pan=pan)
 with wave.open(str(P/'mix.wav'),'rb') as w: old=np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').reshape(-1,2)/32768
 # Preserve tuning Foley, move the latch itself to the visible lock frame.
 cut=round(2.22*sr); pre=old[:cut]*sm((2.22-tt(2.22))/.07)[:,None];clip(0,pre,.86)
 click=source('clank1.wav');clip(2.03,click[:round(.31*sr)],.37,-.23)
 t=tt(1.24); rise=sm(t/.13)*sm((1.24-t)/.17); clip(REL,(band(1.24,175,2000)*.052+np.sin(math.tau*(96*t+51*t*t))*.051)*rise,pan=.32)
 ring(REL+.85,.40,335,.105,.13,8)
 t=tt(.45);clip(CONTACT,band(.45,58,370)*.052*sm(t/.038)*np.exp(-t*6),pan=-.22)
 t=tt(.32);clip(WIDE,band(.32,320,4900)*.105*sm(t/.035)*np.exp(-t*13),pan=.24)
 t=tt(.8); shot=(np.sin(math.tau*(49*t+2.0*(1-np.exp(-17*t))))+.40*np.sin(math.tau*112*t))*sm(t/.009)*np.exp(-t*8)
 clip(TITLE,shot,.61);clip(TITLE,click,.23,.07)
 for i,(f,delay) in enumerate([(164.81,.10),(246.94,.10),(329.63,.19),(493.88,.31),(554.37,.52)]):
  ring(TITLE+delay,1.58,f,.113-.010*i,(-1)**i*.35,2.9)
 clip(BADGE,source('lightclunk1.wav')[:5600],.113,.31)
 pcm=np.tanh(mix*1.15)*.94
 with wave.open(str(P/'impact-v2.wav'),'wb') as w:w.setparams((2,2,sr,0,'NONE','not compressed'));w.writeframes(np.int16(pcm*32767).tobytes())

def run():
 make_mix(); dst=P/'stanton-relay-aegis-impact-v2.mp4'
 cmd=['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-framerate',str(FPS),'-i','-','-i',str(P/'impact-v2.wav'),'-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',str(dst)]; proc=sp.Popen(cmd,stdin=sp.PIPE)
 for i in range(N):proc.stdin.write(state(i/FPS).tobytes())
 proc.stdin.close();assert proc.wait()==0
if __name__=='__main__':run()
