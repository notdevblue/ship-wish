// Shared catalog descriptions for the banner, receipt and searchable ship index.
const FleetIndex = (() => {
  const byId = (id) => document.getElementById(id);
  const kind = { gear: "FPS 장비", ground: "지상차량", ship: "함선" };
  const stages = { "flight-ready": "플라이트 레디", "in-concept": "컨셉" };
  const catalogRows = new Map();
  let replayScrollTop = 0;
  const photos = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) {
          target.src = target.dataset.src;
          photos.unobserve(target);
        }
      }
    },
    { root: byId("fleet-dialog"), rootMargin: "96px 0px" },
  );
  const grade = (n) => (n ? "★".repeat(n) : "미분류");
  const dollars = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  function description(item) {
    const price = item.price == null ? "가격 미확인" : "기록 MSRP " + dollars.format(item.price);
    return [stages[item.status], price].filter(Boolean).join(" · ");
  }
  function thumbnail(item) {
    const frame = document.createElement("span");
    frame.className = "fleet-photo";
    if (item.artUrl) {
      const image = new Image();
      image.alt = "";
      image.dataset.src = item.artUrl;
      photos.observe(image);
      const credit = new Image();
      credit.alt = "Made by the Community";
      credit.className = "community-logo";
      credit.src = WishAssets.community;
      frame.append(image, credit);
    } else {
      frame.classList.add("no-photo");
      frame.textContent = "이미지 미등록";
    }
    return frame;
  }
  function catalogRow(item, id, owned) {
    let li = catalogRows.get(id);
    if (!li) {
      li = document.createElement("li");
      li.dataset.status = item.status;
      const body = document.createElement("div");
      const name = document.createElement("a");
      if (/^[a-z0-9-]+$/.test(item.slug)) {
        name.href = "https://api.star-citizen.wiki/api/shipmatrix/vehicles/" + item.slug;
        name.target = "_blank";
        name.rel = "noopener noreferrer";
      }
      name.textContent = item.name;
      const detail = document.createElement("small");
      detail.textContent = [
        item.maker,
        item.role,
        item.limited && "한정 픽업 전용",
        item.kind === "equipment" && "추첨 제외",
      ].filter(Boolean).join(" · ");
      const meta = document.createElement("strong");
      meta.textContent = grade(item.tier) + " · " + description(item);
      body.append(name, detail);
      li.append(thumbnail(item), body, meta);
      catalogRows.set(id, li);
    }
    if (item.tier === 5 && item.kind === "ship") {
      const replay = li.querySelector("button");
      if (owned && !replay) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "fleet-replay";
        button.dataset.replayShip = id;
        button.textContent = "연출 다시보기";
        button.setAttribute("aria-label", item.name + " 연출 다시보기");
        button.onclick = () => {
          replayScrollTop = byId("fleet-dialog").scrollTop;
        };
        li.append(button);
      } else if (!owned) replay?.remove();
    }
    return li;
  }
  function list() {
    const { items, owned } = ShipDraw.get();
    const container = byId("fleet-list");
    const focused = document.activeElement;
    const focusedRow = focused?.closest("#fleet-list li");
    const status = byId("fleet-status").value;
    const tier = byId("fleet-tier").value;
    const onlyOwned = byId("fleet-owned").checked;
    const query = byId("fleet-filter").value.trim().toLowerCase();
    const rows = [];
    for (const row of WishAssets.fleet.rows) {
      const id = "ship-" + row.id;
      const item = items[id];
      if (
        (status && item.status !== status) ||
        (tier && String(item.tier) !== tier) ||
        (onlyOwned && !owned[id]) ||
        (query && ![item.name, item.maker, item.role].join(" ").toLowerCase().includes(query))
      ) continue;
      rows.push(catalogRow(item, id, owned[id]));
    }
    byId("fleet-count").textContent = rows.length + " / " + WishAssets.fleet.rows.length;
    byId("fleet-empty").hidden = rows.length !== 0;
    if (rows.length !== container.children.length || rows.some((row, i) => container.children[i] !== row))
      container.replaceChildren(...rows);
    if (focusedRow && document.activeElement !== focused) {
      const fallback = focusedRow.isConnected ? focusedRow.querySelector("a") : byId("fleet-owned");
      (focused.isConnected ? focused : fallback).focus({ preventScroll: true });
    }
  }
  function open(previousShipId) {
    const dialog = byId("fleet-dialog");
    list();
    if (!dialog.open) dialog.showModal();
    if (previousShipId) {
      dialog.scrollTop = replayScrollTop;
      catalogRows.get(previousShipId)?.querySelector("button")?.focus({ preventScroll: true });
    }
  }
  function info(history) {
    byId("info-title").textContent = history ? "뽑기 기록" : "상세 확률";
    byId("log").hidden = !history;
    byId("odds").hidden = history;
    const { wallet, items, banner, pickupPools, standard, ordinaryFive } = ShipDraw.get();
    if (history) {
      byId("records").start = wallet.history.length;
      byId("empty").hidden = wallet.history.length > 0;
      byId("records").replaceChildren(
        ...wallet.history.map((id) => {
          const li = document.createElement("li");
          li.textContent = items[id].name + " · " + kind[items[id].kind];
          return li;
        }),
      );
    } else {
      for (const id of ["five-pool-rules", "pity-odds-rules", "preview-odds-rules"])
        byId(id).hidden = standard;
      if (standard) {
        const share = (100 / ordinaryFive.length).toLocaleString("ko-KR", { maximumFractionDigits: 3 });
        byId("current-five-odds").textContent =
          `상시 호출에서 5★가 나오면 일반 함선 ${ordinaryFive.length}척 중 한 척을 균등 추첨해요(각 ${share}%). ` +
          `상시 호출 ${WishRules.pityLimit}회 안에 5★가 보장돼요. 상시의 4★·5★ 보장 횟수는 한정과 별도로 쌓여요. ` +
          "무료 체험에서도 같은 일반 5★ 풀을 사용해요.";
      } else {
        const pool = pickupPools[banner];
        const featured = wallet.guaranteed ? 100 : WishRules.pickupRate;
        const outcomes = pool.map(({ id, weight }) => items[id].name + " " + weight * featured / 100 + "%");
        if (!wallet.guaranteed) outcomes.push("일반 5★ " + (100 - featured) + "%");
        byId("current-five-odds").textContent = wallet.guaranteed && pool.length === 1
          ? `다음 5★는 ${items[banner].name} 확정이에요.`
          : `다음 5★는 ${outcomes.join(", ")}예요.`;
      }
      const list = byId("ordinary-five-list");
      if (!list.childElementCount) {
        byId("ordinary-five-summary").textContent = `일반 5★ 함선 ${ordinaryFive.length}척 보기`;
        list.replaceChildren(...ordinaryFive.map((id) => {
          const li = document.createElement("li");
          li.textContent = items[id].name;
          return li;
        }));
      }
    }
    byId("info").showModal();
  }
  function odds(names, rates) {
    return names.map((name, i) => name + " " + rates[i] + "%").join(" · ");
  }
  byId("slot-odds-detail").textContent = odds(Object.values(kind), WishRules.baseRates);
  byId("tier-odds-detail").textContent = odds(WishRules.tiers.map(grade), WishRules.tierRates);
  byId("pickup-odds").textContent = WishRules.pickupRate + "%";
  const { four, five } = WishRules.minimumPrice;
  byId("price-grades").textContent =
    `3★ $${four} 미만 · 4★ $${four} 이상 $${five} 미만 · 5★ $${five} 이상.`;
  byId("ordinary-five-odds").textContent = 100 - WishRules.pickupRate + "%";
  byId("snapshot").textContent = WishAssets.fleet.date;
  document.querySelector(".banner-credit .community-logo").src = WishAssets.community;
  byId("fleet-open").onclick = () => open();
  byId("fleet-filter").oninput = list;
  byId("fleet-status").onchange = list;
  byId("fleet-tier").onchange = list;
  byId("fleet-owned").onchange = list;
  byId("fleet-close").onclick = () => byId("fleet-dialog").close();
  byId("rates").onclick = () => info(false);
  byId("history").onclick = () => info(true);
  return { kind, description, list, open };
})();
