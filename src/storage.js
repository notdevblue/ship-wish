// The wallet and its paid receipt share the public v3 key, so they commit together.
const WishStorage = (() => {
  const key = "ship-wish/v3";
  const legacyKey = "ship-wish/v2";
  const soundKey = "ship-wish/sound";
  const defaultVolumes = Object.freeze({ master: 100, ambience: 100, effects: 100, cinematic: 100 });
  // Separate keys let two tabs move different faders without rewriting each other's values or a paid receipt.
  const volumeKeys = Object.freeze(Object.fromEntries(
    Object.keys(defaultVolumes).map(channel => [channel, "ship-wish/volume/" + channel]),
  ));
  const integer = (n, min, max = Number.MAX_SAFE_INTEGER) =>
    Number.isSafeInteger(n) && n >= min && n <= max;

  function parse(raw) {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function readVolumes(store) {
    const volumes = { ...defaultVolumes };
    if (store) {
      for (const [channel, key] of Object.entries(volumeKeys)) {
        const value = parse(store.getItem(key));
        if (integer(value, 0, 100)) volumes[channel] = value;
      }
    }
    return volumes;
  }

  // Receipts saved before grades were recorded were awarded at the original MSRP thresholds.
  function originalTier(item) {
    if (item.kind === "gear" || item.limited || item.price == null) return item.tier;
    return item.price >= 300 ? 5 : item.price >= 100 ? 4 : 3;
  }

  function restoreReceipt(value, items, banners) {
    if (!value || ![1, 10].includes(value.count) ||
        (value.banner !== WishRules.standardBanner && !banners.includes(value.banner))) return null;
    const { count, drops, copies } = value;
    if (
      !Array.isArray(drops) ||
      !(drops.length === count || (count === 10 && drops.length === 11)) ||
      !drops.every((id) => typeof id === "string" && Object.hasOwn(items, id)) ||
      !Array.isArray(copies) ||
      copies.length !== drops.length ||
      !copies.every((n) => integer(n, 1))
    )
      return null;
    const validProgress =
      ["opening", "reveal", "landing", "result"].includes(value.phase) &&
      integer(value.index, 0, drops.length - 1);
    // The old Idris banner featured only P. Keep M's original off-banner status on unfinished receipts.
    const legacyPickupIds = value.banner === WishRules.standardBanner ? [] : [value.banner];
    const pickupIds = Array.isArray(value.pickupIds) &&
      value.pickupIds.every(id => typeof id === "string" && items[id]?.kind === "ship")
      ? value.pickupIds : legacyPickupIds;
    return {
      count,
      drops,
      copies,
      tiers: drops.map((id, i) => {
        if (value.tiers === undefined) return originalTier(items[id]);
        const saved = value.tiers?.[i];
        return WishRules.tiers.includes(saved) ? saved : items[id].tier;
      }),
      pickupIds,
      banner: value.banner,
      index: validProgress ? value.index : drops.length - 1,
      phase: validProgress ? value.phase : "result",
      ready: validProgress ? value.ready === true : true,
    };
  }

  // Older wallets list rewards newest first, including free eleventh-slot vehicles.
  function recoverFourPity(history, pending, items) {
    const receipt = pending?.drops;
    const receiptSize = receipt?.every((id, i) => id === history[receipt.length - 1 - i])
      ? receipt.length
      : 0;
    let misses = 0;
    for (let i = 0; i < history.length && misses < WishRules.fourPityLimit - 1; i++) {
      const item = items[history[i]];
      // Missing counters predate the new grades. Keep their original reset point.
      if (item.kind === "ship" && originalTier(item) >= 4) break;
      if (item.kind === "ground") {
        if (i === 0 && receiptSize === 11) continue;
        // Closed legacy receipts have no slot markers. A vehicle after ten ships may be a bonus.
        if (
          i >= receiptSize &&
          i + 10 < history.length &&
          history.slice(i + 1, i + 11).every((id) => items[id].kind === "ship")
        )
          continue;
      }
      misses++;
    }
    return misses;
  }

  function read(store, items, banners = []) {
    const current = store && parse(store.getItem(key));
    const old = !current && store && parse(store.getItem(legacyKey));
    const data = current || old || {};
    let pity = data.pity;
    if (old && typeof pity === "object" && pity) {
      const counters = [pity["flight-ready"], pity["in-concept"]].filter((n) =>
        integer(n, 0, WishRules.pityLimit - 1),
      );
      pity = Math.max(0, ...counters);
    }
    const history = Array.isArray(data.history)
      ? data.history
          .filter((id) => typeof id === "string" && Object.hasOwn(items, id))
          .slice(0, WishRules.historyLimit)
      : [];
    const owned = {};
    for (const id of history) owned[id] = (owned[id] || 0) + 1;
    for (const [id, count] of Object.entries(data.owned || {})) {
      if (Object.hasOwn(items, id) && integer(count, 1)) owned[id] = Math.max(owned[id] || 0, count);
    }
    const pending = restoreReceipt(data.pending, items, banners);
    const selected = pending?.banner || data.banner;
    const pickupBanner = banners.includes(selected) ? selected :
      banners.includes(data.pickupBanner) ? data.pickupBanner : banners[0];
    const sound = typeof data.sound === "boolean" ? data.sound : store?.getItem(soundKey) !== "off";
    return {
      balance: integer(data.balance, 0, WishRules.maxTickets) ? data.balance : WishRules.maxTickets,
      pity: integer(pity, 0, WishRules.pityLimit - 1) ? pity : 0,
      fourPity: integer(data.fourPity, 0, WishRules.fourPityLimit - 1)
        ? data.fourPity
        : recoverFourPity(history, pending, items),
      guaranteed: data.guaranteed === true,
      standardPity: integer(data.standardPity, 0, WishRules.pityLimit - 1) ? data.standardPity : 0,
      standardFourPity: integer(data.standardFourPity, 0, WishRules.fourPityLimit - 1)
        ? data.standardFourPity : 0,
      history,
      owned,
      pending,
      sound,
      banner: selected === WishRules.standardBanner ? selected : pickupBanner,
      pickupBanner,
      serial: integer(data.serial, 0) ? data.serial : 0,
    };
  }

  // Keep the original storage adapter contract for existing public callers.
  function load(storage, items, banners) {
    try {
      return read(storage(), items, banners);
    } catch {
      return read(null, items, banners);
    }
  }
  function save(storage, state) {
    try {
      storage().setItem(key, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }
  return { key, legacyKey, soundKey, defaultVolumes, volumeKeys, readVolumes, load, save, read };
})();
