const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const sources = ['src/rules.js', 'src/storage.js', 'src/draw.js'].map(read).join('\n');
const assets = {fleet: JSON.parse(read('data/fleet.json')), pickupIds: JSON.parse(read('data/pickups.json'))};
const key = 'ship-wish/v3';

function memory() {
  const map = new Map();
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, value) => map.set(k, value)
  };
}
function tab(store, locks = null) {
  const listeners = {};
  const window = {localStorage: store, ShipDrawOptions: {locks}, navigator: {},
    addEventListener: (name, fn) => { listeners[name] = fn; }};
  const scope = vm.createContext({window, WishAssets: assets});
  vm.runInContext(sources, scope);
  return {api: window.ShipDraw, notify: (changedKey = key) => listeners.storage({key: changedKey}), rolls: values => {
    scope.rolls = Array.from(values);
    vm.runInContext('Math.random = () => rolls.shift() ?? .01', scope);
  }};
}
const snapshot = store => JSON.parse(store.getItem(key));

test('faders restore independently of legacy mute, validate saved values and preserve the paid receipt', () => {
  const store = memory();
  const defaults = { master: 100, ambience: 100, effects: 100, cinematic: 100 };
  const pref = 'ship-wish/volume/';
  store.setItem('ship-wish/sound', 'off');
  store.setItem(pref + 'effects', '0');
  store.setItem(pref + 'master', '-10');
  store.setItem(pref + 'ambience', 'broken');
  store.setItem(pref + 'cinematic', '10.5');
  const { api } = tab(store);
  assert.deepEqual({ ...api.get().volumes }, { ...defaults, effects: 0 });
  assert.equal(api.get().sound, false);
  api.pull(1);
  const paid = store.getItem(key), originalToken = api.get().token;
  for (const [channel, value] of [['master', NaN], ['master', 102], ['master', -1], ['unknown', 35]])
    assert.equal(api.setVolume(channel, value), false);
  assert.equal(api.setVolume('master', 75), true);
  assert.equal(api.setVolume('cinematic', 48), true);
  api.get().volumes.cinematic = 96;
  assert.equal(store.getItem(key), paid);
  assert.equal(api.get().token, originalToken);
  const restored = tab(store).api;
  assert.deepEqual({ ...restored.get().volumes }, { master: 75, ambience: 100, effects: 0, cinematic: 48 });
  assert.equal(restored.sound(true), true);
  assert.equal(restored.get().volumes.effects, 0);
  assert.equal(restored.resetVolumes(), true);
  assert.deepEqual({ ...tab(store).api.get().volumes }, defaults);
});

test('concurrent fader edits and a blocked paid transaction can all commit independently', () => {
  const store = memory(), a = tab(store), b = tab(store);
  const pref = 'ship-wish/volume/';
  const failing = failWrites(store);
  a.rolls([.99, .90, .01]);
  assert.equal(a.api.pull(1), false);
  assert.equal(a.api.setVolume('effects', 25), true);
  assert.equal(a.api.get().error, 'save');
  assert.equal(a.api.get().volumes.effects, 25);
  failing.restore();
  assert.equal(b.api.setVolume('ambience', 35), true);
  a.notify(pref + 'ambience');
  assert.equal(a.api.get().volumes.ambience, 35);
  assert.equal(a.api.get().volumes.effects, 25);
  assert.equal(a.api.setVolume('master', 60), true);
  b.notify(pref + 'master');
  assert.deepEqual({ ...b.api.get().volumes }, { master: 60, ambience: 35, effects: 25, cinematic: 100 });
  assert.equal(store.getItem(key), null);
  assert.equal(a.api.retry(), true);
  assert.equal(a.api.get().current, 'ship-28');
  assert.equal(a.api.get().wallet.balance, 119);
  assert.deepEqual({ ...tab(store).api.get().volumes }, { ...b.api.get().volumes });

  const quota = failWrites(store);
  a.api.setVolume('cinematic', 10);
  quota.restore();
  b.api.setVolume('cinematic', 50);
  a.notify(pref + 'cinematic');
  assert.equal(a.api.get().volumes.cinematic, 50);
  a.api.setVolume('ambience', 30);
  assert.equal(tab(store).api.get().volumes.cinematic, 50);
});

