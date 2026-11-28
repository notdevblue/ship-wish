const assert = require('node:assert/strict');
const { launch, url, saveKey, game, trackErrors, installFixture, waitPhase, wallet, screenshot, setRolls,
  waitForCoupler, operateCoupler } = require('./browser.cjs');

async function instrument(page, { backdate, noWebGL }) {
  await page.addInitScript(({ backdate, noWebGL }) => {
    const audit = window.cinemaAudit = { cues: [], buffers: [], cueBuffers: {}, announcements: [], backdatedFrames: 0, stoppedWheels: 0 };
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
      const painted = draw.call(this, image, ...args);
      if (this.canvas.id === 'coupler-view' && image.currentSrc?.endsWith('-fifth.webp') && audit.contact) {
        const [x, y, w, h] = args;
        if (x < this.canvas.clientWidth && y < this.canvas.clientHeight && x + w > 0 && y + h > 0)
          audit.contact.fifth ??= performance.now();
      }
      return painted;
    };
    let lastSource, wheelGain;
    const destinations = new WeakMap();
    const nativeConnect = AudioBufferSourceNode.prototype.connect;
    AudioBufferSourceNode.prototype.connect = function (...args) {
      destinations.set(this, args[0]);
      return nativeConnect.apply(this, args);
    };
    window.wheelLevel = () => wheelGain?.value;
    addEventListener('shipdraw-sound', event => {
      audit.cues.push(event.detail.key);
      if (lastSource?.buffer) audit.cueBuffers[event.detail.key] = lastSource.buffer.duration;
      if (event.detail.key === 'spool') {
        wheelGain = destinations.get(lastSource).gain;
        lastSource.addEventListener('ended', () => audit.stoppedWheels++);
      }
    });
    const nativeStart = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      lastSource = this;
      if (this.buffer) audit.buffers.push(this.buffer.duration);
      return nativeStart.apply(this, args);
    };
    if (noWebGL) {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return /webgl/.test(type) ? null : get.call(this, type, ...args);
      };
    }
    if (backdate) {
      // A compositor frame can precede the ring release that queues its callback.
      const raf = requestAnimationFrame.bind(window);
      window.requestAnimationFrame = callback => raf(timestamp => {
        const handoff = audit.contact?.transmit;
        if (handoff != null && performance.now() - handoff < 60) {
          audit.backdatedFrames++;
          callback(handoff - 6);
        } else callback(timestamp);
      });
    }
    document.addEventListener('DOMContentLoaded', () => {
      const live = document.querySelector('#say');
      if (!live) return;
      const stage = document.querySelector('#filmstage');
      const receiver = document.querySelector('#receiver');
      let currentCard;
      // Decoder work can delay mutation delivery. Timestamp the same synchronous scene changes
      // that start the score and schedule the film, including while sound is muted.
      const scenes = {};
      const scene = window.FlightAudio.scene;
      window.FlightAudio.scene = function (name, ...args) {
        scenes[name] = performance.now();
        return scene.call(this, name, ...args);
      };
      new MutationObserver(() => {
        const card = stage.querySelector('.premium');
        if (!card) return;
        if (card !== currentCard) {
          currentCard = card;
          audit.contact = { leaks: [], scan: scenes.scan, armed: null, transmit: null, entry: null, wide: null, name: null };
        }
        const contact = audit.contact;
        if (card.classList.contains('transmitting')) contact.transmit ??= scenes.identify;
        if (card.classList.contains('clear')) {
          contact.wide ??= performance.now();
        } else {
          const item = ShipDraw.get().items[card.dataset.id];
          const hero = DRAW_MEDIA.heroes[card.dataset.id];
          const prefix = hero ? card.dataset.id : 'catalogue';
          const now = performance.now();
          const age = contact.transmit === null ? -1 : now - contact.transmit;
          const entry = card.querySelector('video, canvas.blind-backup:not([hidden])');
          if (entry) contact.entry ??= now;
          for (const el of card.querySelectorAll('img,video,source')) {
            for (const src of [el.currentSrc, el.src, el.poster]) {
              if (!src || /\/assets\/draw\/port-closed-(?:wide|portrait)\.webp$/.test(src)) continue;
              if (age >= 675) {
                const allowed = ['wide', 'portrait'].some(layout => src.endsWith('/assets/draw/' + prefix + '-entry-' + layout + '.mp4'));
                if (allowed || src === window.brokenEntryMovie) continue;
              }
              if (!hero && age >= 2220 && el.matches('.hull-glimpse[aria-hidden="true"] img') &&
                  src === new URL(item.artUrl, location.href).href) continue;
              contact.leaks.push(src);
            }
          }
          for (const el of [card, ...card.querySelectorAll('[style]')]) {
            const plate = el.style.getPropertyValue('--plate-image');
            if (plate.includes('url(')) contact.leaks.push(plate);
          }
        }
        if (card.classList.contains('identified')) {
          if (contact.name === null) {
            contact.name = performance.now();
            const film = card.querySelector('video[src*="-commercial-"]');
            if (film?.currentSrc.includes('-commercial-') && film.style.opacity === '1')
              contact.nameFilmMs = film.currentTime * 1000;
          }
        } else {
          for (const el of card.querySelectorAll('.plate-maker,.item-name,.item-kind,.ownership,.pickup-outcome')) {
            const painted = el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
            const accessible = el.checkVisibility({ visibilityProperty: true }) && !el.closest('[aria-hidden="true"],[inert]');
            if (painted || accessible) contact.leaks.push(el.textContent);
          }
        }
      }).observe(stage, { subtree: true, attributes: true, childList: true, characterData: true });
      new MutationObserver(() => {
        if (receiver.classList.contains('coupling') && audit.contact) audit.contact.armed ??= performance.now();
      }).observe(receiver, { attributes: true, attributeFilter: ['class'] });
      new MutationObserver(() => {
        const card = document.querySelector('#filmstage .premium');
        if (card && audit.contact && !card.classList.contains('identified')) {
          const item = window.ShipDraw.get().items[card.dataset.id];
          const labels = [item.name, item.maker, '한정 픽업 함선', '일반 5성 함선', '다음 5성 픽업 확정'];
          if (labels.some(label => label && live.textContent.includes(label))) audit.contact.leaks.push(live.textContent);
        }
        audit.announcements.push({
          text: live.textContent,
          protectedVariant: card?.querySelector('.suffix')?.getAttribute('aria-hidden') === 'true',
          protectedKind: card?.querySelector('.item-kind')?.getAttribute('aria-hidden') === 'true',
        });
      }).observe(live, { childList: true, characterData: true, subtree: true });
    });
  }, { backdate, noWebGL });
}

