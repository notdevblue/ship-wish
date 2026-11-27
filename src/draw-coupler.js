// The pointer grips a point on a sprung bayonet collar. Rotation is measured about its physical axle.
(() => {
  "use strict";
  const scene = document.getElementById("coupler-scene");
  const canvas = document.getElementById("coupler-view");
  const ring = document.getElementById("coupler");
  const help = document.getElementById("coupler-help");
  const ctx = canvas.getContext("2d");
  const audio = window.FlightAudio;
  const max = 70,
    notch = 62;
  const rest = "잠금 링의 테두리를 누르고 시계 방향으로 돌리세요";
  const engaged = "홈이 맞았습니다 · 손을 놓아 체결하세요";
  const keyboard = "방향키로 돌리고 Enter로 체결";
  const layouts = window.COUPLER_LAYOUT;
  const sets = new Map();
  let action,
    grip,
    angle = 0,
    caught = false,
    seated = 0,
    spring,
    frame = 0;
  let lastMark = "",
    lastInstruction = "",
    axis;
  const shape = () => (matchMedia("(max-aspect-ratio: 3/4)").matches ? "portrait" : "wide");
  const limit = (n, a, b) => Math.max(a, Math.min(b, n));

  function schedule() {
    if (!scene.hidden && !frame) frame = requestAnimationFrame(paint);
  }
  function load(key) {
    const img = new Image();
    img.onload = () => {
      lastMark = "";
      schedule();
    };
    img.src = "assets/draw/" + key + ".webp";
    return img;
  }
  function prepare() {
    const key = shape();
    if (!sets.has(key))
      sets.set(key, {
        plate: load("coupler-" + key),
        turn: load("coupler-" + key + "-turn"),
        fifth: load("coupler-" + key + "-fifth"),
      });
    return sets.get(key);
  }
  function hint(s) {
    if (s === lastInstruction) return;
    lastInstruction = s;
    help.textContent = s;
  }
  function fallback(x, y, r, pressed) {
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowBlur = r * 0.12;
    ctx.shadowColor = "#030506";
    const metal = ctx.createLinearGradient(-r, -r, r, r);
    metal.addColorStop(0, "#aaa99b");
    metal.addColorStop(0.26, "#424c4e");
    metal.addColorStop(0.62, "#172025");
    metal.addColorStop(1, "#7a807a");
    const disc = (radius, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
    };
    disc(r, metal);
    disc(r * 0.83, "#11191d");
    ctx.shadowBlur = 0;
    ctx.rotate((angle * Math.PI) / 180);
    ctx.scale(pressed ? 0.975 : 1, pressed ? 0.975 : 1);
    disc(r * 0.78, metal);
    disc(r * 0.6, "#253037");
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = i === 0 ? "#ecc486" : "#87918d";
      ctx.fillRect(-r * 0.016, -r * 0.76, r * 0.032, r * (i === 0 ? 0.16 : 0.08));
      ctx.rotate(Math.PI / 12);
    }
    ctx.restore();
  }
  function paint(now) {
    frame = 0;
    if (scene.hidden) return;
    if (spring) {
      const t = limit((now - spring.time) / spring.duration, 0, 1);
      angle = spring.from + (spring.to - spring.from) * (1 - Math.pow(1 - t, 3));
      if (spring.done) {
        audio.wind(angle / max);
        if (!caught && angle >= notch) {
          caught = true;
          audio.effect("detent");
        }
      }
      if (t === 1) {
        const done = spring.done;
        spring = null;
        if (done) {
          done();
          if (scene.hidden) return;
        }
      }
    }
    const key = shape(),
      layout = layouts[key],
      set = prepare();
    const w = scene.clientWidth,
      h = scene.clientHeight;
    if (!w || !h) return;
    const scale = Math.max(w / layout.width, h / layout.height);
    const ox = (w - layout.width * scale) / 2;
    const oy = Math.min(
      (h - layout.height * scale) / 2,
      h - (layout.center[1] + layout.radius * 1.06) * scale,
    );
    const x = ox + layout.center[0] * scale,
      y = oy + layout.center[1] * scale;
    const r = layout.radius * scale;
    const diameter = 2 * r;
    if (!axis || x !== axis.x || y !== axis.y || r !== axis.r) {
      axis = { x, y, r };
      Object.assign(ring.style, {
        left: x - r + "px",
        top: y - r + "px",
        width: diameter + "px",
        height: diameter + "px",
      });
    }
    const dpr = Math.min(devicePixelRatio || 1, 1.5, 1600 / Math.max(w, h));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      lastMark = "";
    }
    const pressed = Boolean(grip || spring || angle > 0.02 || seated);
    const pose = pressed ? 1 + Math.round((22 * angle) / max) : 0;
    const lamp = seated && now - seated >= window.DRAW_MEDIA.contact.fifthMs;
    const mark = [key, w, h, pose, lamp, !!set.turn.naturalWidth, !!set.plate.naturalWidth].join();
    if (ctx && mark !== lastMark) {
      lastMark = mark;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (set.plate.naturalWidth)
        ctx.drawImage(set.plate, ox, oy, layout.width * scale, layout.height * scale);
      if (set.turn.naturalWidth) {
        const [sx, sy, sw, sh] = layout.crop;
        const cw = set.turn.naturalWidth / 8,
          ch = set.turn.naturalHeight / 3;
        ctx.drawImage(
          set.turn,
          (pose % 8) * cw,
          Math.floor(pose / 8) * ch,
          cw,
          ch,
          ox + sx * scale,
          oy + sy * scale,
          sw * scale,
          sh * scale,
        );
      } else fallback(x, y, r, pressed);
      if (lamp && set.fifth.naturalWidth) {
        const [lx, ly, lw, lh] = layout.fifth;
        ctx.drawImage(set.fifth, ox + lx * scale, oy + ly * scale, lw * scale, lh * scale);
      }
      ring.setAttribute("aria-valuenow", String(Math.round(angle)));
      ring.setAttribute("aria-valuetext", Math.round(angle) + "도" + (caught ? " · 체결 위치" : ""));
    }
    if (spring || (seated && !lamp)) schedule();
  }
  function close() {
    action = null;
    grip = null;
    caught = false;
    seated = 0;
    spring = null;
    angle = 0;
    axis = null;
    cancelAnimationFrame(frame);
    frame = 0;
    lastMark = "";
    lastInstruction = "";
    scene.hidden = true;
    audio.releaseWheel();
  }
  function open(callback) {
    close();
    action = callback;
    scene.hidden = false;
    hint(rest);
    ring.removeAttribute("aria-disabled");
    paint(performance.now());
    ring.focus({ preventScroll: true });
    if (ring.matches(":focus-visible")) hint(keyboard);
  }
  function seat() {
    grip = null;
    caught = true;
    spring = null;
    seated = performance.now();
    angle = max;
    ring.setAttribute("aria-disabled", "true");
    hint("접점 체결");
    schedule();
  }
  function commit() {
    const callback = action;
    if (!callback) return;
    action = null;
    audio.releaseWheel();
    callback();
  }
  function tension() {
    audio.releaseWheel();
    grip = null;
    caught = false;
    spring = { from: angle, to: 0, time: performance.now(), duration: 240 };
    hint(rest);
    schedule();
  }
  function coords(e, box) {
    const x = e.clientX - box.x - box.width / 2,
      y = e.clientY - box.y - box.height / 2;
    return { x, y, dir: Math.atan2(y, x), radius: Math.hypot(x, y) };
  }
  ring.addEventListener("pointerdown", (e) => {
    if (!action || grip || spring?.done || !e.isPrimary || e.button !== 0) return;
    const box = ring.getBoundingClientRect(),
      start = coords(e, box);
    if (start.radius < box.width * 0.16 || start.radius > box.width * 0.53) return;
    e.preventDefault();
    ring.focus({ preventScroll: true });
    ring.setPointerCapture(e.pointerId);
    spring = null;
    caught = false;
    angle = 0;
    grip = { id: e.pointerId, box, start, previous: start, travel: 0, points: [start] };
    audio.wind(0);
    hint("테두리를 따라 오른쪽으로 돌리세요");
    schedule();
  });
  function updatePoint(e) {
    if (!grip || e.pointerId !== grip.id) return;
    const g = grip,
      pt = coords(e, g.box);
    const delta =
      (Math.atan2(Math.sin(pt.dir - g.previous.dir), Math.cos(pt.dir - g.previous.dir)) * 180) / Math.PI;
    if (pt.radius < g.start.radius * 0.45 || pt.radius > g.start.radius * 1.65 || Math.abs(delta) > 78) {
      tension();
      return;
    }
    g.previous = pt;
    g.travel = limit(g.travel + delta, 0, max + 12);
    angle = limit(g.travel, 0, max);
    if (Math.hypot(pt.x - g.points.at(-1).x, pt.y - g.points.at(-1).y) > g.start.radius * 0.045)
      g.points.push(pt);
    // A finger following the rim bows outside the straight chord between the grip and release points.
    const dx = pt.x - g.start.x,
      dy = pt.y - g.start.y,
      chord = Math.hypot(dx, dy);
    const curved =
      angle >= notch &&
      g.points.some(
        (p) =>
          (dx * (g.start.y - p.y) - dy * (g.start.x - p.x)) / Math.max(1, chord) >
          0.065 * g.start.radius,
      );
    if (curved && !caught) audio.effect("detent");
    caught = curved;
    hint(caught ? engaged : "테두리를 따라 오른쪽으로 돌리세요");
    audio.wind(angle / max);
    schedule();
  }
  ring.addEventListener("pointermove", (e) => {
    if (!grip || grip.id !== e.pointerId) return;
    const samples = e.getCoalescedEvents?.() || [];
    for (const sample of samples) updatePoint(sample);
    updatePoint(e);
  });
  ring.addEventListener("pointerup", (e) => {
    if (!grip || e.pointerId !== grip.id) return;
    updatePoint(e);
    if (grip && caught) {
      grip = null;
      commit();
    } else tension();
  });
  function cancelGrip(e) {
    if (grip && grip.id === e.pointerId) tension();
  }
  ring.addEventListener("pointercancel", cancelGrip);
  ring.addEventListener("lostpointercapture", cancelGrip);
  function assist() {
    if (!action || grip || spring?.done) return;
    spring = {
      from: angle,
      to: max,
      time: performance.now(),
      duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 90 : 315,
      done: commit,
    };
    hint("잠금 링 체결 중");
    audio.wind(angle / max);
    schedule();
  }
  ring.addEventListener("keydown", (e) => {
    if (
      !action ||
      !["ArrowRight", "ArrowUp", "ArrowLeft", "ArrowDown", "Home", "End", "Enter", " "].includes(e.key)
    )
      return;
    e.preventDefault();
    e.stopPropagation();
    if (grip || spring?.done) return;
    if (["End", "Enter", " "].includes(e.key)) {
      if (!e.repeat) assist();
      return;
    }
    spring = null;
    angle =
      e.key === "Home"
        ? 0
        : limit(angle + (["ArrowRight", "ArrowUp"].includes(e.key) ? 12 : -12), 0, max);
    caught = angle >= notch;
    hint(caught ? "홈이 맞았습니다 · Enter로 체결하세요" : keyboard);
    audio.wind(angle / max);
    schedule();
  });
  ring.addEventListener("click", (e) => {
    if (e.detail === 0) assist();
  });
  addEventListener("resize", () => {
    if (grip) tension();
    schedule();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && grip) tension();
  });
  window.ReceiverCoupler = { prepare, open, seat, close };
})();
