const assert = require('node:assert/strict');
const { launch, url, trackErrors, installFixture, waitPhase, openTestGallery } = require('./browser.cjs');

// Listen in parallel at the device output. This checks decoded PCM after scene fades,
// user faders and the limiter, including the original trailer running behind the dialog.
async function attachMeter(page) {
  await page.addInitScript(() => {
    const audit = window.volumeAudit = { started: [] };
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (destination, ...rest) {
      if (destination === this.context.destination) {
        const analyser = this.context.createAnalyser();
        analyser.fftSize = 1024;
        connect.call(this, analyser);
        const samples = new Float32Array(analyser.fftSize);
        audit.peak = () => {
          analyser.getFloatTimeDomainData(samples);
          return samples.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0);
        };
      }
      return connect.call(this, destination, ...rest);
    };
    addEventListener('shipdraw-sound', ({ detail }) => audit.started.push(detail.key));
  });
}

function waitSignal(page, audible) {
  return page.waitForFunction(wanted => {
    const peak = volumeAudit.peak?.();
    return wanted ? peak > 0.001 : peak === 0;
  }, audible, { timeout: 5000 });
}

async function setLevel(page, channel, percent) {
  const slider = page.locator('#volume-' + channel);
  await slider.fill(String(percent));
  assert.equal(await slider.getAttribute('aria-valuetext'), percent + '%');
  assert.equal(await page.locator(`output[for="volume-${channel}"]`).textContent(), percent + '%');
}

async function checkDeck(page) {
  await page.locator('#one').click();
  await waitPhase(page, 'opening');
  await page.locator('#volume-open').click();
  await setLevel(page, 'effects', 0);
  await waitSignal(page, true);
  await setLevel(page, 'master', 0);
  await waitSignal(page, false);
  await setLevel(page, 'master', 68);
  await waitSignal(page, true);
  await setLevel(page, 'ambience', 0);
  await waitSignal(page, false);
  await setLevel(page, 'effects', 75);
  await page.evaluate(() => FlightAudio.effect('omen4'));
  await waitSignal(page, true);
  await setLevel(page, 'effects', 0);
  await waitSignal(page, false);
  await setLevel(page, 'ambience', 77);
  await waitSignal(page, true);
  assert.equal(await page.evaluate(() => volumeAudit.started.filter(key => key === 'flight-deck').length), 1);

  await page.locator('#volume-mute').check();
  await waitSignal(page, false);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'volume-open');
  assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'false');
  await page.locator('#sound').click();
  await waitSignal(page, true);
  await page.locator('#skip').click();
  await waitPhase(page, 'result');
  await page.locator('#volume-open').click();
  assert.equal(await page.locator('#volume-master').inputValue(), '68');
  await page.locator('#volume-close').click();
  await page.locator('#close').click();
  await waitPhase(page, 'banner');
}

async function checkTrailer(page) {
  await openTestGallery(page);
  await page.locator('#gallery-volume-open').click();
  await setLevel(page, 'ambience', 0);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'gallery-volume-open');
  await page.locator('#gallery-cut').check();
  await page.locator('#gallery [data-ship="ship-217"]').click();
  await page.locator('#cinema-tools #volume-open').click();
  await page.waitForFunction(() => volumeAudit.started.includes('trailer-ship-217'));
  await waitSignal(page, true);
  await setLevel(page, 'cinematic', 0);
  await waitSignal(page, false);
  await setLevel(page, 'cinematic', 81);
  await waitSignal(page, true);
  assert.equal(await page.evaluate(() => volumeAudit.started.filter(key => key === 'trailer-ship-217').length), 1);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => ShipDraw.get().replayOrigin), 'gallery');
  await page.locator('#gallery-back').click();
  await page.locator('#gallery form button').click();
  await page.reload();
  await page.locator('#volume-open').click();
  assert.deepEqual(await page.evaluate(() => ShipDraw.get().volumes),
    { master: 68, ambience: 0, effects: 0, cinematic: 81 });
  await page.locator('#volume-reset').click();
  assert.deepEqual(await page.evaluate(() => ShipDraw.get().volumes),
    { master: 100, ambience: 100, effects: 100, cinematic: 100 });
}

(async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = trackErrors(page);
    await installFixture(page);
    await attachMeter(page);
    await page.goto(url);
    await checkDeck(page);
    await checkTrailer(page);
    assert.deepEqual(errors, []);
    console.log('Live output, independent channels, continuous deck and trailer, quick mute, focus, persistence and reset passed.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
