const CACHE = "ship-wish-resources-v1";
const base = self.registration.scope;
let versions;
function currentVersions() {
  versions ??= fetch(base + "ship-resources.json", { cache: "no-store" })
    .then(response => response.ok ? response.json() : null)
    .then(data => data && new Map(data.files.map(([path, , hash]) => [new URL(path, base).href, hash])))
    .catch(() => null);
  return versions;
}
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

async function rangeResponse(response, header) {
  const content = await response.blob();
  const size = content.size;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  const start = match && match[1] ? Number(match[1]) : Math.max(0, size - Number(match?.[2]));
  const end = match?.[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (!match || (!match[1] && !match[2]) || start > end || start >= size)
    return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
  return new Response(content.slice(start, end + 1), {
    status: 206,
    headers: { "Content-Type": content.type, "Accept-Ranges": "bytes",
      "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
  });
}

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || !url.href.startsWith(base) || url.searchParams.has("shipwish-pack")) return;
  const page = request.mode === "navigate" && ["", "index.html", "fleet-wish.html"].includes(url.pathname.slice(new URL(base).pathname.length));
  const manifest = url.href === base + "ship-resources.json";
  event.respondWith((async () => {
    if (page || manifest) {
      try {
        const fresh = await fetch(request);
        if (fresh.ok || fresh.status < 500) {
          if (page) versions = null;
          return fresh;
        }
      } catch {}
    }
    const saved = await caches.match(page ? base + "fleet-wish.html" : url.href, { cacheName: CACHE });
    if (saved) {
      if (!page && !manifest) {
        const expected = (await currentVersions())?.get(url.href);
        if (expected && saved.headers.get("X-Ship-Revision") !== expected) {
          try {
            const updated = await fetch(request, { cache: "no-cache" });
            if (updated.ok) return updated;
          } catch {}
        }
      }
      return request.headers.has("Range") ? rangeResponse(saved, request.headers.get("Range")) : saved;
    }
    return fetch(request);
  })());
});