async function checkRelease(page) {
  const { leaks, scan, armed, transmit, fifth, entry, wide, name, nameFilmMs } =
    await page.evaluate(() => window.cinemaAudit.contact);
  assert.deepEqual(leaks, [], 'The closed port, entry, detail and full hull must arrive in that order');
  assert.ok(scan && armed && transmit && fifth && entry && wide && name);
  assert.ok(armed - scan >= 1770 && armed - scan < 2600, `Ring prepared at ${armed - scan} ms`);
  assert.ok(transmit >= armed);
  assert.ok(fifth - transmit >= 365 && fifth < entry, `Fifth physical contact at ${fifth - transmit} ms`);
  assert.ok(entry - transmit >= 675 && entry - transmit < 1250, `First clue at ${entry - transmit} ms`);
  assert.ok(wide - transmit >= 3890 && wide - transmit < 4450, `Wide at ${wide - transmit} ms`);
  const { commercial, titleMs } = await page.evaluate(() => {
    const media = DRAW_MEDIA, id = ShipDraw.get().current;
    return { commercial: !!media.heroes[id], titleMs: media.heroes[id]?.titleMs ?? media.contact.nameMs - media.contact.wideMs };
  });
  const cue = commercial ? nameFilmMs : name - wide;
  assert.ok(Math.abs(cue - titleMs) < 480, `Name at ${cue} ms of film, cue ${titleMs}`);
}

async function assertMovingView(page, description) {
  const { width, height } = page.viewportSize();
  const clip = { x: Math.floor(width * .25), y: Math.floor(height * .2),
    width: Math.floor(width * .5), height: Math.floor(height * .6) };
  const before = await page.screenshot({ clip });
  // Sample the actual composite, including any still or canvas sitting above the decoder.
  await page.waitForTimeout(450);
  assert.ok(!before.equals(await page.screenshot({ clip })), description);
}

