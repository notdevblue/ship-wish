const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { url, installFixture, waitPhase } = require('./browser.cjs');

(async () => {
  const context = await chromium.launchPersistentContext('', {
    executablePath: process.env.CHROMIUM_PATH, viewport: { width: 390, height: 844 },
  });
  try {
    const page = await context.newPage();
    await installFixture(page);
    await page.goto(url);
    await page.locator('#resource-open').click();
    const action = page.locator('#resource-action');
    await page.waitForFunction(() => !document.querySelector('#resource-action').disabled);
    assert.match(await page.locator('#resource-amount').innerText(), /0 \/ [\d,.]+ MB/);
    await action.click();
    await page.waitForFunction(async () => (await (await caches.open('ship-wish-resources-v1')).keys()).length >= 4);
    await action.click();
    await page.waitForFunction(() => document.querySelector('#resource-status').textContent.includes('일시정지'));
    const prior = await page.evaluate(async () => (await (await caches.open('ship-wish-resources-v1')).keys())
      .map(req => new URL(req.url).pathname).filter(s => !s.endsWith('/ship-resources.json')));
    assert.ok(prior.length);
    const requested = [];
    page.on('request', req => { const u = new URL(req.url()); if (u.searchParams.has('shipwish-pack')) requested.push(u.pathname); });
    await action.click();
    await page.waitForFunction(() => {
      const label = document.querySelector('#resource-action').textContent;
      return label === '저장 완료' || (label !== '일시정지' && !document.querySelector('#resource-action').disabled);
    }, null, { timeout: 360000 });
    assert.equal(await action.textContent(), '저장 완료', await page.locator('#resource-status').innerText());
    assert.ok(!prior.some(path => requested.includes(path)), 'Resuming must reuse completed verified files');
    await page.locator('#resource-dialog form button').click();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload();
    await page.locator('#one').waitFor();
    assert.equal(await page.locator('#banner-image').evaluate(async img => { await img.decode(); return img.naturalWidth > 0; }), true);
    const sample = await page.evaluate(async () => {
      const url = DRAW_MEDIA.heroes['ship-27'].wide;
      const cache = await caches.open('ship-wish-resources-v1'), data = await cache.match(url);
      const total = Number(data.headers.get('Content-Length'));
      const sub = await fetch(url, { headers: { Range: 'bytes=4-11' } });
      const suffix = await fetch(url, { headers: { Range: 'bytes=-4' } });
      const invalid = await fetch(url, { headers: { Range: 'bytes=' + total + '-' } });
      return [sub.status, sub.headers.get('Content-Range'), (await sub.arrayBuffer()).byteLength,
        suffix.status, (await suffix.arrayBuffer()).byteLength, invalid.status, total];
    });
    assert.deepEqual(sample.slice(0, 6), [206, 'bytes 4-11/' + sample[6], 8, 206, 4, 416]);
    await page.locator('#one').click();
    await page.locator('#lever').click();
    await waitPhase(page, 'reveal');
    await page.locator('#skip').click();
    await waitPhase(page, 'result');
    await page.locator('#close').click();
    await waitPhase(page, 'banner');
    await page.goto(new URL('fleet-wish.html#gallery', url).href);
    await page.locator('#gallery-ships [data-ship="ship-27"]').click();
    await page.waitForFunction(() => {
      const film = document.querySelector('#filmstage video[src*="-commercial-"]');
      return film?.videoWidth === 1080 && film.currentTime > .5 && film.style.opacity === '1';
    });
    console.log('Verified resource checksums, pause/resume, offline reload and draw, video byte ranges and a decoded portrait premiere.');
  } finally { await context.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
