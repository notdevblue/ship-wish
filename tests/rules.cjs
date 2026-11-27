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

test('a ten-pull that rolls only ships adds a vehicle without replacing the ships',()=>{
  const run=game.draw(R.initial(),10,'ship-28',()=>.99);
  assert.equal(run.drops.length,11);
  assert.equal(game.items[run.drops.at(-1)].kind,'ground');
  assert.equal(run.state.pity,10);
  assert.equal(run.state.balance,110);
  assert.equal(run.state.history[0],run.drops.at(-1));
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
