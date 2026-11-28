const assert = require('node:assert/strict');
const { launch, url, saveKey, trackErrors, installFixture, waitPhase, openTestGallery, setRolls,
  waitForCoupler, operateCoupler } = require('./browser.cjs');

async function checkFleetFilters(page) {
  await page.locator('#fleet-open').click();
  const list = page.locator('#fleet-list');
  const tier = page.locator('#fleet-tier');
  for (const n of [5, 4, 3, 0]) {
    await tier.selectOption(String(n));
    const expected = await page.evaluate(t => Object.values(ShipDraw.get().items)
      .filter(item => item.id && item.tier === t).length, n);
    assert.equal(await list.locator('a').count(), expected);
  }
  await tier.selectOption('5');
  assert.deepEqual(await list.locator('[data-replay-ship]').evaluateAll(buttons =>
    buttons.map(button => button.dataset.replayShip)), ['ship-170']);
  await page.locator('#fleet-owned').check();
  assert.deepEqual(await list.locator('a').allTextContents(), ['Kraken']);
  await tier.selectOption('4');
  assert.deepEqual(await list.locator('a').allTextContents(), ['Hull D']);
  assert.equal(await list.locator('button').count(), 0);
  await page.locator('#fleet-filter').fill('Kraken');
  assert.equal(await list.locator('a').count(), 0);
  await page.locator('#fleet-filter').fill('');
  await page.locator('#fleet-owned').uncheck();
  await tier.selectOption('5');
  await page.locator('#fleet-close').click();
}

async function replayAwardFromFleet(page, id) {
  const item = await page.evaluate(id => ShipDraw.get().items[id], id);
  const before = await page.evaluate(key => localStorage.getItem(key), saveKey);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('#fleet-open').click();
  await page.locator('#fleet-tier').selectOption('5');
  await page.locator('#fleet-status').selectOption(item.status);
  await page.locator('#fleet-filter').fill(item.maker);
  const list = page.locator('#fleet-list');
  const names = await list.locator('a').allTextContents();
  assert.ok(names.length > 1 && names.includes(item.name));
  const expected = await page.evaluate(({ maker, status }) => Object.values(ShipDraw.get().items)
    .filter(it => it.tier === 5 && it.status === status && it.maker === maker).map(it => it.name), item);
  assert.deepEqual(names.sort(), expected.sort());
  const replay = list.getByRole('button', { name: item.name + ' 연출 다시보기', exact: true });
  await replay.scrollIntoViewIfNeeded();
  const scroll = await page.locator('#fleet-dialog').evaluate(d => d.scrollTop);
  await replay.click();
  await page.locator('#filmstage .identified').waitFor();
  await page.waitForFunction(id => [...document.querySelectorAll('#filmstage video')].some(v =>
    v.currentSrc.includes(id + '-commercial-portrait.mp4') && v.currentTime > 0 && v.style.opacity === '1') &&
    window.galleryCues.includes('trailer-' + id), id);
  assert.equal(await page.locator('#filmstage .item-name').textContent(), item.name);
  assert.equal(await page.locator('#gallery-back').innerText(), '도감으로');
  await page.waitForFunction(() => ShipDraw.get().ready);
  assert.equal(await page.locator('#next-label').innerText(), '도감으로');
  await page.locator('#next').click();
  await page.locator('#fleet-dialog[open]').waitFor();
  assert.equal(await replay.evaluate(button => button === document.activeElement), true);
  assert.ok(Math.abs(await page.locator('#fleet-dialog').evaluate(d => d.scrollTop) - scroll) <= 1);
  assert.equal(await page.locator('#fleet-tier').inputValue(), '5');
  assert.equal(await page.locator('#fleet-status').inputValue(), item.status);
  assert.equal(await page.locator('#fleet-filter').inputValue(), item.maker);
  assert.equal(await page.locator('#gallery').isVisible(), false);
  assert.equal(new URL(page.url()).hash, '');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await replay.click();
  await page.waitForFunction(id => [...document.querySelectorAll('#filmstage video')].some(v =>
    v.currentSrc.includes(id + '-commercial-portrait.mp4') && v.currentTime > .2 && v.style.opacity === '1'), id);
  await page.keyboard.press('Escape');
  await page.locator('#fleet-dialog[open]').waitFor();
  assert.equal(await replay.evaluate(button => button === document.activeElement), true);
  assert.equal(await page.locator('#gallery').isVisible(), false);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), saveKey), before);
  await page.locator('#fleet-close').click();
}

async function run() {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = trackErrors(page);
    const saved = () => page.evaluate(key => localStorage.getItem(key), saveKey);
    await installFixture(page, { [saveKey]: {
      banner: 'ship-170', balance: 12, pity: 83, fourPity: 8, guaranteed: true,
      standardPity: 89, standardFourPity: 9, history: [], owned: { 'ship-170': 1, 'ship-86': 2 },
    } });
    await page.addInitScript(() => {
      window.galleryCues = [];
      addEventListener('shipdraw-sound', ({ detail }) => window.galleryCues.push(detail.key));
    });
    await page.goto(url);
    assert.equal(await page.getByRole('button', { name: '5성 상영관' }).count(), 0);
    assert.equal(await page.locator('a[href$="#gallery"]').count(), 0);
    assert.equal(await page.locator('#gallery').isVisible(), false);
    await page.locator('#standard-tab').click();
    await page.waitForFunction(() => ShipDraw.get().standard);
    assert.equal(await page.locator('#pity').textContent(), '1회');
    assert.equal(await page.locator('#pick').isVisible(), false);
    await page.locator('#rates').click();
    assert.match(await page.locator('#current-five-odds').innerText(), /19척.*각 5\.263%/);
    assert.equal(await page.locator('#five-pool-rules').isVisible(), false);
    await page.locator('#info button').click();

    await checkFleetFilters(page);
    const beforeGallery = await saved();
    await openTestGallery(page);
    await page.reload();
    await page.locator('#gallery[open]').waitFor();
    const ships = page.locator('#gallery-ships button');
    assert.equal(await ships.count(), 26);
    await page.locator('#gallery-pool').selectOption('standard');
    assert.equal(await ships.count(), 19);
    assert.equal(await ships.filter({hasText: /Idris/}).count(), 0);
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
    assert.equal(await ships.count(), 7);
    assert.equal(await ships.filter({hasText: /Idris/}).count(), 2);
    await page.locator('#gallery-cut').uncheck();
    await page.locator('#gallery-ships [data-ship="ship-28"]').click();
    await waitForCoupler(page);
    assert.equal(await page.locator('#filmstage .premium').getAttribute('aria-hidden'), 'true');
    await page.locator('#gallery-back').click();
    await page.locator('#gallery[open]').waitFor();
    await page.locator('#gallery form button').click();
    await page.waitForURL(url);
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
    await waitPhase(page, 'banner');
    await replayAwardFromFleet(page, awarded.id);
    await page.locator('#limited-tab').click();
    await page.waitForFunction(() => ShipDraw.get().banner === 'ship-170');
    assert.equal(await page.locator('#pick').inputValue(), 'ship-170');
    assert.equal(await page.locator('#pity').textContent(), '7회');
    assert.match(await page.locator('#guarantee').innerText(), /픽업 확정/);
    assert.deepEqual(errors, []);
    console.log('Standard paid resume, address-only gallery, fleet tier filters, owned ship replay and native berth passed.');
  } finally { await browser.close(); }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