test('v2 split pity and v3 flat wallets retain balance, known copies and sound', () => {
  const store = memory();
  store.setItem('ship-wish/v2', JSON.stringify({balance: 13, pity: {'flight-ready': 12, 'in-concept': 24},
    history: ['rifle', 'missing', 'rifle', 'pistol']}));
  store.setItem('ship-wish/sound', 'off');
  const {api, rolls} = tab(store);
  assert.equal(store.getItem(key), null);
  assert.equal(api.get().wallet.pity, 24);
  assert.equal(api.get().wallet.fourPity, 3);
  assert.equal(api.get().sound, false);
  assert.equal(api.get().owned.rifle, 2);
  rolls([.1, 0]);
  assert.equal(api.pull(1), true);
  assert.equal(snapshot(store).balance, 12);
  assert.equal(snapshot(store).owned.rifle, 3);
  assert.equal(snapshot(store).pending.copies[0], 3);
  assert.equal(snapshot(store).wallet, undefined);
  store.setItem(key, JSON.stringify({balance: 7, pity: 63, guaranteed: true, history: ['pistol', 'pistol'],
    owned: {pistol: 34, 'ship-28': 8}, sound: true}));
  const loaded = tab(store).api.get();
  assert.equal(loaded.wallet.balance, 7);
  assert.equal(loaded.wallet.pity, 63);
  assert.equal(loaded.wallet.fourPity, 2);
  assert.equal(loaded.wallet.guaranteed, true);
  assert.equal(loaded.owned.pistol, 34);
  assert.equal(loaded.owned['ship-28'], 8);
  assert.equal(loaded.sound, true);
});

test('an unclaimed pre-guarantee ten-pull keeps its paid items and grants the floor on the next purchase', () => {
  const store = memory();
  const drops = [...Array(9).fill('rifle'), 'ship-185']; // A four-star ground vehicle.
  const copies = [1, 2, 3, 4, 5, 6, 7, 8, 9, 1];
  const pending = { count: 10, drops, copies, banner: 'ship-28', index: 0, phase: 'opening', ready: false };
  const history = [...drops].reverse();
  store.setItem(key, JSON.stringify({ serial: 12, balance: 110, pity: 10, history, pending }));
  const { api, rolls } = tab(store);
  const existing = api.get();
  assert.equal(existing.transactionId, 12);
  assert.deepEqual([...existing.drops], drops);
  assert.deepEqual([...existing.copies], copies);
  assert.deepEqual([...existing.wallet.history], history);
  assert.equal(existing.wallet.fourPity, 9);
  assert.equal(api.skip(), true);
  assert.equal(api.close(), true);
  assert.equal(snapshot(store).fourPity, 9);
  rolls([0, 0]);
  assert.equal(api.pull(1), true);
  const next = api.get();
  assert.deepEqual([next.items[next.current].kind, next.items[next.current].tier], ['ship', 4]);
  assert.deepEqual([next.wallet.balance, next.wallet.pity, next.wallet.fourPity], [109, 11, 0]);
});

test('restoring a legacy vehicle bonus ignores its free slot and honors an explicit new counter', () => {
  const store = memory();
  const items = tab(store).api.get().items;
  const low = Object.values(items).find(item => item.kind === 'ship' && item.tier === 3).key;
  const high = Object.values(items).find(item => item.kind === 'ship' && item.tier === 4).key;
  const drops = [...Array(7).fill(low), high, low, low, 'ship-185'];
  const pending = { count: 10, drops, copies: [1, 2, 3, 4, 5, 6, 7, 1, 8, 9, 1],
    banner: 'ship-28', index: 9, phase: 'reveal', ready: true };
  const old = { balance: 110, pity: 10, history: [...drops].reverse() };
  for (const receipt of [pending, null]) {
    store.setItem(key, JSON.stringify({ ...old, pending: receipt }));
    assert.equal(tab(store).api.get().wallet.fourPity, 2);
  }
  store.setItem(key, JSON.stringify({ ...old, fourPity: 7 }));
  assert.equal(tab(store).api.get().wallet.fourPity, 7);
});

