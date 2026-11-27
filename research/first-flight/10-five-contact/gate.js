// Draw the original Cycles reader at the audio clock's contact times. Each cell
// contains a real photographed render of 0–5 lit lenses and their reflected light.
(() => {
  "use strict";
  const panel=document.getElementById("receiver"), canvas=document.getElementById("scope");
  const button=document.getElementById("identify"),g=canvas.getContext("2d");
  const cue=window.DRAW_MEDIA.contact,sets=new Map();
  let frame=0,started=0,pressed=null,armed=false,still=false,last="";
  const orientation=()=>matchMedia("(max-aspect-ratio: 3/4)").matches?"p":"w";
  function image(path){const im=new Image();im.onload=refresh;im.src="visual/"+path+".webp";return im;}
  function sheets(layout){
    if(!sets.has(layout))sets.set(layout,{
      film:[0,1,2,3].map(i=>image(layout+"-reel-"+i)),
      first:image(layout+"-first"),four:image(layout+"-four"),five:image(layout+"-five")
    });
    return sets.get(layout);
  }
  function refresh(){last="";schedule();}
  function schedule(){if(!frame&&!panel.hidden)frame=requestAnimationFrame(paint);}
  function paint(now){
    frame=0;if(panel.hidden)return;
    const w=panel.clientWidth,h=panel.clientHeight,layout=orientation(),set=sheets(layout);
    const p=Math.min(devicePixelRatio||1,1.5,1600/Math.max(w,h));
    if(canvas.width!==Math.round(w*p)||canvas.height!==Math.round(h*p)){
      canvas.width=Math.round(w*p);canvas.height=Math.round(h*p);last="";
    }
    // The browser can deliver a frame sampled just before the input handler.
    // Keep that frame at the start of the shot and continue on the next tick.
    const t=Math.max(0,now-started);
    const tx=pressed===null?-1:Math.max(0,now-pressed);
    let idx,rock=0,source;
    if(tx>=0){
      const shift=tx-cue.fifthMs;
      idx=shift<0?21:Math.min(28,22+Math.floor(shift/41.667));
      if(shift>=0&&shift<130)rock=.0032*Math.sin(shift/27)*Math.exp(-shift/53);
      source=shift<0?set.four:set.five;
      if(tx>=590)panel.classList.add("handoff");
      if(tx>=775){close();return;}
    }else if(armed||still){idx=21;source=set.four;}
    else if(t<400){idx=Math.min(9,Math.floor(t/40));source=set.first;}
    else if(t<cue.pinsMs[0]){
      idx=10+Math.min(7,Math.floor((t-400)/40));source=set.first;
    }else{
      const n=cue.pinsMs.filter(v=>t>=v).length;idx=17+n;
      const miss=t-cue.missMs;
      if(miss>=0&&miss<180)rock=-.0029*Math.sin(miss/22)*Math.exp(-miss/60);
      source=n===4?set.four:set.first;
    }
    const atlas=set.film[Math.floor(idx/8)];
    let sx=0,sy=0,sw,sh;
    // Full-resolution stills preserve source reflections during indefinite holds.
    if((!armed||tx>=0)&&atlas.naturalWidth){
      source=atlas;sw=atlas.naturalWidth/4;sh=atlas.naturalHeight/2;
      sx=idx%4*sw;sy=(Math.floor(idx/4)%2)*sh;
    }else{sw=source.naturalWidth;sh=source.naturalHeight;}
    const mark=[layout,idx,source.src,Math.round(rock*10000),canvas.width,canvas.height].join();
    if(source.naturalWidth&&last!==mark){
      last=mark;g.setTransform(p,0,0,p,0,0);
      const scale=Math.max(w/sw,h/sh)*(1+Math.abs(rock)*2),dw=sw*scale,dh=sh*scale;
      g.drawImage(source,sx,sy,sw,sh,(w-dw)/2+w*rock,(h-dh)/2,dw,dh);
    }
    if(!armed||pressed!==null)schedule();
  }
  function close(){
    cancelAnimationFrame(frame);frame=0;panel.hidden=true;panel.classList.remove("handoff");
    button.hidden=true;button.disabled=true;pressed=null;armed=false;
  }
  function open(slot,reduced){
    close();still=reduced;started=performance.now();panel.hidden=false;pressed=null;refresh();
  }
  function arm(){armed=true;button.hidden=false;button.disabled=false;refresh();button.focus({preventScroll:true});}
  function transmit(reduced){
    if(reduced){close();return;}
    pressed=performance.now();button.hidden=true;button.disabled=true;refresh();
  }
  window.addEventListener("resize",refresh);
  // Load the small reel sheets before the player can reach a 5-star slot.
  sheets(orientation());
  window.FiveContactGate={open,arm,transmit,close};
})();
