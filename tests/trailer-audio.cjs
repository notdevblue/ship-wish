const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, url, saveKey, trackErrors, installFixture, setRolls, waitPhase, openTestGallery, operateCoupler } = require('./browser.cjs');

const choice = (page, id) => page.locator(`#gallery [data-ship="ship-${id}"]`);
const gallery = page => page.locator('#gallery[open]');

async function instrument(page) {
  await page.addInitScript(() => {
    const audit = window.filmAudit = { sounds: [], frames: {} };
    const outputs = new WeakMap();
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (destination, ...rest) {
      outputs.set(this, destination);
      return connect.call(this, destination, ...rest);
    };
    let source;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      source = this;
      return start.apply(this, args);
    };
    addEventListener('shipdraw-sound', ({ detail }) => {
      if (!/^(trailer|berth)-ship-/.test(detail.key)) return;
      const clip = { ...detail, source, gain: outputs.get(source).gain, ended: false };
      source.addEventListener('ended', () => { clip.ended = true; }, { once: true });
      audit.sounds.push(clip);
    });
    addEventListener('DOMContentLoaded', () => {
      new MutationObserver(() => {
        const card = document.querySelector('#filmstage .premium');
        if (!card) return;
        const stamp = audit.frames[card.dataset.id] ||= {};
        if (card.classList.contains('clear')) stamp.wide ??= performance.now();
        if (card.classList.contains('identified')) stamp.name ??= performance.now();
      }).observe(document.querySelector('#filmstage'), {
        subtree: true, childList: true, attributes: true, attributeFilter: ['class'],
      });
    });
  });
}

async function checkOriginal(page, ship, shot) {
  const key = shot + '-ship-' + ship;
  await page.waitForFunction(k => filmAudit.sounds.some(e => e.key === k), key);
  // Independently decode the delivered master. This detects a mismatched bank even if the event key is right.
  const master = fs.readFileSync(path.resolve(__dirname, '../assets/draw', `ship-${ship}-${shot}.m4a`)).toString('base64');
  const clip = await page.evaluate(async ({ key, master }) => {
    const hit = filmAudit.sounds.find(e => e.key === key), buffer = hit.source.buffer;
    const data = Uint8Array.from(atob(master), char => char.charCodeAt(0));
    const reference = await new OfflineAudioContext(2, 1, buffer.sampleRate).decodeAudioData(data.buffer);
    let identical = reference.length === buffer.length && reference.numberOfChannels === buffer.numberOfChannels;
    for (let channel = 0; identical && channel < buffer.numberOfChannels; channel++) {
      const a = buffer.getChannelData(channel), b = reference.getChannelData(channel);
      for (let i = 391; i < a.length; i += 1013) if (Math.abs(a[i] - b[i]) > .00002) { identical = false; break; }
    }
    return { identical, channels: buffer.numberOfChannels, seconds: buffer.duration,
      loop: hit.source.loop, origin: hit.at - 1000 * hit.offset };
  }, { key, master });
  assert.ok(clip.identical && clip.channels === 2 && clip.seconds > 4, key + ' must play the awarded stereo master');
  assert.equal(clip.loop, shot === 'berth');
  return clip;
}

async function paidReveal(page) {
  const roll = await page.evaluate(() => {
    const pool = ShipDraw.get().ordinaryFive;
    return (pool.indexOf('ship-62') + .5) / pool.length;
  });
  await setRolls(page, [0, roll]);
  await page.locator('#one').click();
  await waitPhase(page, 'opening');
  await page.locator('#lever').click();
  await page.locator('#receiver.coupling').waitFor();
  assert.equal(await page.locator('#filmstage .item-name').count(), 0);
  assert.equal(await page.evaluate(() => filmAudit.sounds.length), 0);
  await operateCoupler(page);
  const trailer = await checkOriginal(page, 62, 'trailer');
  await page.waitForFunction(() => filmAudit.frames['ship-62']?.name);
  const { wide, name } = await page.evaluate(() => filmAudit.frames['ship-62']);
  assert.ok(Math.abs(trailer.origin - wide) < 420, 'The original score must meet the first wide shot');
  const titleMs = await page.evaluate(() => DRAW_MEDIA.heroes['ship-62'].titleMs);
  assert.ok(Math.abs(name - wide - titleMs) < 420, 'The Carrack name must land after its signature shot');
  assert.equal(await page.locator('#filmstage .item-name').textContent(), 'Carrack');

  // The in-game mute preference can change in another tab while the cinema owns the full screen.
  await page.evaluate(() => ShipDraw.sound());
  await page.waitForFunction(() => !ShipDraw.get().sound && filmAudit.sounds.every(s => s.ended));
  await page.evaluate(() => ShipDraw.sound());
  await page.waitForFunction(() => filmAudit.sounds.filter(s => s.key === 'trailer-ship-62').length === 2);
  const resume = await page.evaluate(() => {
    const hit = filmAudit.sounds.filter(s => s.key === 'trailer-ship-62').at(-1);
    return [hit.offset, hit.at - hit.offset * 1000, hit.gain.value];
  });
  assert.ok(resume[0] > .55 && Math.abs(resume[1] - trailer.origin) < 230 && resume[2] > 0,
    'Unmuting must resume audible original PCM in sync with the existing shot');
  await checkOriginal(page, 62, 'berth');
  await page.waitForFunction(() => {
    const v = document.querySelector('#filmstage video[loop]');
    return v?.currentSrc.endsWith('/ship-62-berth-wide.mp4') && v.currentTime > 0 && v.style.opacity === '1' &&
      filmAudit.sounds.some(s => s.key === 'berth-ship-62' && s.gain.value > .08);
  });
  await page.locator('#next').click();
  await waitPhase(page, 'result');
  await page.waitForFunction(() => filmAudit.sounds.every(s => s.ended));
  await page.locator('#close').click();
  await waitPhase(page, 'banner');
}