test('unfinished old receipts retain the grades earned, and the next copy uses its new grade', () => {
  const store = memory();
  // The $475 Explorer was a five and the $100 Hawk was a four when this receipt was paid.
  const drops = ['rifle', 'ship-141', ...Array(6).fill('rifle'), 'ship-150', 'rifle'];
  const copies = [1, 1, 2, 3, 4, 5, 6, 7, 1, 8];
  const old = { serial: 9, balance: 110, pity: 8, guaranteed: true, history: [...drops].reverse(),
    pending: {count: 10, banner: 'ship-28', drops, copies, phase: 'opening', index: 0, ready: false} };
  store.setItem(key, JSON.stringify(old));
  const api = tab(store).api;
  assert.equal(api.get().wallet.fourPity, 1);
  assert.equal(api.skip(), true);
  assert.equal(api.get().index, 1);
  assert.equal(api.get().items['ship-141'].tier, 5);
  assert.equal(api.get().items['ship-150'].tier, 4);
  assert.deepEqual(snapshot(store).pending.tiers, [3, 5, 3, 3, 3, 3, 3, 3, 4, 3]);

  const {api: restored, rolls} = tab(store);
  assert.equal(restored.skip(), false);
  assert.equal(restored.settle(restored.get().token), true);
  assert.equal(restored.skip(), true);
  assert.equal(restored.get().items['ship-141'].tier, 5);
  assert.equal(restored.close(), true);
  const catalog = restored.get().items;
  assert.equal(catalog['ship-141'].tier, 4);
  assert.equal(catalog['ship-150'].tier, 3);
  assert.deepEqual([...restored.get().wallet.history], old.history);
  const fours = Object.values(catalog).filter(item => item.kind === 'ship' && item.tier === 4);
  const explorerRoll = (fours.findIndex(item => item.key === 'ship-141') + .5) / fours.length;
  rolls([.99, .7, explorerRoll]);
  assert.equal(restored.pull(1), true);
  assert.equal(restored.get().current, 'ship-141');
  assert.deepEqual(snapshot(store).pending.tiers, [4]);
  assert.equal(tab(store).api.get().items['ship-141'].tier, 4);
  assert.equal(restored.skip(), true);
  assert.equal(restored.get().phase, 'result');
  assert.equal(restored.get().wallet.guaranteed, true);
  assert.equal(restored.get().wallet.balance, 109);
});

test('one atomic debit and eleven ordered rewards survive reload, skip and stale callbacks', () => {
  const store = memory(), first = tab(store);
  first.rolls([...Array(27).fill(.99), .99, .90, .01, 0]); // Nine ordinary ships, a pickup, bonus vehicle.
  assert.equal(first.api.pull(10), true);
  const open = first.api.get();
  assert.equal(open.count, 10);
  assert.equal(open.drops.length, 11);
  assert.equal(open.items[open.drops[10]].kind, 'ground');
  assert.equal(open.wallet.balance, 110);
  assert.equal(first.api.pull(10), false);
  assert.equal(first.api.settle(open.token), true);
  assert.equal(first.api.settle(open.token), false);
  const recovered = tab(store).api;
  const reveal = recovered.get();
  assert.equal(reveal.phase, 'reveal');
  assert.deepEqual([...reveal.drops], [...open.drops]);
  assert.equal(recovered.next(), false);
  assert.equal(recovered.settle(reveal.token), true);
  assert.equal(recovered.next(), true);
  assert.equal(recovered.settle(reveal.token), false);
  assert.equal(recovered.get().index, 1);
  assert.equal(recovered.skip(), true);
  assert.equal(recovered.get().index, 9);
  assert.equal(recovered.get().current, open.banner);
  assert.equal(recovered.skip(), false);
  assert.equal(recovered.settle(recovered.get().token), true);
  assert.equal(recovered.skip(), true);
  assert.equal(recovered.get().index, 10);
  assert.equal(recovered.get().phase, 'result');
  assert.equal(recovered.close(), true);
  assert.equal(recovered.get().wallet.balance, 110);
  assert.equal(recovered.get().wallet.history.length, 11);
  assert.equal(recovered.refill(), true);
  assert.equal(recovered.get().wallet.balance, 120);
});

test('a single five-star in slot zero enters the reveal from the envelope and stays there until identified', () => {
  const store = memory(), {api, rolls} = tab(store);
  rolls([.99, .90, .01]);
  api.pull(1);
  const opening = api.get();
  assert.equal(opening.canSkip, true);
  assert.equal(api.skip(), true);
  const parked = api.get();
  assert.equal(parked.current, opening.banner);
  assert.equal(parked.index, 0);
  assert.equal(parked.phase, 'reveal');
  assert.equal(parked.canSkip, false);
  const raw = store.getItem(key);
  assert.equal(api.skip(), false);
  assert.equal(api.settle(opening.token), false);
  assert.equal(store.getItem(key), raw);
  const resumed = tab(store).api;
  assert.equal(resumed.get().token, parked.token);
  assert.equal(resumed.skip(), false);
  assert.equal(resumed.settle(parked.token), true);
  assert.equal(tab(store).api.get().canSkip, true);
  assert.equal(resumed.skip(), true);
  assert.equal(resumed.get().phase, 'result');
  assert.equal(resumed.get().canSkip, false);
  assert.equal(resumed.get().wallet.balance, 119);
});

