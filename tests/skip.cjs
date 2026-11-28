const assert = require('node:assert/strict');
const { launch, url, saveKey, installFixture, trackErrors, setRolls, waitPhase, wallet, screenshot,
  waitForCoupler, operateCoupler } = require('./browser.cjs');

async function paidReceipt(page) {
  return page.evaluate(() => {
    const { transactionId, wallet, drops, copies, owned } = ShipDraw.get();
    return { transactionId, wallet, drops, copies, owned };
  });
}

async function pullAndInspect(page, count, rolls, tier) {
  await setRolls(page, rolls);
  await page.locator(count === 1 ? '#one' : '#ten').click();
  await waitPhase(page, 'opening');
  const receipt = await page.evaluate(key => localStorage.getItem(key), saveKey);
  const opening = page.locator('#opening');
  const signal = page.locator('#gate-signal');
  const message = page.locator('#seal-signal');
  await page.locator('#gate-still').evaluate(img => img.decode());
  assert.equal(await opening.getAttribute('data-signal-tier'), String(tier));
  assert.equal(await signal.isVisible(), false);

  const handle = await page.locator('#lever').boundingBox();
  const track = await page.locator('#track').boundingBox();
  const camera = await page.locator('.gateart').boundingBox();
  const x = handle.x + handle.width / 2;
  const y = handle.y + handle.height / 2;
  const soundStart = await page.evaluate(() => window.signalCues.length);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + (track.width - handle.width - 6) * .34, y, { steps: 8 });
  await page.locator('#gate-reel').waitFor();
  if (tier >= 4) {
    await signal.waitFor();
    assert.match(await message.innerText(), new RegExp(tier + '성'));
    assert.ok(await signal.evaluate(el => Number(getComputedStyle(el).opacity) > 0));
    const warm = await signal.evaluate(canvas => {
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let redMinusBlue = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        redMinusBlue += (pixels[i] - pixels[i + 2]) * pixels[i + 3];
      }
      return Math.sign(redMinusBlue);
    });
    assert.equal(warm, tier === 4 ? -1 : 1, 'Four has violet light; five has gold light');
    await page.waitForFunction(({ start, key }) => window.signalCues.slice(start).includes(key),
      { start: soundStart, key: 'omen' + tier });
  } else {
    assert.equal(await signal.isVisible(), false);
    assert.doesNotMatch(await message.innerText(), /[45]성/);
  }
  assert.equal(await page.evaluate(() => ShipDraw.get().phase), 'opening');
  // Photograph the machine itself, with the instruction and lever outside the crop.
  const picture = await page.screenshot({ clip: {
    x: Math.round(camera.x + camera.width * .35), y: Math.round(camera.y + camera.height * .18),
    width: Math.round(camera.width * .53), height: Math.round(camera.height * .35),
  } });
  await screenshot(page, 'seal-signal-' + tier + '.png');
  await page.mouse.up();
  await page.waitForFunction(left =>
    Math.abs(document.querySelector('#lever').getBoundingClientRect().left - left) < 1 &&
    document.querySelector('#gate-reel').hidden && document.querySelector('#gate-signal').hidden,
  handle.x);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), saveKey), receipt);
  return picture;
}

async function assertStop(page, index, id) {
  await page.waitForFunction(slot => {
    const s = ShipDraw.get();
    return s.phase === 'result' || (s.phase === 'reveal' && s.index >= slot);
  }, index);
  const position = () => page.evaluate(() => {
    const s = ShipDraw.get();
    return [s.phase, s.index, s.current, s.ready];
  });
  const expected = ['reveal', index, id, false];
  assert.deepEqual(await position(), expected);
  assert.equal(await page.locator('#theatre').isVisible(), true);
  assert.equal(await page.locator('#filmstage .premium').getAttribute('data-id'), id);
  assert.equal(await page.locator('#skip').isDisabled(), true);
  // Pointer input and keyboard repeat can both arrive after the first skip moves the player.
  await page.locator('#skip').click({ force: true });
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowRight');
  assert.deepEqual(await position(), expected);
}

async function expectAssistedReveal(page, index, key) {
  const ring = await waitForCoupler(page);
  await ring.press('ArrowRight');
  await page.waitForFunction(() => Number(document.querySelector('#coupler').getAttribute('aria-valuenow')) > 0);
  assert.equal(await page.locator('#filmstage .transmitting').count(), 0);
  await operateCoupler(page, key);
  await page.waitForFunction(slot => {
    const s = ShipDraw.get();
    return s.phase === 'reveal' && s.index === slot && s.ready;
  }, index, { timeout: 2000 });
  assert.equal(await page.locator('#theatre.readable .premium.identified').count(), 1);
  assert.equal(await page.locator('#skip').isEnabled(), true);
}

