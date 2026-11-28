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
  let contactBus, trailerKey, trailerFilm, trailerVoice, berthKey, berthVoice, berthSince;
  const volumes = { ...WishStorage.defaultVolumes };
  const faders = {};
  const deckLoop = 31.648354;
  let deckPosition = 0,
    deckStarted = 0;
  let phase = "banner",
    since = performance.now(),
    wideAt = cue.wideMs,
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
    const trailer = key.startsWith("trailer-ship-") || key.startsWith("berth-ship-");
    const music = key === "flight-deck";
    const name = trailer ? "SHIP_TRAILER_BANK" : music ? "SHIP_MUSIC_BANK" : "SHIP_AUDIO_BANK";
    const request = trailer ? key : name;
    if (window[name]?.[key]) return Promise.resolve(window[name]);
    if (!bankRequests.has(request)) {
      bankRequests.set(
        request,
        new Promise((resolve) => {
          const script = document.createElement("script");
          script.src = trailer ? "assets/draw/" + (key.startsWith("berth-")
            ? key.slice(6) + "-berth-audio.js" : key.slice(8) + "-trailer.js") :
            music ? "assets/draw/flight-deck.js" : "assets/draw/sound-bank.js";
          script.fetchPriority = music ? "low" : "high";
          script.onload = () => resolve(window[name]);
          script.onerror = () => {
            script.remove();
            bankRequests.delete(request);
            resolve(null);
          };
          document.head.append(script);
        }),
      );
    }
    return bankRequests.get(request);
  }

  async function decode(key) {
    const trailer = key.startsWith("trailer-ship-"), berth = key.startsWith("berth-ship-");
    if ((trailer || berth) && /^https?:$/.test(location.protocol)) {
      const ship = key.slice(trailer ? 8 : 6);
      const response = await fetch("assets/draw/" + ship + (trailer ? "-trailer.m4a" : "-berth.m4a"));
      if (!response.ok) throw new Error("Unavailable soundtrack: " + key);
      return context.decodeAudioData(await response.arrayBuffer());
    }
    const data = await bank(key);
    if (!data?.[key]) throw new Error("Unavailable draw sound: " + key);
    if (Uint8Array.fromBase64)
      return context.decodeAudioData(Uint8Array.fromBase64(data[key]).buffer);
    const bytes = Uint8Array.from(atob(data[key]), (char) => char.charCodeAt(0));
    return context.decodeAudioData(bytes.buffer);
  }
  const shipTrack = (name) => /^(trailer|berth)-ship-/.test(name);
  function buffer(key) {
    // A gallery visit may play every ship. Retain only recent decoded stereo cuts.
    if (shipTrack(key)) {
      if (buffers.has(key)) {
        const recent = buffers.get(key);
        buffers.delete(key);
        buffers.set(key, recent);
      } else {
        const recent = [...buffers.keys()].filter(shipTrack);
        if (recent.length >= 6) buffers.delete(recent[0]);
      }
    }
    if (!buffers.has(key)) {
      const decoded = decode(key).catch(() => {
        if (buffers.get(key) === decoded) buffers.delete(key);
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

  const faderGain = (percent) => (percent / 100) ** 2;

  function setVolumes(next) {
    for (const channel of Object.keys(volumes)) {
      const value = next[channel];
      if (!Number.isFinite(value) || value < 0 || value > 100 || value === volumes[channel]) continue;
      volumes[channel] = value;
      if (faders[channel]) ramp(faders[channel].gain, faderGain(value), 0.035);
    }
  }

  function start(key, data, destination, level, offset = 0, loop = 0, delay = 0) {
    const node = context.createBufferSource(),
      gain = context.createGain(),
      trim = context.createGain();
    node.buffer = data;
    node.loop = Boolean(loop);
    if (loop) node.loopEnd = Math.min(loop, data.duration);
    gain.gain.value = level;
    trim.gain.value = 10 ** ((WishAssets.audioTrimDb[key] ?? 0) / 20);
    node.connect(gain).connect(trim).connect(destination);
    const startedAt = context.currentTime + delay;
    offset = Math.max(0, Math.min(data.duration - 1 / data.sampleRate, offset));
    const voice = { node, gain, startedAt, stopped: false };
    node.onended = () => {
      voice.stopped = true;
      actions.delete(voice);
      node.disconnect();
      gain.disconnect();
      trim.disconnect();
    };
    node.start(startedAt, offset);
    window.dispatchEvent(
      new CustomEvent("shipdraw-sound", {
        detail: {
          key,
          at: performance.now() + 1000 * delay,
          offset,
          volume: level,
        },
      }),
    );
    return voice;
  }

  function end(voice, time) {
    if (!voice || voice.stopped) return;
    const now = context.currentTime;
    const stopAt = voice.startedAt > now ? now : now + time + 0.012;
    if (voice.stopAt <= stopAt) return;
    ramp(voice.gain.gain, 0, time);
    voice.stopAt = stopAt;
    voice.node.stop(stopAt);
  }

  function stopContact(time) {
    clearTimeout(restore);
    end(active, time);
    active = null;
    end(trailerVoice, time);
    trailerVoice = null;
    end(berthVoice, time);
    berthVoice = null;
  }

  function prepareTrailer(id) {
    if (!context || !permitted || muted) return;
    const hero = window.DRAW_MEDIA.heroes[id];
    if (hero?.trailer) buffer("trailer-" + id);
    if (hero?.berthAudio) buffer("berth-" + id);
  }

  async function alignTrailer(version) {
    const key = trailerKey;
    const film = trailerFilm;
    if (!key || !film || trailerVoice) return;
    const data = await buffer(key);
    if (!data || film !== trailerFilm || film.paused || film.seeking || key !== trailerKey ||
      version !== syncToken || !audible() || trailerVoice) return;
    const offset = film.currentTime;
    if (offset >= data.duration) return;
    trailerVoice = start(key, data, faders.cinematic, 0.93, offset);
    trailerVoice.offset = offset;
    trailerVoice.node.playbackRate.value = film.playbackRate;
    trailerVoice.endsAt = trailerVoice.startedAt + (data.duration - offset) / film.playbackRate;
    const id = key.slice(8);
    contactBus.gain.setTargetAtTime(0, context.currentTime, 0.055);
    ramp(room.gain, 0, 0.12);
    if (window.DRAW_MEDIA.heroes[id]?.berthAudio) alignBerth("berth-" + id, trailerVoice);
    else {
      // Some cuts return to the flight deck itself. Let its room tone come
      // under the last reverberation while the score still plays at full gain.
      const returnAt = Math.max(context.currentTime + 0.12, trailerVoice.endsAt - 0.22);
      room.gain.setValueAtTime(0, returnAt);
      room.gain.linearRampToValueAtTime(0.83, returnAt + 0.32);
    }
  }

  // Follow the actual commercial, including decoder stalls and a change of orientation.
  // User faders never recreate the source. A native seek or buffer interruption can.
  function followTrailer(film) {
    if (!trailerKey) return;
    if (trailerVoice && film && film === trailerFilm) {
      const rate = trailerVoice.node.playbackRate.value;
      const position = trailerVoice.offset + rate * (context.currentTime - trailerVoice.startedAt);
      if (rate === film.playbackRate && Math.abs(position - film.currentTime) < 0.24) return;
    }
    if (trailerVoice && audible()) ramp(room.gain, 0, 0.06);
    end(trailerVoice, 0.018);
    trailerVoice = null;
    end(berthVoice, 0.018);
    berthVoice = null;
    trailerFilm = film;
    if (film && audible()) alignTrailer(syncToken);
  }

  async function alignBerth(key, preceding = null) {
    if (!key || berthVoice) return;
    const data = await buffer(key);
    if (!data || !audible() || berthVoice) return;
    let elapsed;
    if (preceding) {
      if (trailerVoice !== preceding) return;
      // The PCM clock can finish a few frames either side of native video. Queue
      // the loop on that same clock so its first sample follows the last score sample.
      elapsed = context.currentTime - preceding.endsAt;
    } else {
      if (key !== berthKey) return;
      elapsed = (performance.now() - berthSince) / 1000;
    }
    const offset = Math.max(0, elapsed) % data.duration;
    const delay = Math.max(0, -elapsed);
    berthVoice = start(key, data, faders.ambience, delay ? 0.85 : 0, offset, data.duration, delay);
    if (!delay) ramp(berthVoice.gain.gain, 0.85, 0.025);
    if (key === berthKey) ramp(room.gain, 0.32, 0.34);
  }

  function berth(id, since) {
    trailerKey = null;
    trailerFilm = null;
    berthSince = since;
    berthKey = window.DRAW_MEDIA.heroes[id]?.berthAudio ? "berth-" + id : null;
    if (!audible()) return;
    ramp(room.gain, berthVoice ? 0.32 : 0.83, 0.24);
    alignBerth(berthKey, trailerVoice);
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
        wheel.voice = start("spool", data, faders.effects, 0, 0, data.duration);
        driveWheel(wheel);
      });
    }
  }

  function roomReturnMs() {
    return wideAt + Math.max(cue.roomReturnMs - cue.wideMs, (trailerVoice?.node.buffer.duration || 0) * 1000);
  }

  function scheduleRoomReturn() {
    clearTimeout(restore);
    const token = sceneToken;
    restore = setTimeout(() => {
      if (phase === "identify" && token === sceneToken && audible() && !trailerVoice)
        ramp(room.gain, berthKey ? 0.32 : 0.83, 0.78);
    }, Math.max(0, roomReturnMs() - elapsed() * 1000));
  }

  function roomLevel() {
    if (berthKey) return 0.32;
    if (phase === "scan") return 0.023;
    if (phase === "armed") return 0.46;
    if (phase === "identify" && elapsed() < roomReturnMs() / 1000) return 0;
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
    if (berthKey) alignBerth(berthKey);
    if (!rare()) return;
    if (trailerKey) alignTrailer(version);
    if (phase === "scan") buffer("identify");
    const one = await buffer(phase);
    if (token !== sceneToken || version !== syncToken || !audible()) return;
    const t = elapsed();
    if (one && !active && t < one.duration) {
      // The receiver and door share a close perspective. Ride down the exterior and name
      // in the quiet breath before the flyby, including when resuming halfway through the film.
      const flyby = phase === "identify";
      const changeAt = wideAt / 1000 - 0.055;
      const level = flyby && t >= changeAt ? flybyLevel : receiverLevel;
      active = start(phase, one, contactBus, level, t);
      if (flyby && t < changeAt)
        active.gain.gain.setTargetAtTime(flybyLevel, context.currentTime + changeAt - t, 0.006);
    }
    if (phase === "identify") scheduleRoomReturn();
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
      for (const [channel, value] of Object.entries(volumes)) {
        const fader = context.createGain();
        fader.gain.value = faderGain(value);
        faders[channel] = fader;
        if (channel !== "master") fader.connect(output);
      }
      // Scene fades and the limiter keep their own levels as the listener moves a fader.
      output.connect(limiter).connect(faders.master).connect(context.destination);
      room = context.createGain();
      room.connect(faders.ambience);
      contactBus = context.createGain();
      contactBus.connect(faders.effects);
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

  function scene(next, ship = null, offsetMs = 0) {
    const old = phase;
    const scored = trailerKey || trailerVoice || berthKey;
    if (
      old === "identify" &&
      !scored &&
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
    since = performance.now() - offsetMs;
    const hero = window.DRAW_MEDIA.heroes[ship];
    wideAt = hero && !hero.entry ? cue.entryMs : cue.wideMs;
    stopContact(old === "identify" && !scored ? 0.34 : 0.045);
    berthKey = null;
    trailerFilm = null;
    trailerKey = next === "identify" && hero?.trailer ? "trailer-" + ship : null;
    if (contactBus) {
      contactBus.gain.cancelScheduledValues(context.currentTime);
      contactBus.gain.setValueAtTime(1, context.currentTime);
    }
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
    trailerFilm = null;
    trailerKey = null;
    since = performance.now() - cue.nameMs;
    align();
  }

  async function effect(key) {
    if (!context || !permitted || muted || phase === "banner" || document.hidden || !levels[key]) return;
    const stamp = sceneToken;
    const data = await buffer(key);
    if (!data || stamp !== sceneToken || !audible()) return;
    actions.add(start(key, data, faders.effects, levels[key] * (phase === "armed" ? 0.44 : 1)));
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
    setVolumes,
    hush,
    wind,
    releaseWheel,
    prepareSignal,
    prepareTrailer,
    followTrailer,
    berth,
  };
})();