test('skipping stops at each five in order, across repeated input, concurrent settlement and reload', async () => {
  let tail = Promise.resolve();
  const locks = {request(_, work) { return tail = tail.then(work); }};
  const store = memory(), first = tab(store, locks);
  // Rifle, off-banner five, rifle, guaranteed M, natural P, ground, then gear.
  first.rolls([0, 0, .99, .90, .8, 0, 0, 0, .99, .90, .8, .99, .90, .1, .79, .90, 0]);
  await first.api.pull(10);
  const paid = snapshot(store);
  const {banner, drops} = paid.pending;
  assert.notEqual(drops[1], banner);
  assert.equal(first.api.get().items[drops[1]].tier, 5);
  assert.equal(drops[3], 'ship-27');
  assert.equal(drops[4], banner);

  assert.deepEqual(await Promise.all([first.api.skip(), first.api.skip()]), [true, false]);
  assert.equal(first.api.get().index, 1);
  assert.equal(await first.api.refill(), false);
  const second = tab(store, locks).api;
  // A skip pressed while the second tab still sees the fourth contact must not
  // pass the ship just because the first tab's name settlement wins the lock.
  assert.deepEqual(await Promise.all([first.api.settle(first.api.get().token), second.skip()]), [true, false]);
  assert.equal(second.get().index, 1);
  assert.equal(second.get().ready, true);
  assert.equal(await second.next(), true);
  assert.equal(second.get().current, 'rifle');
  assert.equal(await second.skip(), true);
  assert.equal(second.get().index, 3);
  assert.equal(await second.skip(), false);
  assert.equal(await second.settle(second.get().token), true);
  assert.equal(await second.skip(), true);
  assert.equal(second.get().index, 4);
  assert.equal(second.get().canSkip, false);
  const last = tab(store).api;
  assert.equal(last.skip(), false);
  assert.equal(last.settle(last.get().token), true);
  assert.equal(last.skip(), true);
  assert.equal(last.get().phase, 'result');
  assert.equal(last.get().index, 9);
  assert.equal(last.close(), true);
  assert.deepEqual(snapshot(store), {...paid, pending: null});
});

test('a featured preview uses the selected card, writes no receipt and disappears on reload', () => {
  const store = memory(), {api, rolls} = tab(store);
  rolls([.1]);
  api.select('ship-170');
  const before = store.getItem(key);
  assert.equal(api.preview(), true);
  const first = api.get();
  assert.equal(first.preview, true);
  assert.equal(first.current, 'ship-170');
  assert.equal(first.items[first.current].artUrl.startsWith('studies/star-citizen/'), true);
  assert.equal(api.pull(1), false);
  assert.equal(tab(store).api.get().phase, 'banner');
  assert.equal(api.settle(first.token), true);
  assert.equal(api.next(), true);
  assert.equal(api.settle(api.get().token), true);
  assert.equal(api.close(), true);
  assert.equal(store.getItem(key), before);
  api.preview();
  assert.notEqual(api.get().transactionId, first.transactionId);
  assert.equal(api.settle(first.token), false);
  assert.equal(api.skip(), false);
  assert.equal(api.settle(api.get().token), true);
  assert.equal(api.skip(), true);
  assert.equal(api.close(), true);
  assert.equal(store.getItem(key), before);
});

test('both Idris variants are selectable as awards from one banner in preview, paid draws and replays', () => {
  const store = memory(), {api, rolls} = tab(store);
  const P = 'ship-28', M = 'ship-27';
  const before = api.get();
  assert.equal(before.banner, P);
  assert.deepEqual([...before.pickupIds], [P, M]);
  assert.equal(before.banners.length, 6);
  assert.equal(before.limitedShips.length, 7);
  assert.equal(before.banners.includes(M), false);
  assert.equal(before.limitedShips.includes(M), true);
  assert.equal(api.select(M), false);
  function finish(draw) {
    assert.equal(draw.settle(draw.get().token), true);
    assert.equal(draw.skip(), true);
    assert.equal(draw.close(), true);
  }

  rolls([.1, .8]);
  assert.equal(api.preview(), true);
  assert.equal(api.get().current, M);
  assert.equal(api.get().pickupIds.includes(M), true);
  assert.equal(api.get().previewGuaranteed, false);
  finish(api);
  assert.equal(store.getItem(key), null);

  rolls([.99, .90, .1, .8]);
  assert.equal(api.pull(1), true);
  assert.deepEqual(snapshot(store).pending.pickupIds, [P, M]);
  assert.equal(api.skip(), true);
  const resumed = tab(store).api;
  assert.equal(resumed.get().current, M);
  assert.equal(resumed.get().pickupIds.includes(M), true);
  assert.equal(resumed.get().wallet.guaranteed, false);
  assert.equal(resumed.get().owned[M], 1);
  assert.equal(resumed.get().owned[P], undefined);
  finish(resumed);
  assert.equal(resumed.playOwned(M), true);
  assert.equal(resumed.get().current, M);
  assert.equal(resumed.closeGallery(), true);
});