async function checkEntryMovie(page, portrait, prefix) {
  await page.waitForFunction(() => {
    const card = document.querySelector('#filmstage .premium');
    const film = card?.querySelector('video');
    return document.querySelector('#receiver').hidden && !card.classList.contains('clear') &&
      film?.currentTime > .8 && film.readyState >= 2 && !film.paused && getComputedStyle(film).opacity === '1';
  }, null, { timeout: 3900 });
  const approach = await page.locator('#filmstage video').evaluate(film => ({
    url: film.currentSrc, width: film.videoWidth, height: film.videoHeight,
  }));
  assert.ok(approach.url.endsWith(`/assets/draw/${prefix}-entry-${portrait ? 'portrait' : 'wide'}.mp4`), approach.url);
  assert.equal(approach.height > approach.width, portrait);
  await assertMovingView(page, 'The first clue must move on the visible stage');
  assert.equal(await page.locator('#filmstage .clear').count(), 0);
}

async function turnRing(page, { touch = false, checkRejections = false } = {}) {
  const ring = await waitForCoupler(page);
  const box = await ring.boundingBox();
  const radius = Math.min(box.width, box.height) * .38;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  function polar(degrees) {
    return { x: cx + radius * Math.cos(degrees * Math.PI / 180),
      y: cy + radius * Math.sin(degrees * Math.PI / 180) };
  }
  const auditState = () => page.evaluate(() => {
    const s = ShipDraw.get();
    return { rolls: window.rollCalls, transaction: s.transactionId, wallet: s.wallet, drops: s.drops };
  });
  const before = await auditState();
  const client = touch ? await page.context().newCDPSession(page) : null;
  async function stroke(points, held = async () => {}) {
    if (touch) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [points[0]] });
    } else {
      await page.mouse.move(points[0].x, points[0].y);
      await page.mouse.down();
    }
    for (const point of points.slice(1)) {
      if (touch) await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
      else await page.mouse.move(point.x, point.y);
    }
    await held();
    if (touch) await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await page.mouse.up();
  }
  const arc = (start, end, steps) => Array.from({ length: steps + 1 }, (_, i) =>
    polar(start + (end - start) * i / steps));
  async function closed() {
    assert.ok(await ring.isVisible());
    assert.equal(await page.locator('#filmstage video, #filmstage .transmitting, #filmstage .identified').count(), 0);
    assert.equal(await page.locator('#skip').isDisabled(), true);
    assert.equal(await page.evaluate(() => ShipDraw.get().ready), false);
    assert.deepEqual(await auditState(), before);
  }
  if (checkRejections) {
    await page.waitForTimeout(900);
    await closed();
    await ring.dblclick();
    await page.keyboard.press('Escape');
    await closed();
    // Photograph the ring's upper-left quadrant, away from its written instructions.
    const metal = { x: Math.floor(cx - radius), y: Math.floor(cy - radius),
      width: Math.ceil(radius), height: Math.ceil(radius) };
    const resting = await page.screenshot({ clip: metal });
    await stroke(arc(-145, -122, 8), async () => {
      await page.waitForFunction(() => Number(document.querySelector('#coupler').getAttribute('aria-valuenow')) > 0);
      await closed();
      assert.ok(!resting.equals(await page.screenshot({ clip: metal })), 'The hardware must move during a partial turn');
    });
    const returned = () => page.waitForFunction(() => Number(document.querySelector('#coupler').getAttribute('aria-valuenow')) === 0);
    await returned();
    await closed();
    await stroke(arc(-145, -87, 16), async () => {
      await page.waitForFunction(() => Number(document.querySelector('#coupler').getAttribute('aria-valuenow')) >= 55);
      assert.doesNotMatch(await page.locator('#coupler-help').innerText(), /손을 놓/);
    });
    await returned();
    await closed();
    // The endpoints subtend a large angle, but the pointer travels along a straight chord.
    const a = polar(-140), b = polar(-40);
    const line = Array.from({ length: 17 }, (_, i) => ({ x: a.x + (b.x - a.x) * i / 16,
      y: a.y + (b.y - a.y) * i / 16 }));
    await stroke(line);
    await returned();
    await closed();
  }
  try {
    await stroke(arc(-145, checkRejections ? -79 : -55, 21), async () => {
      await page.waitForFunction(() => Number(document.querySelector('#coupler').getAttribute('aria-valuenow')) >= 62);
      assert.match(await page.locator('#coupler-help').innerText(), /손을 놓/);
      await closed();
      await screenshot(page, touch ? 'coupler-touch-held.png' : 'coupler-mouse-held.png');
    });
    await page.waitForFunction(() => !!document.querySelector('#filmstage .transmitting'), null, { timeout: 1250 });
    assert.deepEqual(await auditState(), before);
  } finally {
    if (client) await client.detach();
  }
}

