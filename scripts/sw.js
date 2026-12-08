const manifest = /* BUILD_MANIFEST */ null;
const { version, core, arcade, arcadeBytes } = manifest;
const coreCache = "poem-core-" + version;
const gameCache = "poem-arcade-" + version;
const publicCache = "poem-public-v1";
const corePaths = new Set(core);
const packPaths = new Set(arcade);
const packMarker = "/__arcade_downloaded__";
const publicPath = "/api/content/public";
let packOperation = Promise.resolve();

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(coreCache)
      .then((cache) =>
        cache.addAll(
          core.map((path) => new Request(path, { cache: "reload" })),
        ),
      ),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      const older = names.filter(
        (name) => name.startsWith("poem-core-") && name !== coreCache,
      );
      const keep = older.at(-1);
      if (keep && arcade.length) {
        const oldGame = await caches.open(
          keep.replace("poem-core-", "poem-arcade-"),
        );
        if (await oldGame.match(packMarker))
          await downloadArcade().catch(() => {});
      }
      const allowed = new Set([
        publicCache,
        coreCache,
        gameCache,
        keep,
        keep?.replace("poem-core-", "poem-arcade-"),
      ]);
      await Promise.all(
        names
          .filter((name) => name.startsWith("poem-") && !allowed.has(name))
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});
function respondCore(request) {
  return caches
    .open(coreCache)
    .then(
      async (cache) =>
        (await cache.match(request, {
          ignoreSearch: true,
          ignoreVary: true,
        })) ?? fetch(request),
    );
}
function allowedPublic(url, request) {
  return (
    url.pathname === publicPath &&
    request.credentials === "omit" &&
    !request.headers.has("Authorization") &&
    [...url.searchParams.keys()].every((key) => key === "offset") &&
    /^\d{0,3}$/.test(url.searchParams.get("offset") ?? "")
  );
}
async function readsPublic(request) {
  const cache = await caches.open(publicCache);
  try {
    const response = await fetch(request);
    if (
      response.ok &&
      response.headers.get("content-type")?.includes("application/json") &&
      response.headers.get("cache-control")?.includes("public")
    ) {
      await cache.put(request, response.clone()).catch(() => {});
    } else if (response.status >= 500) {
      return (await cache.match(request)) ?? response;
    }
    return response;
  } catch (error) {
    const previous = await cache.match(request);
    if (previous) return previous;
    throw error;
  }
}
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (allowedPublic(url, request)) {
    event.respondWith(readsPublic(request));
    return;
  }
  if (
    url.pathname === "/studio" ||
    url.pathname.startsWith("/studio/") ||
    url.pathname.startsWith("/api/")
  )
    return;
  if (packPaths.has(url.pathname)) {
    event.respondWith(
      caches
        .open(gameCache)
        .then(
          async (cache) =>
            (await cache.match(request, {
              ignoreSearch: true,
              ignoreVary: true,
            })) ?? fetch(request),
        ),
    );
    return;
  }
  if (request.mode === "navigate") {
    if (url.pathname === "/" || url.pathname === "/index.html")
      event.respondWith(respondCore("/"));
    else
      event.respondWith(
        fetch(request).catch(() =>
          caches.open(coreCache).then((cache) => cache.match("/offline.html")),
        ),
      );
    return;
  }
  if (corePaths.has(url.pathname)) event.respondWith(respondCore(request));
});
async function downloadArcade() {
  if (!arcade.length) return;
  const target = await caches.open(gameCache);
  await target.addAll(
    arcade.map((path) => new Request(path, { cache: "reload" })),
  );
  await target.put(packMarker, new Response("ready"));
}
self.addEventListener("message", (event) => {
  if (
    !event.source ||
    new URL(event.source.url).origin !== self.location.origin
  )
    return;
  const type = event.data?.type;
  if (type === "activateUpdate") {
    event.waitUntil(self.skipWaiting());
    return;
  }
  if (!["downloadArcade", "removeArcade", "arcadeStatus"].includes(type))
    return;
  const reply = event.ports[0];
  const operation = packOperation.then(async () => {
    if (type === "downloadArcade") await downloadArcade();
    if (type === "removeArcade") await caches.delete(gameCache);
    const cache = await caches.open(gameCache);
    reply?.postMessage({
      available: arcade.length > 0,
      ready: Boolean(await cache.match(packMarker)),
      bytes: arcadeBytes,
    });
  });
  packOperation = operation.catch(() => reply?.postMessage({ error: true }));
  event.waitUntil(packOperation);
});
self.addEventListener("push", (event) => {
  let data;
  try {
    data = event.data?.json();
  } catch {
    return;
  }
  if (data?.tag !== "for-poem-gift") return;
  event.waitUntil(
    self.registration.showNotification("For Poem", {
      body: "There is something new to open. / Ada yang baru untuk dibuka.",
      icon: "/icons/icon-192.png",
      tag: "for-poem-gift",
      data: { path: "/" },
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const desktop = clients.find(
        (client) => new URL(client.url).pathname === "/",
      );
      if (desktop) await desktop.focus();
      else await self.clients.openWindow("/");
    })(),
  );
});