test('legacy Idris-M receipts keep their original pickup status, copies and guarantee after the pool change', () => {
  const P = 'ship-28', M = 'ship-27';
  for (const banner of [P, 'standard']) {
    const store = memory();
    const pending = {count: 1, drops: [M], tiers: [5], copies: [3], banner, phase: 'opening', index: 0};
    store.setItem(key, JSON.stringify({serial: 30, balance: 24, pity: 89, banner, owned: {[M]: 3},
      guaranteed: true, history: [M], pending}));
    const {api} = tab(store);
    assert.equal(api.get().current, M);
    assert.equal(api.get().pickupIds.includes(M), false);
    assert.equal(api.skip(), true);
    const next = tab(store);
    assert.deepEqual([...next.api.get().pickupIds], banner === P ? [P] : []);
    assert.equal(next.api.skip(), false);
    assert.equal(next.api.settle(next.api.get().token), true);
    assert.equal(next.api.skip(), true);
    assert.equal(next.api.close(), true);
    assert.equal(next.api.playOwned(M), true);
    assert.deepEqual([...next.api.get().copies], [3]);
    assert.equal(next.api.closeGallery(), true);
    if (banner === 'standard') assert.equal(next.api.select(P), true);
    assert.deepEqual([...next.api.get().pickupIds], [P, M]);
    assert.equal(next.api.get().wallet.guaranteed, true);
    next.rolls([0, .99]);
    assert.equal(next.api.pull(1), true);
    assert.equal(next.api.get().current, M);
    assert.equal(next.api.get().pickupIds.includes(M), true);
    assert.equal(next.api.get().wallet.guaranteed, false);
    assert.deepEqual([...next.api.get().copies], [4]);
    assert.equal(next.api.get().wallet.balance, 23);
  }
});

test('preview misses, cross-banner guarantees and paid guarantees use independent progress', () => {
  const store = memory();
  store.setItem(key, JSON.stringify({balance: 20, pity: 89, guaranteed: true, history: []}));
  const {api, rolls} = tab(store);
  function finish() {
    assert.equal(api.settle(api.get().token), true);
    assert.equal(api.skip(), true);
    assert.equal(api.close(), true);
  }
  let paid = store.getItem(key);
  rolls([.5, 0]);
  assert.equal(api.preview(), true);
  const miss = api.get();
  assert.equal(miss.current, miss.ordinaryFive[0]);
  assert.equal(miss.previewGuaranteed, true);
  assert.equal(miss.wallet.guaranteed, true);
  assert.equal(api.preview(), false);
  finish();
  assert.equal(store.getItem(key), paid);
  assert.equal(tab(store).api.get().previewGuaranteed, false);

  api.select('ship-175');
  paid = store.getItem(key);
  rolls([.99, .5, .75]);
  api.preview();
  assert.equal(api.get().current, 'ship-175');
  assert.equal(api.get().previewGuaranteed, false);
  finish();
  api.preview();
  assert.ok(api.get().ordinaryFive.includes(api.get().current));
  assert.equal(api.get().previewGuaranteed, true);
  finish();
  assert.equal(store.getItem(key), paid);

  assert.equal(api.pull(1), true);
  assert.equal(api.get().drops[0], 'ship-175');
  assert.equal(api.get().previewGuaranteed, true);
  assert.equal(api.get().wallet.guaranteed, false);
  assert.equal(api.get().wallet.balance, 19);
  assert.deepEqual([...api.get().wallet.history], ['ship-175']);
  assert.equal(tab(store).api.get().wallet.guaranteed, false);
  api.skip();
  finish();
  api.select('ship-63');
  api.preview();
  assert.equal(api.get().current, 'ship-63');
  assert.equal(api.get().previewGuaranteed, false);
  assert.equal(api.get().wallet.guaranteed, false);
});

test('a remote paid receipt supersedes free preview without advancing or overwriting it', () => {
  const store = memory(), a = tab(store), b = tab(store);
  a.api.preview();
  const stale = a.api.get().token;
  b.rolls([.01, .01]);
  assert.equal(b.api.pull(1), true);
  const paid = store.getItem(key);
  assert.equal(a.api.settle(stale), false);
  assert.equal(a.api.get().preview, false);
  assert.equal(a.api.get().phase, 'opening');
  assert.equal(a.api.preview(), false);
  assert.equal(store.getItem(key), paid);
  b.api.skip();
  a.notify();
  assert.equal(a.api.get().phase, 'result');
  assert.equal(a.api.get().owned.rifle, 1);
});

