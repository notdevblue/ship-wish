(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const media = window.DRAW_MEDIA;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const roles = {"ship-28":"이드리스-P · 평화유지 프리깃","ship-55":"오리진 · 탐사 요트","ship-63":"자벨린 · 구축함","ship-149":"파이오니어 · 건설 함선","ship-170":"크라켄 · 경항공모함","ship-175":"크라켄 프라이비티어 · 이동 시장"};
  const kind = {gear:"FPS 장비",ground:"지상차량",ship:"함선"};
  const tierColor = {0:"#97a6a4",3:"#80aeba",4:"#b1a0d0",5:"#e6b77c"};
  const nodes = ["banner","opening","reveal","results"];
  let state, token, timers = [], motion = [], drag, engaged = false, fly, card, lastCue = "", queued;
  const orchestra = window.FlightAudio;
  let theatreExit = null, theatreEpoch = 0, contactState = "";
  const receiver=window.FiveContactGate;
  function clearContact() {
    contactState=""; receiver.close();
    $("next").disabled=false;
  }
  const tools = ["sound","skip","next"].map(id=>{
    const node=$(id), anchor=document.createComment(id+" home");
    node.before(anchor);return {id,node,anchor};
  });
  const el = (tag, cls, text) => {
    const n=document.createElement(tag); if(cls)n.className=cls;
    if(text!==undefined)n.textContent=text; return n;
  };
  const api = () => window.ShipDraw;
  const padded = n => String(n).padStart(2,"0");
  function sound(key){if(state?.sound)orchestra.effect(key);}
  function hush(){orchestra.hush();}
  function portrait(){return matchMedia("(max-aspect-ratio: 3/4)").matches;}
  function insets(rect){
    return "inset("+[rect.top,innerWidth-rect.right,innerHeight-rect.bottom,rect.left].map(x=>Math.max(0,x)+"px").join(" ")+")";
  }
  function startTheatre(c,oldStage){
    theatreEpoch++;theatreExit?.cancel();theatreExit=null;
    const t=$("theatre");const already=!t.hidden;
    $("filmstage").replaceChildren(c.root);t.hidden=false;t.classList.remove("readable");
    t.removeAttribute("aria-hidden");t.style.pointerEvents="";
    for(const {id,node} of tools)$(id==="next"?"cinema-next":"cinema-tools").append(node);
    document.querySelector(".top").inert=true;$("reveal").inert=true;
    if(!already&&!reduced.matches)t.animate([{clipPath:insets(oldStage)},{clipPath:"inset(0px 0px 0px 0px)"}],
      {duration:310,easing:"cubic-bezier(.18,.74,.22,1)"});
  }
  function leaveTheatre(immediate=true){
    const t=$("theatre");if(t.hidden)return;
    document.querySelector(".top").inert=false;$("reveal").inert=false;
    for(const {node,anchor} of tools)anchor.after(node);
    const epoch=++theatreEpoch;
    const hide=()=>{if(epoch===theatreEpoch){t.hidden=true;t.style.pointerEvents="";$("filmstage").replaceChildren();}};
    theatreExit?.cancel();
    if(immediate||reduced.matches){hide();return;}
    const bounds=$("stage").getBoundingClientRect();
    t.setAttribute("aria-hidden","true");t.style.pointerEvents="none";
    theatreExit=t.animate([{clipPath:"inset(0px 0px 0px 0px)",opacity:1},
      {clipPath:insets(bounds),opacity:.77,offset:.68},{clipPath:insets(bounds),opacity:0}],
      {duration:340,easing:"cubic-bezier(.22,.6,.24,1)"});
    theatreExit.finished.then(hide).catch(()=>{});
  }
  function later(ms,fn) {
    const expected=token;
    timers.push(setTimeout(()=>{if(token===expected)fn();},ms));
  }
  function clean(){
    timers.forEach(clearTimeout);timers=[];clearContact();
    motion.forEach(a=>a.cancel());motion=[];drag=null;queued=null;
    if(fly){fly.remove();fly=null;}
  }
  function animate(n,keys,ms,options={}){
    if(!n||reduced.matches||ms<=0)return null;
    const a=n.animate(keys,{duration:ms,easing:"cubic-bezier(.22,.62,.22,1)",...options});
    motion.push(a);return a;
  }
  function visible(id){for(const k of nodes)$(k).hidden=k!==id;}
  function say(text){$("say").textContent=text;}
  function picture(id) {
    const it=state.items[id]; if(media.heroes[id])return media.heroes[id].poster;
    return media.gear[id]||it.artUrl;
  }
  function registry(id){
    const box=el("div","registry");
    box.append(el("strong","",id.toUpperCase()),el("small","","함선 이미지 미등록"));return box;
  }
  function addArt(parent,id,src=picture(id)){
    if(!src){parent.append(registry(id));return;}
    const im=new Image();im.alt="";im.decoding="async";im.src=src;
    im.addEventListener("error",()=>im.replaceWith(registry(id)),{once:true});parent.append(im);
  }
  const status = (s,id) => id===s.banner?"한정 픽업 함선":(s.items[id].tier===5?"일반 5성 함선":kind[s.items[id].kind]);
  const grade = n => n ? n+"성":"미분류";
  function banner(s) {
    leaveTheatre();visible("banner");$("skip").hidden=true;card=null;$("stage").replaceChildren();
    if(!$("pick").options.length){
      for(const id of s.banners){const o=new Option(s.items[id].name,id);$("pick").add(o);}
    }
    $("pick").value=s.banner;
    const it=s.items[s.banner];$("banner-image").src=it.artUrl||media.heroes[s.banner].poster;
    $("banner-name").textContent=it.name;$("banner-maker").textContent=it.maker;
    $("banner-type").textContent=roles[s.banner];
    $("guarantee").textContent=s.wallet.guaranteed?"다음 5성은 픽업 확정":"5성 함선 확정까지";
    $("pity").textContent=(90-s.wallet.pity)+"회";$("meter").style.width=((s.wallet.pity/90)*100)+"%";
    $("one").disabled=s.wallet.balance<1;$("ten").disabled=s.wallet.balance<10;$("refill").hidden=s.wallet.balance>=10;
  }
  function opening(s) {
    leaveTheatre();visible("opening");$("skip").hidden=false;
    engaged=false;const track=$("track");track.style.setProperty("--distance","0px");
    $("gate-still").src=media.reader.first;
    $("op-count").textContent="호출권 "+s.count+"장 접수";
    $("seal-label").textContent="봉인 해제";$("lever").disabled=false;
    document.querySelector(".gate-copy").classList.remove("working");
    const v=$("gate-video");v.pause();v.src=media.reader.src;v.style.opacity=0;
    $("lever").focus({preventScroll:true});say("선적 승인. 봉인을 누르거나 오른쪽으로 미세요.");
  }
  function engage(){
    if(state.phase!=="opening"||engaged)return;
    engaged=true;$("lever").disabled=true;document.querySelector(".gate-copy").classList.add("working");
    $("track").style.setProperty("--distance",($("track").clientWidth-$("lever").offsetWidth-6)+"px");
    const high=Math.max(...state.drops.map(id=>state.items[id].tier));
    $("seal-label").textContent="접수 완료";sound("accept");const v=$("gate-video");
    const update=()=>{$("seal-label").textContent=high===5?"장거리 반송파":high===4?"4성 신호":"선적 확인";$("track").classList.toggle("gold",high===5);};
    if(reduced.matches){api().settle(token);return;}
    v.currentTime=0;v.style.opacity=1;v.play().catch(()=>{v.style.opacity=0;});
    later(650,update);later(media.reader.durationMs,()=>api().settle(token));
  }
  function makeCard(s){
    const id=s.current,it=s.items[id],rare=it.tier===5;
    const root=el("article","card v"+it.tier+(rare?" premium":""));root.dataset.id=id;
    const art=el("div","card-art");const url=picture(id);
    if(url){art.style.setProperty("--plate-image","url("+JSON.stringify(url)+")");root.style.setProperty("--plate-image","url("+JSON.stringify(url)+")");}
    addArt(art,id);const plate=el("div","card-sheet");
    const mark=el("div","sheetmark",s.index===10?"11 / 추가 선적":"CARGO  /  "+padded(s.index+1));
    const words=el("div","plate-copy");const maker=el("div","plate-maker",it.maker || "보급품 검수");
    const name=el("h2","item-name"+(it.name.length>17?" long":""),it.name);words.append(maker,name,el("div","item-kind",status(s,id)));
    const detail=el("div","card-type");const stars=el("span","stars",it.tier?"★".repeat(it.tier):"미분류");stars.setAttribute("aria-label",grade(it.tier));
    detail.append(stars,el("span","ownership",s.copies[s.index]===1?"신규 획득":"보유 "+s.copies[s.index]+"개"));
    root.append(art,plate,mark,words,detail,el("i","band"));
    if(rare&&/^Idris-[PM]$/.test(it.name)){
      name.replaceChildren(document.createTextNode("Idris"),el("span","suffix",it.name.slice(5)));
      root.classList.add("pending-variant");
    }
    return {root,art,words,detail,mark,id};
  }
  function complete(immediate=false){
    if(state.phase!=="reveal"||!card)return;
    const c=card;
    c.root.classList.add("identified");
    const deferVariant=c.root.classList.contains("pending-variant") && !immediate && !state.ready && !reduced.matches;
    const answer=state.items[c.id].name+" · "+status(state,c.id)+" · "+grade(state.items[c.id].tier);
    if(deferVariant){
      c.words.querySelector(".suffix").setAttribute("aria-hidden","true");
      c.words.querySelector(".item-kind").setAttribute("aria-hidden","true");
    }
    c.root.removeAttribute("aria-hidden");
    const cinematic=state.items[c.id].tier===5;
    if(cinematic){
      $("theatre").classList.add("readable");
      if(immediate||state.ready||reduced.matches){c.root.classList.add("variant");}
      else if(deferVariant)later(media.contact.variantMs,()=>{
        c.root.classList.add("variant");
        c.words.querySelector(".suffix").removeAttribute("aria-hidden");
        c.words.querySelector(".item-kind").removeAttribute("aria-hidden");
        say(answer);
      });
    }
    if(immediate||state.ready||reduced.matches)c.root.classList.add("ink-set");
    if(immediate){
      c.root.getAnimations({subtree:true}).forEach(a=>{try{a.finish();}catch{}});
      $("stage").querySelectorAll(".card").forEach(n=>{if(n!==c.root)n.remove();});
      c.root.querySelector(".gateblind")?.remove();
      for(const v of c.root.querySelectorAll("video")){v.pause();v.remove();}
      if(cinematic && contactState==="transmit")orchestra.finishIdentify();
      if(!state.ready){timers.forEach(clearTimeout);timers=[];}
    }
    if(!deferVariant){
      c.words.querySelector(".suffix")?.removeAttribute("aria-hidden");
      c.words.querySelector(".item-kind")?.removeAttribute("aria-hidden");
    }
    say(deferVariant?"이드리스 · 5성":answer);
    if(!state.ready){
      if(immediate||reduced.matches)api().settle(token);
      else later(cinematic&&c.root.classList.contains("pending-variant")?media.contact.variantMs+195:195,()=>api().settle(token));
    }
  }
  function read(s,previous){
    visible("reveal");$("skip").hidden=false;
    const it=s.items[s.current],rare=it.tier===5,dup=s.copies[s.index]>1;
    const prev=card, c=makeCard(s);card=c;const stage=$("stage");
    const oldStage=stage.getBoundingClientRect();
    if(!rare)leaveTheatre(false);
    Array.from(stage.children).forEach(n=>{if(n!==prev?.root)n.remove();});
    if(previous!=="reveal")stage.replaceChildren();
    const hero=media.heroes[c.id];
    if(rare){
      if(!hero)c.root.classList.add("generic");
      else if(portrait())c.art.querySelector("img").src=hero.verticalPoster;
      startTheatre(c,oldStage);
      if(prev?.root.parentElement===stage)later(330,()=>prev.root.remove());
    }else stage.append(c.root);
    $("read-num").textContent=padded(s.index+1)+" / "+padded(s.index===10?11:s.count);
    $("perfs").replaceChildren(...Array.from({length:s.index===10?11:s.count},(_,j)=>el("i",j<s.index?"done":j===s.index?"on":"")));
    $("gate-video").pause();
    if(!rare&&prev?.root.parentElement===stage){
      const duration=reduced.matches?0:dup?210:330;
      animate(prev.root,[{transform:"translateX(0)"},{transform:"translateX(-36%) skewX(-2deg)",filter:"brightness(.56)"}],duration);
      animate(c.root,[{clipPath:"polygon(103% 0,120% 0,120% 100%,95% 100%)",transform:"translateX(5%)"},{clipPath:"polygon(0 0,101% 0,101% 100%,0 100%)",transform:"none"}],duration);
      const old=prev.root;later(duration,()=>old.remove());
    }
    if(rare){
      if(s.ready){
        orchestra.scene("reveal");complete(true);return;
      }
      listenForContact(c,hero,s.index);
      return;
    }
    orchestra.scene("reveal");
    if(s.index>0)sound("slot");
    if(reduced.matches||s.ready){complete();return;}
    {
      const delay=it.tier===4?620:dup?230:390;
      if(it.tier===4){
        sound("four");
        const sensor=el("div","four-contacts");sensor.setAttribute("aria-hidden","true");
        for(let j=0;j<4;j++){const pin=el("i");sensor.append(pin);later(105+j*75,()=>pin.classList.add("lit"));}
        c.root.append(sensor);later(470,()=>sensor.classList.add("fired"));
      }
      animate(c.art,[{transform:"scale(1.055)",filter:"brightness(.70)"},{transform:"scale(1)",filter:"brightness(1)"}],delay+160);
      later(delay,()=>{if(it.tier!==4)sound(dup?"repeat":"registered");complete();});
    }
  }
  function listenForContact(c,hero,index){
    contactState="scan";
    c.root.setAttribute("aria-hidden","true");
    $("next").disabled=true;
    const vertical=portrait(), take=hero || media.genericApproach;
    const video=el("video","hero-film");video.muted=true;video.playsInline=true;
    video.preload="auto";video.poster="visual/"+(vertical?"p":"w")+"-four.webp";
    video.src=vertical?take.approachVertical:take.approach;
    c.art.append(video);video.load();
    if(hero){
      // Keep a separately decoded entrance frame ready. A muted video that has
      // to seek at the reveal can trail Web Audio by several hundred milliseconds.
      c.wide=el("video","hero-film");c.wide.muted=true;c.wide.playsInline=true;c.wide.preload="auto";
      c.wide.poster=vertical?hero.wideVerticalFirst:hero.wideFirst;
      c.wide.src=vertical?hero.wideVertical:hero.wide;c.wide.load();
      c.entrance=new Image();c.entrance.alt="";c.entrance.src=c.wide.poster;
    }
    receiver.open(index+1,reduced.matches);
    say("필름 이송. 접점 판독 중");
    orchestra.scene("scan");
    const arm=()=>{
      contactState="armed";receiver.arm();
      say("네 접점 고정. 응답 수신 버튼으로 마지막 접점을 확인하세요.");
    };
    if(reduced.matches)arm();else later(media.contact.scanMs,arm);
  }
  function identify(){
    if(contactState!=="armed"||state.phase!=="reveal"||state.ready)return;
    contactState="transmit";
    orchestra.scene("identify");
    const c=card,v=c.art.querySelector("video");
    const cardArt=c.art;
    const shorten=reduced.matches;
    receiver.transmit(shorten);
    $("filmstage").focus({preventScroll:true});
    if(shorten){
      v?.remove();orchestra.finishIdentify();contactState="named";
      $("next").disabled=false;complete(true);return;
    }
    if(v){
      // Only the anonymous close-up runs under the pressure drop.
      // The wide is cued from its native first frame at impact below.
      try{v.currentTime=0;}catch{}
      v.play().catch(()=>v.remove());
    }
    c.root.classList.add("transmitting");
    later(media.contact.wideMs,()=>{
      v?.pause();v?.remove();
      if(c.wide){
        const wide=c.wide,first=c.entrance;
        wide.style.opacity="0";
        cardArt.append(first,wide);
        const showMovingFrame=()=>{
          if(!wide.isConnected)return;
          wide.style.opacity="1";first.remove();
        };
        if(typeof wide.requestVideoFrameCallback==="function")wide.requestVideoFrameCallback(showMovingFrame);
        else wide.addEventListener("playing",showMovingFrame,{once:true});
        wide.play().catch(()=>wide.remove());
      }else cardArt.classList.add("catalogue-pass");
      c.root.classList.add("clear");receiver.close();
    });
    later(media.contact.nameMs,()=>{
      contactState="named";$("next").disabled=false;
      complete();
    });
  }
  $("identify").onclick=identify;
  function nextAction(){
    if(state.phase!=="reveal")return;
    if(["scan","armed","transmit"].includes(contactState))return;
    if(state.ready){api().next();return;}
    if(queued===token)return;
    queued=token;complete(true);
  }
  function showBoard(s,landing){
    let activeArt,rect;
    if(landing&&card?.art.isConnected){
      activeArt=card.art;rect=activeArt.getBoundingClientRect();
      const asset=activeArt.querySelector("video") || activeArt.querySelector("img");
      if(asset && getComputedStyle(asset).objectFit==="contain"){
        const w=asset.videoWidth || asset.naturalWidth, h=asset.videoHeight || asset.naturalHeight;
        if(w&&h){
          const scale=Math.min(rect.width/w,rect.height/h);
          rect=new DOMRect(rect.left+(rect.width-w*scale)/2,rect.top+(rect.height-h*scale)/2,w*scale,h*scale);
        }
      }
    }
    const tiles=$("tiles");
    if(!landing||!activeArt||reduced.matches)activeArt=null;
    if(activeArt){
      activeArt.remove();activeArt.className="fly";activeArt.style.cssText="overflow:hidden;margin:0;";document.body.append(activeArt);fly=activeArt;
    }
    leaveTheatre();visible("results");$("skip").hidden=!landing;$("close").disabled=landing;
    $("totals").textContent=s.count+"회 호출 · "+s.drops.length+"건 등록";
    $("result-status").textContent=s.wallet.guaranteed?"다음 5성 픽업 확정":"보유 호출권 "+s.wallet.balance+"장";
    if(!landing&&lastCue===s.transactionId){
      tiles.querySelectorAll(".tile-pic").forEach(n=>n.style.opacity=1);
      $("close").focus({preventScroll:true});return;
    }
    tiles.classList.toggle("solo",s.drops.length===1);
    const list=s.drops.map((id,j)=>{
      const it=s.items[id];const tile=el("div","tile"+(id===s.banner?" featured":"")+(j===10?" extra":""));
      const art=el("div","tile-pic");art.style.setProperty("--tier",tierColor[it.tier]);addArt(art,id);
      art.append(el("span","tileno",padded(j+1)));
      const label=el("div");label.append(el("h3","",it.name),el("small","",(j===10?"추가 · ":"")+grade(it.tier)+" · "+status(s,id).replace("일반 5성 함선","일반 함선")));
      tile.append(art,label);return tile;
    });
    tiles.replaceChildren(...list);lastCue=s.transactionId;
    if(landing){
      const dst=list[s.index].querySelector(".tile-pic");
      if(activeArt){
        dst.scrollIntoView({block:"nearest"});const t=dst.getBoundingClientRect();
        const box=r=>({left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px"});
        Object.assign(activeArt.style,box(t));dst.style.opacity=0;
        animate(activeArt,[box(rect),box(t)],560);
        later(555,()=>{dst.style.opacity=1;fly?.remove();fly=null;sound("board");api().settle(token);});
      }else{sound("board");api().settle(token);}
    }else{sound("board");$("close").focus({preventScroll:true});}
    say(s.drops.length+"건 등록 완료");
  }
  window.drawView = s=>{
    const prev=state,changed=token!==s.token;state=s;
    $("balance").textContent=s.wallet.balance;$("sound").textContent=s.sound?"음향 켬":"음향 끔";$("sound").setAttribute("aria-pressed",s.sound);
    orchestra.mute(!s.sound);
    if(s.error){say("호출 기록을 저장할 수 없습니다. 브라우저 저장 공간을 확인해 주세요.");}
    if(!changed){
      if(s.phase==="reveal" && s.ready && ["scan","armed","transmit"].includes(contactState)){timers.forEach(clearTimeout);timers=[];clearContact();orchestra.scene("reveal");complete(true);}
      if(s.phase==="reveal")$("next").innerHTML=(s.ready?(s.index===s.drops.length-1?"결과 등록":"다음 보상"):"바로 공개")+" <b>→</b>";
      if(s.phase==="banner")banner(s);
      return;
    }
    clean();token=s.token;
    if(s.phase!=="reveal")orchestra.scene(s.phase);
    if(s.phase==="banner"){if(prev)hush();banner(s);if(prev?.phase==="result")$("ten").focus({preventScroll:true});}
    if(s.phase==="opening"){lastCue="";$("track").classList.remove("gold");opening(s);}
    if(s.phase==="reveal"){read(s,prev?.phase);$("next").innerHTML=(s.ready?(s.index===s.drops.length-1?"결과 등록":"다음 보상"):"바로 공개")+" <b>→</b>";if(state.items[s.current].tier===5){$("filmstage").tabIndex=-1;if(contactState!=="armed")$("filmstage").focus({preventScroll:true});}
      else $("next").focus({preventScroll:true});}
    if(s.phase==="landing")showBoard(s,true);
    if(s.phase==="result"){if(prev?.phase!=="landing"){hush();$("gate-video").pause();}showBoard(s,false);$("stage").replaceChildren();card=null;}
  };
  $("pick").onchange=e=>api().select(e.target.value);
  $("one").onclick=()=>api().pull(1);$("ten").onclick=()=>api().pull(10);$("refill").onclick=()=>api().refill();
  $("sound").onclick=()=>api().sound();$("skip").onclick=()=>api().skip();$("close").onclick=()=>api().close();
  $("next").onclick=nextAction;$("stage").onclick=nextAction;$("filmstage").onclick=nextAction;
  const lever=$("lever"),track=$("track");
  lever.onpointerdown=e=>{
    if(engaged||e.button!==0)return;
    drag={start:e.clientX,px:0,id:e.pointerId};lever.setPointerCapture(e.pointerId);
  };
  lever.onpointermove=e=>{
    if(!drag||e.pointerId!==drag.id)return;drag.px=e.clientX-drag.start;
    const end=track.clientWidth-lever.offsetWidth-6;
    track.style.setProperty("--distance",Math.max(0,Math.min(end,drag.px))+"px");
    $("seal-label").textContent=drag.px>end*.65?"놓아서 개봉":"봉인 해제";
  };
  lever.onpointerup=e=>{
    if(!drag||e.pointerId!==drag.id)return;const dx=drag.px;drag=null;
    if(Math.abs(dx)<7||dx>=(track.clientWidth-lever.offsetWidth-6)*.65){engage();return;}
    track.style.setProperty("--distance","0px");$("seal-label").textContent="봉인 해제";
  };
  lever.onpointercancel=()=>{drag=null;track.style.setProperty("--distance","0px");$("seal-label").textContent="봉인 해제";};
  lever.onclick=e=>{if(e.detail===0)engage();};
  window.addEventListener("keydown",e=>{
    if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||!state)return;
    if(e.key==="Escape"&&state.phase!=="banner"){e.preventDefault();state.phase==="result"?api().close():api().skip();return;}
    if(e.key==="ArrowRight"&&state.phase==="reveal"){e.preventDefault();nextAction();return;}
    if((e.key==="Enter"||e.key===" ")&&(!e.target.closest("button,select,a,input"))){
      if(state.phase==="opening"){e.preventDefault();engage();}
      else if(state.phase==="reveal"){e.preventDefault();nextAction();}
    }
  });
})();
