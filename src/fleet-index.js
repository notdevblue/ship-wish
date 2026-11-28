// Shared catalog descriptions for the banner, receipt and searchable ship index.
const FleetIndex = (() => {
  const byId = (id) => document.getElementById(id);
  const kind = { gear: "FPS 장비", ground: "지상차량", ship: "함선" };
  const stages = { "flight-ready": "플라이트 레디", "in-concept": "컨셉" };
  const catalogRows = new Map();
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
    const price = item.price == null ? "가격 미확인" : dollars.format(item.price) + " MSRP";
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
  function list() {
    const { items } = ShipDraw.get();
    const status = byId("fleet-status").value;
    const query = byId("fleet-filter").value.trim().toLowerCase();
    const rows = WishAssets.fleet.rows.filter(
      (row) =>
        (!status || row.status === status) &&
        [row.name, row.maker, row.role].join(" ").toLowerCase().includes(query),
    );
    byId("fleet-count").textContent = rows.length + " / " + WishAssets.fleet.rows.length;
    byId("fleet-list").replaceChildren(
      ...rows.map((row) => {
        if (catalogRows.has(row.id)) return catalogRows.get(row.id);
        const item = items["ship-" + row.id];
        const li = document.createElement("li");
        li.dataset.status = item.status;
        const body = document.createElement("div");
        const name = document.createElement("a");
        if (/^[a-z0-9-]+$/.test(row.slug)) {
          name.href = "https://api.star-citizen.wiki/api/shipmatrix/vehicles/" + row.slug;
          name.target = "_blank";
          name.rel = "noopener noreferrer";
        }
        name.textContent = row.name;
        const detail = document.createElement("small");
        detail.textContent = [
          row.maker,
          row.role,
          item.limited && "한정 픽업 전용",
          row.kind === "equipment" && "추첨 제외",
        ]
          .filter(Boolean)
          .join(" · ");
        const meta = document.createElement("strong");
        meta.textContent = grade(item.tier) + " · " + description(item);
        body.append(name, detail);
        li.append(thumbnail(item), body, meta);
        catalogRows.set(row.id, li);
        return li;
      }),
    );
  }
  function info(history) {
    byId("info-title").textContent = history ? "뽑기 기록" : "상세 확률";
    byId("log").hidden = !history;
    byId("odds").hidden = history;
    const { wallet, items, banner, standard, ordinaryFive } = ShipDraw.get();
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
        const pickup = items[banner].name;
        byId("current-five-odds").textContent = wallet.guaranteed
          ? `다음 5★는 ${pickup} 확정이에요.`
          : `다음 5★는 ${pickup} ${WishRules.pickupRate}%, 일반 5★ ${100 - WishRules.pickupRate}%예요.`;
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
  byId("fleet-open").onclick = () => {
    list();
    byId("fleet-dialog").showModal();
  };
  byId("fleet-filter").oninput = list;
  byId("fleet-status").onchange = list;
  byId("fleet-close").onclick = () => byId("fleet-dialog").close();
  byId("rates").onclick = () => info(false);
  byId("history").onclick = () => info(true);
  return { kind, description };
})();
