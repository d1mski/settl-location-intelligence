/**
 * Builds the Umami tracker <script> tag.
 *
 * Extracted from main.tsx so the privacy-critical attributes can be asserted.
 * The app writes the pinned location into the URL as `?lat=…&lon=…`
 * (useUrlState), and Umami's tracker patches history so every pin drop becomes
 * a pageview — which would ship the exact queried coordinates to the analytics
 * host. `data-exclude-search` makes Umami strip the query string before it
 * sends anything.
 *
 * If that attribute ever goes missing, nothing breaks and nothing looks wrong;
 * coordinates just start leaving the browser. Hence the test.
 */
export function createUmamiScript(src: string, websiteId: string): HTMLScriptElement {
  const s = document.createElement('script');
  s.defer = true;
  s.src = src;
  s.dataset.websiteId = websiteId;
  // Non-negotiable: the URL carries the user's pinned coordinates.
  s.dataset.excludeSearch = 'true';
  return s;
}

/**
 * Drops the query string. Every app URL and most API URLs (Open-Meteo,
 * Nominatim, Overpass) carry the pinned coordinates as query params.
 */
export function stripQuery<T>(u: T): T {
  return (typeof u === 'string' ? u.split('?')[0] : u) as T;
}

/** Sentry beforeSend: the event URL is the page URL, coordinates included. */
export function scrubEvent<E extends { request?: { url?: string } }>(e: E): E {
  if (e.request?.url) e.request.url = stripQuery(e.request.url);
  return e;
}

/** Sentry beforeBreadcrumb: navigation (from/to) and fetch/xhr (url) crumbs. */
export function scrubBreadcrumb<B extends { data?: Record<string, unknown> }>(b: B): B {
  if (b.data) for (const k of ['from', 'to', 'url']) b.data[k] = stripQuery(b.data[k]);
  return b;
}

/**
 * Starts Umami and Sentry when their env vars are set; unset = nothing loads.
 * Shared by the main app and the /here widget so both report the same way.
 */
export function initTelemetry(): void {
  const umamiSrc = import.meta.env.VITE_UMAMI_SRC;
  const umamiId = import.meta.env.VITE_UMAMI_ID;
  if (umamiSrc && umamiId) {
    document.head.appendChild(createUmamiScript(umamiSrc, umamiId));
  }

  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (dsn) {
    // Lazy so Sentry never weighs down the entry chunk.
    void import('@sentry/react').then((Sentry) => {
      Sentry.init({ dsn, tracesSampleRate: 0, beforeSend: scrubEvent, beforeBreadcrumb: scrubBreadcrumb });
    });
  }
}
