// Browser controller and view. All game transitions go through WishRules.
(() => {
  "use strict";
  const { fleet, pickupIds, community } = WishAssets;
  const {
    items,
    limited,
    draw: drawBatch,
  } = WishRules.create(fleet, pickupIds);
  const storage = () => window.localStorage;
  const $ = (id) => document.getElementById(id);
  const labels = { gear: "FPS 장비", ground: "지상차량", ship: "함선" };
  const colors = ["#9fb1ca", "", "", "#8acbff", "#c3a5ff", "#ffdc8d"];
  const playable = "flight-ready",
    planned = "in-concept";
  const stageName = { [playable]: "플라이트 레디", [planned]: "컨셉" };
  const usd = (n) =>
    n === null ? "가격 미확인" : `$${n.toLocaleString("en-US")}`;
  function tierText(n) {
    return n ? "★".repeat(n) : "미분류";
  }
  const artUrl = (item) =>
    item.art ? "/studies/star-citizen/" + item.art : null;
  let active = limited.values().next().value;
  let state = WishStorage.load(storage, items);
  function update(next) {
    state = next;
    WishStorage.save(storage, state);
    paint();
  }
  function setBanner(featured) {
    if (!limited.has(featured)) return;
    active = featured;
    const row = items[featured];
    $("intro").textContent = `수량 한정 픽업 · ${stageName[row.status]}`;
    $("shipname").textContent = row.name;
    $("shipclass").textContent =
      `${tierText(row.tier)} · ${usd(row.price)}${row.price === null ? "" : " MSRP"}`;
    $("maker").textContent = `PICKUP / ${row.maker.toUpperCase()}`;
    $("hero").src = artUrl(row);
    $("hero").alt = row.name;
    $("pickup").value = featured;
    $("featured").replaceChildren();
    const cards = ["ship-60", "ship-58", "ship-167"];
    for (const id of cards) {
      const item = items[id],
        el = document.createElement("div");
      el.className = "mini";
      const body = document.createElement("div"),
        label = document.createElement("b"),
        meta = document.createElement("span");
      label.textContent = item.name;
      meta.textContent = `${tierText(item.tier)} · ${usd(item.price)}`;
      body.append(label, meta);
      el.append(image(id), body);
      $("featured").append(el);
    }
  }
  function fleetList() {
    const query = $("fleet-filter").value.trim().toLowerCase();
    const status = $("fleet-status").value;
    const rows = fleet.rows.filter(
      (row) =>
        (!status || row.status === status) &&
        `${row.name} ${row.maker} ${row.role}`.toLowerCase().includes(query),
    );
    $("fleet-count").textContent = `${rows.length} / ${fleet.rows.length}`;
    $("fleet-list").replaceChildren(
      ...rows.map((row) => {
        const id = `ship-${row.id}`,
          item = items[id];
        const li = document.createElement("li");
        li.dataset.status = row.status;
        const link = document.createElement("a");
        if (/^[a-z0-9-]+$/.test(row.slug)) {
          link.href =
            "https://api.star-citizen.wiki/api/shipmatrix/vehicles/" + row.slug;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
        }
        link.textContent = row.name;
        const title = document.createElement("div"),
          desc = document.createElement("small"),
          grade = document.createElement("strong");
        desc.textContent = `${stageName[row.status]} · ${row.maker} · ${row.role}${item.limited ? " · 한정 픽업 전용" : ""}${row.art ? "" : " · 아트 미확인"}${row.kind === "equipment" ? " · 추첨 제외" : ""}`;
        grade.textContent = `${tierText(item.tier)} · ${usd(row.price)}`;
        title.append(link, desc);
        li.append(image(id), title, grade);
        return li;
      }),
    );
  }
  function decoratePhoto(img) {
    const box = document.createElement("span");
    box.className = "photo";
    box.append(img);
    const credit = document.createElement("span");
    credit.className = "watermark";
    const logo = document.createElement("img");
    logo.src = community;
    logo.alt = "Made by the Community";
    const text = document.createElement("small");
    text.textContent = "© Cloud Imperium";
    credit.append(logo, text);
    box.append(credit);
    return box;
  }
  function initFleet() {
    for (const id of limited) {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = items[id].name;
      $("pickup").append(option);
    }
    $("pickup").onchange = (event) => setBanner(event.target.value);
    $("fleet-filter").oninput = fleetList;
    $("fleet-status").onchange = fleetList;
    $("fleet-open").onclick = () => {
      fleetList();
      $("fleet-dialog").showModal();
    };
    const credit = decoratePhoto($("hero"));
    credit.classList.add("hero-box");
    document.querySelector(".banner").prepend(credit);
    $("snapshot").textContent = fleet.date;
    setBanner(active);
  }

  function paint() {
    $("balance").textContent = state.balance;
    $("pity").textContent = state.pity;
    $("pity-mode").textContent = state.guaranteed
      ? "다음 5★ 픽업 확정"
      : "반천 · 50/50";
    $("fill").style.width = `${(state.pity / WishRules.pityLimit) * 100}%`;
    $("one").disabled = state.balance < 1;
    $("ten").disabled = state.balance < 10;
  }
  function image(id) {
    const url = artUrl(items[id]);
    if (!url) return document.createElement("span");
    const img = document.createElement("img");
    img.src = url;
    img.alt = "";
    img.loading = "lazy";
    return decoratePhoto(img);
  }
  function draw(count, preview = false) {
    if ($("modal").open) return;
    const result = preview ? { drops: [active] } : drawBatch(state, count, active);
    if (!result) return;
    const { drops } = result;
    if (!preview) update(result.state);
    let best = 3;
    const lead = drops.includes(active) ? active : drops.reduce((a,b) => items[a].tier >= items[b].tier ? a : b);
    $("results").replaceChildren(
      ...drops.map((id, i) => {
        const item = items[id];
        best = Math.max(best, item.tier);
        const el = document.createElement("article");
        el.className = "drop";
        el.dataset.kind = item.kind;
        if (item.status) el.dataset.status = item.status;
        if (item.limited) el.dataset.limited = "true";
        el.style.setProperty("--tier", colors[item.tier]);
        el.style.setProperty("--i", i);
        if (item.art) el.append(image(id));
        else {
          const icon = document.createElement("span");
          icon.className = "glyph";
          icon.textContent = id === "helmet" ? "⬡" : "⊹";
          icon.setAttribute("aria-hidden", "true");
          el.append(icon);
        }
        const tier = document.createElement("small");
        tier.textContent = tierText(item.tier) + " · " + labels[item.kind];
        const name = document.createElement("b");
        name.textContent = item.name;
        el.append(tier, name);
        if (item.status) {
          const detail = document.createElement("small");
          detail.textContent = `${stageName[item.status]} · ${usd(item.price)}`;
          el.append(detail);
        }
        return el;
      }),
    );
    $("result-title").textContent = preview ? "연출 체험 · 티켓 차감 없음" : "기원 결과";
    $("joke").textContent = preview ? "체험 결과는 기록되지 않음" : drops.includes(active)
      ? "한정 픽업 신호 포착!"
      : drops.some((id) => items[id].kind === "ground")
        ? "함선은 몰라도 주차는 가능."
        : "";
    $("modal").showModal();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      reveal();
      return;
    }
    $("reveal").hidden = true;
    $("modal").classList.add("cinematic");
    WishCinema.play({ tier: best, color: colors[best], name: items[lead].name,
      art: artUrl(items[lead]), featured: lead === active, preview, finish: reveal });
  }
  function reveal() {
    WishCinema.stop();
    $("modal").classList.remove("cinematic");
    $("reveal").hidden = false;
    $("result-title").focus();
  }
  function info(history) {
    $("info-title").textContent = history ? "뽑기 기록" : "상세 확률";
    $("log").hidden = !history;
    $("odds").hidden = history;
    if (history) {
      $("records").start = state.history.length;
      $("empty").hidden = state.history.length > 0;
      $("records").replaceChildren(
        ...state.history.map((id) => {
          const li = document.createElement("li");
          li.textContent = `${items[id].name} · ${labels[items[id].kind]}`;
          return li;
        }),
      );
    }
    $("info").showModal();
  }
  function scatter(node, count) {
    for (let n = 1; n <= count; n++) {
      const s = document.createElement("i");
      s.style.cssText = `left:${(n * 37.713) % 100}%;top:${(n * 83.971) % 100}%;width:${n % 13 === 0 ? 2 : 1}px;height:${n % 13 === 0 ? 2 : 1}px;opacity:${0.16 + (n % 7) * 0.1}`;
      node.append(s);
    }
  }
  $("one").onclick = () => draw(1);
  $("ten").onclick = () => draw(10);
  $("skip").onclick = reveal;
  $("preview").onclick = () => draw(1, true);
  $("done").onclick = () => $("modal").close();
  $("modal").addEventListener("cancel", (event) => {
    if (!$("cinema").hidden) {
      event.preventDefault();
      reveal();
    }
  });
  $("rates").onclick = () => info(false);
  $("history").onclick = () => info(true);
  $("refill").onclick = () => {
    update(WishRules.refill(state));
    $("notice").textContent =
      "무료 티켓을 120장까지 충전했어. 천장과 기록은 그대로!";
  };
  $("fleet-close").onclick = () => $("fleet-dialog").close();
  function renderOdds() {
    const sections = [
      ["slot-odds", Object.values(labels), WishRules.baseRates, [], 1],
      [
        "tier-odds",
        WishRules.tiers.map(tierText),
        WishRules.tierRates,
        ["blue", "purple", "gold"],
        0,
      ],
    ];
    for (const [id, names, rates, classes, precision] of sections) {
      $(id).replaceChildren(
        ...names.map((name, i) => {
          const row = document.createElement("div"),
            term = document.createElement("dt"),
            value = document.createElement("dd");
          term.textContent = name;
          if (classes[i]) term.className = classes[i];
          value.textContent = `${rates[i].toFixed(precision)}%`;
          row.append(term, value);
          return row;
        }),
      );
      $(id + "-detail").textContent = names
        .map((name, i) => `${name} ${rates[i]}%`)
        .join(" · ");
    }
    $("pickup-odds").textContent = `${WishRules.pickupRate}%`;
    $("ordinary-five-odds").textContent = `${100 - WishRules.pickupRate}%`;
  }
  initFleet();
  renderOdds();
  scatter(document.querySelector(".scene"), 155);

  paint();
})();
