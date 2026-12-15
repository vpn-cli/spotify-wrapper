import React from "react";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { render, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ServiceWorkerRegister } from "../ServiceWorkerRegister";

describe("ServiceWorkerRegister", () => {
  const originalReadyState = Object.getOwnPropertyDescriptor(document, "readyState");
  const originalVisibilityState = Object.getOwnPropertyDescriptor(document, "visibilityState");
  const originalServiceWorker = Object.getOwnPropertyDescriptor(navigator, "serviceWorker");

  let registerMock: ReturnType<typeof vi.fn>;
  let updateMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));
    updateMock = vi.fn().mockResolvedValue(undefined);
    registerMock = vi.fn().mockResolvedValue({ update: updateMock });

    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { register: registerMock },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    if (originalReadyState) {
      Object.defineProperty(document, "readyState", originalReadyState);
    }
    if (originalVisibilityState) {
      Object.defineProperty(document, "visibilityState", originalVisibilityState);
    }
    if (originalServiceWorker) {
      Object.defineProperty(navigator, "serviceWorker", originalServiceWorker);
    }
    vi.restoreAllMocks();
  });

  it("registers immediately with updateViaCache: none when document is already complete", async () => {
    Object.defineProperty(document, "readyState", {
      configurable: true,
      get: () => "complete",
    });

    const { unmount } = render(<ServiceWorkerRegister />);
    await act(async () => {
      await Promise.resolve();
    });

    expect(registerMock).toHaveBeenCalledTimes(1);
    expect(registerMock).toHaveBeenCalledWith("/sw.js", { updateViaCache: "none" });
    expect(updateMock).toHaveBeenCalledTimes(1);
    unmount();
  });

  it("ignores undefined registrations when service workers are blocked by browser/test harness", async () => {
    Object.defineProperty(document, "readyState", {
      configurable: true,
      get: () => "complete",
    });
    registerMock.mockResolvedValueOnce(undefined);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const { unmount } = render(<ServiceWorkerRegister />);
    await act(async () => {
      await Promise.resolve();
    });

    expect(registerMock).toHaveBeenCalledTimes(1);
    expect(warnSpy).not.toHaveBeenCalled();
    unmount();
  });

  it("waits for load when document is still loading and removes listener on unmount", async () => {
    Object.defineProperty(document, "readyState", {
      configurable: true,
      get: () => "loading",
    });
    const removeSpy = vi.spyOn(window, "removeEventListener");

    const { unmount } = render(<ServiceWorkerRegister />);
    expect(registerMock).not.toHaveBeenCalled();

    unmount();
    expect(removeSpy).toHaveBeenCalledWith("load", expect.any(Function));

    window.dispatchEvent(new Event("load"));
    await act(async () => {
      await Promise.resolve();
    });
    expect(registerMock).not.toHaveBeenCalled();
  });

  it("registers on load event when document becomes complete after mount", async () => {
    Object.defineProperty(document, "readyState", {
      configurable: true,
      get: () => "loading",
    });

    const { unmount } = render(<ServiceWorkerRegister />);
    expect(registerMock).not.toHaveBeenCalled();

    await act(async () => {
      window.dispatchEvent(new Event("load"));
      await Promise.resolve();
    });

    expect(registerMock).toHaveBeenCalledWith("/sw.js", { updateViaCache: "none" });
    unmount();
  });

  it("checks for updates on visibilitychange with throttling", async () => {
    Object.defineProperty(document, "readyState", {
      configurable: true,
      get: () => "complete",
    });
    let visState: DocumentVisibilityState = "hidden";
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => visState,
    });

    const { unmount } = render(<ServiceWorkerRegister />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(updateMock).toHaveBeenCalledTimes(1);

    // Returning shortly after should be throttled
    visState = "visible";
    document.dispatchEvent(new Event("visibilitychange"));
    expect(updateMock).toHaveBeenCalledTimes(1);

    // After 5+ minutes, returning to visible triggers update()
    vi.advanceTimersByTime(5 * 60 * 1000 + 1);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(updateMock).toHaveBeenCalledTimes(2);

    unmount();
  });
});

describe("public/sw.js", () => {
  function loadSwListeners() {
    const swSource = fs.readFileSync(path.resolve(process.cwd(), "public/sw.js"), "utf8");
    const listeners: Record<string, ((event: unknown) => void)[]> = {};
    const skipWaiting = vi.fn().mockResolvedValue(undefined);
    const fetchSpy = vi.fn().mockResolvedValue(new Response("ok"));
    const sandbox = {
      URL,
      self: {
        location: { origin: "https://punkrose.fm" },
        skipWaiting,
        clients: { claim: vi.fn().mockResolvedValue(undefined) },
        addEventListener: (type: string, cb: (event: unknown) => void) => {
          (listeners[type] ||= []).push(cb);
        },
      },
      caches: {
        keys: vi.fn().mockResolvedValue([]),
        delete: vi.fn().mockResolvedValue(true),
      },
      fetch: fetchSpy,
    };
    vm.runInNewContext(swSource, sandbox);
    return { listeners, skipWaiting, fetchSpy };
  }

  it("wraps skipWaiting in event.waitUntil during install", () => {
    const { listeners, skipWaiting } = loadSwListeners();
    const waitUntil = vi.fn();
    listeners.install[0]({ waitUntil });

    expect(skipWaiting).toHaveBeenCalledTimes(1);
    expect(waitUntil).toHaveBeenCalledTimes(1);
  });

  it("does not intercept non-GET, cross-origin, /api/*, or media requests, but passes through same-origin GET documents", () => {
    const { listeners, fetchSpy } = loadSwListeners();
    const fetchHandler = listeners.fetch[0];

    const runFetch = (url: string, opts: { method?: string; destination?: string; headers?: Record<string, string> } = {}) => {
      const respondWith = vi.fn();
      const headerMap = new Map(Object.entries(opts.headers ?? {}));
      fetchHandler({
        request: {
          url,
          method: opts.method ?? "GET",
          destination: opts.destination ?? "",
          headers: { has: (k: string) => headerMap.has(k.toLowerCase()) },
        },
        respondWith,
      });
      return respondWith;
    };

    expect(runFetch("https://punkrose.fm/api/memories", { method: "POST" })).not.toHaveBeenCalled();
    expect(runFetch("https://api.spotify.com/v1/me")).not.toHaveBeenCalled();
    expect(runFetch("https://punkrose.fm/api/spotify/session")).not.toHaveBeenCalled();
    expect(runFetch("https://punkrose.fm/icons/app/icon-192.png", { destination: "image" })).not.toHaveBeenCalled();
    expect(runFetch("https://punkrose.fm/slideshow/01.webp")).not.toHaveBeenCalled();
    expect(runFetch("https://punkrose.fm/videos/loop.mp4", { headers: { range: "bytes=0-1" } })).not.toHaveBeenCalled();

    const docRespondWith = runFetch("https://punkrose.fm/", { destination: "document" });
    expect(docRespondWith).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