test('paid standard draws persist their own guarantees and resume alongside the existing limited wallet', () => {
  const store = memory();
  store.setItem(key, JSON.stringify({ balance: 60, banner: 'ship-170', pity: 89,
    fourPity: 9, guaranteed: true, owned: { rifle: 8 }, history: [] }));
  const { api, rolls } = tab(store);
  assert.equal(api.select('standard'), true);
  assert.equal(api.get().standard, true);
  assert.equal(api.get().pickupBanner, 'ship-170');
  assert.deepEqual([api.get().wallet.pity, api.get().wallet.fourPity, api.get().wallet.guaranteed], [0, 0, false]);
  rolls([]);
  assert.equal(api.pull(10), true);
  assert.equal(api.get().items[api.get().drops[9]].tier, 4);
  const resumed = tab(store).api;
  assert.equal(resumed.get().phase, 'opening');
  assert.equal(resumed.get().standard, true);
  assert.deepEqual([...resumed.get().drops], [...api.get().drops]);
  assert.equal(resumed.select('ship-170'), false);
  assert.equal(resumed.skip(), true);
  assert.equal(resumed.close(), true);
  assert.deepEqual([resumed.get().wallet.balance, resumed.get().wallet.pity, resumed.get().wallet.fourPity], [50, 10, 0]);
  assert.equal(resumed.select(resumed.get().pickupBanner), true);
  assert.deepEqual([resumed.get().wallet.pity, resumed.get().wallet.fourPity, resumed.get().wallet.guaranteed], [89, 9, true]);
  assert.equal(resumed.pull(1), true);
  assert.equal(resumed.get().current, 'ship-170');
  assert.equal(resumed.skip(), true);
  assert.equal(resumed.settle(resumed.get().token), true);
  assert.equal(resumed.skip(), true);
  assert.equal(resumed.close(), true);
  assert.equal(resumed.select('standard'), true);
  assert.deepEqual([resumed.get().wallet.pity, resumed.get().wallet.fourPity, resumed.get().wallet.guaranteed], [10, 0, false]);
  const balance = resumed.get().wallet.balance;
  const nearPity = { ...snapshot(store), standardPity: 89, standardFourPity: 9 };
  store.setItem(key, JSON.stringify(nearPity));
  const lastPull = tab(store);
  lastPull.rolls([0, .999999]);
  lastPull.api.pull(1);
  const won = lastPull.api.get();
  assert.equal(won.current, won.ordinaryFive.at(-1));
  assert.deepEqual([won.wallet.balance, won.wallet.pity, won.wallet.fourPity, won.wallet.guaranteed], [balance - 1, 0, 0, false]);
  assert.deepEqual([...won.wallet.history.slice(0, 2)], [won.current, 'ship-170']);
  assert.equal(won.owned[won.current], 1);
});

test('each gallery ship is exact, freely replayable and independent of both paid and preview guarantees', () => {
  const store = memory();
  store.setItem(key, JSON.stringify({ balance: 7, pity: 88, fourPity: 9, guaranteed: true }));
  const {api, rolls} = tab(store);
  rolls([.99, 0]);
  assert.equal(api.preview(), true);
  assert.equal(api.get().previewGuaranteed, true);
  assert.equal(api.get().replayOrigin, null);
  assert.equal(api.closeGallery(), false);
  assert.equal(api.settle(api.get().token), true);
  assert.equal(api.skip(), true);
  assert.equal(api.close(), true);
  const saved = store.getItem(key);
  assert.equal(api.previewShip('rifle'), false);
  assert.equal(api.previewShip('ship-141'), false);
  assert.equal(api.previewShip('standard'), false);
  for (const id of [...api.get().limitedShips, ...api.get().ordinaryFive]) {
    assert.equal(api.previewShip(id), true);
    const state = api.get();
    assert.equal(state.phase, 'reveal');
    assert.equal(state.current, id);
    assert.equal(state.galleryId, id);
    assert.equal(state.replayOrigin, 'gallery');
    assert.equal(state.previewGuaranteed, true);
    assert.equal(api.pull(1), false);
    assert.equal(api.closeGallery(), true);
    assert.equal(api.settle(state.token), false);
    assert.equal(api.get().galleryId, null);
    assert.equal(api.get().replayOrigin, null);
  }
  assert.equal(store.getItem(key), saved);
  assert.equal(api.select('standard'), true);
  rolls([.999999]);
  assert.equal(api.preview(), true);
  assert.equal(api.get().current, api.get().ordinaryFive.at(-1));
  assert.equal(api.get().previewGuaranteed, false);
  assert.equal(api.settle(api.get().token), true);
  assert.equal(api.skip(), true);
  assert.equal(api.close(), true);
  const standard = store.getItem(key);
  assert.equal(api.previewShip(28), true);
  assert.equal(api.get().standard, true);
  assert.equal(api.get().galleryId, 'ship-28');
  assert.equal(api.settle(api.get().token), true);
  assert.equal(api.next(), true);
  assert.equal(api.settle(api.get().token), true);
  assert.equal(api.close(), true);
  assert.equal(store.getItem(key), standard);
  assert.equal(api.select('ship-63'), true);
  assert.equal(api.get().previewGuaranteed, true);
  assert.equal(api.preview(), true);
  assert.equal(api.get().current, 'ship-63');
});

