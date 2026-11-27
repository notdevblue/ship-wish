// The reveal is a view of a single, already paid WishRules transaction.
(() => {
  "use strict";
  const {fleet, pickupIds} = window.ShipDrawData;
  const rules = WishRules.create(fleet, pickupIds);
  const banners = Object.freeze([...rules.limited]);
  const items = Object.freeze(Object.fromEntries(
    Object.entries(rules.items).map(([key, item]) => [
      key, Object.freeze({...item, key, artUrl: item.art ? "../../../studies/star-citizen/" + item.art : null})
    ])
  ));
  const options = window.ShipDrawOptions || {};
  const random = options.random || Math.random;
  const key = "ship-wish/playable-draw/v1";
  const validItem = id => Object.hasOwn(items, id);
  const integer = (v, low, high = Number.MAX_SAFE_INTEGER) =>
    Number.isSafeInteger(v) && v >= low && v <= high;

  function fresh() {
    return {wallet: WishRules.initial(), owned: {}, banner: banners[0], serial: 0, sound: true, pending: null};
  }

  // The wallet, inventory and pending receipt are stored in a single atomic record.
  function restore(raw) {
    if (!raw) return fresh();
    const data = JSON.parse(raw);
    const wallet = data.wallet;
    if (!wallet || !integer(wallet.balance, 0, WishRules.maxTickets) ||
        !integer(wallet.pity, 0, WishRules.pityLimit - 1) || !Array.isArray(wallet.history)) {
      return fresh();
    }
    const state = fresh();
    state.wallet = {balance: wallet.balance, pity: wallet.pity, guaranteed: wallet.guaranteed === true,
      history: wallet.history.filter(validItem).slice(0, WishRules.historyLimit)};
    if (rules.limited.has(data.banner)) state.banner = data.banner;
    if (integer(data.serial, 0)) state.serial = data.serial;
    state.sound = data.sound !== false;
    state.owned = Object.fromEntries(Object.entries(data.owned || {}).filter(
      ([id, amount]) => validItem(id) && integer(amount, 1)
    ));
    const receipt = data.pending;
    if (!receipt || ![1, 10].includes(receipt.count) || !Array.isArray(receipt.drops) ||
        ![receipt.count, ...(receipt.count === 10 ? [11] : [])].includes(receipt.drops.length) ||
        !receipt.drops.every(validItem) || !Array.isArray(receipt.copies) ||
        receipt.copies.length !== receipt.drops.length || !receipt.copies.every(v => integer(v, 1)) ||
        !rules.limited.has(receipt.banner)) return state;
    const phases = ["opening", "reveal", "landing", "result"];
    const known = phases.includes(receipt.phase) && integer(receipt.index, 0, receipt.drops.length - 1);
    state.pending = {...receipt, phase: known ? receipt.phase : "result",
      index: known ? receipt.index : receipt.drops.length - 1, ready: known && receipt.ready === true};
    state.banner = receipt.banner;
    return state;
  }

  let storage;
  try {
    storage = Object.hasOwn(options, "storage") ? options.storage : window.localStorage;
    storage?.getItem(key);
  } catch {
    storage = null;
  }
  let state = fresh();
  let saveError = null;
  function sync() {
    if (!storage) return;
    let raw;
    try {
      raw = storage.getItem(key);
    } catch {
      storage = null;
      return;
    }
    try {
      state = restore(raw);
    } catch {
      state = fresh();
    }
  }
  sync();

  function token(value) {
    const receipt = value.pending;
    return [value.serial, value.banner, receipt?.phase || "banner", receipt?.index || 0].join("/");
  }
  function get() {
    const {pending, wallet} = state;
    return {
      phase: pending?.phase || "banner", banner: state.banner, banners, items,
      wallet: {...wallet, history: [...wallet.history]},
      serial: state.serial, transactionId: pending ? state.serial : null,
      drops: pending ? [...pending.drops] : [], copies: pending ? [...pending.copies] : [],
      count: pending?.count || 0, index: pending?.index || 0,
      current: pending ? pending.drops[pending.index] : null,
      ready: pending?.ready === true, token: token(state), sound: state.sound,
      persistent: !!storage, error: saveError
    };
  }
  function paint() {
    if (typeof window.drawView === "function") window.drawView(get());
  }
  function edit(change, expectedToken = token(state)) {
    const apply = () => {
      const previousToken = token(state);
      sync();
      // Late animation callbacks, repeated taps and stale views in other tabs cannot advance this receipt.
      const next = token(state) === expectedToken ? change(state) : null;
      if (!next) {
        if (token(state) !== previousToken) paint();
        return false;
      }
      try {
        if (storage) storage.setItem(key, JSON.stringify(next));
      } catch {
        saveError = "save";
        paint();
        return false;
      }
      state = next;
      saveError = null;
      paint();
      return true;
    };
    const locks = Object.hasOwn(options, "locks") ? options.locks : window.navigator?.locks;
    return storage && locks?.request ? locks.request(key, apply) : apply();
  }
  function pendingChange(s, update) {
    return {...s, pending: {...s.pending, ...update}};
  }

  window.ShipDraw = Object.freeze({
    get,
    select(id) {
      const banner = typeof id === "number" ? "ship-" + id : id;
      return edit(s => !s.pending && rules.limited.has(banner) && s.banner !== banner ? {...s, banner} : null);
    },
    pull(count) {
      return edit(s => {
        if (s.pending) return null;
        const result = rules.draw(s.wallet, count, s.banner, random);
        if (!result) return null;
        const owned = {...s.owned};
        const copies = result.drops.map(id => (owned[id] = (owned[id] || 0) + 1));
        return {...s, wallet: result.state, owned, serial: s.serial + 1,
          pending: {count, banner: s.banner, drops: result.drops, copies, index: 0, phase: "opening", ready: false}};
      });
    },
    settle(expectedToken) {
      if (typeof expectedToken !== "string") return false;
      return edit(s => {
        switch (s.pending?.phase) {
          case "opening": return pendingChange(s, {phase: "reveal", ready: false});
          case "reveal": return s.pending.ready ? null : pendingChange(s, {ready: true});
          case "landing": return pendingChange(s, {phase: "result", ready: true});
          default: return null;
        }
      }, expectedToken);
    },
    next() {
      return edit(s => {
        const p = s.pending;
        if (p?.phase !== "reveal" || !p.ready) return null;
        return p.index === p.drops.length - 1
          ? pendingChange(s, {phase: "landing", ready: false})
          : pendingChange(s, {index: p.index + 1, ready: false});
      });
    },
    skip() {
      return edit(s => s.pending && s.pending.phase !== "result"
        ? pendingChange(s, {phase: "result", ready: true, index: s.pending.drops.length - 1}) : null);
    },
    close() {
      return edit(s => s.pending?.phase === "result" ? {...s, pending: null} : null);
    },
    sound(enabled) {
      const sound = enabled === undefined ? !state.sound : enabled === true;
      return edit(s => s.sound === sound ? null : {...s, sound});
    },
    refill() {
      return edit(s => !s.pending && s.wallet.balance < WishRules.maxTickets
        ? {...s, wallet: WishRules.refill(s.wallet)} : null);
    }
  });

  window.addEventListener("storage", event => {
    if (storage && (event.key === key || event.key === null)) {
      sync();
      paint();
    }
  });
  paint();
})();
