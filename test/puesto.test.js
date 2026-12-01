import assert from "node:assert/strict";
import test from "node:test";
import { Window } from "happy-dom";
import { ALL_TYPES, VENUE_TYPES, isVenue, needsCapacity } from "../src/geo.js";
import { typeLabel, typeWithArticle } from "../src/format.js";
import { inferredStayKind, validateSeekFields } from "../src/seek-fields.js";

test("Puesto es un tipo de Para eventos: capacidad, etiqueta y Busco por días", () => {
  assert.ok(VENUE_TYPES.some((type) => type.id === "puesto" && type.label === "Puesto"));
  assert.ok(ALL_TYPES.some((type) => type.id === "puesto"));
  assert.equal(isVenue("puesto"), true);
  assert.equal(needsCapacity("puesto"), true);
  assert.equal(typeLabel("puesto"), "Puesto");
  assert.equal(typeWithArticle("puesto"), "un puesto");
  assert.equal(inferredStayKind(["puesto"]), "por_dias");
  assert.equal(inferredStayKind(["quincho", "puesto"]), "por_dias");
  assert.throws(() => validateSeekFields({ types: ["puesto"] }, new Date("2026-12-01T12:00:00-03:00")), /cuántas personas/);
  const seek = validateSeekFields({ types: ["puesto"], people: "12", stay_kind: "por_dias", check_in: "2026-12-20" }, new Date("2026-12-01T12:00:00-03:00"));
  assert.deepEqual(seek.types, ["puesto"]);
  assert.equal(seek.people, 12);
});

function installDom(url) {
  const win = new Window({ url });
  Object.assign(globalThis, {
    window: win, document: win.document, HTMLElement: win.HTMLElement, Node: win.Node, Element: win.Element,
    localStorage: win.localStorage, sessionStorage: win.sessionStorage, location: win.location, FormData: win.FormData,
  });
  return win;
}

const session = {
  user: { id: "user-1", email: "ana@test.ar" },
  profile: {
    id: "user-1", email: "ana@test.ar", full_name: "Ana Test", whatsapp: "5492615550101",
    plan: "free", max_listings: 1, booking_enabled: false, is_admin: false,
  },
};

test("Publicar: en Para eventos aparece el tipo Puesto", async () => {
  const win = installDom("https://lavallealquila.com.ar/");
  const { renderPublish } = await import("../src/pages/publish.js");
  const view = document.createElement("div");
  document.body.append(view);
  await renderPublish(view, { parts: [] }, session, { loadListings: async () => [], mountMap: () => {} });
  const venueBtn = view.querySelector("[data-kind=venue]");
  assert.match(venueBtn.textContent, /Para eventos/);
  venueBtn.dispatchEvent(new win.Event("click", { bubbles: true }));
  const select = view.querySelector("[data-type]");
  const labels = [...select.options].map((o) => `${o.value}:${o.textContent}`);
  assert.deepEqual(labels, ["quincho:Quincho", "salon:Salón", "puesto:Puesto"]);
  win.happyDOM.close();
});

test("Para eventos: el listado de ejemplo muestra un puesto y el filtro lo incluye", async () => {
  const win = installDom("https://lavallealquila.com.ar/?demo=1#/quinchos");
  const { renderVenues } = await import("../src/pages/home.js");
  const view = document.createElement("div");
  document.body.append(view);
  await renderVenues(view, { parts: ["quinchos"], params: new URLSearchParams(), name: "venues" });
  assert.match(view.querySelector("h1").textContent, /Para eventos/);
  const types = [...view.querySelector("[name=tipo]").options].map((o) => `${o.value}:${o.textContent.trim()}`);
  assert.ok(types.includes("puesto:Puesto"), types.join(", "));
  assert.match(view.textContent, /Puesto El Retamo/);
  win.happyDOM.close();
});