test('fleet replays use earned five-star copies from saved ownership or legacy history', () => {
  const store = memory();
  const saved = JSON.stringify({ serial: 7, balance: 19, pity: 65, guaranteed: true, standardPity: 38,
    history: ['ship-28'], owned: { 'ship-217': 3, 'ship-141': 1, rifle: 1 } });
  store.setItem(key, saved);
  const { api, rolls } = tab(store);
  for (const id of ['ship-27', 'ship-141', 'rifle', 'missing', null])
    assert.equal(api.playOwned(id), false);
  for (const [input, id, copies] of [[217, 'ship-217', 3], ['ship-28', 'ship-28', 1]]) {
    assert.equal(api.playOwned(input), true);
    const replay = api.get();
    assert.equal(replay.replayOrigin, 'fleet');
    assert.equal(replay.galleryId, replay.current);
    assert.equal(replay.current, id);
    assert.deepEqual([...replay.copies], [copies]);
    assert.equal(api.pull(1), false);
    assert.equal(api.previewShip(27), false);
    assert.equal(api.playOwned(217), false);
    assert.equal(api.skip(), false);
    assert.equal(api.settle(replay.token), true);
    assert.equal(api.closeGallery(), true);
    assert.equal(api.get().replayOrigin, null);
    assert.equal(store.getItem(key), saved);
  }
  rolls([]);
  assert.equal(api.pull(1), true);
  const paid = store.getItem(key);
  assert.equal(api.playOwned(217), false);
  assert.equal(store.getItem(key), paid);
});

test('queued tabs serialize the same banner input and reject stale paid/preview callbacks', async () => {
  let tail = Promise.resolve();
  const locks = {request(name, action) {
    assert.equal(name, key);
    const done = tail.then(action);
    tail = done.catch(() => {});
    return done;
  }};
  const store = memory(), a = tab(store, locks), b = tab(store, locks);
  a.rolls([]);
  b.rolls([]);
  assert.deepEqual(await Promise.all([a.api.pull(10), b.api.pull(10), a.api.preview()]), [true, false, false]);
  assert.equal(snapshot(store).balance, 110);
  assert.equal(snapshot(store).pending.count, 10);
  const opening = b.api.get().token;
  assert.deepEqual(await Promise.all([a.api.skip(), b.api.settle(opening)]), [true, false]);
  assert.equal(snapshot(store).pending.phase, 'result');
});

test('failed storage writes keep the prior wallet and receipt, while denied storage can play in memory', () => {
  const store = memory();
  store.setItem(key, JSON.stringify({balance: 17, pity: 89, guaranteed: true, history: []}));
  const write = store.setItem;
  store.setItem = () => { throw Object.assign(new Error('full'), {name: 'QuotaExceededError'}); };
  const {api, rolls} = tab(store);
  rolls([0, .79]);
  assert.equal(api.pull(1), false);
  assert.equal(api.get().error, 'save');
  assert.equal(api.get().wallet.balance, 17);
  assert.equal(api.get().phase, 'banner');
  store.setItem = write;
  assert.equal(api.pull(1), true);
  assert.equal(api.get().wallet.balance, 16);
  assert.equal(api.get().current, 'ship-28');
  assert.equal(api.get().error, null);
  const blocked = tab({getItem() { throw new Error('denied'); }}).api;
  assert.equal(blocked.get().persistent, false);
  assert.equal(blocked.pull(1), true);
  assert.equal(blocked.get().wallet.balance, 119);
});

test('a zero balance and capped historical copies survive missing optional fields', () => {
  const store = memory();
  store.setItem(key, JSON.stringify({balance: 0, history: Array(180).fill('helmet'), pending: {count: 1}}));
  const {api} = tab(store);
  assert.equal(api.get().wallet.balance, 0);
  assert.equal(api.get().owned.helmet, 180);
  assert.equal(api.pull(1), false);
  const before = store.getItem(key);
  assert.equal(api.preview(), true);
  assert.equal(api.skip(), false);
  assert.equal(api.settle(api.get().token), true);
  assert.equal(api.skip(), true);
  assert.equal(api.close(), true);
  assert.equal(store.getItem(key), before);
  assert.equal(api.refill(), true);
  assert.equal(snapshot(store).owned.helmet, 180);
});

test('write-only permission denial keeps the previously readable wallet in memory', () => {
  const store = memory();
  store.setItem(key, JSON.stringify({balance: 3, pity: 7, history: []}));
  store.setItem = () => { throw Object.assign(new Error('denied'), {name: 'SecurityError'}); };
  const {api, rolls} = tab(store);
  rolls([]);
  assert.equal(api.pull(1), true);
  assert.equal(api.get().wallet.balance, 2);
  assert.equal(api.get().persistent, false);
  assert.equal(api.skip(), true);
  assert.equal(api.close(), true);
  assert.equal(api.get().wallet.balance, 2);
  assert.equal(snapshot(store).balance, 3);
});

