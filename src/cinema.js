// One presentation clock. All reward and save data belong to app.js.
const WishCinema = (() => {
  const $ = id => document.getElementById(id);
  const panel = $('cinema'), canvas = $('dock-canvas'), sound = $('wish-sound');
  let scene, audio, run, frame;
  let enabled = true;
  try { enabled = localStorage.getItem('ship-wish/sound') !== 'off'; } catch {}
  function setSound() {
    sound.setAttribute('aria-pressed', String(enabled));
    sound.textContent = '사운드 ' + (enabled ? 'ON' : 'OFF');
  }
  setSound();
  sound.onclick = () => {
    enabled = !enabled;
    setSound();
    try { localStorage.setItem('ship-wish/sound', enabled ? 'on' : 'off'); } catch {}
  };
  function stop() {
    cancelAnimationFrame(frame);
    run?.silence?.();
    run = null;
    panel.hidden = true;
    $('flight-art').removeAttribute('src');
  }
  // Synthesized from scratch: a granular latch, spool-up, then a separate chord.
  function cue(rare) {
    if (!enabled) return null;
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      audio.resume().catch(() => {});
      const t=audio.currentTime+.028, bus=audio.createGain();
      bus.gain.value=.46;
      bus.connect(audio.destination);
      function voice(at, duration, from, to, amp, type='sine', attack=.015) {
        const o=audio.createOscillator(), g=audio.createGain(), start=t+at;
        o.type=type;o.frequency.setValueAtTime(from,start);
        o.frequency.exponentialRampToValueAtTime(to,start+duration);
        g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(amp,start+attack);
        g.gain.exponentialRampToValueAtTime(.0001,start+duration);
        o.connect(g);g.connect(bus);o.start(start);o.stop(start+duration+.02);
      }
      for (const [delay, hz] of [[0,136],[.045,305],[.064,848],[.09,132]]) voice(delay,.16,hz,hz*.52,.13,'triangle',.004);
      voice(.10,rare?1.9:.69,46,rare?102:78,.21,'sine',.22);
      voice(.19,rare?1.80:.60,65,rare?159:97,.062,'triangle',.23);
      function hit() {
        const impact=audio.currentTime-t+.005;
        voice(impact,.79,95,35,.34,'sine',.025);
        (rare?[110,164.81,220,277.18,329.63,440]:[220,329.63]).forEach((hz,i)=>{
          voice(impact+i*.016,rare?1.28:.31,hz,hz,i<2?.105:.055,'sine',.043+i*.012);
        });
      }
      return { hit, silence:()=>{
        bus.gain.setTargetAtTime(0,audio.currentTime,.017);
        setTimeout(()=>bus.disconnect(),110);
      }};
    } catch { return null; }
  }
  function play({tier, color, name, art, featured, preview, finish}) {
    const rare=tier===5;
    panel.hidden=false;
    panel.dataset.phase='lock';
    panel.style.setProperty('--flight-color',color);
    $('flight-source').textContent=preview?'SYSTEM CHECK / PREVIEW':'ORBITAL WISH / LIVE DRAW';
    $('flight-name').textContent=name;
    $('flight-class').textContent=featured?'한정 픽업':'함선 획득';
    $('flight-art').hidden=!art;
    if (art) $('flight-art').src=art;
    $('flight-status').textContent='01 / CLAMP RELEASE';
    $('flight-stars').textContent='';
    try {
      if (!scene) {
        scene = globalThis.WishDock?.(canvas);
        if(scene?.healthy()) scene.warm(tier,color);
      }
    } catch { scene=null; }
    if(!scene?.healthy()) { finish(); return; }
    const soundCue=cue(rare), start=performance.now();
    const current={silence:soundCue?.silence}; run=current;
    const deadline=rare?3.65:1.13;
    let prev=start, t=0, fired=false;
    const step=now=>{
      if(run!==current) return;
      // A cold shader or a stalled frame must not skip a whole shot.
      t+=Math.min(.12,Math.max(0,(now-prev)/1000));
      prev=now;
      if(t>=deadline || !scene.healthy()) { finish(); return; }
      const phase=t<(rare?.62:.30)?'lock':!rare||t<1.37?'orbit':t<2.23?'pass':'hero';
      if (!fired && t >= (rare?2.23:.79)) { fired=true; soundCue?.hit(); }
      if(panel.dataset.phase!==phase) {
        panel.dataset.phase=phase;
        $('flight-status').textContent={orbit:'02 / SIGNAL ACQUIRED',pass:'03 / GANTRY TRANSIT',hero:'04 / TRANSFER COMPLETE'}[phase];
        if(phase==='orbit') $('flight-stars').textContent=tier===5?'★★★★★':tier===4?'★★★★':'· APPROACH LOCKED';
      }
      panel.style.setProperty('--occlusion',String(t>1.97&&t<2.23?Math.min(1,(t-1.97)/.095):0));
      if(phase!=='hero') {
        try { scene.render(t,tier,color); }
        catch { finish(); return; }
      }
      frame=requestAnimationFrame(step);
    };
    $('skip').focus();
    step(start);
  }
  return {play,stop};
})();