async function run() {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 720 } });
    const errors = trackErrors(page);
    await installFixture(page);
    await page.addInitScript(() => {
      window.signalCues = [];
      addEventListener('shipdraw-sound', event => window.signalCues.push(event.detail.key));
    });
    await page.goto(url);
    const three = await pullAndInspect(page, 1, [0, 0], 3);
    await page.locator('#skip').click();
    await waitPhase(page, 'result');
    assert.equal(await page.locator('#tiles .tile').getAttribute('data-id'), 'rifle');
    await page.locator('#close').click();

    // The natural rolls are one 3-star vehicle and nine rifles. The four-star floor supplies
    // the ship whose violet signal appears as soon as the player starts winding.
    const four = await pullAndInspect(page, 10, [.9, .08], 4);
    const fourReceipt = await paidReceipt(page);
    assert.equal(fourReceipt.drops.length, 10);
    assert.equal(fourReceipt.wallet.balance, 109, 'One single and one ten-pull have been paid');
    const guaranteedShips = await page.evaluate(() => {
      const { drops, items } = ShipDraw.get();
      return drops.filter(id => items[id].kind === 'ship' && items[id].tier >= 4);
    });
    assert.equal(guaranteedShips.length, 1);
    await page.reload();
    await waitPhase(page, 'opening');
    assert.deepEqual(await paidReceipt(page), fourReceipt);
    assert.equal(await page.locator('#opening').getAttribute('data-signal-tier'), '4');
    await page.keyboard.press('Escape');
    await waitPhase(page, 'result');
    assert.deepEqual(await page.locator('#tiles .tile').evaluateAll(nodes => nodes.map(node => node.dataset.id)), fourReceipt.drops);
    assert.deepEqual(await paidReceipt(page), fourReceipt);
    assert.equal(await page.evaluate(() => window.rollCalls), 0, 'Resuming and skipping never reroll the guarantee');
    await page.locator('#close').click();

    // The ordinary five-star is followed by a guaranteed Idris-M, then a natural Idris-P.
    // Slot one is common and slot two is four-star; the first drag must already show a five-star signal.
    const rolls = [0, 0, .95, .65, 0, .95, .9, .8, 0, .9, 0, .95, .9, .8, 0, 0, .95, .9, .1, .79];
    const five = await pullAndInspect(page, 10, rolls, 5);
    assert.ok(!three.equals(four) && !four.equals(five) && !three.equals(five),
      'The same first drag must produce three distinguishable physical reader shots');
    const paid = await paidReceipt(page);
    const stops = await page.evaluate(() => {
      const { drops, items } = ShipDraw.get();
      return drops.flatMap((id, index) => items[id].tier === 5 ? [[index, id]] : []);
    });
    assert.deepEqual(stops, [[2, 'ship-164'], [4, 'ship-27'], [6, 'ship-28']]);
    await page.locator('#skip').click();
    await assertStop(page, ...stops[0]);
    await page.reload();
    await assertStop(page, ...stops[0]);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#skip').isDisabled(), true);
    await operateCoupler(page, 'Enter');
    await page.getByRole('button', { name: '영상 스킵' }).click();
    await page.waitForFunction(() => ShipDraw.get().index === 2 && ShipDraw.get().ready);
    assert.equal(await page.locator('#filmstage .item-name').textContent(), 'A2 Hercules');
    assert.deepEqual(await paidReceipt(page), paid);
    await page.waitForFunction(() => {
      const hold = document.querySelector('#filmstage video[loop]');
      return hold?.currentTime > .1 && hold.style.opacity === '1';
    });

    // Each reduced-motion rare still needs its own ring release, then holds for the next skip.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.keyboard.press('Escape');
    await assertStop(page, ...stops[1]);
    await expectAssistedReveal(page, stops[1][0], 'End');
    assert.equal(await page.locator('#filmstage .item-kind').textContent(), '한정 픽업 함선');
    assert.equal(await page.locator('#filmstage .pickup-outcome').count(), 0);
    await page.locator('#skip').click();
    await assertStop(page, ...stops[2]);
    await expectAssistedReveal(page, stops[2][0], 'Space');
    await page.keyboard.press('Escape');
    await waitPhase(page, 'result');
    assert.deepEqual(await page.locator('#tiles .tile').evaluateAll(nodes => nodes.map(node => node.dataset.id)), paid.drops);
    for (const [index] of stops.slice(1))
      assert.match(await page.locator('#tiles .tile').nth(index).innerText(), /한정 픽업 함선/);
    assert.deepEqual(await paidReceipt(page), paid);
    assert.deepEqual(errors, []);
    await page.close();

    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 },
      isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const mobileErrors = trackErrors(mobile);
    await installFixture(mobile);
    await mobile.goto(url);
    for (const [tier, sequence] of [[4, [.95, .65, 0]], [5, [.95, .9, .1]]]) {
      await setRolls(mobile, sequence);
      await mobile.locator('#one').tap();
      await waitPhase(mobile, 'opening');
      const before = await wallet(mobile);
      if (tier === 4) await mobile.locator('#lever').press('Enter');
      else await mobile.locator('#lever').tap();
      await mobile.locator('#gate-signal').waitFor({ timeout: 1500 });
      assert.equal(await mobile.evaluate(() => ShipDraw.get().phase), 'opening');
      assert.match(await mobile.locator('#seal-signal').innerText(), new RegExp(tier + '성'));
      await waitPhase(mobile, 'reveal');
      if (tier === 5) {
        await assertStop(mobile, 0, 'ship-28');
        await expectAssistedReveal(mobile, 0, 'Enter');
      }
      await mobile.locator('#skip').tap();
      await waitPhase(mobile, 'result');
      assert.deepEqual(await wallet(mobile), before);
      await mobile.locator('#close').tap();
    }
    assert.deepEqual(mobileErrors, []);
    await mobile.close();
    console.log('First-drag tier signals, opening and reveal skips, reload, repeated five-stars and reduced-motion touch/keyboard passed.');
  } finally { await browser.close(); }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
