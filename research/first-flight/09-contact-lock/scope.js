// A passive-array display is drawn in the glass of the receiver. No target ID,
// banner state or inventory is given to the instrument before identification.
(() => {
  "use strict";
  const panel=document.getElementById("receiver"), glass=document.getElementById("scope");
  const identify=document.getElementById("identify"), g=glass.getContext("2d",{alpha:false});
  const plate=new Image(), handset=new Image();
  plate.src="visual/receiver.webp"; handset.src="visual/receiver-portrait.webp";
  const flat={left:.266,right:.805,top:.178,bottom:.690};
  const tall={left:.232,right:.808,top:.374,bottom:.558};
  const ticks = [0,.79,.98,1.56,1.70,1.84,2.24];
  let raf=0,last=-1,base=0,pressed=0,slot=1,quiet=false,armed=false;
  const clamp=n=>Math.max(0,Math.min(1,n));
  const ease=n=>{const a=clamp(n);return a*a*(3-2*a);};
  const bump=(n,c,w)=>Math.exp(-Math.pow((n-c)/w,2));
  function run(){
    if(!panel.hidden&&!raf)raf=requestAnimationFrame(draw);
  }
  function draw(now){
    raf=0;
    if(panel.hidden)return;
    if(now-last<30 && !quiet){run();return;}
    last=now;
    const xmit=pressed?(now-pressed)/1000:0;
    if(pressed && xmit>=.80){panel.hidden=true;return;}
    const raw=(now-base)/1000, t=quiet?3.2:raw;
    const w=panel.clientWidth,h=panel.clientHeight,vertical=w/h<.83;
    const px=Math.min(devicePixelRatio||1,1.5,1600/Math.max(1,w));
    if(glass.width!==Math.round(w*px)||glass.height!==Math.round(h*px)){
      glass.width=Math.round(w*px);glass.height=Math.round(h*px);
    }
    g.setTransform(px,0,0,px,0,0);
    g.fillStyle="#0b1416";g.fillRect(0,0,w,h);
    const im=vertical&&handset.naturalWidth?handset:plate;
    const portrait=im===handset, zone=portrait?tall:flat;
    const iw=im.naturalWidth||1600,ih=im.naturalHeight||900;
    const gain=1+.037*ease(t/2.8)+.28*ease((xmit-.08)/.67);
    const scale=(vertical&&!portrait?Math.max(w/iw,h*.63/ih):Math.max(w/iw,h/ih))*gain;
    const sw=iw*scale, sh=ih*scale;
    const sx=(w-sw)*.52+Math.sin(t*.63)*w*.0018, sy=(h-sh)*(portrait?.46:.42);
    if(im.naturalWidth)g.drawImage(im,sx,sy,sw,sh);
    g.fillStyle="rgba(1,10,13,.16)";g.fillRect(0,0,w,h);
    const left=sx+sw*zone.left,top=sy+sh*zone.top;
    const width=(zone.right-zone.left)*sw,height=(zone.bottom-zone.top)*sh;
    const cropWidth=Math.min(width,w*.90);
    const offset=Math.max(left,(w-cropWidth)/2-(portrait?0:w*.08));
    if(armed&&!pressed){
      identify.style.left=(Math.min(w-82,Math.max(82,offset+cropWidth*.77)))+"px";
      identify.style.top=Math.min(h-34,Math.max(34,top+height*.92))+"px";
    }
    const rings=ticks.reduce((a,n)=>a+(t<n?0:Math.exp(-(t-n)*8)),0);
    const lock=ease((t-1.83)/.78), lastPing=pressed?1-ease(xmit/.62):1;
    g.save();g.translate(left,top);g.scale(width/660,height/350);
    g.beginPath();g.rect(0,0,660,350);g.clip();
    g.globalCompositeOperation="screen";
    const warm=lock*.9;
    const light=(alpha,amber=warm)=>'rgba('+Math.round(106+142*amber)+','+Math.round(219-33*amber)+','+Math.round(198-98*amber)+','+Math.min(1,Math.max(0,alpha))+')';
    const print=(s,x,y,size,a,align="left")=>{
      g.font='500 '+size+'px "SFMono-Regular",Menlo,monospace';g.textAlign=align;
      g.fillStyle=light(a);g.fillText(s,x,y);
    };
    print("PASSIVE ARRAY",13,23,14,.77, "left");
    print("RX  /  "+String(slot).padStart(2,"0"),647,23,13,.71,"right");
    g.strokeStyle=light(.25);g.lineWidth=1;g.beginPath();g.moveTo(13,35);g.lineTo(648,35);g.stroke();
    // Stacked range returns. Rows nearest the observer contain the newest echoes.
    const drift=quiet?0:Math.sin(t*.95)*.005;
    const density=.095+.24*ease((t-.57)/.48)+.24*ease((t-1.42)/.43)+.45*ease((t-2.03)/.57);
    const sweep=(t*.44)%1;
    const flare=pressed?.9*Math.exp(-xmit*6):0;
    const halo=g.createRadialGradient(335,170,12,335,170,218);
    halo.addColorStop(0,light((.09*density+.045*rings+flare*.12)*lastPing));
    halo.addColorStop(1,light(0));g.fillStyle=halo;g.fillRect(22,38,615,244);
    for(let row=0;row<29;row++){
      const z=row/28, widthAt=475+85*z, start=330-widthAt/2-13*(1-z);
      const baseline=85+158*z;
      const dy=(z-.57)/.39, depth=Math.exp(-dy*dy*1.8);
      const illuminated=.11+.35*depth+.22*Math.exp(-Math.pow((z-sweep)/.12,2));
      g.strokeStyle=light((illuminated+flare*.22)*lastPing);g.lineWidth=1+.47*depth;
      g.beginPath();
      for(let p=0;p<=112;p++){
        const u=p/112;
        const centre=.52+drift+.085*(z-.50);
        const cascade=Math.sin(12*z+u*2.6)*.022;
        const signal=(33*bump(u,centre-.078+cascade,.12)+58*bump(u,centre+cascade,.054)
          +30*bump(u,centre+.09,.084)+19*bump(u,centre+.17,.035))*depth*density;
        const ripple=(1.7*Math.sin(p*1.79+row*2.65+t*.96)+.75*Math.sin(p*3.32-row*3.12))*(.62+signal*.054);
        const x=start+widthAt*u, y=baseline-signal-ripple;
        if(p)g.lineTo(x,y);else g.moveTo(x,y);
      }
      g.stroke();
    }
    // Sidelobes converge to a measured return. The square brackets retain the lock while awaiting input.
    const span=145-75*lock, mid=335, yy=152;
    g.strokeStyle=light((.37+.5*lock+flare*.2)*lastPing);g.lineWidth=1.4;
    for(const side of [-1,1]){
      const x=mid+side*span;g.beginPath();
      g.moveTo(x-side*11,yy-24);g.lineTo(x,yy-24);g.lineTo(x,yy-13);
      g.moveTo(x,yy+13);g.lineTo(x,yy+24);g.lineTo(x-side*11,yy+24);g.stroke();
    }
    for(let j=0;j<61;j++){
      const x=46+j*9.45;g.strokeStyle=light(j%5?.19:.44);g.beginPath();g.moveTo(x,259);g.lineTo(x,259+(j%5?3:7));g.stroke();
    }
    print(pressed?"DECODING":armed?"CONTACT LOCK":"ACQUIRING",18,305,17,.88);
    print(pressed?"OPEN CHANNEL":armed?"RETURN  /  STABLE":t>1.51?"ECHO  03":t>.78?"ECHO  02":"ECHO  01",19,326,11,.49);
    if(!armed&&!pressed)print("EM  ·  IR",645,311,11,.55,"right");
    g.restore();
    if(!quiet||(!armed && raw<3))run();
  }
  function close(){
    cancelAnimationFrame(raf);raf=0;last=-1;armed=false;pressed=0;
    identify.hidden=true;identify.disabled=true;panel.hidden=true;panel.classList.remove("transmit");
  }
  function open(n,reduced){
    close();slot=n;base=performance.now();quiet=reduced;panel.hidden=false;run();
  }
  function arm(){
    armed=true;identify.hidden=false;identify.disabled=false;run();
    // Wait for layout before focusing a physical button drawn on the glass.
    identify.focus({preventScroll:true});
  }
  function transmit(reduced){
    if(reduced){close();return;}
    pressed=performance.now();identify.hidden=true;identify.disabled=true;panel.classList.add("transmit");run();
  }
  window.addEventListener("resize",run);plate.onload=handset.onload=run;
  window.LongRangeReceiver={open,arm,transmit,close};
})();
