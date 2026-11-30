/**
 * Google Analytics 4 (gtag). No carga en localhost ni en el modo ejemplo (?demo=1).
 * No envía mails, nombres ni teléfonos.
 */
export const MEASUREMENT_ID = "G-06KJNQ2H9Q";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "0.0.0.0"]);
const PII_KEYS = /^(e?mail|correo|name|nombre|full_?name|user_?name|phone|tel(efono)?|whatsapp|celular|dni)$/i;

export function isAnalyticsEnabled(loc = typeof location !== "undefined" ? location : null) {
  if (!loc) return false;
  const host = String(loc.hostname || "");
  if (LOCAL_HOSTS.has(host)) return false;
  try {
    if (new URLSearchParams(loc.search || "").has("demo")) return false;
  } catch {
    return false;
  }
  return true;
}

/** Ruta visible para Analytics: #/aviso/123 → /aviso/123 */
export function pagePathFromLocation(loc = typeof location !== "undefined" ? location : null) {
  if (!loc) return "/";
  const pathname = loc.pathname || "/";
  if (/\.html$/i.test(pathname)) return pathname;
  const raw = String(loc.hash || "").replace(/^#/, "") || "/";
  const path = (raw.split("?")[0] || "/") || "/";
  return path.startsWith("/") ? path : `/${path}`;
}

export function pageLocationFromLocation(loc = typeof location !== "undefined" ? location : null) {
  if (!loc) return "";
  const origin = loc.origin || "";
  const path = pagePathFromLocation(loc);
  return `${origin}${path}`;
}

function gtagFn() {
  return typeof globalThis.gtag === "function" ? globalThis.gtag : null;
}

function cleanParams(params) {
  const out = {};
  for (const [key, value] of Object.entries(params || {})) {
    if (PII_KEYS.test(key)) continue;
    if (value == null || value === "") continue;
    out[key] = value;
  }
  return out;
}

export function trackPageView(loc = typeof location !== "undefined" ? location : null) {
  if (!isAnalyticsEnabled(loc)) return false;
  const gtag = gtagFn();
  if (!gtag) return false;
  const page_path = pagePathFromLocation(loc);
  const page_location = pageLocationFromLocation(loc);
  const payload = { page_path, page_location };
  if (typeof document !== "undefined" && document.title) payload.page_title = document.title;
  gtag("event", "page_view", payload);
  return true;
}

export function trackEvent(name, params = {}, loc = typeof location !== "undefined" ? location : null) {
  if (!isAnalyticsEnabled(loc)) return false;
  const gtag = gtagFn();
  if (!gtag) return false;
  gtag("event", name, cleanParams(params));
  return true;
}

/** Clic en WhatsApp de un aviso o un «Busco». */
export function trackContact(params = {}) {
  return trackEvent("contact", { method: "whatsapp", ...params });
}

export function trackPublishListing() {
  return trackEvent("publish_listing");
}

export function trackBeginCheckout(params = {}) {
  return trackEvent("begin_checkout", params);
}

export function trackRedeemPromo() {
  return trackEvent("redeem_promo");
}