async function playIdris(page, { mobile, id }) {
  await waitPhase(page, 'reveal');
  await page.locator('#receiver').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#next').isEnabled(), false);
  assert.equal(await page.locator('#filmstage .premium').getAttribute('aria-hidden'), 'true');
  await page.waitForFunction(() => document.querySelector('#scope').width > 0 && document.querySelector('#scope').height > 0);

  // The aperture must uncover the actual moving approach before the wide-shot timer fires.
  // A backdated animation frame used to leave the four-pin still covering this entire passage.
  if (mobile) await turnRing(page, { touch: true });
  else await operateCoupler(page);
  await checkEntryMovie(page, mobile, 'ship-' + id);
  await screenshot(page, mobile ? 'ship-wish-mobile-approach.png' : 'ship-wish-approach.png');
  if (mobile) {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForFunction(id => Array.from(document.querySelectorAll('#filmstage video')).some(video =>
      video.currentSrc.endsWith('/ship-' + id + '-entry-wide.mp4') && video.style.opacity === '1'), id);
  }

  await page.waitForFunction(() => document.querySelector('#receiver').hidden && !!document.querySelector('#filmstage .premium.clear'));
  if (mobile) {
    await page.waitForFunction(id => Array.from(document.querySelectorAll('#filmstage video')).some(video =>
      video.currentSrc.endsWith('/ship-' + id + '-commercial-wide.mp4') && video.currentTime > .5 && video.style.opacity === '1'), id);
    const position = await page.locator('#filmstage video[src*="-commercial-"]').evaluate(video => video.currentTime);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(({ id, position }) => Array.from(document.querySelectorAll('#filmstage video')).some(video =>
      video.currentSrc.endsWith('/ship-' + id + '-commercial-portrait.mp4') && video.style.opacity === '1' &&
      video.currentTime >= position - .2 && video.currentTime <= position + 1), { id, position });
  } else {
    // A decoder that advances slowly must still show the ship at the editor's frame cue.
    const film = page.locator('#filmstage video[src*="-commercial-"]');
    await page.waitForFunction(() => document.querySelector('#filmstage video[src*="-commercial-"]')?.currentTime > .2);
    const start = await film.evaluate(video => { video.playbackRate = .7; return video.currentTime; });
    await page.waitForFunction(start => document.querySelector('#filmstage video[src*="-commercial-"]').currentTime >= start + 2, start);
    await film.evaluate(video => { video.playbackRate = 1; });
  }
  const bounds = await page.locator('#theatre').evaluate(el => {
    const r = el.getBoundingClientRect();
    return [r.left, r.top, r.width, r.height, innerWidth, innerHeight];
  });
  assert.deepEqual(bounds.slice(0, 4), [0, 0, ...bounds.slice(4)]);
  const titleMs = await page.evaluate(key => DRAW_MEDIA.heroes[key].titleMs, 'ship-' + id);
  await page.waitForFunction(() => ShipDraw.get().ready && document.querySelector('#filmstage .variant'),
    null, { timeout: titleMs + 6000 });
  await checkRelease(page);
  const wide = await page.locator('#filmstage video').evaluate(film => ({
    url: film.currentSrc,
    displayed: film.videoWidth > 0 && film.readyState >= 2 && getComputedStyle(film).opacity === '1',
  }));
  assert.ok(wide.url.endsWith(`/assets/draw/ship-${id}-commercial-${mobile ? 'portrait' : 'wide'}.mp4`), wide.url);
  assert.ok(wide.displayed);
  const actualName = game.items['ship-' + id].name;
  assert.equal(await page.locator('#filmstage .item-name').textContent(), actualName);
  assert.equal(await page.locator('#filmstage .item-kind').textContent(), '한정 픽업 함선');
  assert.equal(await page.locator('#filmstage .pickup-outcome').count(), 0);
  const announcements = await page.evaluate(() => window.cinemaAudit.announcements);
  const family = announcements.findIndex(value => value.text === '이드리스 · 5성');
  const variant = announcements.findIndex(value => value.text.includes(actualName));
  assert.ok(family !== -1 && variant > family, JSON.stringify(announcements));
  assert.equal(announcements[family].protectedVariant, true);
  assert.equal(announcements[family].protectedKind, true);
  assert.equal(announcements[variant].protectedVariant, false);
  await screenshot(page, mobile ? 'ship-wish-mobile-five.png' : 'ship-wish-five.png');
  await page.locator('#filmstage video[src*="-commercial-"]').evaluate(video => { video.playbackRate = 8; });
  await page.waitForFunction(() => {
    const hold = document.querySelector('#filmstage video[loop]');
    return hold?.videoWidth && !hold.paused && hold.currentTime > .12 && getComputedStyle(hold).opacity === '1';
  }, null, { timeout: 6000 });
  const holdUrl = await page.locator('#filmstage video[loop]').evaluate(video => video.currentSrc);
  assert.ok(holdUrl.endsWith(`/assets/draw/ship-${id}-berth-${mobile ? 'portrait' : 'wide'}.mp4`), holdUrl);
  await assertMovingView(page, 'The hero must still move after the arrival shot finishes');
}

function offBannerRoll(id) {
  const ships = game.ordinaryFive;
  const index = ships.indexOf('ship-' + id);
  assert.notEqual(index, -1);
  return [.95, .9, .8, (index + .5) / ships.length];
}

async function openByDragging(page) {
  const lever = page.locator('#lever');
  await page.locator('#gate-still').evaluate(img => img.decode());
  const handle = await lever.boundingBox();
  const track = await page.locator('#track').boundingBox();
  const scene = await page.locator('.gateart').boundingBox();
  const x = handle.x + handle.width / 2;
  const y = handle.y + handle.height / 2;
  const travel = track.width - handle.width - 6;
  // Sample the physical reader away from the text, buttons and slider.
  const clip = { x: Math.floor(scene.x + scene.width * .4), y: Math.floor(scene.y + scene.height * .26),
    width: Math.floor(scene.width * .45), height: Math.floor(scene.height * .25) };
  const readerImage = () => page.screenshot({ clip });
  const initial = await readerImage();
  const rest = await page.locator('.gate-camera').evaluate(camera => getComputedStyle(camera).transform);
  const receipt = await page.evaluate(key => localStorage.getItem(key), saveKey);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + travel * .28, y, { steps: 6 });
  await page.waitForFunction(() => window.wheelLevel() > .02);
  await page.waitForFunction(() => window.wheelLevel() < .001);
  await page.locator('#gate-reel').waitFor({ timeout: 3500 });
  const first = await readerImage();
  await page.mouse.move(x + travel * .53, y, { steps: 6 });
  await page.waitForFunction(() => window.wheelLevel() > .02);
  const second = await readerImage();
  assert.ok(!first.equals(initial) && !first.equals(second), 'The reader itself must respond at both drag positions');
  await screenshot(page, 'ship-wish-drag-half.png');
  await page.mouse.up();
  await page.waitForFunction(() => window.cinemaAudit.stoppedWheels === 1);
  await page.waitForFunction(({ left, rest }) =>
    Math.abs(document.querySelector('#lever').getBoundingClientRect().left - left) < 1 &&
      document.querySelector('#gate-reel').hidden &&
      getComputedStyle(document.querySelector('.gate-camera')).transform === rest,
  { left: handle.x, rest }, { timeout: 1800 });
  assert.equal(await page.evaluate(() => ShipDraw.get().phase), 'opening');
  assert.equal(await page.evaluate(key => localStorage.getItem(key), saveKey), receipt);
  assert.equal(await page.evaluate(() => window.cinemaAudit.cues.includes('detent')), false);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + travel * .9, y, { steps: 8 });
  await page.mouse.up();
  await waitPhase(page, 'reveal');
  await page.waitForFunction(() => window.cinemaAudit.stoppedWheels === 2);
  assert.equal(await page.evaluate(() => window.cinemaAudit.cues.filter(key => key === 'detent').length), 1);
}

