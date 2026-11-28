(() => {
  "use strict";
  const get = id => document.getElementById(id);
  const dialog = get("resource-dialog"), action = get("resource-action");
  const status = get("resource-status"), progress = get("resource-progress"), amount = get("resource-amount");
  const cacheName = "ship-wish-resources-v1";
  const manifestURL = new URL("ship-resources.json", document.baseURI);
  const mb = bytes => (bytes / 1000000).toLocaleString("ko-KR", { maximumFractionDigits: 1 });
  const activeBytes = new Map();
  let files, cache, remaining = [], stored = 0, total = 0, download, checking;
  const supported = window.isSecureContext && "serviceWorker" in navigator && "caches" in window;

  function render() {
    const received = stored + [...activeBytes.values()].reduce((sum, n) => sum + n, 0);
    progress.max = total || 1;
    progress.value = received;
    amount.textContent = total ? mb(received) + " / " + mb(total) + " MB" : "";
  }

  let painting = false;
  function queueRender() {
    if (painting) return;
    painting = true;
    requestAnimationFrame(() => { painting = false; render(); });
  }

  async function inspect() {
    action.disabled = true;
    if (location.protocol === "file:" || !supported) {
      status.textContent = location.protocol === "file:" ? "이 복사본은 이미 로컬 폴더의 리소스를 사용합니다." : "리소스를 저장하려면 HTTPS 주소로 접속해 주세요.";
      return;
    }
    status.textContent = "저장된 리소스와 용량을 확인하고 있습니다.";
    try {
      const response = await fetch(manifestURL, { cache: "no-store" });
      if (!response.ok) throw new Error();
      files = (await response.json()).files;
      cache = await caches.open(cacheName);
      remaining = [];
      stored = 0;
      total = files.reduce((sum, file) => sum + file[1], 0);
      for (let i = 0; i < files.length; i += 24) {
        const batch = files.slice(i, i + 24);
        const records = await Promise.all(batch.map(([path]) => cache.match(new URL(path, manifestURL))));
        batch.forEach((file, j) => {
          if (records[j]?.headers.get("X-Ship-Revision") === file[2]) stored += file[1];
          else remaining.push(file);
        });
      }
      render();
      action.disabled = !remaining.length;
      action.textContent = remaining.length ? (stored ? "이어서 다운로드" : "다운로드") : "저장 완료";
      status.textContent = remaining.length ? "추가로 받을 용량 " + mb(total - stored) + " MB" : "모든 리소스가 이 기기에 저장되었습니다.";
    } catch {
      files = null;
      status.textContent = "리소스 목록을 읽을 수 없습니다. 연결을 확인하고 다시 시도해 주세요.";
      action.textContent = "다시 확인";
      action.disabled = false;
    }
  }

  async function save(file, signal) {
    const [path, size, revision] = file;
    const url = new URL(path, manifestURL), source = new URL(url);
    source.searchParams.set("shipwish-pack", revision);
    const response = await fetch(source, { cache: "no-store", signal });
    if (response.status !== 200) throw new Error("http");
    const reader = response.body.getReader(), chunks = [];
    let length = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      length += value.length;
      activeBytes.set(path, length);
      queueRender();
    }
    const blob = new Blob(chunks, { type: response.headers.get("Content-Type") || "application/octet-stream" });
    if (length !== size) throw new Error("size");
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
    const actual = Array.from(hash, byte => byte.toString(16).padStart(2, "0")).join("");
    if (actual !== revision) throw new Error("revision");
    if (signal.aborted) throw new DOMException("Paused", "AbortError");
    await cache.put(url, new Response(blob, { headers: {
      "Content-Type": blob.type, "Content-Length": String(size), "X-Ship-Revision": revision,
    } }));
    activeBytes.delete(path);
    stored += size;
    render();
  }

  async function start() {
    const controller = new AbortController();
    download = controller;
    action.textContent = "일시정지";
    status.textContent = "다운로드 중입니다. 이 창을 닫아도 계속 받습니다.";
    let problem;
    try {
      await navigator.serviceWorker.register(new URL("ship-worker.js", document.baseURI));
      await navigator.serviceWorker.ready;
      await cache.put(manifestURL, new Response(JSON.stringify({ files }), { headers: { "Content-Type": "application/json" } }));
      const pending = [...remaining];
      async function worker() {
        try {
          while (pending.length && !controller.signal.aborted) await save(pending.shift(), controller.signal);
        } catch (error) {
          if (!controller.signal.aborted) problem = error;
          controller.abort();
        }
      }
      await Promise.all([worker(), worker(), worker()]);
    } catch (error) { problem = error; }
    activeBytes.clear();
    download = null;
    await check();
    if (problem) status.textContent = problem.name === "QuotaExceededError"
      ? "기기 저장 공간이 부족합니다. 공간을 확보한 뒤 이어받을 수 있습니다."
      : "완료한 파일은 저장했습니다. 연결을 확인한 뒤 이어받아 주세요.";
    else if (controller.signal.aborted && remaining.length) status.textContent = "일시정지했습니다. 완료한 파일은 저장되었습니다.";
  }

  function check() {
    checking ??= inspect().finally(() => { checking = null; });
    return checking;
  }
  get("resource-open").onclick = () => {
    dialog.showModal();
    if (!download) check();
  };
  action.onclick = () => {
    if (download) {
      action.disabled = true;
      download.abort();
    } else if (!files) check();
    else start();
  };
})();
