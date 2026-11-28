const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const url = process.argv[2] || 'http://127.0.0.1:8897/fleet-wish.html';
const saveKey = 'ship-wish/v3';
const fleet = require('../data/fleet.json');
const pickupIds = require('../data/pickups.json');
const rulesSource = fs.readFileSync(path.resolve(__dirname, '../src/rules.js'), 'utf8');
const rules = vm.runInNewContext(`${rulesSource}\nWishRules`);
const game = rules.create(fleet, pickupIds);

function launch(args = []) {
  return chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args });
}

function trackErrors(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('request', request => {
    const asset = new URL(request.url());
    if (asset.pathname.includes('/research/first-flight/')) errors.push(`Prototype dependency: ${asset.pathname}`);
  });
  page.on('requestfailed', request => {
    const reason = request.failure()?.errorText;
    if (reason && reason !== 'net::ERR_ABORTED') errors.push(`${reason} ${request.url()}`);
  });
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

async function installFixture(page, initial = {}) {
  await page.addInitScript(({ initial, saveKey }) => {
    if (!localStorage.getItem(saveKey) && !localStorage.getItem('ship-wish/v2')) {
      for (const [key, value] of Object.entries(initial)) localStorage.setItem(key, JSON.stringify(value));
    }
    window.rolls = [];
    window.rollCalls = 0;
    window.rollFallback = 0;
    window.ShipDrawOptions = { random() {
      window.rollCalls++;
      return window.rolls.shift() ?? window.rollFallback;
    } };
  }, { initial, saveKey });
}

function waitPhase(page, phase) {
  return page.waitForFunction(expected => window.ShipDraw?.get().phase === expected, phase);
}

async function openTestGallery(page) {
  await page.goto(new URL('#gallery', url).href);
  await page.locator('#gallery[open]').waitFor();
}

function wallet(page) {
  return page.evaluate(() => window.ShipDraw.get().wallet);
}

async function screenshot(page, name) {
  if (process.env.SHOTS) {
    fs.mkdirSync(process.env.SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(process.env.SHOTS, name) });
  }
}