async function playOrdinary(browser, id, { ten = false, missingProfile = false, loseArt = false } = {}) {
  const viewport = ten ? { width: 1280, height: 720 } : { width: 390, height: 844 };
  const page = await browser.newPage({ viewport });
  const errors = trackErrors(page);
  await installFixture(page);
  await instrument(page, { backdate: false, noWebGL: false });
  await page.goto(url);
  await waitPhase(page, 'banner');
  const key = 'ship-' + id;
  const item = await page.evaluate(key => ShipDraw.get().items[key], key);
  assert.ok(await page.evaluate(key => !!DRAW_MEDIA.heroes[key], key), 'Every normal five-star has its own film');
  if (missingProfile) await page.evaluate(key => { delete DRAW_MEDIA.heroes[key]; }, key);
  if (loseArt) {
    // Use native decoder failures so both fallbacks also run on a direct file launch.
    await page.evaluate(path => {
      const expected = new URL(path, location.href).href;
      const broken = URL.createObjectURL(new Blob(['unreadable image'], { type: 'image/jpeg' }));
      const source = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
      window.brokenPhotoRequests = 0;
      Object.defineProperty(HTMLImageElement.prototype, 'src', {
        ...source, set(value) {
          if (new URL(value, location.href).href === expected) {
            // Keep the requested src intact so the app can recognize that it already tried
            // the original plate. The browser selects and rejects the corrupt candidate.
            this.srcset = broken + ' 1x, ' + broken + ' 2x';
            this.addEventListener('error', () => window.brokenPhotoRequests++, { once: true });
          }
          source.set.call(this, value);
        },
      });
      const movie = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
      window.brokenEntryMovie = URL.createObjectURL(new Blob(['bad movie'], { type: 'video/mp4' }));
      Object.defineProperty(HTMLMediaElement.prototype, 'src', {
        ...movie, set(value) {
          if (value.endsWith('/catalogue-entry-portrait.mp4')) {
            value = window.brokenEntryMovie;
            this.addEventListener('error', () => { window.entryMovieFailed = true; }, { once: true });
          }
          movie.set.call(this, value);
        },
      });
    }, item.artUrl);
  }
  const rolls = offBannerRoll(id);
  await setRolls(page, ten ? [0, 0, ...rolls, .9, .25] : rolls);
  await page.locator(ten ? '#ten' : '#one').click();
  await waitPhase(page, 'opening');
  const paid = await wallet(page);
  assert.equal(paid.balance, ten ? 110 : 119);
  assert.equal(paid.guaranteed, true);
  if (ten) {
    await openByDragging(page);
    await page.waitForFunction(() => ShipDraw.get().ready && ShipDraw.get().current === 'rifle');
    await page.keyboard.press('Escape');
  } else {
    await page.locator('#lever').click();
  }
  await page.locator('#receiver').waitFor();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(() => ShipDraw.get().current), key);
  assert.equal(await page.locator('#filmstage .premium').getAttribute('aria-hidden'), 'true');
  assert.equal(await page.locator('#next').isEnabled(), false);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#skip').isDisabled(), true);
  if (ten) await turnRing(page, { checkRejections: true });
  else await operateCoupler(page);
  if (loseArt) {
    await page.waitForFunction(() => {
      const still = document.querySelector('#filmstage .card-art img');
      const backup = document.querySelector('#filmstage canvas.blind-backup');
      return window.entryMovieFailed && document.querySelector('#receiver').hidden &&
        !document.querySelector('#filmstage .clear') && still?.naturalWidth > 0 &&
        still.currentSrc.endsWith('/port-closed-portrait.webp') && backup?.width > 0 &&
        backup.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    }, null, { timeout: 3800 });
    await assertMovingView(page, 'The entry filmstrip must move when the MP4 decoder fails');
    assert.equal(await page.locator('#filmstage .clear').count(), 0);
  } else if (missingProfile) {
    await checkEntryMovie(page, !ten, 'catalogue');
    const detail = page.locator('#filmstage .hull-glimpse img');
    await detail.waitFor();
    const crop = await detail.evaluate(img => ({
      url: img.currentSrc, factor: img.getBoundingClientRect().width / img.parentElement.clientWidth,
    }));
    assert.equal(crop.url, new URL(item.artUrl, url).href);
    assert.ok(crop.factor > 2, 'The catalogue detail must stay cropped until the hull cut');
    assert.equal(await page.locator('#filmstage .arrival-wide').count(), 0);
  } else await checkEntryMovie(page, !ten, key);
  const card = page.locator('#filmstage .premium.clear');
  const wide = card.locator('.arrival-wide');
  if (missingProfile) {
    await wide.waitFor();
    const gantry = wide.locator('.arrival-gantry.near');
    const position = await gantry.evaluate(el => getComputedStyle(el).transform);
    await page.waitForFunction(previous => {
      const gantry = document.querySelector('#filmstage .arrival-wide .arrival-gantry.near');
      return gantry && getComputedStyle(gantry).transform !== previous;
    }, position, { timeout: 1200 });
  } else {
    await page.waitForFunction(key => {
      const video = document.querySelector('#filmstage .premium.clear video');
      return video && !video.loop && video.currentSrc === new URL(DRAW_MEDIA.heroes[key].wide, location.href).href &&
        video.videoWidth > 0 && video.currentTime > .25 && video.style.opacity === '1';
    }, key);
    assert.equal(await wide.count(), 0);

  }
  await page.waitForFunction(() => ShipDraw.get().ready);
  await checkRelease(page);
  assert.equal(await card.getAttribute('data-id'), key);
  assert.equal(await card.locator('.item-name').textContent(), item.name);
  assert.match(await card.locator('.item-kind').textContent(), /일반.*5성/);
  assert.ok((await page.evaluate(() => window.cinemaAudit.cues)).includes('identify'));
  assert.deepEqual(await page.locator('#theatre').boundingBox(), { x: 0, y: 0, ...viewport });
  if (loseArt) {
    assert.ok(await page.evaluate(() => window.brokenPhotoRequests > 0), 'Native decoding must fail for the awarded ship');
    await wide.locator('.registry').waitFor();
  } else if (missingProfile) {
    const picture = await wide.locator('.arrival-image img').evaluate(img => ({
      url: img.currentSrc, width: img.naturalWidth,
    }));
    assert.equal(picture.url, new URL(item.artUrl, url).href);
    assert.ok(picture.width > 0);
  } else {
    const orbit = card.locator('video[loop]');
    await card.locator('video[src*="-commercial-"]').evaluate(video => { video.playbackRate = 5; });
    await page.waitForFunction(key => {
      const berth = document.querySelector('#filmstage video[loop]');
      return berth?.currentSrc === new URL(DRAW_MEDIA.heroes[key].hold, location.href).href &&
        berth.currentTime > .15 && berth.style.opacity === '1';
    }, key);
    await orbit.evaluate(video => {
      window.firstOrbitTake = video;
      let old = video.currentTime;
      video.addEventListener('timeupdate', () => {
        if (old > video.currentTime + .1) window.orbitWrapped = true;
        old = video.currentTime;
      });
      video.playbackRate = 5;
    });
    await page.waitForFunction(() => window.orbitWrapped &&
      document.querySelector('#filmstage video[loop]') === window.firstOrbitTake, null, { timeout: 6000 });
    await assertMovingView(page, 'An ordinary five-star must keep moving through its orbit loop');
  }
  await screenshot(page, loseArt ? 'ship-wish-registry-reveal.png' : 'ship-wish-off-banner-reveal.png');
  await page.locator('#next').click();
  if (ten) {
    await page.waitForFunction(() => ShipDraw.get().index === 2 && ShipDraw.get().phase === 'reveal');
    await page.locator('#skip').click();
  }
  await waitPhase(page, 'result');
  assert.equal(await page.locator('#tiles .tile').nth(ten ? 1 : 0).getAttribute('data-id'), key);
  assert.deepEqual(await wallet(page), paid);
  assert.deepEqual(errors, []);
  await page.close();
}

