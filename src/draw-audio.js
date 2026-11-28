// The film, score and short mechanical actions share the reveal clock.
(() => {
  "use strict";
  const cue = window.DRAW_MEDIA.contact;
  const levels = {
    detent: 0.79,
    omen4: 0.92,
    omen5: 0.67,
    accept: 1,
    slot: 0.82,
    registered: 0.92,
    repeat: 0.78,
    four: 0.94,
    board: 0.96,
  };
  const receiverLevel = 0.9,
    flybyLevel = 0.5;
  const buffers = new Map(),
    bankRequests = new Map(),
    actions = new Set();
  let context, output, room, bed, active, cadence, restore, winding;
  const deckLoop = 31.648354;
  let deckPosition = 0,
    deckStarted = 0;
  let phase = "banner",
    since = performance.now(),
    sceneToken = 0,
    syncToken = 0;
  let muted = false,
    permitted = false;

  const rare = () => phase === "scan" || phase === "identify";
  const elapsed = () => Math.max(0, performance.now() - since) / 1000;
  const audible = () =>
    phase !== "banner" && permitted && !muted && !document.hidden && context?.state === "running";

  // A classic script also works from a file:// document, where fetch of a sibling file is blocked.
  function bank(key) {
    const music = key === "flight-deck";
    const name = music ? "SHIP_MUSIC_BANK" : "SHIP_AUDIO_BANK";
    if (window[name]) return Promise.resolve(window[name]);
    if (!bankRequests.has(name)) {
      bankRequests.set(
        name,
        new Promise((resolve) => {
          const script = document.createElement("script");
          script.src = music ? "assets/draw/flight-deck.js" : "assets/draw/sound-bank.js";
          script.fetchPriority = music ? "low" : "high";
          script.onload = () => resolve(window[name]);
          script.onerror = () => {
            script.remove();
            bankRequests.delete(name);
            resolve(null);
          };
          document.head.append(script);
        }),
      );
    }
    return bankRequests.get(name);
  }

  function buffer(key) {
    if (!buffers.has(key)) {
      const decoded = bank(key)
        .then((data) => {
          if (!data?.[key]) throw new Error("Unavailable draw sound: " + key);
          if (Uint8Array.fromBase64)
            return context.decodeAudioData(Uint8Array.fromBase64(data[key]).buffer);
          const raw = atob(data[key]);
          const bytes = new Uint8Array(raw.length);
          for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
          return context.decodeAudioData(bytes.buffer);
        })
        .catch(() => {
          buffers.delete(key);
          return null;
        });
      buffers.set(key, decoded);
    }
    return buffers.get(key);
  }

  function ramp(param, value, time) {
    const now = context.currentTime;
    if (typeof param.cancelAndHoldAtTime === "function") param.cancelAndHoldAtTime(now);
    else {
      const current = param.value;
      param.cancelScheduledValues(now);
      param.setValueAtTime(current, now);
    }
    param.linearRampToValueAtTime(value, now + Math.max(0.006, time));
  }

  function start(key, data, destination, level, offset = 0, loop = 0) {
    const node = context.createBufferSource(),
      gain = context.createGain();
    node.buffer = data;
    node.loop = Boolean(loop);
    if (loop) node.loopEnd = Math.min(loop, data.duration);
    gain.gain.value = level;
    node.connect(gain).connect(destination);
    const voice = { node, gain, stopped: false };
    node.onended = () => {
      voice.stopped = true;
      actions.delete(voice);
      node.disconnect();
      gain.disconnect();
    };
    node.start(context.currentTime, Math.min(data.duration - 0.005, Math.max(0, offset)));
    window.dispatchEvent(
      new CustomEvent("shipdraw-sound", {
        detail: {
          key,
          at: performance.now(),
          offset,
          volume: level,
        },
      }),
    );
    return voice;
  }

  function end(voice, time) {
    if (!voice || voice.stopped) return;
    const stopAt = context.currentTime + time + 0.012;
    if (voice.stopAt <= stopAt) return;
    ramp(voice.gain.gain, 0, time);
    voice.stopAt = stopAt;
    voice.node.stop(stopAt);
  }

  function stopContact(time) {
    clearTimeout(restore);
    end(active, time);
    active = null;
  }

  function stopActions() {
    end(cadence, 0.06);
    cadence = null;
    releaseWheel();
    for (const voice of actions) end(voice, 0.06);
  }

  function releaseWheel() {
    end(winding?.voice, 0.055);
    winding = null;
  }

  // One bearing turns with the hand. Let it coast to silence if the pointer stops moving.
  function driveWheel(wheel) {
    const idle = (performance.now() - wheel.time) / 1000;
    if (!wheel.voice || idle > 0.12) return;
    ramp(wheel.voice.node.playbackRate, wheel.rate, 0.04);
    const gain = wheel.voice.gain.gain;
    ramp(gain, wheel.level, 0.025);
    gain.setValueAtTime(wheel.level, context.currentTime + 0.045);
    gain.linearRampToValueAtTime(0, context.currentTime + 0.18 - idle);
  }

  function wind(position) {
    if ((phase !== "opening" && phase !== "armed") || !audible()) return;
    const now = performance.now();
    if (!winding) {
      winding = { position, time: now, voice: null, loading: false };
      return;
    }
    const wheel = winding;
    const travel = position - wheel.position;
    if (!travel) return;
    const speed = Math.min(1, (Math.abs(travel) * 600) / Math.max(8, now - wheel.time));
    wheel.position = position;
    wheel.time = now;
    wheel.rate = (travel < 0 ? 0.56 : 0.66) + speed * 0.64;
    wheel.level = (phase === "armed" ? 0.7 : 1) * (0.09 + 0.31 * Math.sqrt(speed));
    if (wheel.voice) driveWheel(wheel);
    else if (!wheel.loading) {
      wheel.loading = true;
      buffer("spool").then((data) => {
        wheel.loading = false;
        if (!data || winding !== wheel || !audible() || performance.now() - wheel.time > 120) return;
        wheel.voice = start("spool", data, output, 0, 0, data.duration);
        driveWheel(wheel);
      });
    }
  }

  function roomLevel() {
    if (phase === "scan") return 0.023;
    if (phase === "armed") return 0.46;
    if (phase === "identify" && elapsed() < cue.roomReturnMs / 1000) return 0;
    return phase === "landing" || phase === "result" ? 0.79 : 0.98;
  }

  async function startBed() {
    if (bed) return;
    const data = await buffer("flight-deck");
    if (!data || bed || !audible()) return;
    deckStarted = context.currentTime;
    bed = start("flight-deck", data, room, 1, deckPosition, deckLoop);
    room.gain.value = 0;
    ramp(room.gain, roomLevel(), 0.38);
  }

  async function align() {
    const version = ++syncToken,
      token = sceneToken;
    if (!audible()) return;
    startBed();
    if (!rare()) return;
    if (phase === "scan") buffer("identify");
    const one = await buffer(phase);
    if (token !== sceneToken || version !== syncToken || !audible()) return;
    const t = elapsed();
    if (one && !active && t < one.duration) {
      // The receiver and door share a close perspective. Ride down the exterior and name
      // in the quiet breath before the flyby, including when resuming halfway through the film.
      const flyby = phase === "identify";
      const changeAt = cue.wideMs / 1000 - 0.055;
      const level = flyby && t >= changeAt ? flybyLevel : receiverLevel;
      active = start(phase, one, output, level, t);
      if (flyby && t < changeAt)
        active.gain.gain.setTargetAtTime(flybyLevel, context.currentTime + changeAt - t, 0.006);
    }
    if (phase === "identify") {
      clearTimeout(restore);
      restore = setTimeout(
        () => {
          if (phase === "identify" && token === sceneToken && audible()) ramp(room.gain, 0.83, 0.78);
        },
        Math.max(0, cue.roomReturnMs - t * 1000),
      );
    }
  }

  // Call within the actual draw or preview gesture so Safari and local files unlock audio.
  function activate() {
    if (muted || document.hidden) return;
    if (!context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      context = new AudioContext();
      output = context.createGain();
      output.gain.value = 0.93;
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -3;
      limiter.knee.value = 4;
      limiter.ratio.value = 4;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.13;
      output.connect(limiter).connect(context.destination);
      room = context.createGain();
      room.connect(output);
    }
    if (!permitted) ramp(output.gain, 0.93, 0.045);
    permitted = true;
    buffer("detent");
    buffer("accept");
    buffer("spool");
    buffer("flight-deck");
    if (context.state !== "running")
      context
        .resume()
        .then(align)
        .catch(() => {});
    else if (!bed) align();
  }

  function prepareSignal(tier) {
    if (!context || !permitted || muted || tier < 4) return;
    buffer("omen" + tier);
    if (tier === 5) {
      buffer("scan");
      buffer("identify");
    }
  }

  function scene(next) {
    const old = phase;
    if (
      old === "identify" &&
      elapsed() * 1000 >= cue.nameMs &&
      (next === "reveal" || next === "landing")
    ) {
      // Let the name chord ring under a voluntary advance. Another five-star or mute cuts it short.
      cadence = active;
      active = null;
      end(cadence, 1.15);
    }
    if (old === "opening" || old === "armed") releaseWheel();
    sceneToken++;
    phase = next;
    since = performance.now();
    stopContact(old === "identify" ? 0.34 : 0.07);
    if (next === "banner") {
      stopActions();
      if (bed) deckPosition = (deckPosition + context.currentTime - deckStarted) % deckLoop;
      end(bed, 0.35);
      bed = null;
      permitted = false;
      return;
    }
    if (rare()) stopActions();
    if (room) {
      const time =
        next === "scan" ? 0.35 : next === "identify" ? 0.08 : old === "identify" ? 0.82 : 0.32;
      ramp(room.gain, roomLevel(), time);
    }
    align();
  }

  function finishIdentify() {
    if (phase !== "identify") return;
    stopContact(0.045);
    since = performance.now() - cue.nameMs;
    align();
  }

  async function effect(key) {
    if (!context || !permitted || muted || phase === "banner" || document.hidden || !levels[key]) return;
    const stamp = sceneToken;
    const data = await buffer(key);
    if (!data || stamp !== sceneToken || !audible()) return;
    actions.add(start(key, data, output, levels[key] * (phase === "armed" ? 0.44 : 1)));
    // Only the gate, four-contact release and arrivals tray displace the cabin ambience.
    if (!rare() && (key === "four" || key === "accept" || key === "board")) {
      clearTimeout(restore);
      ramp(room.gain, roomLevel() * 0.78, 0.065);
      restore = setTimeout(() => {
        if (stamp === sceneToken && audible()) ramp(room.gain, roomLevel(), 0.38);
      }, 270);
    }
  }

  function hush() {
    stopActions();
    stopContact(0.08);
    if (room && phase !== "banner") ramp(room.gain, roomLevel(), 0.3);
  }

  function mute(off) {
    if (off === muted) return;
    muted = off;
    if (off) {
      syncToken++;
      stopContact(0.045);
      stopActions();
      if (output) ramp(output.gain, 0, 0.045);
    } else if (phase !== "banner") {
      if (output) ramp(output.gain, 0.93, 0.12);
      activate();
      align();
    }
  }

  // A restored receipt has no activation gesture until the player interacts with the open draw.
  function resumeOnInput(event) {
    if (!event.isTrusted || phase === "banner" || (permitted && context?.state === "running")) return;
    activate();
  }
  addEventListener("pointerdown", resumeOnInput, { capture: true, passive: true });
  addEventListener(
    "keydown",
    (event) => {
      if (["Enter", " ", "ArrowRight", "End"].includes(event.key)) resumeOnInput(event);
    },
    true,
  );
  function resumeVisible() {
    if (context && !document.hidden && !muted && permitted && phase !== "banner") {
      context
        .resume()
        .then(align)
        .catch(() => {});
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (!context) return;
    if (document.hidden) {
      syncToken++;
      stopContact(0.025);
      stopActions();
      context.suspend().catch(() => {});
    } else resumeVisible();
  });
  addEventListener("pagehide", () => context?.suspend().catch(() => {}));
  addEventListener("pageshow", resumeVisible);

  window.FlightAudio = {
    activate,
    effect,
    scene,
    finishIdentify,
    mute,
    hush,
    wind,
    releaseWheel,
    prepareSignal,
  };
})();
