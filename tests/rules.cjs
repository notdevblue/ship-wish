const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname,'..');
const read = p => fs.readFileSync(path.join(root,p),'utf8');
const {WishRules:R,WishStorage:S} = vm.runInNewContext(read('src/rules.js') + read('src/storage.js') + '\n({WishRules,WishStorage})');
const game = R.create(JSON.parse(read('data/fleet.json')), JSON.parse(read('data/pickups.json')));
const draw = (state,n,id,...rolls) => game.draw(state,n,id,()=>rolls.shift() ?? 0);

test('MSRP floors are inclusive for ships and vehicles, with unpriced pickups still five-star', () => {
  const prices = [null, 119.99, 120, 599.99, 600, 600.01];
  const expected = [0, 3, 4, 4, 5, 5];
  const rows = ['ship', 'ground'].flatMap((kind, group) =>
    prices.map((price, i) => ({id: group * 10 + i, price, kind})));
  rows.push({id: 20, price: null, kind: 'ship'});
  const boundary = R.create({rows}, [20]);
  for (const [index, row] of rows.slice(0, -1).entries())
    assert.equal(boundary.items['ship-' + row.id].tier, expected[index % prices.length]);
  assert.equal(boundary.items['ship-20'].tier, 5);
  assert.deepEqual([...boundary.ordinaryFive], ['ship-4', 'ship-5']);
});

test('hard pity miss and guarantee carry across pickups without mutating the input',()=>{
  const initial={...R.initial(),pity:89};
  const miss=draw(initial,1,'ship-28',0,.8,0);
  assert.equal(initial.pity,89);
  assert.equal(game.items[miss.drops[0]].tier,5);
  assert.equal(game.items[miss.drops[0]].limited,false);
  assert.equal(miss.state.guaranteed,true);
  const win=draw(miss.state,1,'ship-63',.95,.9);
  assert.equal(win.drops[0],'ship-63');
  assert.equal(win.state.guaranteed,false);
  assert.equal(win.state.pity,0);
});

test('each banner draws only from its own pickups and equal standard five-star intervals', () => {
  const expected = Object.keys(game.items).filter(id => {
    const item = game.items[id];
    return item.kind === 'ship' && item.tier === 5 && !game.limited.has(id);
  });
  assert.deepEqual([...game.ordinaryFive], expected);
  assert.ok(expected.length > 0);
  for (const banner of game.banners) {
    const justUnderHalf = draw(R.initial(), 1, banner, .99, .90, .5 - Number.EPSILON);
    assert.equal(justUnderHalf.drops[0], banner);
    for (const [index, id] of expected.entries()) {
      const halfwayThroughInterval = (index + .5) / expected.length;
      const miss = draw(R.initial(), 1, banner, .99, .90, .5, halfwayThroughInterval);
      assert.equal(miss.drops[0], id);
      assert.equal(miss.state.guaranteed, true);
    }
    if (game.pickupPools[banner].length === 1) {
      const win = game.drawFive(banner, true, () => assert.fail('A single guaranteed pickup must not reroll'));
      assert.equal(win.id, banner);
      assert.equal(win.guaranteed, false);
    }
  }
});

test('Idris shares the 50/50 with 80:20 P/M weights on both natural and guaranteed pickups', () => {
  const P = 'ship-28', M = 'ship-27';
  assert.deepEqual(JSON.parse(JSON.stringify(game.pickupPools[P])), [{id: P, weight: 80}, {id: M, weight: 20}]);
  assert.ok(!game.banners.includes(M));
  assert.equal(draw(R.initial(), 1, M), null);
  for (const id of [P, M]) {
    assert.equal(game.items[id].tier, 5);
    assert.equal(game.items[id].limited, true);
    assert.equal(game.ordinaryFive.includes(id), false);
  }
  assert.deepEqual([...game.pickupPools.standard], []);
  for (const banner of game.banners.filter(id => id !== P))
    assert.deepEqual(JSON.parse(JSON.stringify(game.pickupPools[banner])), [{id: banner, weight: 100}]);

  let p = 0, m = 0, misses = 0;
  for (const bucket of [.5 - Number.EPSILON, .5]) {
    for (let index = 0; index < 100; index++) {
      const roll = index / 100;
      const natural = draw(R.initial(), 1, P, .99, .90, bucket, roll);
      const id = natural.drops[0];
      if (id === P) p++;
      else if (id === M) m++;
      else misses++;
      assert.equal(natural.state.guaranteed, bucket >= .5);
      const forced = draw({...R.initial(), pity: 89, guaranteed: true}, 1, P, 0, roll);
      assert.equal(forced.drops[0], roll < .8 ? P : M);
      assert.equal(forced.state.guaranteed, false);
    }
  }
  assert.deepEqual([p, m, misses], [80, 20, 100]);
});

test('a ten-pull that rolls only ships adds a vehicle without replacing the ships',()=>{
  const run=game.draw({...R.initial(),fourPity:9},10,'ship-28',()=>.99);
  assert.equal(run.drops.length,11);
  assert.equal(game.items[run.drops[0]].tier,4);
  assert.ok(run.drops.slice(0,10).every(id => game.items[id].kind === 'ship'));
  assert.equal(game.items[run.drops.at(-1)].kind,'ground');
  assert.equal(run.state.fourPity,9);
  assert.equal(run.state.pity,10);
  assert.equal(run.state.balance,110);
  assert.equal(run.state.history[0],run.drops.at(-1));
});

