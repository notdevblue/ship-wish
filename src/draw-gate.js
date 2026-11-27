// The moving film, lens lights and their reflections were rendered on the same reader.
(() => {
  "use strict";
  const panel = document.getElementById("receiver");
  const canvas = document.getElementById("scope");
  const context = canvas.getContext("2d");
  const cue = window.DRAW_MEDIA.contact;
  const layouts = new Map();
  let frame = 0,
    started = 0,
    transmitted = null;
  let reduced = false,
    lastPaint = "";

  function orientation() {
    return matchMedia("(max-aspect-ratio: 3/4)").matches ? "p" : "w";
  }

  function refresh() {
    lastPaint = "";
    schedule();
  }

  function image(name) {
    const result = new Image();
    result.onload = refresh;
    result.src = "assets/draw/" + name + ".webp";
    return result;
  }

  function prepare() {
    window.ReceiverCoupler.prepare();
    const layout = orientation();
    if (!layouts.has(layout)) {
      layouts.set(layout, {
        first: image(layout + "-first"),
        four: image(layout + "-four"),
        five: image(layout + "-five"),
        film: [0, 1, 2, 3].map((i) => image(layout + "-reel-" + i)),
      });
    }
    return layouts.get(layout);
  }

  function schedule() {
    if (!frame && !panel.hidden) frame = requestAnimationFrame(paint);
  }

  function paint(now) {
    frame = 0;
    if (panel.hidden) return;
    const w = panel.clientWidth,
      h = panel.clientHeight;
    const set = prepare();
    const p = Math.min(devicePixelRatio || 1, 1.5, 1600 / Math.max(w, h, 1));
    if (canvas.width !== Math.round(w * p) || canvas.height !== Math.round(h * p)) {
      canvas.width = Math.round(w * p);
      canvas.height = Math.round(h * p);
      lastPaint = "";
    }

    // A requestAnimationFrame timestamp can precede the current scene change.
    const t = Math.max(0, now - started);
    const tx = transmitted === null ? -1 : Math.max(0, now - transmitted);
    let index,
      source,
      rock = 0;
    if (tx >= 0) {
      const shift = tx - cue.fifthMs;
      index = shift < 0 ? 21 : Math.min(28, 22 + Math.floor(shift / 41.667));
      if (shift >= 0 && shift < 130) rock = 0.0032 * Math.sin(shift / 27) * Math.exp(-shift / 53);
      source = shift < 0 ? set.four : set.five;
      if (tx >= 510) panel.classList.add("handoff");
      if (tx >= 708) {
        close();
        return;
      }
    } else if (reduced) {
      index = 21;
      source = set.four;
    } else if (t < 400) {
      index = Math.min(9, Math.floor(t / 40));
      source = set.first;
    } else if (t < cue.pinsMs[0]) {
      index = 10 + Math.min(7, Math.floor((t - 400) / 40));
      source = set.first;
    } else {
      const pins = cue.pinsMs.filter((time) => t >= time).length;
      index = 17 + pins;
      const miss = t - cue.missMs;
      if (miss >= 0 && miss < 180) rock = -0.0029 * Math.sin(miss / 22) * Math.exp(-miss / 60);
      source = pins === 4 ? set.four : set.first;
    }

    let sx = 0,
      sy = 0,
      sw = source.naturalWidth,
      sh = source.naturalHeight;
    const atlas = set.film[Math.floor(index / 8)];
    if (!reduced && atlas.naturalWidth) {
      source = atlas;
      sw = atlas.naturalWidth / 4;
      sh = atlas.naturalHeight / 2;
      sx = (index % 4) * sw;
      sy = (Math.floor(index / 4) % 2) * sh;
    }
    const mark = [source.src, index, Math.round(rock * 10000)].join();
    if (context && sw && sh && lastPaint !== mark) {
      lastPaint = mark;
      context.setTransform(p, 0, 0, p, 0, 0);
      const scale = Math.max(w / sw, h / sh) * (1 + Math.abs(rock) * 2);
      const dw = sw * scale,
        dh = sh * scale;
      context.drawImage(source, sx, sy, sw, sh, (w - dw) / 2 + w * rock, (h - dh) / 2, dw, dh);
    }
    if (!reduced && (!panel.classList.contains("coupling") || transmitted !== null)) schedule();
  }

  function close() {
    cancelAnimationFrame(frame);
    frame = 0;
    window.ReceiverCoupler.close();
    panel.hidden = true;
    panel.classList.remove("handoff", "coupling");
    transmitted = null;
  }

  function open(prefersReduced) {
    close();
    reduced = prefersReduced;
    started = performance.now();
    panel.hidden = false;
    refresh();
  }

  function transmit(prefersReduced) {
    if (prefersReduced) {
      close();
      return;
    }
    window.ReceiverCoupler.seat();
    transmitted = performance.now();
    refresh();
  }

  window.addEventListener("resize", refresh);
  function arm(identify) {
    panel.classList.add("coupling");
    window.ReceiverCoupler.open(identify);
  }
  window.FiveContactGate = { prepare, open, arm, transmit, close };
})();
