// One music transport survives slot changes. The score phrase and the short effects have independent gains.
(() => {
  "use strict";
  const sounds=window.SHIP_AUDIO_BANK;
  let ctx,master,bedGain,music,phrase,phase="banner",slot=0,muted=false,unlocked=false;
  let cueSerial=0,phraseBegun=false,restoreTimer,hidden=document.hidden;
  const buffers=new Map(), effects=new Set();
  const gainByKey={accept:1,advance:.92,common:.97,repeat:.93,four:1,release:.95,flyby:.91,board:1};
  const now=()=>ctx?.currentTime||0;
  const announce=(key,offset,gain)=>window.dispatchEvent(new CustomEvent("shipdraw-sound",{detail:{key,at:performance.now(),offset,volume:gain}}));
  function curve(param,value,secs){
    const t=now();
    if(typeof param.cancelAndHoldAtTime==="function")param.cancelAndHoldAtTime(t);
    else{const present=param.value;param.cancelScheduledValues(t);param.setValueAtTime(present,t);}
    param.linearRampToValueAtTime(value,t+Math.max(.009,secs));
  }
  function getBuffer(key){
    if(buffers.has(key))return buffers.get(key);
    const encoded=sounds[key];if(!encoded)return Promise.resolve(null);
    const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    const pending=ctx.decodeAudioData(bytes.buffer).catch(()=>null);
    buffers.set(key,pending);return pending;
  }
  function closeVoice(voice,sec){
    if(!voice||voice.ended)return;
    curve(voice.gain.gain,0,sec);
    try{voice.source.stop(now()+sec+.015);}catch{}
  }
  function makeVoice(key,buffer,destination,level,offset=0,loop=false){
    const src=ctx.createBufferSource(),g=ctx.createGain();
    src.buffer=buffer;src.loop=loop;g.gain.value=level;
    if(loop){src.loopStart=0;src.loopEnd=Math.min(31.648354,buffer.duration);}
    src.connect(g).connect(destination);
    const voice={key,source:src,gain:g,ended:false};
    src.onended=()=>{voice.ended=true;effects.delete(voice);src.disconnect();g.disconnect();};
    src.start(0,Math.min(offset,buffer.duration-.01));announce(key,offset,level);
    return voice;
  }
  const baseLevel=()=>(phase==="result"||phase==="landing") ? .79 : .98;
  function startBed(){
    if(!ctx||music||!unlocked||muted||hidden)return;
    getBuffer("flight-deck").then(b=>{
      if(!b||music||!unlocked||muted||hidden||ctx.state!=="running")return;
      music=makeVoice("flight-deck",b,bedGain,1,0,true);
      bedGain.gain.value=0;curve(bedGain.gain,phase==="rare"?.13:baseLevel(),.45);
    });
  }
  function unlock(e){
    if(e?.isTrusted===false||muted||hidden)return;
    if(unlocked&&ctx.state==="running"){startBed();return;}
    if(!ctx){
      const AudioAPI=window.AudioContext||window.webkitAudioContext;
      if(!AudioAPI||!sounds)return;
      ctx=new AudioAPI();master=ctx.createGain();master.gain.value=.93;
      const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-4;limiter.knee.value=4;
      limiter.ratio.value=5;limiter.attack.value=.003;limiter.release.value=.14;
      master.connect(limiter).connect(ctx.destination);bedGain=ctx.createGain();bedGain.connect(master);
      for(const key of Object.keys(sounds))getBuffer(key);
    }
    unlocked=true;ctx.resume().then(startBed).catch(()=>{});
  }
  function effect(key){
    if(!unlocked||muted||hidden||!gainByKey[key])return;
    const serial=cueSerial;
    getBuffer(key).then(b=>{
      if(!b||serial!==cueSerial||muted||hidden||ctx.state!=="running")return;
      if(key==="advance"||key==="repeat")for(const a of effects)if(a.key===key)closeVoice(a,.045);
      effects.add(makeVoice(key,b,master,gainByKey[key]));
    });
  }
  function stopPhrase(sec=.28){
    clearTimeout(restoreTimer);phraseBegun=false;
    if(phrase){closeVoice(phrase,sec);phrase=null;}
  }
  function stopEffects(sec=.05){
    cueSerial++;for(const e of effects)closeVoice(e,sec);
  }
  function scene(next){
    const old=phase;phase=next;
    if(next==="rare"){
      stopPhrase(.18);stopEffects(.13);slot++;
      if(bedGain)curve(bedGain.gain,.085,.29);
    }else{
      if(old==="rare"){stopPhrase(.42);stopEffects(.25);}
      if(bedGain)curve(bedGain.gain,baseLevel(),old==="rare"?.9:.35);
    }
    startBed();
  }
  function playPhrase(jump=false){
    if(phase!=="rare"||!unlocked||muted||hidden)return;
    if(phraseBegun&&!jump)return;
    if(jump)stopPhrase(.08);
    phraseBegun=true;
    const currentSlot=slot,offset=jump?1.85:0;
    getBuffer("first-light").then(b=>{
      if(!b||currentSlot!==slot||phase!=="rare"||muted||hidden||!phraseBegun)return;
      if(phrase&&!phrase.ended)closeVoice(phrase,.065);
      phrase=makeVoice("first-light",b,master,1,offset);
      if(jump){phrase.gain.gain.value=0;curve(phrase.gain.gain,1,.065);}
      curve(bedGain.gain,.14,.17);
      clearTimeout(restoreTimer);
      restoreTimer=setTimeout(()=>{
        if(phase==="rare"&&currentSlot===slot&&!muted&&!hidden)curve(bedGain.gain,.88,.92);
      },Math.max(.25,b.duration-offset-.7)*1000);
    });
  }
  function mute(off){
    if(muted===off)return;
    muted=off;
    if(off){
      stopPhrase(.06);stopEffects(.04);
      if(ctx){curve(master.gain,0,.052);if(music){closeVoice(music,.05);music=null;}}
    }else if(!hidden){
      unlock();
      if(ctx){curve(master.gain,.93,.16);startBed();}
    }
  }
  function hush(){
    stopEffects();stopPhrase(.18);
    if(bedGain)curve(bedGain.gain,baseLevel(),.64);
    window.dispatchEvent(new CustomEvent("shipdraw-hush",{detail:{at:performance.now()}}));
  }
  document.addEventListener("visibilitychange",()=>{
    hidden=document.hidden;
    if(hidden){stopEffects(.03);stopPhrase(.04);ctx?.suspend().catch(()=>{});}
    else if(ctx&&unlocked&&!muted){
      ctx.resume().then(()=>{if(bedGain)curve(bedGain.gain,baseLevel(),.42);startBed();}).catch(()=>{});
    }
  });
  addEventListener("pagehide",()=>{ctx?.suspend().catch(()=>{});});
  addEventListener("pageshow",()=>{if(ctx&&!document.hidden&&!muted)ctx.resume().then(startBed).catch(()=>{});});
  addEventListener("pointerdown",unlock,{capture:true,passive:true});
  addEventListener("keydown",e=>{if(["Enter"," ","ArrowRight"].includes(e.key))unlock(e);},true);
  window.FlightAudio={effect,scene,playPhrase,mute,hush};
})();
