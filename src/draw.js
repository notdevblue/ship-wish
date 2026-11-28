// Paid draws are recorded once. Presentation, including a free preview, reads that receipt.
(() => {
  "use strict";
  const rules = WishRules.create(WishAssets.fleet, WishAssets.pickupIds);
  const { banners, pickupPools } = rules;
  const limitedShips = Object.freeze([...rules.limited]);
  const items = Object.freeze(
    Object.fromEntries(
      Object.entries(rules.items).map(([id, item]) => [
        id,
        Object.freeze({
          ...item,
          key: id,
          artUrl: item.art ? "studies/star-citizen/" + item.art : null,
        }),
      ]),
    ),
  );
  const options = window.ShipDrawOptions || {};
  let store;
  try {
    store = Object.hasOwn(options, "storage") ? options.storage : window.localStorage;
  } catch {
    store = null;
  }
  let locks;
  try {
    locks = Object.hasOwn(options, "locks") ? options.locks : window.navigator?.locks;
  } catch {
    locks = null;
  }
  let state = WishStorage.read(null, items, banners);
  let volumes = { ...WishStorage.defaultVolumes };
  const unsavedVolumes = {};
  let preview = null,
    previewNumber = 0,
    previewGuaranteed = false,
    failed = null,
    database;

  // Compare only data that a financial or progress write must not overwrite.
  // The mutable sound preference is merged independently when retrying a draw.
  function saveBasis(s) {
    const owned = Object.keys(s.owned)
      .sort()
      .map((id) => [id, s.owned[id]]);
    return JSON.stringify([
      s.serial,
      s.banner,
      s.pickupBanner,
      s.balance,
      s.pity,
      s.fourPity,
      s.guaranteed,
      s.standardPity,
      s.standardFourPity,
      s.history,
      owned,
      s.pending,
    ]);
  }
  function sync() {
    if (!store) return;
    try {
      const updated = WishStorage.read(store, items, banners);
      if (updated.pending || updated.serial !== state.serial || updated.banner !== state.banner)
        preview = null;
      state = updated;
      if (failed && (failed.token !== token() || failed.basis !== saveBasis(state))) failed = null;
    } catch {
      // If read access is withdrawn, keep the last confirmed wallet in this tab.
      store = null;
    }
  }
  function syncVolumes() {
    if (!store) return;
    try {
      volumes = { ...WishStorage.readVolumes(store), ...unsavedVolumes };
    } catch {
      // Keep this tab's mix if the browser withdraws storage access.
    }
  }
  function updateVolumes(changes) {
    const changed = Object.keys(changes).some(channel => volumes[channel] !== changes[channel]);
    Object.assign(volumes, changes);
    // Apply the fader in memory even when storage is full. Retry its latest value on the next edit.
    if (store) {
      for (const [channel, value] of Object.entries({ ...unsavedVolumes, ...changes })) {
        try {
          store.setItem(WishStorage.volumeKeys[channel], String(value));
          delete unsavedVolumes[channel];
        } catch {
          unsavedVolumes[channel] = value;
        }
      }
    }
    if (changed) paint();
    return changed;
  }
  function transactionId() {
    return preview ? "preview-" + previewNumber : state.serial;
  }
  function token() {
    const p = preview || state.pending;
    return [transactionId(), state.banner, p?.phase || "banner", p?.index || 0].join("/");
  }
  function canSkip(p) {
    if (!p || p.phase === "result") return false;
    return p.phase !== "reveal" || p.ready || p.tiers[p.index] !== 5;
  }
  function itemsForReceipt(p) {
    if (!p || p.drops.every((id, i) => items[id].tier === p.tiers[i])) return items;
    const shown = { ...items };
    p.drops.forEach((id, i) => {
      if (items[id].tier !== p.tiers[i])
        shown[id] = Object.freeze({ ...items[id], tier: p.tiers[i] });
    });
    return Object.freeze(shown);
  }
  function activeWallet() {
    const standard = state.banner === WishRules.standardBanner;
    return {
      balance: state.balance,
      pity: standard ? state.standardPity : state.pity,
      fourPity: standard ? state.standardFourPity : state.fourPity,
      guaranteed: !standard && state.guaranteed,
      history: [...state.history],
    };
  }
  function get() {
    const p = preview || state.pending;
    return {
      phase: p?.phase || "banner",
      banner: state.banner,
      standard: state.banner === WishRules.standardBanner,
      pickupBanner: state.pickupBanner,
      banners,
      pickupPools,
      limitedShips,
      pickupIds: p ? [...p.pickupIds] : pickupPools[state.banner].map(entry => entry.id),
      ordinaryFive: rules.ordinaryFive,
      items: itemsForReceipt(p),
      wallet: activeWallet(),
      owned: { ...state.owned },
      serial: state.serial,
      transactionId: p ? transactionId() : null,
      count: p?.count || 0,
      drops: p ? [...p.drops] : [],
      copies: p ? [...p.copies] : [],
      index: p?.index || 0,
      current: p ? p.drops[p.index] : null,
      ready: p?.ready === true,
      canSkip: canSkip(p),
      token: token(),
      sound: state.sound,
      volumes: { ...volumes },
      persistent: !!store,
      error: failed ? "save" : null,
      preview: !!preview,
      previewGuaranteed: state.banner !== WishRules.standardBanner && previewGuaranteed,
      galleryId: preview?.replayOrigin ? preview.drops[0] : null,
      replayOrigin: preview?.replayOrigin || null,
    };
  }
  function paint() {
    if (typeof window.drawView === "function") window.drawView(get());
  }
  function saveFailed(action, purchaseCount = 0, preference = false) {
    failed = { action, purchaseCount, preference, basis: saveBasis(state), token: token() };
    paint();
    return false;
  }
  function commit(next, preference = false) {
    if (store) {
      try {
        store.setItem(WishStorage.key, JSON.stringify(next));
      } catch (error) {
        if (error.name === "SecurityError" || error.name === "NotAllowedError") store = null;
        else {
          // A preference write must not replace the unpaid draw or unfinished reveal awaiting retry.
          if (preference && failed && !failed.preference) return false;
          const purchaseCount = next.serial !== state.serial ? next.pending.count : 0;
          return saveFailed(
            () => commit({ ...next, sound: preference ? next.sound : state.sound }, preference),
            purchaseCount,
            preference,
          );
        }
      }
    }
    state = next;
    if (!preference || failed?.preference) failed = null;
    paint();
    return true;
  }

  // A read/write IndexedDB transaction also serializes tabs on origins without Web Locks.
  function fallbackLock(work, onFailure) {
    if (Object.hasOwn(options, "locks")) return work();
    if (!database) {
      database = new Promise((resolve) => {
        try {
          const request = window.indexedDB.open("ship-wish/coordination", 1);
          request.onupgradeneeded = () => request.result.createObjectStore("writer");
          request.onsuccess = () => {
            const db = request.result;
            db.onversionchange = () => {
              db.close();
              database = undefined;
            };
            resolve(db);
          };
          request.onerror = request.onblocked = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
    }
    return database.then((db) => {
      if (!db) return work();
      return new Promise((resolve, reject) => {
        let read;
        try {
          read = db.transaction("writer", "readwrite").objectStore("writer").get("v3");
        } catch {
          database = undefined;
          resolve(onFailure());
          return;
        }
        read.onsuccess = () => {
          try {
            resolve(work());
          } catch (error) {
            reject(error);
          }
        };
        read.onerror = () => resolve(onFailure());
      });
    });
  }
  function edit(work, expected = token()) {
    const apply = () => {
      sync();
      if (token() !== expected) {
        paint();
        return false;
      }
      return work();
    };
    // If acquiring the lock itself failed, work has never run (including its RNG).
    const onLockFailure = () => (failed ? false : saveFailed(apply));
    if (!store) return apply();
    if (!locks?.request) return fallbackLock(apply, onLockFailure);
    let entered = false;
    return Promise.resolve()
      .then(() =>
        locks.request(WishStorage.key, () => {
          entered = true;
          return apply();
        }),
      )
      .catch((error) => {
        if (entered) throw error;
        return fallbackLock(apply, onLockFailure);
      });
  }
  function advance(update, expected) {
    return edit(() => {
      const active = preview || state.pending;
      if (!active) return false;
      const next = update(active);
      if (next === undefined) return false;
      if (!preview) return commit({ ...state, pending: next });
      preview = next;
      failed = null;
      paint();
      return true;
    }, expected);
  }
  function retry() {
    const attempt = failed;
    if (!attempt) return false;
    return edit(() => {
      if (failed === attempt) {
        failed = null;
        const applied = attempt.action();
        if (!applied && !failed) paint();
        return applied;
      }
      paint();
      return false;
    }, attempt.token);
  }
  function receipt(count, drops, copies, phase) {
    const tiers = drops.map((id) => items[id].tier);
    const pickupIds = pickupPools[state.banner].map(entry => entry.id);
    return { count, drops, copies, tiers, pickupIds, banner: state.banner, index: 0, phase, ready: false };
  }
  function beginPreview(id, replayOrigin = null) {
    const owned = state.owned[id] || 0;
    const copies = replayOrigin === "fleet" ? owned : owned + 1;
    previewNumber++;
    preview = { ...receipt(1, [id], [copies], "reveal"), replayOrigin };
    paint();
    return true;
  }

  function replayShip(id, origin) {
    const ship = typeof id === "number" ? "ship-" + id : id;
    return edit(() => {
      if (state.pending || preview || failed || typeof ship !== "string" ||
          items[ship]?.kind !== "ship" || items[ship].tier !== 5) return false;
      if (origin === "fleet" && !state.owned[ship]) return false;
      return beginPreview(ship, origin);
    });
  }

  sync();
  syncVolumes();
  window.ShipDraw = Object.freeze({
    get,
    retry,
    select(id) {
      const banner = typeof id === "number" ? "ship-" + id : id;
      return edit(
        () =>
          !preview &&
          !state.pending &&
          (banner === WishRules.standardBanner || banners.includes(banner)) &&
          banner !== state.banner &&
          commit({ ...state, banner, pickupBanner: banner === WishRules.standardBanner ? state.pickupBanner : banner }),
      );
    },
    pull(count) {
      if (count && failed?.purchaseCount === count) return retry();
      return edit(() => {
        if (preview || state.pending) return false;
        // A rapid second click may already be waiting for the first click's lock.
        if (count && failed?.purchaseCount === count) return failed.action();
        const result = rules.draw(activeWallet(), count, state.banner, options.random || Math.random);
        if (!result) return false;
        const { balance, history, pity, fourPity, guaranteed } = result.state;
        const progress = state.banner === WishRules.standardBanner
          ? { standardPity: pity, standardFourPity: fourPity }
          : { pity, fourPity, guaranteed };
        const owned = { ...state.owned };
        const copies = result.drops.map((id) => (owned[id] = (owned[id] || 0) + 1));
        return commit({
          ...state,
          ...progress,
          balance,
          history,
          owned,
          serial: state.serial + 1,
          pending: receipt(count, result.drops, copies, "opening"),
        });
      });
    },
    preview() {
      return edit(() => {
        if (state.pending || preview || failed) return false;
        const five = rules.drawFive(state.banner, previewGuaranteed, options.random || Math.random);
        if (state.banner !== WishRules.standardBanner) previewGuaranteed = five.guaranteed;
        return beginPreview(five.id);
      });
    },
    previewShip(id) {
      return replayShip(id, "gallery");
    },
    playOwned(id) {
      return replayShip(id, "fleet");
    },
    closeGallery() {
      return advance((p) => p.replayOrigin ? null : undefined);
    },
    settle(expected) {
      if (typeof expected !== "string") return false;
      return advance((p) => {
        if (p.phase === "opening") return { ...p, phase: "reveal", ready: false };
        if (p.phase === "reveal" && !p.ready) return { ...p, ready: true };
        if (p.phase === "landing") return { ...p, phase: "result", ready: true };
      }, expected);
    },
    next() {
      return advance((p) => {
        if (p.phase !== "reveal" || !p.ready) return;
        if (p.index + 1 === p.drops.length) return { ...p, phase: "landing", ready: false };
        return { ...p, index: p.index + 1, ready: false };
      });
    },
    skip() {
      // A press made during the five-star film must stay blocked even if a
      // queued settlement reveals the name before this tab acquires the lock.
      const allowedAtPress = canSkip(preview || state.pending);
      return advance((p) => {
        if (!allowedAtPress || !canSkip(p)) return;
        const first = p.phase === "opening" ? 0 : p.index + 1;
        const index = p.tiers.indexOf(5, first);
        if (index !== -1) return { ...p, phase: "reveal", index, ready: false };
        return { ...p, phase: "result", index: p.drops.length - 1, ready: true };
      });
    },
    close() {
      return advance((p) => (p.phase === "result" ? null : undefined));
    },
    sound(enabled) {
      return edit(() => {
        const sound = enabled === undefined ? !state.sound : enabled === true;
        return sound !== state.sound && commit({ ...state, sound }, true);
      });
    },
    setVolume(channel, value) {
      if (!Object.hasOwn(WishStorage.defaultVolumes, channel) ||
          !Number.isInteger(value) || value < 0 || value > 100) return false;
      return updateVolumes({ [channel]: value });
    },
    resetVolumes() {
      return updateVolumes(WishStorage.defaultVolumes);
    },
    refill() {
      return edit(
        () =>
          !preview &&
          !state.pending &&
          state.balance < WishRules.maxTickets &&
          commit(WishRules.refill(state)),
      );
    },
  });
  window.addEventListener("storage", (event) => {
    if (event.key === null) {
      for (const channel of Object.keys(unsavedVolumes)) delete unsavedVolumes[channel];
      syncVolumes();
    }
    const channel = Object.keys(WishStorage.volumeKeys).find(name => WishStorage.volumeKeys[name] === event.key);
    if (channel) {
      delete unsavedVolumes[channel];
      syncVolumes();
      paint();
      return;
    }
    if (
      store &&
      [null, WishStorage.key, WishStorage.legacyKey, WishStorage.soundKey].includes(event.key)
    ) {
      sync();
      paint();
    }
  });
  paint();
})();
