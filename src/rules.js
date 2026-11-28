// Pure draw engine. It owns tiers, pool membership and every state transition.
const WishRules = (() => {
  const maxTickets = 120,
    pityLimit = 90,
    fourPityLimit = 10,
    historyLimit = 180;
  const baseRates = [85, 10, 5];
  const standardBanner = "standard";
  const minimumPrice = Object.freeze({ four: 120, five: 600 });
  const tiers = [3, 4, 5, 0],
    tierRates = [62, 25, 9, 4],
    pickupRate = 50;
  const gear = {
    rifle: { name: "P4-AR 소총", kind: "gear", tier: 3 },
    pistol: { name: "Coda 권총", kind: "gear", tier: 3 },
    helmet: { name: "탐사 헬멧", kind: "gear", tier: 3 },
  };
  const tierFor = (price) =>
    price == null ? 0 : price >= minimumPrice.five ? 5 : price >= minimumPrice.four ? 4 : 3;
  // Weights are conditional on winning this banner's pickup, including a guaranteed pickup.
  const sharedPickups = {
    "ship-28": [{ id: "ship-28", weight: 80 }, { id: "ship-27", weight: 20 }],
  };
  const isFourStarShip = (item) => item?.kind === "ship" && item.tier >= 4;
  const initial = () => ({
    balance: maxTickets,
    pity: 0,
    fourPity: 0,
    guaranteed: false,
    history: [],
  });
  const refill = (state) => ({ ...state, balance: maxTickets });

  function create(fleet, pickupIds) {
    const items = { ...gear };
    const banners = Object.freeze(pickupIds.map(id => `ship-${id}`));
    const pickupPools = Object.freeze(Object.fromEntries([
      [standardBanner, Object.freeze([])],
      ...banners.map(id => [id, Object.freeze(
        (sharedPickups[id] || [{ id, weight: 100 }]).map(entry => Object.freeze(entry)),
      )]),
    ]));
    const limited = new Set(banners.flatMap(banner => pickupPools[banner].map(entry => entry.id)));
    const ground = [],
      ships = Object.fromEntries(tiers.map((tier) => [tier, []]));
    for (const row of fleet.rows) {
      const id = `ship-${row.id}`,
        isLimited = limited.has(id);
      const tier = isLimited ? 5 : tierFor(row.price);
      items[id] = { ...row, tier, limited: isLimited };
      if (row.kind === "ground") ground.push(id);
      if (row.kind === "ship" && !isLimited) ships[tier].push(id);
    }
    if (!ground.length || tiers.some((tier) => !ships[tier].length) ||
        [...limited].some(id => items[id]?.kind !== "ship"))
      throw new Error("Incomplete draw pool");
    const ordinaryFive = Object.freeze(ships[5]);

    function drawFive(active, guaranteed, random) {
      const pool = pickupPools[active];
      const featured = pool.length > 0;
      if (featured && (guaranteed || random() < pickupRate / 100)) {
        if (pool.length === 1) return { id: pool[0].id, guaranteed: false };
        const roll = random();
        let sum = 0;
        const winner = pool.find(entry => roll < (sum += entry.weight) / 100);
        return { id: winner.id, guaranteed: false };
      }
      const id = ordinaryFive[Math.floor(random() * ordinaryFive.length)];
      return { id, guaranteed: featured };
    }

    function draw(state, count, active, random = Math.random) {
      if (
        ![1, 10].includes(count) ||
        count > state.balance ||
        (active !== standardBanner && !banners.includes(active))
      )
        return null;
      let { pity, fourPity = 0 } = state;
      let guaranteed = active !== standardBanner && state.guaranteed;
      const pick = (values) => values[Math.floor(random() * values.length)];
      const drops = Array.from({ length: count }, () => {
        const r = random();
        let shipTier = null;
        if (++pity === pityLimit) shipTier = 5;
        else if (r >= (baseRates[0] + baseRates[1]) / 100) {
          const roll = random();
          let sum = 0;
          shipTier = tiers[tierRates.findIndex((rate) => roll < (sum += rate) / 100)];
        }
        let id;
        if (shipTier === 5) {
          const five = drawFive(active, guaranteed, random);
          guaranteed = five.guaranteed;
          pity = 0;
          id = five.id;
        } else {
          // A four-star floor applies after testing for natural and forced five-star drops.
          if (fourPity === fourPityLimit - 1) shipTier = 4;
          if (shipTier !== null) id = pick(ships[shipTier]);
          else id = pick(r >= baseRates[0] / 100 ? ground : Object.keys(gear));
        }
        fourPity = isFourStarShip(items[id]) ? 0 : fourPity + 1;
        return id;
      });
      if (count === 10 && !drops.some((id) => items[id].kind === "ground")) {
        const slot = drops.findLastIndex((id) => items[id].kind === "gear");
        if (slot < 0) drops.push(pick(ground));
        else drops[slot] = pick(ground);
      }
      return {
        drops,
        state: {
          balance: state.balance - count,
          pity,
          fourPity,
          guaranteed,
          history: [...drops.slice().reverse(), ...state.history].slice(
            0,
            historyLimit,
          ),
        },
      };
    }
    return { items, banners, pickupPools, limited, ordinaryFive, drawFive, draw };
  }
  return {
    create,
    initial,
    refill,
    maxTickets,
    pityLimit,
    fourPityLimit,
    isFourStarShip,
    historyLimit,
    minimumPrice,
    baseRates,
    tiers,
    tierRates,
    pickupRate,
    standardBanner,
  };
})();
