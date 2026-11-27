// The room, the active receiver and the mechanical actions have separate transports.
// A late decode joins a cue at its elapsed position so the picture keeps sync.
(() => {
  "use strict";
  const bank = window.SHIP_AUDIO_BANK;
  const levels = {accept:1, slot:.96, registered:.98, repeat:.86, four:.94, board:.96};
  const buffers = new Map(), actions = new Set();
  let ctx, main, room, bed, active, hold, restore, sceneToken=0;
  let phase="banner", since=performance.now(), muted=false, permitted=false, synchronizing=0;
  const rare = () => phase==="scan" || phase==="identify";
  const elapsed = () => Math.max(0,(performance.now()-since)/1000);
  const soundOn = () => permitted && !muted && !document.hidden && ctx?.state==="running";

  function ramp(gain, target, duration){
    const t=ctx.currentTime;
    if(typeof gain.cancelAndHoldAtTime==="function") gain.cancelAndHoldAtTime(t);
    else {const value=gain.value;gain.cancelScheduledValues(t);gain.setValueAtTime(value,t);}
    gain.linearRampToValueAtTime(target,t+Math.max(.006,duration));
  }
  function buffer(key){
    if(!buffers.has(key)){
      const bytes=bank[key] && Uint8Array.from(atob(bank[key]),c=>c.charCodeAt(0));
      buffers.set(key,bytes ? ctx.decodeAudioData(bytes.buffer).catch(()=>null) : Promise.resolve(null));
    }
    return buffers.get(key);
  }
  function start(key, data, destination, level, offset=0, loop=0, delay=0){
    const node=ctx.createBufferSource(), gain=ctx.createGain();
    node.buffer=data;node.loop=!!loop;
    if(loop)node.loopEnd=Math.min(loop,data.duration);
    gain.gain.value=level;node.connect(gain).connect(destination);
    const voice={node,gain,ended:false};
    node.onended=()=>{voice.ended=true;actions.delete(voice);node.disconnect();gain.disconnect();};
    node.start(ctx.currentTime+delay,Math.min(data.duration-.005,Math.max(0,offset)));
    window.dispatchEvent(new CustomEvent("shipdraw-sound",{detail:{key,at:performance.now()+delay*1000,offset,volume:level}}));
    return voice;
  }
  function end(voice,length){
    if(!voice||voice.ended)return;
    ramp(voice.gain.gain,0,length);
    try{voice.node.stop(ctx.currentTime+length+.012);}catch{}
  }
  function stopContact(length){
    clearTimeout(restore);end(active,length);end(hold,length);active=null;hold=null;
  }
  function stopActions(){for(const voice of actions)end(voice,.06);}
  function targetRoom(){
    if(phase==="scan")return .023;
    if(phase==="identify" && elapsed()<(window.DRAW_MEDIA.contact.roomReturnMs/1000))return 0;
    return phase==="landing"||phase==="result"?.79:.98;
  }
  async function startBed(){
    const data=await buffer("flight-deck");
    if(!data||bed||!soundOn())return;
    bed=start("flight-deck",data,room,1,0,31.648354);
    room.gain.value=0;ramp(room.gain,targetRoom(),.38);
  }
  async function align(){
    const version=++synchronizing, token=sceneToken;
    if(!soundOn())return;
    startBed();
    if(!rare())return;
    const [one,roomtone]=await Promise.all([buffer(phase),phase==="scan"?buffer("hold"):null]);
    if(token!==sceneToken||version!==synchronizing||!soundOn())return;
    const t=elapsed();
    if(one&&!active&&t<one.duration)active=start(phase,one,main,1,t);
    if(phase==="scan"&&roomtone&&!hold){
      const scanLength=window.DRAW_MEDIA.contact.scanMs/1000;
      const delay=Math.max(0,scanLength-t);
      hold=start("hold",roomtone,main,1,t>scanLength?(t-scanLength)%2.4:0,2.4,delay);
    }
    if(phase==="identify"){
      clearTimeout(restore);
      restore=setTimeout(()=>{if(phase==="identify"&&token===sceneToken&&soundOn())ramp(room.gain,.83,.78);},Math.max(0,(window.DRAW_MEDIA.contact.roomReturnMs/1000)-t)*1000);
    }
  }
  function power(e){
    if(e?.isTrusted===false||muted||document.hidden)return;
    if(!ctx){
      const AudioAPI=window.AudioContext||window.webkitAudioContext;
      if(!bank||!AudioAPI)return;
      ctx=new AudioAPI();main=ctx.createGain();main.gain.value=.93;
      const limiter=ctx.createDynamicsCompressor();
      limiter.threshold.value=-3;limiter.knee.value=4;limiter.ratio.value=4;limiter.attack.value=.003;limiter.release.value=.13;
      main.connect(limiter).connect(ctx.destination);room=ctx.createGain();room.connect(main);
      Object.keys(bank).forEach(buffer);
    }
    permitted=true;
    if(ctx.state!=="running")ctx.resume().then(align).catch(()=>{});
    else if(!bed)align();
  }
  function scene(next){
    const old=phase;
    sceneToken++;phase=next;since=performance.now();
    stopContact(old==="identify"?.34:.07);
    if(rare())stopActions();
    if(room)ramp(room.gain,targetRoom(),next==="scan"?.35:next==="identify"?.08:old==="identify"?.82:.32);
    align();
  }
  function finishIdentify(){
    if(phase!=="identify")return;
    stopContact(.045);since=performance.now()-window.DRAW_MEDIA.contact.nameMs;
    align();
  }
  async function effect(key){
    if(!soundOn()||!levels[key])return;
    const stamp=sceneToken,data=await buffer(key);
    if(!data||stamp!==sceneToken||!soundOn())return;
    actions.add(start(key,data,main,levels[key]));
    if(!rare()){
      // Leave the attack clear of the bed, particularly the three-note cockpit reply.
      clearTimeout(restore);
      const level=targetRoom(), big=key==="four"||key==="accept"||key==="board";
      ramp(room.gain,level*(big?.54:.76),.035);
      restore=setTimeout(()=>{if(stamp===sceneToken&&soundOn())ramp(room.gain,targetRoom(),big?.32:.15);},big?480:120);
    }
  }
  function hush(){stopActions();stopContact(.08);if(room)ramp(room.gain,targetRoom(),.3);}
  function mute(off){
    if(off===muted)return;
    muted=off;
    if(!ctx){if(!off)power();return;}
    if(off){synchronizing++;stopContact(.045);stopActions();ramp(main.gain,0,.045);}
    else {ramp(main.gain,.93,.12);power();align();}
  }
  document.addEventListener("visibilitychange",()=>{
    if(!ctx)return;
    if(document.hidden){synchronizing++;stopContact(.025);stopActions();ctx.suspend().catch(()=>{});}
    else if(!muted&&permitted){ctx.resume().then(()=>{ramp(room.gain,targetRoom(),.15);align();}).catch(()=>{});}
  });
  addEventListener("pagehide",()=>ctx?.suspend().catch(()=>{}));
  addEventListener("pageshow",()=>{if(ctx&&!document.hidden&&!muted)ctx.resume().then(align).catch(()=>{});});
  addEventListener("pointerdown",power,{capture:true,passive:true});
  addEventListener("keydown",e=>{if(["Enter"," ","ArrowRight"].includes(e.key))power(e);},true);
  window.FlightAudio={effect,scene,finishIdentify,mute,hush};
})();