test('standard five-star rolls cover the ordinary fleet in equal intervals, on natural and 90th-slot draws', () => {
  const banner = R.standardBanner;
  assert.equal(game.ordinaryFive.length, 19);
  for (const [index, id] of game.ordinaryFive.entries()) {
    const choice = (index + .5) / game.ordinaryFive.length;
    const natural = draw(R.initial(), 1, banner, .99, .90, choice);
    const hard = draw({ ...R.initial(), pity: 89, fourPity: 9 }, 1, banner, 0, choice);
    for (const outcome of [natural, hard]) {
      assert.deepEqual([...outcome.drops], [id]);
      assert.equal(outcome.state.guaranteed, false);
      assert.equal(outcome.state.fourPity, 0);
      assert.equal(outcome.state.pity, 0);
      assert.equal(game.limited.has(id), false);
    }
  }
  const ten = draw(R.initial(), 10, banner);
  assert.equal(game.items[ten.drops[9]].tier, 4);
  assert.equal(ten.state.fourPity, 0);
  assert.equal(ten.state.pity, 10);
});

test('ten gear rolls pay out a four-star ship and a vehicle within the ten paid slots', () => {
  const state = {balance: 20, pity: 12, guaranteed: true, history: []}; // Earlier wallets have no fourPity.
  const run = draw(state, 10, 'ship-28');
  assert.equal(run.drops.length, 10);
  assert.ok(run.drops.slice(0, 8).every(id => game.items[id].kind === 'gear'));
  assert.equal(game.items[run.drops[8]].kind, 'ground');
  assert.equal(game.items[run.drops[9]].kind, 'ship');
  assert.equal(game.items[run.drops[9]].tier, 4);
  assert.equal(run.state.balance, 10);
  assert.equal(run.state.pity, 22);
  assert.equal(run.state.fourPity, 0);
  assert.equal(run.state.guaranteed, true);
  assert.deepEqual([...run.state.history], [...run.drops].reverse());
});

test('four-star ground vehicles still advance the ship guarantee across singles and tens', () => {
  let state = R.initial();
  for (let i = 1; i < R.fourPityLimit; i++) {
    const one = draw(state, 1, 'ship-28', .90, 0);
    const vehicle = game.items[one.drops[0]];
    assert.equal(vehicle.kind, 'ground');
    assert.equal(vehicle.tier, 4);
    assert.equal(one.state.fourPity, i);
    state = one.state;
  }
  const ten = draw(state, 10, 'ship-63', ...Array.from({length: 10}, () => [.90, 0]).flat());
  assert.equal(ten.drops.length, 10);
  assert.ok(R.isFourStarShip(game.items[ten.drops[0]]));
  assert.ok(ten.drops.slice(1).every(id => game.items[id].kind === 'ground'));
  assert.equal(ten.state.fourPity, 9);
  const next = draw(ten.state, 1, 'ship-170');
  assert.equal(game.items[next.drops[0]].tier, 4);
  assert.equal(next.state.fourPity, 0);
});

test('a natural four-star restarts the ten-call count at the slot where it appeared', () => {
  const rolls = [...Array(6).fill(0), .99, .7, 0]; // Three gear drops, then a natural four-star.
  const run = draw({...R.initial(), fourPity: 2}, 10, 'ship-28', ...rolls);
  assert.deepEqual([...run.drops].filter(id => R.isFourStarShip(game.items[id])), [run.drops[3]]);
  assert.equal(game.items[run.drops[3]].tier, 4);
  assert.equal(run.state.fourPity, 6);
  assert.equal(run.state.pity, 10);
});

test('natural and hard-pity fives take precedence when both guarantees are due', () => {
  const natural = draw({...R.initial(), fourPity: 9}, 1, 'ship-28', .99, .90, .8, 0);
  assert.equal(game.items[natural.drops[0]].tier, 5);
  assert.equal(game.items[natural.drops[0]].limited, false);
  assert.equal(natural.state.fourPity, 0);
  assert.equal(natural.state.pity, 0);
  assert.equal(natural.state.guaranteed, true);
  const forced = draw({...natural.state, fourPity: 9, pity: 89}, 1, 'ship-63', 0);
  assert.equal(forced.drops[0], 'ship-63');
  assert.equal(forced.state.fourPity, 0);
  assert.equal(forced.state.pity, 0);
  assert.equal(forced.state.guaranteed, false);
});

test('storage migrates earlier counters and retains v3 guarantee; blocked storage is safe',()=>{
  const cache=new Map([['ship-wish/v2',JSON.stringify({balance:99,pity:{'flight-ready':7,'in-concept':12},history:['ship-28','invalid']})]]);
  const store=()=>({getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v)});
  const old=S.load(store,game.items);
  assert.equal(old.balance,99); assert.equal(old.pity,12); assert.equal(old.history.join(','),'ship-28');
  S.save(store,{...old,guaranteed:true});
  assert.equal(S.load(store,game.items).guaranteed,true);
  const denied=()=>{throw new Error('blocked')};
  assert.equal(S.load(denied,game.items).balance,120);
  assert.doesNotThrow(()=>S.save(denied,old));
});