async function checkRestoredSound() {
  // A receipt restored on navigation has no activation gesture. Test the browser policy
  // that allows it to play automatically without weakening the other real-input checks.
  const browser = await launch(['--autoplay-policy=no-user-gesture-required']);
  try {
    const page = await browser.newPage();
    const errors = trackErrors(page);
    await installFixture(page);
    await instrument(page, { backdate: false, noWebGL: false });
    await page.goto(url);
    await setRolls(page, [.95, .9, .1]);
    await page.locator('#one').click();
    await page.locator('#skip').click();
    await page.locator('#receiver').waitFor();
    const paid = await wallet(page);
    await page.reload();
    await waitForCoupler(page);
    await page.waitForFunction(() => ['scan', 'flight-deck'].every(key => window.cinemaAudit.cues.includes(key)));
    assert.equal(await page.evaluate(() => window.cinemaAudit.cues.includes('identify')), false);
    await operateCoupler(page);
    await page.waitForFunction(() => {
      const { cues, cueBuffers } = window.cinemaAudit;
      return ['scan', 'flight-deck', 'identify'].every(key => cues.includes(key)) &&
        cueBuffers.identify > DRAW_MEDIA.contact.nameMs / 1000;
    }, null, { timeout: 5200 });
    assert.deepEqual(await wallet(page), paid);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}

async function run() {
  const browser = await launch();
  try {
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 810 } });
    const errors = trackErrors(desktop);
    await installFixture(desktop, { [saveKey]: { balance: 83, pity: 24, guaranteed: true, history: ['helmet'] } });
    await instrument(desktop, { backdate: true, noWebGL: false });
    await desktop.goto(url);
    await waitPhase(desktop, 'banner');
    const before = await wallet(desktop);
    const publicSave = () => desktop.evaluate(key => localStorage.getItem(key), saveKey);
    const untouched = await publicSave();
    await setRolls(desktop, [.1, .79]);
    await desktop.locator('#preview').click();
    await waitPhase(desktop, 'reveal');
    assert.equal(await desktop.evaluate(() => ShipDraw.get().preview), true);
    await playIdris(desktop, { mobile: false, id: 28 });
    await desktop.locator('#next').click();
    await waitPhase(desktop, 'result');
    assert.equal(await desktop.locator('#tiles .tile').count(), 1);
    await desktop.locator('#close').click();
    await waitPhase(desktop, 'banner');
    assert.deepEqual(await wallet(desktop), before);
    assert.equal(await publicSave(), untouched, 'Preview must leave the durable public save untouched');
    const audio = await desktop.evaluate(() => window.cinemaAudit);
    assert.ok(audio.backdatedFrames > 0, 'The timestamp regression must actually run');
    assert.ok(audio.cues.includes('scan') && audio.cues.includes('identify'));
    assert.ok(audio.cueBuffers.identify > 4.875, 'The identify score must play through the name reveal');
    await desktop.reload();
    await waitPhase(desktop, 'banner');
    assert.deepEqual(await wallet(desktop), before);
    await desktop.locator('#sound').click();
    await desktop.waitForFunction(() => !ShipDraw.get().sound);
    const mutedStarts = await desktop.evaluate(() => window.cinemaAudit.buffers.length);
    await setRolls(desktop, [.95, .9, .1]);
    await desktop.locator('#one').click();
    await desktop.locator('#skip').click();
    await desktop.locator('#receiver').waitFor({ state: 'visible' });
    assert.equal(await desktop.locator('#skip').isDisabled(), true);
    await desktop.keyboard.press('Escape');
    await operateCoupler(desktop);
    await desktop.waitForFunction(() => ShipDraw.get().ready);
    await desktop.locator('#skip').click();
    await waitPhase(desktop, 'result');
    assert.equal(await desktop.locator('#tiles .tile').getAttribute('data-id'), 'ship-28');
    assert.equal((await wallet(desktop)).balance, before.balance - 1);
    assert.equal(await desktop.evaluate(() => window.cinemaAudit.buffers.length), mutedStarts);
    assert.deepEqual(errors, []);
    await desktop.close();

    const mobile = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
    const mobileErrors = trackErrors(mobile);
    await installFixture(mobile);
    await instrument(mobile, { backdate: false, noWebGL: true });
    await mobile.goto(url);
    await waitPhase(mobile, 'banner');
    await setRolls(mobile, [.95, .9, .1, .8]);
    await mobile.locator('#one').tap();
    await waitPhase(mobile, 'opening');
    await mobile.locator('#lever').tap();
    await mobile.locator('#receiver').waitFor({ state: 'visible' });
    await mobile.waitForFunction(() => document.querySelector('#filmstage .blind-cover')?.currentSrc.endsWith('/port-closed-wide.webp'));
    assert.equal(await mobile.locator('#filmstage video').count(), 0);
    await mobile.setViewportSize({ width: 390, height: 844 });
    await playIdris(mobile, { mobile: true, id: 27 });
    await mobile.locator('#next').tap();
    await waitPhase(mobile, 'result');
    assert.equal(await mobile.locator('#tiles .tile').getAttribute('data-id'), 'ship-27');
    assert.deepEqual(await wallet(mobile), { balance: 119, pity: 0, fourPity: 0, guaranteed: false, history: ['ship-27'] });
    assert.deepEqual(mobileErrors, []);
    await mobile.close();
    await playOrdinary(browser, 87, { ten: true });
    await playOrdinary(browser, 87, { missingProfile: true });
    await playOrdinary(browser, 195, { missingProfile: true, loseArt: true });
  } finally { await browser.close(); }
  await checkRestoredSound();
  console.log('Manual lock release with native mouse and touch, closed port, ship entry, decoder fallback, reveal timing, rotating hero and hold, drag, skip, mute and permitted reload audio passed.');
}

run().catch(error => { console.error(error); process.exitCode = 1; });