function setRolls(page, sequence, fallback = 0) {
  return page.evaluate(([seq, repeat]) => { window.rolls = seq; window.rollFallback = repeat; }, [sequence, fallback]);
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

async function waitForCoupler(page) {
  await page.locator('#receiver.coupling').waitFor();
  const ring = page.getByRole('slider', { name: /잠금 링/ });
  await ring.waitFor();
  assert.equal(await ring.getAttribute('id'), 'coupler');
  return ring;
}

async function operateCoupler(page, key = 'End') {
  const ring = await waitForCoupler(page);
  await ring.focus();
  await ring.press(key);
}

async function paidPull(page, count, sequence, { fallback = 0, natural = false, reload = false } = {}) {
  const before = await wallet(page);
  const banner = await page.locator('#pick').inputValue();
  const expectedRolls = [...sequence];
  const expected = game.draw(before, count, banner, () => expectedRolls.shift() ?? fallback);
  await setRolls(page, sequence, fallback);
  await page.locator(count === 1 ? '#one' : '#ten').click();
  await waitPhase(page, 'opening');
  assert.deepEqual(await wallet(page), plain(expected.state));
  if (reload) {
    await page.reload();
    await waitPhase(page, 'opening');
    assert.deepEqual(await wallet(page), plain(expected.state), 'Reload must resume the same paid draw');
  }
  if (natural) {
    await page.locator('#lever').click();
    if (game.items[expected.drops[0]].tier === 5) await operateCoupler(page);
    await page.waitForFunction(() => ShipDraw.get().phase === 'reveal' && ShipDraw.get().ready);
    await page.locator('#next').click();
    if (count === 10) {
      await page.waitForFunction(() => ShipDraw.get().phase === 'reveal' && ShipDraw.get().index === 1);
      assert.equal(await page.evaluate(() => ShipDraw.get().current), expected.drops[1]);
    }
  }
  if (!natural || count === 10) {
    await page.locator('#skip').click();
    // This suite uses reduced motion. Even here skipping must present each paid five-star.
    for (const [index, id] of expected.drops.entries()) {
      if ((natural && index === 0) || game.items[id].tier !== 5) continue;
      await page.waitForFunction(slot => {
        const draw = ShipDraw.get();
        return draw.phase === 'reveal' && draw.index === slot && !draw.ready;
      }, index);
      assert.equal(await page.locator('#filmstage .premium').getAttribute('data-id'), id);
      await operateCoupler(page);
      await page.waitForFunction(() => ShipDraw.get().ready);
      await page.locator('#skip').click();
    }
  }
  await waitPhase(page, 'result');
  const tiles = page.locator('#tiles .tile');
  assert.deepEqual(await tiles.evaluateAll(cards => cards.map(card => card.dataset.id)), plain(expected.drops));
  for (const [index, id] of expected.drops.entries()) {
    const tile = tiles.nth(index);
    const item = game.items[id];
    assert.ok((await tile.textContent()).includes(item.name), item.name);
    assert.equal(await tile.getAttribute('data-kind'), item.kind);
    if (item.status) {
      assert.equal(await tile.getAttribute('data-status'), item.status);
      const description = await tile.locator('.tile-meta').textContent();
      assert.ok(description.includes(item.status === 'in-concept' ? '컨셉' : '플라이트 레디'));
      if (item.price !== null) assert.ok(description.includes('$' + item.price.toLocaleString('en-US')));
    }
    if (item.limited) assert.equal(await tile.getAttribute('data-limited'), 'true');
  }
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
  for (const key of ['balance', 'pity', 'fourPity', 'guaranteed', 'history']) assert.deepEqual(stored[key], plain(expected.state[key]));
  await page.locator('#close').click();
  await waitPhase(page, 'banner');
  return plain(expected.drops);
}

async function run() {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const errors = trackErrors(page);
    await installFixture(page, { 'ship-wish/v2': { balance: 120, pity: { 'flight-ready': 7, 'in-concept': 12 }, history: ['ship-28', 'removed-id'] } });
    await page.goto(url);
    await waitPhase(page, 'banner');
    assert.equal(await page.locator('#banner-name').textContent(), 'Idris-P / M');
    assert.equal(await page.locator('#pick option:checked').textContent(), 'Idris-P / Idris-M');
    assert.match(await page.locator('#banner-meta').innerText(), /Idris-P 80%.*Idris-M 20%/);
    assert.equal(await page.locator('#pick option').count(), pickupIds.length);
    assert.deepEqual(await wallet(page), { balance: 120, pity: 12, fourPity: 0, guaranteed: false, history: ['ship-28'] });

    const ordinary = game.ordinaryFive;
    const unreadable = await page.evaluate(async ids => {
      const image = new Image();
      const { items } = ShipDraw.get();
      const failures = [];
      for (const id of ids) {
        const item = items[id];
        const hero = DRAW_MEDIA.heroes[id];
        if (!hero || (hero.entry && (!hero.entry.wide.endsWith('/' + id + '-entry-wide.mp4') ||
            !hero.entry.portrait.endsWith('/' + id + '-entry-portrait.mp4'))) ||
            !hero.wide.includes('/' + id + '-') || !hero.wideVertical.includes('/' + id + '-')) {
          failures.push(item.name + ' film');
        }
        if (item.artUrl) {
          image.src = item.artUrl;
          try {
            await image.decode();
            if (image.naturalWidth) continue;
          } catch { }
        }
        failures.push(item.name);
      }
      return failures;
    }, [...ordinary]);
    assert.deepEqual(unreadable, [], 'Every off-banner five-star has matching films and a decodable ship image');

    await page.locator('#fleet-open').click();
    assert.equal(await page.locator('#fleet-list li').count(), fleet.rows.length);
    await page.locator('#fleet-status').selectOption('in-concept');
    assert.equal(await page.locator('#fleet-list li').count(), fleet.rows.filter(row => row.status === 'in-concept').length);
    await page.locator('#fleet-status').selectOption('');
    await page.locator('#fleet-filter').fill('Idris-P');
    assert.equal(await page.locator('#fleet-list li').count(), 1);
    assert.match(await page.locator('#fleet-list').innerText(), /1,900/);
    assert.equal(await page.getByRole('button', { name: 'Idris-P 연출 다시보기' }).isVisible(), true);
    await page.locator('#fleet-close').click();

    await page.locator('#rates').click();
    assert.match(await page.locator('#odds').innerText(), /85(?:\.0+)?%/);
    assert.match(await page.locator('#price-grades').innerText(), /3★ \$120 미만 · 4★ \$120 이상 \$600 미만 · 5★ \$600 이상/);
    assert.equal(await page.locator('#ordinary-five-list li').count(), ordinary.length);
    assert.doesNotMatch(await page.locator('#ordinary-five-list').textContent(), /Idris/);
    assert.match(await page.locator('#current-five-odds').innerText(), /Idris-P 40%.*Idris-M 10%.*일반 5★ 50%/);
    await page.locator('#info .topline button').click();
    await paidPull(page, 1, [.95, 0, 0], { natural: true });
    await paidPull(page, 1, [.95, .65, .235], { reload: true });
    const ten = await paidPull(page, 10, [], { natural: true });
    assert.equal(ten.length, 10);
    assert.equal(ten.filter(id => game.items[id].kind === 'ground').length, 1);
    assert.ok(ten.slice(0, 10).some(id => game.items[id].kind === 'ship' && game.items[id].tier >= 4));
    const bonus = await paidPull(page, 10, [], { fallback: .99 });
    assert.equal(bonus.length, 11);
    assert.equal(game.items[bonus.at(-1)].kind, 'ground');

    await page.locator('#pick').selectOption('ship-170');
    await page.waitForFunction(() => ShipDraw.get().banner === 'ship-170');
    assert.equal(await page.locator('#banner-name').textContent(), 'Kraken');
    assert.deepEqual(await paidPull(page, 1, [.95, .9, .1]), ['ship-170']);
    const miss = await paidPull(page, 1, [.95, .9, .6, .1]);
    assert.equal(game.items[miss[0]].limited, false);
    assert.equal((await wallet(page)).guaranteed, true);
    await page.locator('#pick').selectOption('ship-28');
    await page.waitForFunction(() => ShipDraw.get().banner === 'ship-28');
    await page.locator('#rates').click();
    const guarantee = await page.locator('#current-five-odds').innerText();
    assert.match(guarantee, /Idris-P 80%.*Idris-M 20%/);
    assert.doesNotMatch(guarantee, /일반 5★/);
    await page.locator('#info .topline button').click();
    await page.evaluate(key => {
      const stored = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify({ ...stored, pity: 89 }));
    }, saveKey);
    await page.reload();
    await waitPhase(page, 'banner');
    await page.locator('#pick').selectOption('ship-63');
    await page.waitForFunction(() => ShipDraw.get().banner === 'ship-63');
    assert.equal((await wallet(page)).pity, 89);
    assert.deepEqual(await paidPull(page, 1, []), ['ship-63']);
    const settled = await wallet(page);
    assert.equal(settled.pity, 0);
    assert.equal(settled.guaranteed, false);
    await page.locator('#history').click();
    assert.equal(await page.locator('#log li').count(), settled.history.length);
    assert.match(await page.locator('#log li').first().textContent(), /Javelin/);
    await page.locator('#info .topline button').click();
    await page.locator('#refill').click();
    await page.waitForFunction(() => ShipDraw.get().wallet.balance === 120);
    assert.deepEqual(await wallet(page), { ...settled, balance: 120 });
    await page.locator('#banner-image').evaluate(img => img.decode());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await screenshot(page, 'ship-wish-mobile.png');

    // A four-star ground vehicle still counts as a paid miss for the ship guarantee.
    for (let miss = 1; miss <= 9; miss++) {
      const drops = await paidPull(page, 1, miss === 5 ? [.9, 0] : [0, 0]);
      const item = game.items[drops[0]];
      if (miss === 5) assert.deepEqual([item.kind, item.tier], ['ground', 4]);
      else assert.equal(item.kind, 'gear');
      assert.equal((await wallet(page)).fourPity, miss);
    }
    await page.reload();
    await waitPhase(page, 'banner');
    await page.locator('#pick').selectOption('ship-55');
    await page.waitForFunction(() => ShipDraw.get().banner === 'ship-55');
    assert.equal((await wallet(page)).fourPity, 9);
    assert.match(await page.locator('#four-pity').innerText(), /다음 호출.*4성 이상 함선 확정/);
    const saved = await page.evaluate(key => localStorage.getItem(key), saveKey);
    const banner = await page.locator('#pick').inputValue();
    for (const hit of [false, true]) {
      await setRolls(page, [.9, .1]);
      const calls = await page.evaluate(() => window.rollCalls);
      await page.locator('#preview').click();
      await waitPhase(page, 'reveal');
      const preview = await page.evaluate(() => ShipDraw.get());
      assert.equal(preview.preview, true);
      assert.equal(preview.current === banner, hit);
      assert.equal(await page.evaluate(() => window.rollCalls) - calls, hit ? 0 : 2);
      await operateCoupler(page);
      await page.waitForFunction(() => ShipDraw.get().ready);
      assert.equal(await page.locator('#filmstage .item-name').textContent(), preview.items[preview.current].name);
      await page.locator('#next').click();
      await waitPhase(page, 'result');
      await page.locator('#close').click();
      await waitPhase(page, 'banner');
      assert.equal(await page.evaluate(key => localStorage.getItem(key), saveKey), saved);
    }
    const [tenth] = await paidPull(page, 1, [0, 0], { reload: true });
    assert.deepEqual([game.items[tenth].kind, game.items[tenth].tier], ['ship', 4]);
    assert.equal((await wallet(page)).fourPity, 0);
    assert.equal((await wallet(page)).pity, 10);
    assert.match(await page.locator('#four-pity').innerText(), /최대 10회/);
    assert.deepEqual(errors, []);
    console.log('Production mobile catalog, public save migration, banner pools, 10+1, resume, history and refill passed.');
  } finally { await browser.close(); }
}

module.exports = { launch, url, saveKey, game, trackErrors, installFixture, waitPhase, openTestGallery, wallet, screenshot, setRolls,
  waitForCoupler, operateCoupler };
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });
