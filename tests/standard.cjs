const assert = require('node:assert/strict');
const { launch, url, saveKey, trackErrors, installFixture, waitPhase, setRolls,
  waitForCoupler, operateCoupler } = require('./browser.cjs');

async function run() {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = trackErrors(page);
    const saved = () => page.evaluate(key => localStorage.getItem(key), saveKey);
    await installFixture(page, { [saveKey]: {
      banner: 'ship-170', balance: 12, pity: 83, fourPity: 8, guaranteed: true,
      standardPity: 89, standardFourPity: 9, history: [],
    } });
    await page.addInitScript(() => {
      window.galleryCues = [];
      addEventListener('shipdraw-sound', ({ detail }) => window.galleryCues.push(detail.key));
    });
    await page.goto(url);
    await page.locator('#standard-tab').click();
    await page.waitForFunction(() => ShipDraw.get().standard);
    assert.equal(await page.locator('#pity').textContent(), '1회');
    assert.equal(await page.locator('#pick').isVisible(), false);
    await page.locator('#rates').click();
    assert.match(await page.locator('#current-five-odds').innerText(), /20척.*각 5%/);
    assert.equal(await page.locator('#five-pool-rules').isVisible(), false);
    await page.locator('#info button').click();

    const beforeGallery = await saved();
    await page.locator('#gallery-open').click();
    const ships = page.locator('#gallery-ships button');
    assert.equal(await ships.count(), 26);
    await page.locator('#gallery-pool').selectOption('standard');
    assert.equal(await ships.count(), 20);
    const merchant = page.locator('#gallery-ships [data-ship="ship-36"]');
    await merchant.click();
    await page.waitForFunction(() => ShipDraw.get().galleryId === 'ship-36' && ShipDraw.get().ready);
    assert.equal(await page.locator('#filmstage .item-name').textContent(), 'Merchantman');
    await page.waitForFunction(() => Array.from(document.querySelectorAll('#filmstage video')).some(
      video => video.loop && video.currentSrc.includes('/ship-36-berth-portrait.mp4') &&
        video.currentTime > .1 && video.style.opacity === '1'));
    await page.waitForFunction(() => ['trailer-ship-36', 'berth-ship-36'].every(key =>
      window.galleryCues.includes(key)));
    await page.locator('#gallery-back').click();
    await page.locator('#gallery[open]').waitFor();
    assert.equal(await merchant.evaluate(button => button === document.activeElement), true);
    await page.locator('#gallery-pool').selectOption('limited');
    assert.equal(await ships.count(), 6);
    await page.locator('#gallery-cut').uncheck();
    await page.locator('#gallery-ships [data-ship="ship-28"]').click();
    await waitForCoupler(page);
    assert.equal(await page.locator('#filmstage .premium').getAttribute('aria-hidden'), 'true');
    await page.locator('#gallery-back').click();
    await page.locator('#gallery[open]').waitFor();
    await page.locator('#gallery form button').click();
    assert.equal(await saved(), beforeGallery);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await setRolls(page, [0, .99999]);
    await page.locator('#one').click();
    await waitPhase(page, 'opening');
    await page.reload();
    await waitPhase(page, 'opening');
    const awarded = await page.evaluate(() => {
      const s = ShipDraw.get();
      return { id: s.current, expected: s.ordinaryFive.at(-1), balance: s.wallet.balance,
        pity: s.wallet.pity, fourPity: s.wallet.fourPity };
    });
    assert.equal(awarded.id, awarded.expected);
    assert.deepEqual([awarded.balance, awarded.pity, awarded.fourPity], [11, 0, 0]);
    await page.locator('#skip').click();
    await operateCoupler(page);
    await page.waitForFunction(() => ShipDraw.get().ready);
    assert.match(await page.locator('#filmstage .item-kind').innerText(), /일반 5성/);
    assert.equal(await page.locator('#filmstage .pickup-outcome').count(), 0);
    await page.locator('#next').click();
    await waitPhase(page, 'result');
    assert.doesNotMatch(await page.locator('#result-status').innerText(), /픽업 확정/);
    await page.locator('#close').click();
    await page.locator('#limited-tab').click();
    await page.waitForFunction(() => ShipDraw.get().banner === 'ship-170');
    assert.equal(await page.locator('#pick').inputValue(), 'ship-170');
    assert.equal(await page.locator('#pity').textContent(), '7회');
    assert.match(await page.locator('#guarantee').innerText(), /픽업 확정/);
    assert.deepEqual(errors, []);
    console.log('Standard banner with independent guarantees, paid resume, exact gallery playback and native berth passed.');
  } finally { await browser.close(); }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
