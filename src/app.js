(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const media = window.DRAW_MEDIA;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const roles = {
    "ship-28": "이드리스-P · 평화유지 프리깃",
    "ship-55": "오리진 · 탐사 요트",
    "ship-63": "자벨린 · 구축함",
    "ship-149": "파이오니어 · 건설 함선",
    "ship-170": "크라켄 · 경항공모함",
    "ship-175": "크라켄 프라이비티어 · 이동 시장",
  };
  const kind = FleetIndex.kind;
  const tierColor = { 0: "#97a6a4", 3: "#80aeba", 4: "#b1a0d0", 5: "#e6b77c" };
  const nodes = ["banner", "opening", "reveal", "results"];
  let state,
    token,
    timers = [],
    motion = [],
    drag,
    engaged = false,
    fly,
    card,
    lastCue = "",
    queued;
  const sealStop = 0.65;
  // The first 21 frames are the part of the 24 fps reader take the player can wind.
  const windSeconds = 21 / 24;
  let sealAtlas,
    sealFrame = -1,
    sealTime = 0,
    sealTravel = 0,
    sealAnimation = 0;
  let sealTier = 3,
    signalAnnounced = false;
  const orchestra = window.FlightAudio;
  let theatreExit = null,
    theatreEpoch = 0,
    contactState = "";
  const receiver = window.FiveContactGate;
  function clearContact() {
    contactState = "";
    receiver.close();
  }
  const tools = ["sound-controls", "skip", "next"].map((id) => {
    const node = $(id),
      anchor = document.createComment(id + " home");
    node.before(anchor);
    return { id, node, anchor };
  });
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const api = () => window.ShipDraw;
  const volumeDialog = $("volume-dialog");
  const volumeSliders = Object.keys(WishStorage.defaultVolumes).map((channel) => {
    const input = $("volume-" + channel);
    const output = volumeDialog.querySelector('output[for="' + input.id + '"]');
    input.oninput = () => api().setVolume(channel, input.valueAsNumber);
    return { channel, input, output };
  });
  function syncVolumes(volumes) {
    orchestra.setVolumes(volumes);
    for (const { channel, input, output } of volumeSliders) {
      const value = volumes[channel];
      const percent = value + "%";
      if (input.valueAsNumber !== value) input.valueAsNumber = value;
      if (input.getAttribute("aria-valuetext") !== percent) {
        input.setAttribute("aria-valuetext", percent);
        output.value = percent;
      }
    }
  }
  const padded = (n) => String(n).padStart(2, "0");
  function sound(key) {
    if (state?.sound) orchestra.effect(key);
  }
  function hush() {
    orchestra.hush();
  }
  const portraitScreen = matchMedia("(max-aspect-ratio: 3/4)");
  function portrait() {
    return portraitScreen.matches;
  }
  function insets(rect) {
    return (
      "inset(" +
      [rect.top, innerWidth - rect.right, innerHeight - rect.bottom, rect.left]
        .map((x) => Math.max(0, x) + "px")
        .join(" ") +
      ")"
    );
  }
  function startTheatre(c, oldStage) {
    theatreEpoch++;
    theatreExit?.cancel();
    theatreExit = null;
    const t = $("theatre");
    const already = !t.hidden;
    $("filmstage").replaceChildren(c.root);
    t.hidden = false;
    t.classList.remove("readable");
    t.removeAttribute("aria-hidden");
    t.style.pointerEvents = "";
    for (const { id, node } of tools) $(id === "next" ? "cinema-next" : "cinema-tools").append(node);
    document.querySelector(".top").inert = true;
    $("reveal").inert = true;
    if (!already && !reduced.matches)
      t.animate([{ clipPath: insets(oldStage) }, { clipPath: "inset(0px 0px 0px 0px)" }], {
        duration: 310,
        easing: "cubic-bezier(.18,.74,.22,1)",
      });
  }
  function leaveTheatre(immediate = true) {
    const t = $("theatre");
    if (t.hidden) return;
    document.querySelector(".top").inert = false;
    $("reveal").inert = false;
    for (const { node, anchor } of tools) anchor.after(node);
    const epoch = ++theatreEpoch;
    const hide = () => {
      if (epoch === theatreEpoch) {
        t.hidden = true;
        t.style.pointerEvents = "";
        $("filmstage").replaceChildren();
      }
    };
    theatreExit?.cancel();
    if (immediate || reduced.matches) {
      hide();
      return;
    }
    const bounds = $("stage").getBoundingClientRect();
    t.setAttribute("aria-hidden", "true");
    t.style.pointerEvents = "none";
    theatreExit = t.animate(
      [
        { clipPath: "inset(0px 0px 0px 0px)", opacity: 1 },
        { clipPath: insets(bounds), opacity: 0.77, offset: 0.68 },
        { clipPath: insets(bounds), opacity: 0 },
      ],
      { duration: 340, easing: "cubic-bezier(.22,.6,.24,1)" },
    );
    theatreExit.finished.then(hide).catch(() => {});
  }
  function later(ms, fn) {
    const expected = token;
    timers.push(
      setTimeout(() => {
        if (token === expected) fn();
      }, ms),
    );
  }
  function clean() {
    timers.forEach(clearTimeout);
    timers = [];
    card?.stopCommercial?.();
    clearContact();
    motion.forEach((a) => a.cancel());
    motion = [];
    cancelAnimationFrame(sealAnimation);
    drag = null;
    queued = null;
    if (fly) {
      fly.remove();
      fly = null;
    }
  }
  function animate(n, keys, ms, options = {}) {
    if (!n || reduced.matches || ms <= 0) return null;
    const a = n.animate(keys, { duration: ms, easing: "cubic-bezier(.22,.62,.22,1)", ...options });
    motion.push(a);
    return a;
  }
  function visible(id) {
    for (const k of nodes) $(k).hidden = k !== id;
    $("fan-info").hidden = id !== "banner";
    $("refill").hidden = id !== "banner";
  }
  function say(text) {
    $("say").textContent = text;
  }
  function picture(id) {
    const it = state.items[id];
    if (media.heroes[id]) return media.heroes[id].poster;
    return media.gear[id] || it.artUrl;
  }
  function registry(id) {
    const box = el("div", "registry");
    box.append(el("strong", "", id.toUpperCase()), el("small", "", "함선 이미지 미등록"));
    return box;
  }
  function addArt(parent, id, src = picture(id)) {
    if (!src) {
      parent.append(registry(id));
      return;
    }
    const im = new Image();
    im.alt = "";
    im.decoding = "async";
    im.src = src;
    im.onerror = () => {
      const original = state.items[id]?.artUrl;
      if (original && im.getAttribute("src") !== original) im.src = original;
      else im.replaceWith(registry(id));
    };
    parent.append(im);
  }
  const status = (s, id) =>
    (s.galleryId ? s.items[id].limited : s.pickupIds.includes(id))
      ? "한정 픽업 함선"
      : s.items[id].tier === 5
        ? "일반 5성 함선"
        : kind[s.items[id].kind];
  const grade = (n) => (n ? n + "성" : "미분류");
  function banner(s) {
    if (card) {
      for (const take of new Set([card.approach, card.wide, card.hold, card.activeFilm])) {
        if (!take) continue;
        take.pause();
        take.remove();
        take.removeAttribute("src");
        take.load();
      }
    }
    leaveTheatre();
    visible("banner");
    $("skip").hidden = true;
    card = null;
    $("preview-label").textContent = s.previewGuaranteed ? "5성 연출 체험 · 픽업 확정" : "5성 연출 체험";
    $("stage").replaceChildren();
    if (!$("pick").options.length) {
      for (const id of s.banners) {
        const name = s.pickupPools[id].map((entry) => s.items[entry.id].name).join(" / ");
        const o = new Option(name, id);
        $("pick").add(o);
      }
    }
    $("pick").value = s.pickupBanner;
    $("pickup-field").hidden = s.standard;
    $("standard-tab").setAttribute("aria-pressed", String(s.standard));
    $("limited-tab").setAttribute("aria-pressed", String(!s.standard));
    const it = s.items[s.standard ? "ship-62" : s.banner];
    const pool = s.pickupPools[s.banner];
    const paired = pool.length > 1;
    $("banner-image").src = it.artUrl;
    $("banner-name").textContent = s.standard ? "상시 함선 호출" : paired ? "Idris-P / M" : it.name;
    $("banner-maker").textContent = s.standard ? "PERMANENT FLEET" : it.maker;
    $("banner-type").textContent = s.standard ? "일반 5성 함선 " + s.ordinaryFive.length + "척"
      : paired ? "평화유지형 P · 군용 레일건형 M" : roles[s.banner];
    $("banner-meta").textContent = s.standard ? "5성은 일반 함선 중 균등 추첨 · 상시 전용 천장"
      : paired ? "픽업 적중 시 " + pool.map(({ id, weight }) => s.items[id].name + " " + weight + "%").join(" · ")
      : FleetIndex.description(it);
    $("guarantee").textContent = s.wallet.guaranteed ? "다음 5성은 픽업 확정" : "5성 함선 확정까지";
    $("pity").textContent = WishRules.pityLimit - s.wallet.pity + "회";
    const untilFour = Math.min(
      WishRules.fourPityLimit - s.wallet.fourPity,
      WishRules.pityLimit - s.wallet.pity,
    );
    $("four-pity").textContent =
      untilFour === 1
        ? "다음 호출에서 4성 이상 함선 확정"
        : "4성 이상 함선까지 최대 " + untilFour + "회";
    $("meter").style.width = (s.wallet.pity / WishRules.pityLimit) * 100 + "%";
    $("one").disabled = s.wallet.balance < 1;
    $("ten").disabled = s.wallet.balance < 10;
    $("refill").disabled = s.wallet.balance >= WishRules.maxTickets;
    if ($("fleet-dialog").open) FleetIndex.list();
  }
  function drawSealFrame(seconds) {
    sealTime = seconds;
    const canvas = $("gate-reel");
    const index = Math.min(17, Math.round(seconds * 12));
    if (!index || reduced.matches || !sealAtlas?.naturalWidth) {
      canvas.hidden = true;
      sealFrame = -1;
      return;
    }
    if (index === sealFrame) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    // Every second frame of the original take, packed four across for instant reverse travel.
    const { width, height } = canvas;
    context.drawImage(
      sealAtlas,
      (index % 4) * width,
      Math.floor(index / 4) * height,
      width,
      height,
      0,
      0,
      width,
      height,
    );
    canvas.hidden = false;
    sealFrame = index;
  }
  function drawSealSignal(travel, seconds) {
    const canvas = $("gate-signal");
    const lit = sealTier >= 4 && travel >= 0.08;
    const visible = !canvas.hidden;
    if (lit !== visible) {
      canvas.hidden = !lit;
      $("opening").classList.toggle("signal-live", lit);
      $("seal-signal").textContent = lit ? sealTier + "성 신호 감지" : "봉인을 밀어 첫 기록을 여세요.";
    }
    if (!lit) return;
    if (!signalAnnounced) {
      signalAnnounced = true;
      say(sealTier + "성 신호 감지");
      sound("omen" + sealTier);
    }
    const g = canvas.getContext("2d");
    if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);

    // The axes run along the contact row and back into the film. Their measured
    // endpoints follow the physical reader's camera move in the 24 fps take.
    const t = reduced.matches ? 0 : Math.min(1, seconds / 1.46);
    const pan = t * t * (2 - t);
    g.setTransform(
      22.6 + 4.6 * pan,
      4.55 + 0.38 * pan,
      14.2 + 1.5 * pan,
      -18.5 - 4 * pan,
      414.2 - 11 * pan,
      283.4 + 4.3 * pan,
    );
    const violet = sealTier === 4;
    const hue = violet ? "159, 96, 255" : "255, 156, 43";
    const strength = Math.min(1, 0.38 + travel * 0.77);
    g.save();
    g.translate((sealTier - 1) / 2, 0.7);
    g.scale(6.8, 3.2);
    const spill = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    spill.addColorStop(0, "rgba(" + hue + "," + strength * 0.88 + ")");
    spill.addColorStop(0.42, "rgba(" + hue + "," + strength * 0.42 + ")");
    spill.addColorStop(1, "rgba(" + hue + ",0)");
    g.fillStyle = spill;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
    for (let i = 0; i < sealTier; i++) {
      const gain = Math.min(1, Math.max(0, (travel - 0.055 - i * 0.04) * 9));
      g.globalAlpha = gain;
      g.fillStyle = violet ? "#e1c2ff" : "#ffe2a2";
      g.shadowColor = "rgb(" + hue + ")";
      g.shadowBlur = 5 + 13 * strength;
      g.fillRect(i, 0, 0.35, 1);
      g.fillStyle = "#fff7ed";
      g.shadowBlur = 0;
      g.fillRect(i + 0.06, 0.08, 0.19, 0.82);
    }
    g.globalAlpha = 1;
  }
  function setSealTravel(value, seconds = value * windSeconds) {
    sealTravel = value;
    const range = track.clientWidth - lever.offsetWidth - 6;
    $("opening").style.setProperty("--seal-travel", value);
    track.style.setProperty("--distance", value * range + "px");
    track.classList.toggle("at-stop", value >= sealStop);
    drawSealFrame(seconds);
    drawSealSignal(value, seconds);
  }
  function rewindSeal() {
    orchestra.releaseWheel();
    drag = null;
    cancelAnimationFrame(sealAnimation);
    $("seal-label").textContent = "봉인 해제";
    if (!sealTravel || reduced.matches) {
      setSealTravel(0);
      return;
    }
    const from = sealTravel,
      started = performance.now();
    function rewind(now) {
      const t = Math.max(0, 1 - Math.max(0, now - started) / 280);
      setSealTravel(from * t * t);
      if (t > 0) sealAnimation = requestAnimationFrame(rewind);
    }
    sealAnimation = requestAnimationFrame(rewind);
  }
  function opening(s) {
    sealTier = Math.max(3, ...s.drops.map((id) => s.items[id].tier));
    signalAnnounced = false;
    $("opening").dataset.signalTier = sealTier;
    if (sealTier === 5) receiver.prepare();
    orchestra.prepareSignal(sealTier);
    leaveTheatre();
    visible("opening");
    $("skip").hidden = false;
    engaged = false;
    setSealTravel(0);
    $("gate-still").src = media.reader.first;
    if (!reduced.matches && !sealAtlas) {
      sealAtlas = new Image();
      sealAtlas.onload = () => {
        if (state.phase === "opening") drawSealFrame(sealTime);
      };
      sealAtlas.src = "assets/draw/seal-travel.webp";
    }
    $("op-count").textContent = "호출권 " + s.count + "장 접수";
    $("seal-label").textContent = "봉인 해제";
    $("lever").disabled = false;
    document.querySelector(".gate-copy").classList.remove("working");
    const v = $("gate-video");
    v.pause();
    v.src = media.reader.src;
    v.style.opacity = 0;
    $("lever").focus({ preventScroll: true });
    say("선적 승인. 봉인을 누르거나 오른쪽으로 미세요.");
  }
  function engage() {
    if (state.phase !== "opening" || engaged) return;
    orchestra.releaseWheel();
    engaged = true;
    drag = null;
    cancelAnimationFrame(sealAnimation);
    $("lever").disabled = true;
    document.querySelector(".gate-copy").classList.add("working");
    $("seal-label").textContent = "접수 완료";
    sound("accept");
    const v = $("gate-video");
    if (reduced.matches) {
      setSealTravel(1);
      if (sealTier >= 4) later(650, () => api().settle(token));
      else api().settle(token);
      return;
    }
    const from = sealTravel,
      elapsedMs = from * windSeconds * 1000;
    const remaining = media.reader.durationMs - elapsedMs;
    const started = performance.now();
    // A tap plays the continuous original. A wound reel continues from its exact
    // position without requiring a seek or rewinding on a slow connection.
    if (!from) {
      const openingToken = token;
      v.play()
        .then(() => {
          if (openingToken === token) v.style.opacity = 1;
        })
        .catch(() => {});
    }
    function coast(now) {
      const ms = Math.max(0, now - started);
      const slack = Math.max(0, 1 - ms / 310);
      setSealTravel(1 - (1 - from) * slack * slack, (elapsedMs + ms) / 1000);
      if (ms < remaining) sealAnimation = requestAnimationFrame(coast);
    }
    sealAnimation = requestAnimationFrame(coast);
    later(remaining, () => api().settle(token));
  }
  function makeCard(s) {
    const id = s.current,
      it = s.items[id],
      rare = it.tier === 5;
    const root = el("article", "card v" + it.tier + (rare ? " premium" : ""));
    root.dataset.id = id;
    if (rare && media.heroes[id]?.titleMs) root.classList.add("scope-cut");
    const art = el("div", "card-art");
    const url = picture(id);
    const subject = rare ? document.createDocumentFragment() : null;
    if (url && !rare) {
      art.style.setProperty("--plate-image", "url(" + JSON.stringify(url) + ")");
      root.style.setProperty("--plate-image", "url(" + JSON.stringify(url) + ")");
    }
    let arrival;
    if (rare && !media.heroes[id]) {
      arrival = el("div", "arrival-wide");
      if (url) arrival.style.setProperty("--plate-image", "url(" + JSON.stringify(url) + ")");
      const image = el("div", "arrival-image");
      addArt(image, id);
      const photo = image.querySelector("img");
      if (photo) {
        const framePhoto = () =>
          arrival.classList.toggle("panorama", photo.naturalWidth > 2.35 * photo.naturalHeight);
        if (photo.complete) framePhoto();
        else photo.addEventListener("load", framePhoto, { once: true });
      }
      arrival.append(image);
      subject.append(arrival);
    } else addArt(subject || art, id, rare && portrait() ? media.heroes[id].verticalPoster : url);
    const plate = el("div", "card-sheet");
    const mark = el(
      "div",
      "sheetmark",
      s.index === 10 ? "11 / 추가 선적" : "CARGO  /  " + padded(s.index + 1),
    );
    const words = el("div", "plate-copy");
    const maker = el("div", "plate-maker", it.maker || "보급품 검수");
    const name = el("h2", "item-name" + (it.name.length > 17 ? " long" : ""), it.name);
    words.append(maker, name, el("div", "item-kind", status(s, id)));
    const detail = el("div", "card-type");
    const stars = el("span", "stars", it.tier ? "★".repeat(it.tier) : "미분류");
    stars.setAttribute("aria-label", grade(it.tier));
    detail.append(
      stars,
      el(
        "span",
        "ownership",
        s.replayOrigin === "fleet"
          ? "보유 " + s.copies[s.index] + "척"
          : s.preview
            ? "연출 체험"
            : s.copies[s.index] === 1
              ? "신규 획득"
              : "보유 " + s.copies[s.index] + "개",
      ),
    );
    if (rare && !s.standard && !s.galleryId && !s.pickupIds.includes(id)) {
      detail.append(
        el("span", "pickup-outcome", s.preview ? "다음 체험은 픽업 확정" : "다음 5성 픽업 확정"),
      );
    }
    const caption = rare ? document.createDocumentFragment() : root;
    root.append(art);
    caption.append(plate, mark, words, detail, el("i", "band"));
    if (rare && /^Idris-[PM]$/.test(it.name)) {
      name.replaceChildren(document.createTextNode("Idris"), el("span", "suffix", it.name.slice(5)));
    }
    return { root, art, words, caption: rare ? caption : null, subject, arrival, id };
  }
  function complete(immediate = false) {
    if (state.phase !== "reveal" || !card) return;
    const c = card;
    if (c.caption) {
      if (c.words.querySelector(".suffix")) c.root.classList.add("pending-variant");
      c.root.append(c.caption);
      c.caption = null;
    }
    c.root.classList.add("identified");
    const deferVariant =
      c.root.classList.contains("pending-variant") && !immediate && !state.ready && !reduced.matches;
    const answer =
      state.items[c.id].name + " · " + status(state, c.id) + " · " + grade(state.items[c.id].tier);
    if (deferVariant) {
      c.words.querySelector(".suffix").setAttribute("aria-hidden", "true");
      c.words.querySelector(".item-kind").setAttribute("aria-hidden", "true");
    }
    c.root.removeAttribute("aria-hidden");
    const cinematic = state.items[c.id].tier === 5;
    if (cinematic) {
      $("theatre").classList.add("readable");
      if (immediate || state.ready || reduced.matches) {
        c.root.classList.add("variant");
      } else if (deferVariant)
        later(media.contact.variantMs, () => {
          c.root.classList.add("variant");
          c.words.querySelector(".suffix").removeAttribute("aria-hidden");
          c.words.querySelector(".item-kind").removeAttribute("aria-hidden");
          say(answer);
        });
    }
    if (immediate || state.ready || reduced.matches) c.root.classList.add("ink-set");
    if (immediate) {
      c.stopCommercial?.();
      c.subject ??= c.berthPortrait;
      revealSubject(c);
      c.root.getAnimations({ subtree: true }).forEach((a) => {
        try {
          a.finish();
        } catch {}
      });
      $("stage")
        .querySelectorAll(".card")
        .forEach((n) => {
          if (n !== c.root) n.remove();
        });

      for (const v of c.root.querySelectorAll("video")) {
        v.pause();
        v.remove();
      }
      if (cinematic && !reduced.matches) {
        if (c.arrival) c.arrival.classList.add("berthed");
        else playHold(c);
      }
      if (cinematic && contactState === "transmit") orchestra.finishIdentify();
      if (!state.ready) {
        timers.forEach(clearTimeout);
        timers = [];
      }
    }
    if (!deferVariant) {
      c.words.querySelector(".suffix")?.removeAttribute("aria-hidden");
      c.words.querySelector(".item-kind")?.removeAttribute("aria-hidden");
    }
    say(deferVariant ? "이드리스 · 5성" : answer);
    if (!state.ready) {
      if (immediate || reduced.matches) api().settle(token);
      else
        later(
          cinematic && c.root.classList.contains("pending-variant")
            ? media.contact.variantMs + 195
            : 195,
          () => api().settle(token),
        );
    }
  }
  function read(s, previous) {
    visible("reveal");
    $("skip").hidden = Boolean(s.galleryId);
    $("gallery-back").hidden = !s.galleryId;
    const it = s.items[s.current],
      rare = it.tier === 5,
      dup = s.copies[s.index] > 1;
    const prev = card,
      c = makeCard(s);
    card = c;
    const stage = $("stage");
    const oldStage = stage.getBoundingClientRect();
    if (!rare) leaveTheatre(false);
    Array.from(stage.children).forEach((n) => {
      if (n !== prev?.root) n.remove();
    });
    if (previous !== "reveal") stage.replaceChildren();
    if (rare) {
      startTheatre(c, oldStage);
      if (prev?.root.parentElement === stage) later(330, () => prev.root.remove());
    } else stage.append(c.root);
    $("read-num").textContent = padded(s.index + 1) + " / " + padded(s.index === 10 ? 11 : s.count);
    $("cinema-slot").hidden = !rare || s.count === 1;
    if (rare && s.count > 1) $("cinema-slot").textContent = $("read-num").textContent;
    $("perfs").replaceChildren(
      ...Array.from({ length: s.index === 10 ? 11 : s.count }, (_, j) =>
        el("i", j < s.index ? "done" : j === s.index ? "on" : ""),
      ),
    );
    $("gate-video").pause();
    if (!rare && prev?.root.parentElement === stage) {
      const duration = reduced.matches ? 0 : dup ? 210 : 330;
      animate(
        prev.root,
        [
          { transform: "translateX(0)" },
          { transform: "translateX(-36%) skewX(-2deg)", filter: "brightness(.56)" },
        ],
        duration,
      );
      animate(
        c.root,
        [
          { clipPath: "polygon(103% 0,120% 0,120% 100%,95% 100%)", transform: "translateX(5%)" },
          { clipPath: "polygon(0 0,101% 0,101% 100%,0 100%)", transform: "none" },
        ],
        duration,
      );
      const old = prev.root;
      later(duration, () => old.remove());
    }
    if (rare) {
      if (s.ready) {
        orchestra.scene("reveal");
        complete(true);
        return;
      }
      if (s.replayOrigin === "fleet" || (s.replayOrigin === "gallery" && $("gallery-cut").checked)) {
        // A fleet replay is an explicit request to play this film, even with reduced UI motion.
        if (reduced.matches && s.replayOrigin !== "fleet") {
          orchestra.scene("reveal");
          contactState = "named";
          complete(true);
        } else {
          c.transmitStarted = performance.now() - filmDelay(c);
          contactState = "transmit";
          orchestra.scene("identify", c.id, filmDelay(c));
          c.root.classList.add("transmitting");
          commercial(c);
        }
      } else listenForContact(c);
      return;
    }
    orchestra.scene("reveal");
    if (s.index > 0) sound("slot");
    if (reduced.matches || s.ready) {
      complete();
      return;
    }
    {
      const delay = it.tier === 4 ? 620 : dup ? 230 : 390;
      if (it.tier === 4) {
        sound("four");
        const sensor = el("div", "four-contacts");
        sensor.setAttribute("aria-hidden", "true");
        for (let j = 0; j < 4; j++) {
          const pin = el("i");
          sensor.append(pin);
          later(105 + j * 75, () => pin.classList.add("lit"));
        }
        c.root.append(sensor);
        later(470, () => sensor.classList.add("fired"));
      }
      animate(
        c.art,
        [
          { transform: "scale(1.055)", filter: "brightness(.70)" },
          { transform: "scale(1)", filter: "brightness(1)" },
        ],
        delay + 160,
      );
      later(delay, () => {
        if (it.tier !== 4) sound(dup ? "repeat" : "registered");
        complete();
      });
    }
  }
  function film() {
    const video = el("video", "hero-film");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    video.style.opacity = "0";
    return video;
  }

  function configureWide(c, vertical) {
    const hero = media.heroes[c.id];
    if (!hero || c.widePortrait === vertical) return;
    c.widePortrait = vertical;
    c.wide = film();
    c.wide.loop = !!hero.orbit;
    c.wide.poster = vertical ? hero.wideVerticalFirst : hero.wideFirst;
    c.wide.src = vertical ? hero.wideVertical : hero.wide;
    c.wide.load();
    c.entrance = new Image();
    c.entrance.alt = "";
    c.entrance.src = c.wide.poster;
  }

  function prepareHold(c, vertical) {
    const hero = media.heroes[c.id];
    if (!hero || c.holdPortrait === vertical) return;
    c.holdPortrait = vertical;
    c.hold = film();
    c.hold.loop = true;
    c.hold.poster = vertical ? hero.verticalPoster : hero.poster;
    c.hold.src = vertical ? hero.holdVertical : hero.hold;
    c.hold.load();
  }

  function showFilm(c, video) {
    if (c.activeFilm !== video) return;
    for (const other of c.art.querySelectorAll("video, .wide-entry, .blind-cover, .blind-backup")) {
      if (other === video) continue;
      if (other.tagName === "VIDEO") other.pause();
      other.remove();
    }
  }

  function playHold(c) {
    if (card !== c || state.phase !== "reveal" || !c.art.isConnected || reduced.matches) return;
    prepareHold(c, portrait());
    if (!c.hold || c.hold.isConnected) return;
    const video = c.hold;
    c.activeFilm = video;
    c.holdStarted ??= performance.now();
    orchestra.berth(c.id, c.holdStarted);
    c.art.append(video);
    // Keep the final wide frame underneath its matching loop until the first frame is presented.
    playOnClock(video, c.holdStarted, () => {
      if (c.activeFilm !== video) return;
      showFilm(c, video);
    }, () => {
      if (c.activeFilm !== video) return;
      const still = new Image();
      still.alt = "";
      still.src = video.poster;
      // Leave the preceding frame on screen while the berth photograph decodes.
      still.decode().then(() => {
        if (c.activeFilm !== video || !c.art.isConnected) return;
        for (const take of c.art.querySelectorAll("video")) take.pause();
        c.art.replaceChildren(still);
      }).catch(() => {});
    });
  }

  function playWide(c) {
    const video = c.wide;
    const resumeAt = Math.max(c.activeFilm?.currentTime || 0, c.commercialTime || 0);
    c.stopCommercial?.();
    if (!c.activeFilm) {
      c.entrance.className = "wide-entry";
      c.art.append(c.entrance);
    }
    c.activeFilm = video;
    c.art.append(video);
    if (!video.loop) {
      prepareHold(c, c.widePortrait);
      playCommercial(c, video, resumeAt);
    } else playOnClock(video, c.transmitStarted + filmDelay(c), () => showFilm(c, video), () => playHold(c));
  }

  // The official cut owns its clock. A slow decoder must show the opening and
  // signature shot before the title, even when the prelude finished long ago.
  function playCommercial(c, video, resumeAt) {
    const events = new AbortController();
    const options = { signal: events.signal };
    let presented = false, lastProgress = performance.now(), lastTime = -1, timeout;
    const active = () => card === c && c.activeFilm === video && !events.signal.aborted;
    const stop = (completed = false) => {
      events.abort();
      clearTimeout(timeout);
      video.pause();
      if (!completed) orchestra.followTrailer(null);
      c.stopCommercial = null;
    };
    c.stopCommercial = stop;
    const finish = () => {
      if (!active()) return;
      stop(video.ended && !video.error);
      if (!video.ended || reduced.matches) {
        c.subject = c.berthPortrait;
        revealSubject(c);
      }
      playHold(c);
      if (contactState === "transmit") nameContact();
    };
    // A stream that never decodes still leaves the player a usable award.
    function checkStall() {
      const remaining = 12000 - (performance.now() - lastProgress);
      if (!document.hidden && remaining <= 0) finish();
      else timeout = setTimeout(checkStall, document.hidden ? 12000 : Math.max(100, remaining));
    }
    timeout = setTimeout(checkStall, 12000);
    const syncSound = () => {
      if (presented && !video.paused && !video.seeking && video.readyState >= 3)
        orchestra.followTrailer(video);
    };
    function showFrame(time) {
      if (!active() || video.seeking) return;
      if (time + 0.1 < resumeAt) {
        // Some file servers expose no seek range. Catch up behind the previous frame.
        if (video.seekable.length && resumeAt <= video.seekable.end(video.seekable.length - 1))
          video.currentTime = resumeAt;
        else video.playbackRate = 3;
        return;
      }
      if (!presented) {
        presented = true;
        video.playbackRate = 1;
        video.style.opacity = "1";
        showFilm(c, video);
        syncSound();
      }
      c.commercialTime = time;
      if (contactState === "transmit" && time * 1000 >= c.titleMs) nameContact();
    }
    // Use presented timestamps for the title. Older engines expose native timeupdate.
    if (video.requestVideoFrameCallback) {
      const frame = (_now, metadata) => {
        if (!active()) return;
        showFrame(metadata.mediaTime);
        if (contactState === "transmit" || !presented) video.requestVideoFrameCallback(frame);
      };
      video.requestVideoFrameCallback(frame);
    }
    video.addEventListener("timeupdate", () => {
      if (video.currentTime !== lastTime) {
        lastTime = video.currentTime;
        lastProgress = performance.now();
      }
      if (!video.requestVideoFrameCallback) showFrame(video.currentTime);
      syncSound();
    }, options);
    for (const event of ["waiting", "pause", "seeking"])
      video.addEventListener(event, () => {
        if (!video.ended) orchestra.followTrailer(null);
      }, options);
    video.addEventListener("playing", syncSound, options);
    video.addEventListener("ratechange", syncSound, options);
    video.addEventListener("ended", finish, options);
    video.addEventListener("error", finish, options);
    const play = () => {
      lastProgress = performance.now();
      if (video.error) finish();
      else video.play().catch(() => { if (!document.hidden) finish(); });
    };
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) video.pause();
      else play();
    }, options);
    if (!document.hidden) play();
  }

  function filmDelay(c) {
    return media.heroes[c.id]?.entry ? media.contact.wideMs : media.contact.entryMs;
  }

  function frameContact(c) {
    const vertical = portrait();
    if (c.portrait === vertical) return;
    c.portrait = vertical;
    const hero = media.heroes[c.id],
      take = hero?.entry;
    const poster = c.subject.querySelector("img");
    if (hero && poster) poster.src = vertical ? hero.verticalPoster : hero.poster;
    c.cover.src = vertical ? media.port.verticalStill : media.port.still;
    configureWide(c, vertical);
    if (!take) return;
    c.strip = new Image();
    c.strip.src = vertical ? take.verticalFrames : take.frames;
    c.backup.hidden = true;
    const previous = c.approach;
    c.approach = film();
    c.approach.poster = c.cover.src;
    c.approach.src = vertical ? take.portrait : take.wide;
    c.approach.load();
    if (c.portOpen) playBlind(c);
    else {
      previous?.pause();
      previous?.remove();
      if (c.transmitStarted !== undefined) c.approach.play().catch(() => {});
    }
  }

  function playBlind(c) {
    const take = c.approach;
    c.art.append(take);
    playOnClock(take, c.transmitStarted, () => {
      if (take !== c.approach || !c.subject) return;
      for (const previous of c.art.querySelectorAll("video")) {
        if (previous === take) continue;
        previous.pause();
        previous.remove();
      }
    });
    // If the decoder stalls, sample the same shot and same clock from the 8 x 6 contact sheet.
    const canvas = c.backup,
      strip = c.strip;
    let drawn = -1;
    function follow(now) {
      if (take !== c.approach || !c.subject || !canvas.isConnected) return;
      const elapsed = Math.max(0, now - c.transmitStarted) / 1000;
      const show =
        strip.naturalWidth &&
        !(
          take.isConnected &&
          take.style.opacity === "1" &&
          take.readyState >= 2 &&
          Math.abs(take.currentTime - elapsed) < 0.22
        );
      const index = Math.min(47, Math.floor(elapsed * 12));
      if (show && index !== drawn) {
        const width = strip.naturalWidth / 8,
          height = strip.naturalHeight / 6;
        const brush = canvas.getContext("2d");
        if (brush) {
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }
          brush.drawImage(
            strip,
            (index % 8) * width,
            Math.floor(index / 8) * height,
            width,
            height,
            0,
            0,
            width,
            height,
          );
          drawn = index;
        }
      }
      canvas.hidden = !(show && drawn >= 0);
      if (elapsed * 1000 < media.contact.wideMs) requestAnimationFrame(follow);
    }
    requestAnimationFrame(follow);
  }

  function revealSubject(c) {
    if (!c.subject) return;
    for (const take of c.art.querySelectorAll("video")) take.pause();
    if (c.arrival) c.root.classList.add("generic");
    c.art.replaceChildren(c.subject);
    c.subject = null;
  }

  // On a slow decode, keep the still visible until a frame belongs to the current
  // part of the shot. The visible video then shares the audio/animation clock.
  function playOnClock(video, started, onFirstFrame, onError) {
    const frame = (_time, metadata) => {
      if (!video.isConnected) return;
      const elapsed = Math.max(0, (performance.now() - started) / 1000);
      const time =
        video.loop && video.duration > 0
          ? elapsed % video.duration
          : Math.min(elapsed, Math.max(0, video.duration - 0.05));
      const presented = metadata?.mediaTime ?? video.currentTime;
      if (presented + 0.2 < time) {
        const ranges = video.seekable;
        const canSeek =
          ranges.length && time >= ranges.start(0) && time <= ranges.end(ranges.length - 1);
        if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(frame);
        else video.addEventListener(canSeek ? "seeked" : "timeupdate", frame, { once: true });
        if (!video.seeking) {
          // Plain static servers can return MP4s without byte ranges. Seeking such a
          // stream jumps back to zero; advance it offscreen until it catches the cue.
          if (canSeek) video.currentTime = time;
          else video.playbackRate = 3;
        }
        return;
      }
      video.playbackRate = 1;
      video.style.opacity = "1";
      onFirstFrame?.();
    };
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(frame);
    else video.addEventListener("playing", frame, { once: true });
    const fail = () => {
      if (!video.isConnected) return;
      video.remove();
      onError?.();
    };
    video.addEventListener("error", fail, { once: true });
    video.play().catch(fail);
  }

  function listenForContact(c) {
    orchestra.prepareTrailer(c.id);
    contactState = "scan";
    c.root.setAttribute("aria-hidden", "true");
    c.cover = new Image();
    c.cover.className = "blind-cover";
    c.cover.alt = "";
    c.backup = el("canvas", "blind-backup");
    c.backup.hidden = true;
    c.backup.setAttribute("aria-hidden", "true");
    c.art.append(c.cover, c.backup);
    frameContact(c);
    receiver.open(reduced.matches);
    say("필름 이송. 접점 판독 중");
    orchestra.scene("scan");
    later(reduced.matches ? 400 : media.contact.scanMs, () => {
      if (contactState !== "scan" || card !== c) return;
      contactState = "armed";
      orchestra.scene("armed");
      receiver.arm(identify);
      say("네 접점 고정. 수신기 잠금 링을 돌려 체결하세요.");
    });
  }
  function identify() {
    if (contactState !== "armed" || state.phase !== "reveal" || state.ready) return;
    const c = card;
    frameContact(c);
    c.transmitStarted = performance.now();
    contactState = "transmit";
    orchestra.scene("identify", reduced.matches ? null : c.id);
    const shorten = reduced.matches;
    receiver.transmit(shorten);
    if (shorten) {
      orchestra.finishIdentify();
      contactState = "named";
      complete(true);
      return;
    }
    say("응답 수신. 관측창 개방 중");
    // Warm the native decoder behind the closed port. Its first ship frame only joins the stage
    // as the real aperture begins to clear. The contact sheet follows the same edit on slow devices.
    c.root.classList.add("transmitting");
    if (c.approach) {
      c.approach.play().catch(() => {});
      later(media.contact.entryMs, () => {
        c.portOpen = true;
        playBlind(c);
      });
      later(filmDelay(c), () => commercial(c));
    } else {
      later(media.contact.entryMs, () => {
        commercial(c);
        const shutter = new Image();
        shutter.alt = "";
        shutter.className = "film-shutter";
        shutter.src = portrait() ? media.port.verticalShutter : media.port.shutter;
        c.art.append(shutter);
        later(970, () => shutter.remove());
      });
    }
  }
  function commercial(c) {
    configureWide(c, portrait());
    if (c.wide && !c.wide.loop) {
      // The subject contains the berth portrait. Leave the approach frame underneath
      // the opening still until its commercial has delivered a real frame.
      c.approach?.pause();
      c.berthPortrait = c.subject;
      c.subject = null;
    } else revealSubject(c);
    c.titleMs = media.heroes[c.id]?.titleMs ?? media.contact.nameMs - media.contact.wideMs;
    if (c.wide) playWide(c);
    else c.arrival.classList.add("arriving");
    c.root.classList.add("clear");
    receiver.close();
    syncSkip();
    if (!c.wide || c.wide.loop)
      later(Math.max(0, c.transmitStarted + filmDelay(c) + c.titleMs - performance.now()), nameContact);
  }
  function nameContact() {
    contactState = "named";
    syncSkip();
    complete();
  }
  function canCutFilm() {
    return state.phase === "reveal" && !state.ready && state.token === token &&
      contactState === "transmit" && card?.root.classList.contains("clear") && card.wide && !card.wide.loop;
  }
  function syncSkip() {
    const film = canCutFilm();
    const button = $("skip");
    button.disabled = !(film || state.canSkip);
    if (state.phase === "reveal") button.hidden = !!state.galleryId && !film;
    $("skip-label").textContent = film ? "영상 스킵" : "스킵";
    button.title = film ? "이 함선의 공개 영상만 넘깁니다" : "미공개 5성에서 멈춥니다 (Esc)";
  }
  function skipAction() {
    if (!canCutFilm()) {
      if (state.canSkip) api().skip();
      return;
    }
    // This press identifies the current award. Advancing the receipt takes another press.
    contactState = "named";
    orchestra.scene("reveal");
    complete(true);
    syncSkip();
  }
  portraitScreen.addEventListener("change", () => {
    if (!card || state.phase !== "reveal" || (reduced.matches && state.replayOrigin !== "fleet")) return;
    if (card.subject) frameContact(card);
    else if (card.holdStarted !== undefined) playHold(card);
    else if (card.wide && card.widePortrait !== portrait()) {
      configureWide(card, portrait());
      playWide(card);
    }
  });
  function nextAction() {
    if (state.phase !== "reveal" || !state.canSkip) return;
    if (state.ready) {
      if (state.galleryId) api().closeGallery();
      else api().next();
      return;
    }
    if (queued === token) return;
    queued = token;
    complete(true);
  }
  function showBoard(s, landing) {
    let activeArt, rect;
    if (landing && card?.art.isConnected) {
      activeArt = card.art;
      const arrivalSubject = activeArt.querySelector(".arrival-image > :first-child");
      rect = (arrivalSubject || activeArt).getBoundingClientRect();
      const asset = arrivalSubject || activeArt.querySelector("video") || activeArt.querySelector("img");
      if (asset && getComputedStyle(asset).objectFit === "contain") {
        const w = asset.videoWidth || asset.naturalWidth,
          h = asset.videoHeight || asset.naturalHeight;
        if (w && h) {
          const scale = Math.min(rect.width / w, rect.height / h);
          rect = new DOMRect(
            rect.left + (rect.width - w * scale) / 2,
            rect.top + (rect.height - h * scale) / 2,
            w * scale,
            h * scale,
          );
        }
      }
      if (arrivalSubject) activeArt.replaceChildren(arrivalSubject);
    }
    const tiles = $("tiles");
    if (!landing || !activeArt || reduced.matches) activeArt = null;
    if (activeArt) {
      activeArt.remove();
      activeArt.className = "fly";
      activeArt.style.cssText = "overflow:hidden;margin:0;";
      document.body.append(activeArt);
      fly = activeArt;
    }
    leaveTheatre();
    visible("results");
    $("skip").hidden = !landing;
    $("close").disabled = landing;
    $("result-title").textContent = s.preview ? "5성 연출 체험" : "호출 결과";
    $("totals").textContent = s.preview
      ? "호출권 차감 없음"
      : s.count + "회 호출 · " + s.drops.length + "건 등록";
    $("result-status").textContent = s.preview
      ? s.previewGuaranteed
        ? "다음 체험은 픽업 확정 · 호출권 차감 없음"
        : "체험 결과는 기록되지 않습니다"
      : s.wallet.guaranteed
        ? "다음 5성 픽업 확정"
        : "보유 호출권 " + s.wallet.balance + "장";
    if (!s.preview && !s.persistent) $("result-status").textContent += " · 이 탭에서만 보관";
    if (!landing && lastCue === s.transactionId) {
      tiles.querySelectorAll(".tile-pic").forEach((n) => (n.style.opacity = 1));
      sound("board");
      $("close").focus({ preventScroll: true });
      return;
    }
    tiles.classList.toggle("solo", s.drops.length === 1);
    const list = s.drops.map((id, j) => {
      const it = s.items[id];
      const tile = el("div", "tile" + (it.tier === 5 ? " five-star" : "") + (j === 10 ? " extra" : ""));
      tile.dataset.id = id;
      tile.dataset.kind = it.kind;
      if (it.status) tile.dataset.status = it.status;
      if (it.limited) tile.dataset.limited = "true";
      const art = el("div", "tile-pic");
      art.style.setProperty("--tier", tierColor[it.tier]);
      addArt(art, id, it.artUrl || picture(id));
      art.append(el("span", "tileno", padded(j + 1)));
      const label = el("div");
      label.append(
        el("h3", "", it.name),
        el(
          "small",
          "",
          (j === 10 ? "추가 · " : "") +
            grade(it.tier) +
            " · " +
            status(s, id).replace("일반 5성 함선", "일반 함선"),
        ),
      );
      if (it.status) label.append(el("small", "tile-meta", FleetIndex.description(it)));
      tile.append(art, label);
      return tile;
    });
    tiles.replaceChildren(...list);
    lastCue = s.transactionId;
    if (landing) {
      const dst = list[s.index].querySelector(".tile-pic");
      if (activeArt) {
        dst.scrollIntoView({ block: "nearest" });
        const t = dst.getBoundingClientRect();
        const box = (r) => ({
          left: r.left + "px",
          top: r.top + "px",
          width: r.width + "px",
          height: r.height + "px",
        });
        Object.assign(activeArt.style, box(t));
        dst.style.opacity = 0;
        animate(activeArt, [box(rect), box(t)], 560);
        later(555, () => {
          dst.style.opacity = 1;
          fly?.remove();
          fly = null;
          api().settle(token);
        });
      } else {
        api().settle(token);
      }
    } else {
      sound("board");
      $("close").focus({ preventScroll: true });
    }
    say(s.preview ? "연출 체험 완료" : s.drops.length + "건 등록 완료");
  }
  window.drawView = (s) => {
    const prev = state,
      changed = token !== s.token;
    state = s;
    syncSkip();
    if (s.phase === "reveal") {
      $("next").disabled = !s.canSkip;
      const returnLabel = s.replayOrigin === "fleet" ? "도감으로" : "상영관으로";
      $("gallery-back").textContent = returnLabel;
      $("next-label").textContent = s.galleryId && s.ready ? returnLabel : s.ready
        ? s.index === s.drops.length - 1
          ? "결과 등록"
          : "다음 보상"
        : s.canSkip
          ? "바로 공개"
          : "신호 판독 중";
    }
    $("balance").textContent = s.wallet.balance;
    $("sound").textContent = s.sound ? "음향 켬" : "음향 끔";
    $("sound").setAttribute("aria-pressed", s.sound);
    $("volume-mute").checked = !s.sound;
    syncVolumes(s.volumes);
    orchestra.mute(!s.sound);
    if (!prev && s.sound && s.phase === "reveal") orchestra.activate();
    $("save-notice").hidden = !s.error;
    if (!changed) {
      if (s.phase === "reveal" && s.ready && ["scan", "armed", "transmit"].includes(contactState)) {
        timers.forEach(clearTimeout);
        timers = [];
        clearContact();
        orchestra.scene("reveal");
        complete(true);
      }
      if (s.phase === "banner") banner(s);
      return;
    }
    clean();
    token = s.token;
    if (s.phase !== "banner")
      for (const dialog of document.querySelectorAll("dialog[open]")) {
        if (dialog !== volumeDialog) dialog.close();
      }
    if (s.phase !== "reveal") orchestra.scene(s.phase);
    if (s.phase === "banner") {
      if (prev) hush();
      banner(s);
      if (location.hash === "#gallery") syncGalleryRoute(prev?.galleryId);
      else if (prev?.replayOrigin === "fleet") FleetIndex.open(prev.galleryId);
      else if (prev?.phase === "result")
        $(
          prev.preview
            ? "preview"
            : s.wallet.balance >= 10
              ? "ten"
              : s.wallet.balance
                ? "one"
                : "refill",
        ).focus({ preventScroll: true });
    }
    if (s.phase === "opening") {
      lastCue = "";
      opening(s);
    }
    if (s.phase === "reveal") {
      read(s, prev?.phase);
      if (state.items[s.current].tier === 5) {
        $("filmstage").tabIndex = -1;
        $("filmstage").focus({ preventScroll: true });
      } else $("next").focus({ preventScroll: true });
    }
    if (s.phase === "landing") showBoard(s, true);
    if (s.phase === "result") {
      if (prev?.phase !== "landing") {
        hush();
        $("gate-video").pause();
      }
      showBoard(s, false);
      $("stage").replaceChildren();
      card = null;
    }
  };
  $("pick").onchange = (e) => api().select(e.target.value);
  $("limited-tab").onclick = () => api().select(state.pickupBanner);
  $("standard-tab").onclick = () => api().select(WishRules.standardBanner);
  function replayShip(id, play) {
    orchestra.activate();
    orchestra.prepareTrailer(id);
    return play(id);
  }
  function renderGallery() {
    const filter = $("gallery-pool").value;
    const ships = [...state.ordinaryFive, ...state.limitedShips]
      .filter((id) => filter === "all" || (filter === "limited") === state.items[id].limited)
      .sort((a, b) => state.items[a].name.localeCompare(state.items[b].name, "en"));
    $("gallery-ships").replaceChildren(...ships.map((id) => {
      const it = state.items[id], button = el("button", "gallery-ship");
      button.type = "button";
      button.dataset.ship = id;
      const img = new Image();
      img.alt = "";
      img.loading = "lazy";
      img.src = it.artUrl || media.heroes[id].poster;
      button.append(img, el("small", "", it.limited ? "한정 5성" : "일반 5성"), el("strong", "", it.name));
      button.onclick = () => replayShip(id, api().previewShip);
      return button;
    }));
  }
  function syncGalleryRoute(previous) {
    const dialog = $("gallery");
    if (location.hash !== "#gallery") {
      if (dialog.open) dialog.close();
      if (state?.replayOrigin === "gallery") api().closeGallery();
      return;
    }
    if (state?.phase !== "banner" || volumeDialog.open) return;
    for (const other of document.querySelectorAll("dialog[open]")) {
      if (other !== dialog) other.close();
    }
    if (!$("gallery-ships").childElementCount) renderGallery();
    if (!dialog.open) dialog.showModal();
    if (previous) dialog.querySelector('[data-ship="' + previous + '"]')?.focus({preventScroll:true});
  }
  window.addEventListener("hashchange", () => syncGalleryRoute());
  function dismissGallery(event) {
    event.preventDefault();
    const url = new URL(location.href);
    url.hash = "";
    history.replaceState(history.state, "", url);
    $("gallery").close();
  }
  $("gallery").querySelector("form").addEventListener("submit", dismissGallery);
  $("gallery").addEventListener("cancel", dismissGallery);
  $("gallery-pool").onchange = renderGallery;
  $("gallery-back").onclick = () => api().closeGallery();
  $("fleet-list").onclick = (event) => {
    const button = event.target.closest("button[data-replay-ship]");
    if (button) replayShip(button.dataset.replayShip, api().playOwned);
  };
  function begin(count) {
    orchestra.activate();
    return count ? api().pull(count) : api().preview();
  }
  $("one").onclick = () => begin(1);
  $("ten").onclick = () => begin(10);
  $("preview").onclick = () => begin(0);
  $("refill").onclick = () => api().refill();
  $("save-retry").onclick = () => api().retry();
  $("sound").onclick = () => api().sound();
  let volumeOpener;
  function openVolumes(event) {
    volumeOpener = event.currentTarget;
    volumeDialog.showModal();
  }
  $("volume-open").onclick = openVolumes;
  $("gallery-volume-open").onclick = openVolumes;
  $("volume-reset").onclick = () => api().resetVolumes();
  $("volume-mute").onchange = (event) => api().sound(!event.target.checked);
  volumeDialog.addEventListener("close", () => {
    if (state.phase === "banner" && location.hash === "#gallery") syncGalleryRoute();
    const openDialog = document.querySelector("dialog[open]");
    if (volumeOpener?.getClientRects().length && (!openDialog || openDialog.contains(volumeOpener))) {
      volumeOpener.focus({ preventScroll: true });
    } else if (!openDialog) $("volume-open").focus({ preventScroll: true });
  });
  $("skip").onclick = skipAction;
  $("close").onclick = () => api().close();
  $("next").onclick = nextAction;
  $("stage").onclick = nextAction;
  $("filmstage").onclick = nextAction;
  const lever = $("lever"),
    track = $("track");
  lever.onpointerdown = (e) => {
    if (engaged || drag || e.button !== 0) return;
    cancelAnimationFrame(sealAnimation);
    drag = {
      start: e.clientX,
      y: e.clientY,
      from: sealTravel,
      id: e.pointerId,
      range: Math.max(1, track.clientWidth - lever.offsetWidth - 6),
      moved: false,
      latched: false,
    };
    orchestra.wind(sealTravel);
    lever.setPointerCapture(e.pointerId);
  };
  function moveSeal(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.start;
    if (Math.hypot(dx, e.clientY - drag.y) >= 7) drag.moved = true;
    const p = Math.max(0, Math.min(1, drag.from + dx / drag.range));
    orchestra.wind(p);
    setSealTravel(p);
    if (p >= sealStop && drag.moved && !drag.latched) {
      sound("detent");
      drag.latched = true;
    } else if (p < sealStop - 0.12) drag.latched = false;
    $("seal-label").textContent = p >= sealStop ? "놓아서 개봉" : "봉인 해제";
  }
  lever.onpointermove = moveSeal;
  lever.onpointerup = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    moveSeal(e);
    const open = !drag.moved || sealTravel >= sealStop;
    drag = null;
    if (open) engage();
    else rewindSeal();
  };
  lever.onpointercancel = lever.onlostpointercapture = (e) => {
    if (drag?.id === e.pointerId) rewindSeal();
  };
  lever.onclick = (e) => {
    if (e.detail === 0) engage();
  };
  window.addEventListener("keydown", (e) => {
    if (
      e.repeat ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      !state ||
      document.querySelector("dialog[open]")
    )
      return;
    if (e.key === "Escape" && state.phase !== "banner") {
      e.preventDefault();
      if (state.galleryId) api().closeGallery();
      else if (state.phase === "result") api().close();
      else skipAction();
      return;
    }
    if (e.key === "ArrowRight" && state.phase === "reveal") {
      e.preventDefault();
      nextAction();
      return;
    }
    if ((e.key === "Enter" || e.key === " ") && !e.target.closest("button,select,a,input")) {
      if (state.phase === "opening") {
        e.preventDefault();
        engage();
      } else if (state.phase === "reveal") {
        e.preventDefault();
        nextAction();
      }
    }
  });
})();