async function perseusBreakup(page) {
  await openTestGallery(page);
  await choice(page, 217).click();
  const trailer = await checkOriginal(page, 217, 'trailer');
  const duration = 415 / 30, titleAt = 310 / 30;
  assert.ok(Math.abs(trailer.seconds - duration) < .04, 'The score must span the full ram and engine tail');
  await page.waitForFunction(() => [...document.querySelectorAll('#filmstage video')].some(v =>
    v.currentSrc.endsWith('/ship-217-commercial-wide.mp4') && v.currentTime > 5.8 && v.style.opacity === '1'));
  // The Hammerhead has split. Trying to advance here must leave both halves on screen.
  await page.keyboard.press('ArrowRight');
  assert.deepEqual(await page.evaluate(() => {
    const { phase, ready, canSkip } = ShipDraw.get();
    return [phase, ready, canSkip, document.querySelector('#next').disabled,
      Boolean(document.querySelector('#filmstage .item-name'))];
  }), ['reveal', false, false, true, false]);

  await page.waitForFunction(() => filmAudit.frames['ship-217']?.name);
  const { wide, name } = await page.evaluate(() => filmAudit.frames['ship-217']);
  assert.ok(Math.abs(name - wide - titleAt * 1000) < 400, 'Name belongs on the exterior stern shot');
  assert.ok(Math.abs(trailer.origin - wide) < 420, 'Ram soundtrack must start with the full-width shot');
  assert.equal(await page.locator('#filmstage .item-name').textContent(), 'Perseus');
  const film = page.locator('#filmstage video[src$="/ship-217-commercial-wide.mp4"]');
  assert.ok(Math.abs(await film.evaluate(v => v.duration) - duration) < .04);
  await page.waitForFunction(() => {
    const v = document.querySelector('#filmstage video[loop]');
    return v?.currentSrc.endsWith('/ship-217-berth-wide.mp4') && v.currentTime > 0 && v.style.opacity === '1';
  });
  await checkOriginal(page, 217, 'berth');
  await page.locator('#gallery-back').click();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await choice(page, 217).click();
  await page.waitForFunction(() => ShipDraw.get().ready, null, { timeout: 2500 });
  assert.equal(await page.locator('#filmstage .item-name').textContent(), 'Perseus');
  assert.equal(await page.locator('#next').isEnabled(), true);
  await page.locator('#next').click();
  await gallery(page).waitFor();
  await page.locator('#gallery form button').click();
  await page.waitForURL(url);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
}

async function previewCancellation(page) {
  await openTestGallery(page);
  // Hold the native decoder's completion for just the Polaris master, on either disk or HTTP.
  const bytes = fs.readFileSync(path.resolve(__dirname, '../assets/draw/ship-116-trailer.m4a'));
  await page.evaluate(({ length, fingerprint }) => {
    const decode = AudioContext.prototype.decodeAudioData;
    const gate = new Promise(resolve => { filmAudit.releaseDecoder = resolve; });
    AudioContext.prototype.decodeAudioData = function (encoded, ...args) {
      const data = new Uint8Array(encoded);
      const match = data.length === length && fingerprint.every((byte, i) => data[1024 + i] === byte);
      const promise = decode.call(this, encoded, ...args);
      if (!match) return promise;
      filmAudit.blocked = true;
      return promise.then(async result => {
        await gate;
        filmAudit.released = true;
        return result;
      });
    };
  }, { length: bytes.length, fingerprint: [...bytes.subarray(1024, 1040)] });
  await choice(page, 116).click();
  await page.waitForFunction(() => filmAudit.blocked);
  await page.locator('#gallery-back').click();
  await gallery(page).waitFor();
  await choice(page, 164).click();
  await checkOriginal(page, 164, 'trailer');
  await page.evaluate(() => filmAudit.releaseDecoder());
  await page.waitForFunction(() => filmAudit.released);
  await page.locator('#filmstage .identified').waitFor();
  assert.ok(!await page.evaluate(() => filmAudit.sounds.some(s => s.key === 'trailer-ship-116')));
  await page.locator('#gallery-back').click();
  await gallery(page).waitFor();
  await page.waitForFunction(() => filmAudit.sounds.every(s => s.ended));

  await page.locator('#gallery form button').click();
  await page.waitForURL(url);
  await page.locator('#sound').click();
  await page.waitForFunction(() => !ShipDraw.get().sound);
  await openTestGallery(page);
  const count = await page.evaluate(() => filmAudit.sounds.length);
  await choice(page, 195).click();
  await page.locator('#filmstage .identified').waitFor();
  assert.equal(await page.evaluate(() => filmAudit.sounds.length), count);
}

(async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = trackErrors(page);
    await installFixture(page, { [saveKey]: { banner: 'standard', standardPity: 89, balance: 18, sound: true } });
    await instrument(page);
    await page.goto(url);
    await paidReveal(page);
    await perseusBreakup(page);
    await previewCancellation(page);
    assert.deepEqual(errors, []);
    console.log('Awarded original PCM, Perseus breakup and reduced motion, reveal timing, mute/resume, native berth and late-gallery cancellation passed.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
