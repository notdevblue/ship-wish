// Storage adapter: keep existing public saves and migrate the earlier split counters.
const WishStorage = (() => {
  const key = "ship-wish/v3";
  const validPity = (n) =>
    Number.isInteger(n) && n >= 0 && n < WishRules.pityLimit;
  function load(storage, items) {
    try {
      const current = storage().getItem(key);
      const value = JSON.parse(current ?? storage().getItem("ship-wish/v2"));
      if (!current && value?.pity) {
        const split = [value.pity["flight-ready"], value.pity["in-concept"]];
        if (split.every(validPity)) value.pity = Math.max(...split);
      }
      if (
        value &&
        Number.isInteger(value.balance) &&
        value.balance >= 0 &&
        value.balance <= WishRules.maxTickets &&
        validPity(value.pity) &&
        Array.isArray(value.history)
      ) {
        return {
          balance: value.balance,
          pity: value.pity,
          guaranteed: value.guaranteed === true,
          history: value.history
            .filter((id) => typeof id === "string" && Object.hasOwn(items, id))
            .slice(0, WishRules.historyLimit),
        };
      }
    } catch {}
    return WishRules.initial();
  }
  function save(storage, state) {
    try {
      storage().setItem(key, JSON.stringify(state));
    } catch {}
  }
  return { load, save };
})();
