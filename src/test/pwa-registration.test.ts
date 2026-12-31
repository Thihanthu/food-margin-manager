import { describe, expect, it, vi } from "vitest";
import { cacheOfflinePage } from "@/lib/pwa-registration";

function storageMock(initial = false, fails = false) {
  let saved = initial;
  const cache = {
    match: vi.fn(async () => saved ? new Response("ledger") : undefined),
    add: vi.fn(async () => { if (fails) throw new Error("offline"); saved = true; }),
  };
  const open = vi.fn(async () => cache);
  return { cache, open, storage: { open } as unknown as CacheStorage };
}

describe("Offline first launch", () => {
  it("saves the initial page in the navigation worker's exact cache", async () => {
    const mock = storageMock();
    expect(await cacheOfflinePage("https://shop.example/", "/", mock.storage)).toBe(true);
    expect(mock.open).toHaveBeenCalledWith("workbox-runtime-https://shop.example/");
    expect(mock.cache.add).toHaveBeenCalledWith("https://shop.example/");
  });
  it("can confirm a previously cached page without a network request", async () => {
    const mock = storageMock(true);
    expect(await cacheOfflinePage("https://shop.example/", "/", mock.storage)).toBe(true);
    expect(mock.cache.add).not.toHaveBeenCalled();
  });
  it("does not claim offline readiness if the first page could not be cached", async () => {
    const mock = storageMock(false, true);
    expect(await cacheOfflinePage("https://shop.example/", "/", mock.storage)).toBe(false);
  });
  it("never saves OAuth callback pages", async () => {
    const mock = storageMock();
    expect(await cacheOfflinePage("https://shop.example/", "/~oauth/callback", mock.storage)).toBe(false);
    expect(mock.open).not.toHaveBeenCalled();
  });
});