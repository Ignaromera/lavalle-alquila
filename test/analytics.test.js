import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  MEASUREMENT_ID,
  isAnalyticsEnabled,
  pageLocationFromLocation,
  pagePathFromLocation,
  trackBeginCheckout,
  trackContact,
  trackEvent,
  trackPageView,
  trackPublishListing,
  trackRedeemPromo,
} from "../src/analytics.js";

function loc(href) {
  const u = new URL(href);
  return { hostname: u.hostname, search: u.search, hash: u.hash, origin: u.origin, pathname: u.pathname, href: u.href };
}

test("el ID de medición está en las páginas y no carga en demo ni en localhost", () => {
  assert.equal(MEASUREMENT_ID, "G-06KJNQ2H9Q");
  for (const file of ["index.html", "public/terminos.html", "public/privacidad.html"]) {
    const html = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert.match(html, /G-06KJNQ2H9Q/);
    assert.match(html, /location\.hostname/);
    assert.match(html, /"localhost"/);
    assert.match(html, /"127\.0\.0\.1"/);
    assert.match(html, /URLSearchParams\(location\.search\)\.has\("demo"\)/);
    assert.match(html, /googletagmanager\.com\/gtag\/js\?id=/);
  }
  const app = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(app, /send_page_view:\s*false/);
  assert.doesNotMatch(app, /sin rastreadores/);
});

test("Analytics solo está activo en el sitio real, no en demo ni en localhost", () => {
  assert.equal(isAnalyticsEnabled(loc("https://lavallealquila.com.ar/")), true);
  assert.equal(isAnalyticsEnabled(loc("https://lavallealquila.com.ar/#/planes")), true);
  assert.equal(isAnalyticsEnabled(loc("https://lavallealquila.com.ar/?demo=1")), false);
  assert.equal(isAnalyticsEnabled(loc("https://lavallealquila.com.ar/?demo=1#/planes")), false);
  assert.equal(isAnalyticsEnabled(loc("http://localhost:4173/")), false);
  assert.equal(isAnalyticsEnabled(loc("http://127.0.0.1:5173/#/planes")), false);
  assert.equal(isAnalyticsEnabled(null), false);
});

test("la ruta del hash se manda como page_path, por ejemplo /aviso/123", () => {
  const home = loc("https://lavallealquila.com.ar/");
  assert.equal(pagePathFromLocation(home), "/");
  assert.equal(pageLocationFromLocation(home), "https://lavallealquila.com.ar/");

  const hashHome = loc("https://lavallealquila.com.ar/#/");
  assert.equal(pagePathFromLocation(hashHome), "/");

  const planes = loc("https://lavallealquila.com.ar/#/planes");
  assert.equal(pagePathFromLocation(planes), "/planes");
  assert.equal(pageLocationFromLocation(planes), "https://lavallealquila.com.ar/planes");

  const aviso = loc("https://lavallealquila.com.ar/#/aviso/123");
  assert.equal(pagePathFromLocation(aviso), "/aviso/123");
  assert.equal(pageLocationFromLocation(aviso), "https://lavallealquila.com.ar/aviso/123");

  const legal = loc("https://lavallealquila.com.ar/privacidad.html");
  assert.equal(pagePathFromLocation(legal), "/privacidad.html");
});

test("page_view y los eventos útiles se envían, sin datos personales", () => {
  const calls = [];
  globalThis.gtag = (...args) => calls.push(args);
  const site = loc("https://lavallealquila.com.ar/#/aviso/123");
  const prev = globalThis.location;
  globalThis.location = site;

  assert.equal(trackPageView(site), true);
  assert.deepEqual(calls[0][0], "event");
  assert.equal(calls[0][1], "page_view");
  assert.equal(calls[0][2].page_path, "/aviso/123");
  assert.equal(calls[0][2].page_location, "https://lavallealquila.com.ar/aviso/123");

  assert.equal(trackContact({ content_type: "listing", email: "ana@test.ar", whatsapp: "2615551234", full_name: "Ana" }), true);
  assert.equal(trackPublishListing(), true);
  assert.equal(trackBeginCheckout({ item_id: "pro", email: "ana@test.ar" }), true);
  assert.equal(trackRedeemPromo(), true);
  assert.equal(trackEvent("contact", { method: "whatsapp", telefono: "2615551234" }), true);

  const names = calls.slice(1).map((c) => c[1]);
  assert.deepEqual(names, ["contact", "publish_listing", "begin_checkout", "redeem_promo", "contact"]);
  for (const [, , params] of calls) {
    const blob = JSON.stringify(params);
    assert.doesNotMatch(blob, /ana@test\.ar|2615551234|Ana/);
    assert.doesNotMatch(blob, /"email"|"full_name"|"telefono"/);
    assert.doesNotMatch(blob, /"whatsapp":/);
    assert.match(JSON.stringify(calls[1][2]), /"method":"whatsapp"/);
  }
  assert.equal(calls[1][2].method, "whatsapp");
  assert.equal(calls[3][2].item_id, "pro");

  const demoLoc = loc("https://lavallealquila.com.ar/?demo=1#/planes");
  globalThis.location = demoLoc;
  const before = calls.length;
  assert.equal(isAnalyticsEnabled(demoLoc), false);
  assert.equal(trackPageView(demoLoc), false);
  assert.equal(trackContact(), false);
  assert.equal(calls.length, before);

  delete globalThis.gtag;
  if (prev === undefined) delete globalThis.location;
  else globalThis.location = prev;
});
