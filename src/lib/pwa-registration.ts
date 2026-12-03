export function isPreviewHost(host: string) {
  return (
    (/\.(lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host) &&
      (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(host.split(".")[0] ?? "") ||
        /^project--.+-dev$/.test(host.split(".")[0] ?? ""))) ||
    /(^|\.)(lovableproject\.com|lovableproject-dev\.com|beta\.lovable\.dev)$/.test(host)
  );
}
export async function registerOfflineApp() {
  if (!("serviceWorker" in navigator)) return false;
  const refused =
    !import.meta.env.PROD ||
    window.self !== window.top ||
    isPreviewHost(window.location.hostname.toLowerCase()) ||
    new URLSearchParams(window.location.search).get("sw") === "off";
  if (refused) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      registrations
        .filter((r) =>
          [r.active, r.waiting, r.installing].some(
            (w) => w && new URL(w.scriptURL).pathname === "/sw.js",
          ),
        )
        .map((r) => r.unregister()),
    );
    return false;
  }
  const registration = await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  // Installation must finish before reporting that the app can reopen offline.
  const active = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 20000)),
  ]);
  if (!active) return false;
  return cacheOfflinePage(registration.scope, window.location.pathname, caches);
}

export async function cacheOfflinePage(scope: string, pathname: string, storage: CacheStorage) {
  if (pathname.startsWith("/~oauth")) return false;
  try {
    const cache = await storage.open(`workbox-runtime-${scope}`);
    const pageUrl = new URL(pathname, scope).href;
    if (!(await cache.match(pageUrl))) await cache.add(pageUrl);
    return Boolean(await cache.match(pageUrl));
  } catch {
    return false;
  }
}