function failWrites(store) {
  const set = store.setItem;
  const attempts = [];
  store.setItem = (k, raw) => {
    attempts.push(JSON.parse(raw));
    throw Object.assign(new Error('full'), {name: 'QuotaExceededError'});
  };
  return {attempts, restore: () => { store.setItem = set; }};
}

test('retry commits exactly the original rolled items and does not spend twice', () => {
  for (const useOriginalButton of [true, false]) {
    const store = memory(), {api, rolls} = tab(store);
    rolls([.99, .90, .01]);
    const failing = failWrites(store);
    assert.equal(api.pull(1), false);
    const original = failing.attempts[0];
    assert.equal(original.pending.drops[0], 'ship-28');
    rolls([.01, .01]);
    assert.equal(api.retry(), false);
    assert.deepEqual(failing.attempts[1], original);
    failing.restore();
    assert.equal(useOriginalButton ? api.pull(1) : api.retry(), true);
    assert.deepEqual(snapshot(store), original);
    assert.equal(api.retry(), false);
    assert.equal(api.get().wallet.balance, 119);
  }
});

test('retry resumes the same paid phase and preserves sound changes from this or another tab', () => {
  const store = memory(), a = tab(store);
  a.rolls([.01, .01]);
  a.api.pull(1);
  const open = a.api.get(), b = tab(store);
  const failing = failWrites(store);
  assert.equal(a.api.settle(open.token), false);
  assert.equal(a.api.get().phase, 'opening');
  assert.equal(a.api.sound(false), false);
  failing.restore();
  assert.equal(a.api.sound(false), true);
  assert.equal(a.api.get().error, 'save');
  assert.equal(a.api.sound(true), true);
  assert.equal(b.api.sound(false), true);
  a.notify();
  assert.equal(a.api.get().error, 'save');
  assert.equal(a.api.retry(), true);
  assert.equal(a.api.get().sound, false);
  assert.equal(a.api.get().phase, 'reveal');
  assert.equal(a.api.get().transactionId, open.transactionId);
  assert.deepEqual([...a.api.get().wallet.history], [...open.wallet.history]);
  const failedReady = failWrites(store);
  assert.equal(a.api.settle(a.api.get().token), false);
  failedReady.restore();
  assert.equal(a.api.retry(), true);
  assert.equal(a.api.next(), true);
  const failedArrival = failWrites(store);
  assert.equal(a.api.settle(a.api.get().token), false);
  failedArrival.restore();
  assert.equal(a.api.retry(), true);
  assert.equal(a.api.get().phase, 'result');
  assert.equal(a.api.get().wallet.balance, 119);
});

test('two purchase clicks queued before a write failure share their original rolled receipt', async () => {
  const store = memory(), locks = {request: (_, work) => Promise.resolve().then(work)};
  const {api, rolls} = tab(store, locks);
  rolls([.99, .90, .01, .01, .01]);
  const failing = failWrites(store);
  assert.deepEqual(await Promise.all([api.pull(1), api.pull(1)]), [false, false]);
  assert.equal(failing.attempts.length, 2);
  assert.equal(failing.attempts[0].pending.drops[0], 'ship-28');
  assert.deepEqual(failing.attempts[0], failing.attempts[1]);
  failing.restore();
  assert.equal(await api.retry(), true);
  assert.deepEqual(snapshot(store), failing.attempts[0]);
});

test('stale retry never replaces a changed wallet or a remotely advanced receipt', () => {
  const store = memory();
  store.setItem(key, JSON.stringify({balance: 10, pity: 2, history: []}));
  const a = tab(store), b = tab(store);
  a.rolls([]);
  const failPurchase = failWrites(store);
  assert.equal(a.api.pull(10), false);
  failPurchase.restore();
  assert.equal(b.api.refill(), true); // Banner token is identical, wallet balance is different.
  const refilled = store.getItem(key);
  assert.equal(a.api.retry(), false);
  assert.equal(a.api.get().error, null);
  assert.equal(a.api.get().wallet.balance, 120);
  assert.equal(store.getItem(key), refilled);
  assert.equal(a.api.pull(1), true);
  const open = a.api.get();
  const failProgress = failWrites(store);
  assert.equal(a.api.settle(open.token), false);
  failProgress.restore();
  b.notify();
  assert.equal(b.api.skip(), true);
  const completed = store.getItem(key);
  assert.equal(a.api.retry(), false);
  assert.equal(a.api.get().phase, 'result');
  assert.equal(store.getItem(key), completed);
});
