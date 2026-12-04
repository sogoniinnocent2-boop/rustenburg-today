"use client";

import { useEffect } from "react";

const PRIVATE =
  /^\/(?:[a-z]{2}\/)?(?:admin|account|my|department|desk|auth|safetrack|payments)(?:\/|$)/i;

/**
 * Privacy-conscious page_view beacon: same-origin only, no fingerprinting payload,
 * skips private shells. Counts feed admin analyticsSnapshot — zeros stay real.
 */
export function AnalyticsBeacon() {
  useEffect(() => {
    const path = window.location.pathname || "/";
    if (PRIVATE.test(path)) return;
    const payload = JSON.stringify({ event: "page_view", path });
    const url = "/api/v1/analytics/collect";
    try {
      if (typeof navigator.sendBeacon === "function") {
        navigator.sendBeacon(url, new Blob([payload], { type: "application/json" }));
        return;
      }
      void fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
        credentials: "same-origin",
      });
    } catch {
      /* ignore beacon failures */
    }
  }, []);
  return null;
}
