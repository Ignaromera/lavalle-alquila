import assert from "node:assert/strict";
import test from "node:test";
import { Window } from "happy-dom";
import { addReviewReport, addSeek, createDemoStore, IDS, listReviews, saveSavedReply } from "../src/demo-store.js";
import { combineRatings, ratingSummaryHtml, shortName, validateReview } from "../src/reviews.js";
import { filterSeeks, seekDetails, validateSeekFields } from "../src/seek-fields.js";
import { buildPoster, posterFileName, posterUrl } from "../src/poster.js";
import { seekWaText, typeWithArticle } from "../src/format.js";

function installDom() {
  const win = new Window({ url: "https://lavallealquila.com.ar/?demo=1" });
  Object.assign(globalThis, {
    window: win, document: win.document, HTMLElement: win.HTMLElement, Node: win.Node, Element: win.Element,
    localStorage: win.localStorage, sessionStorage: win.sessionStorage, location: win.location, FormData: win.FormData,
  });
  globalThis.confirm = () => true;
  globalThis.fetch = async () => new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
  return win;
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 30));
const route = (...parts) => ({ name: "", parts, params: new URLSearchParams() });

// ------------------------------------------------------------------ lógica

test("reseñas: nombre corto, validación, promedio combinado y resumen sin reseñas vacío", () => {
  assert.equal(shortName("Ana María Gómez"), "Ana G.");
  assert.equal(shortName("Rosa"), "Rosa");
  assert.equal(shortName(""), "Vecino");
  assert.throws(() => validateReview({ rating: 0, comment: "Muy bueno todo" }), /1 a 5/);
  assert.throws(() => validateReview({ rating: 4, comment: "corto" }), /al menos 10/);
  assert.deepEqual(validateReview({ rating: "5", comment: "  Muy bueno todo  " }), { rating: 5, comment: "Muy bueno todo" });
  assert.deepEqual(combineRatings([{ review_count: 2, rating_avg: 4.5 }, { review_count: 1, rating_avg: 3 }, { review_count: 0 }]), { count: 3, avg: 4 });
  assert.equal(ratingSummaryHtml(0, null), "");
  assert.match(ratingSummaryHtml(2, 4.5), /4,5.*2 reseñas/);
});

test("Busco: campos nuevos, detalle y filtro (los viejos «cualquiera» salen en todos los filtros)", () => {
  const now = new Date("2026-11-28T15:00:00-03:00");
  assert.throws(() => validateSeekFields({ type: "cualquiera" }, now), /tipo de lugar/);
  assert.throws(() => validateSeekFields({ type: "quincho" }, now), /cuántas personas/);
  assert.throws(() => validateSeekFields({ type: "casa", wanted_date: "2026-11-27" }, now), /ya pasó/);
  assert.deepEqual(validateSeekFields({ type: "salon", people: "80", wanted_date: "2026-11-28" }, now), { type: "salon", people: 80, wanted_date: "2026-11-28" });
  assert.throws(() => validateSeekFields({ type: "cabana", people: "" }, now), /cuántas personas/);
  assert.deepEqual(validateSeekFields({ type: "cabana", people: "4" }, now), { type: "cabana", people: 4, wanted_date: null });
  assert.match(seekDetails({ people: 60, wanted_date: "2026-12-20" }), /^Para 60 personas · Fecha: domingo,? 20 de diciembre$/);
  const seeks = [{ type: "casa" }, { type: "quincho" }, { type: "cualquiera" }];
  assert.deepEqual(filterSeeks(seeks, "quincho").map((s) => s.type), ["quincho", "cualquiera"]);
  assert.equal(filterSeeks(seeks, "").length, 3);
  assert.equal(typeWithArticle("cabana"), "una cabaña");
  assert.equal(typeWithArticle("salon"), "un salón");
  assert.match(seekWaText({ type: "casa", owner_name: "Pedro" }), /buscás una casa/);
});

test("demo-store: Busco guarda personas y fecha; reseñas se ocultan con 3 denuncias de cuentas distintas", () => {
  const store = createDemoStore();
  const seek = addSeek(store, IDS.pedro, { type: "quincho", people: "40", district: "", budget_ars: 200000, note: "Asado de egresados, unas 40 personas" });
  assert.equal(seek.people, 40);
  assert.throws(() => addSeek(store, IDS.pedro, { type: "cualquiera", budget_ars: 200000, note: "Lo que haya para alquilar" }), /tipo de lugar/);
  const salon = IDS.salon;
  const [review] = listReviews(store, salon);
  addReviewReport(store, review.id, "visitante-1", "datos", "", {});
  addReviewReport(store, review.id, "visitante-2", "datos", "", { reporterId: IDS.carlos });
  assert.equal(listReviews(store, salon).length, 1, "anónimas y 2 con cuenta (más la de ejemplo de Rosa) todavía no alcanzan");
  addReviewReport(store, review.id, "visitante-3", "datos", "", { reporterId: IDS.lucia });
  assert.equal(listReviews(store, salon).length, 0, "con la tercera cuenta distinta se oculta");
  assert.throws(() => addReviewReport(store, review.id, "visitante-3", "datos", "", {}), /Ya denunciaste/);
});

test("demo-store: respuestas guardadas solo Pro y hasta 5", () => {
  const store = createDemoStore();
  assert.throws(() => saveSavedReply(store, IDS.carlos, { title: "Hola", body: "Precio" }), /plan Pro/);
  for (let i = 0; i < 3; i += 1) saveSavedReply(store, IDS.marina, { title: `R${i}`, body: "Texto" });
  assert.throws(() => saveSavedReply(store, IDS.marina, { title: "Sexta", body: "Texto" }), /hasta 5/);
});

test("cartel: PDF A4 con QR al aviso, nombre del lugar y archivo prolijo", async () => {
  const { jsPDF } = await import("jspdf");
  const QRCode = (await import("qrcode")).default;
  const listing = { id: IDS.quincho, title: "Quincho Los Álamos, con pileta", type: "quincho", district: "Villa Tulumaya" };
  const url = posterUrl(listing.id, "https://lavallealquila.com.ar/?v=123&utm=x#/cuenta");
  assert.equal(url, `https://lavallealquila.com.ar/#/aviso/${IDS.quincho}`);
  assert.equal(posterUrl("x", "https://lavallealquila.com.ar/?demo=1#/"), "https://lavallealquila.com.ar/?demo=1#/aviso/x");
  const doc = await buildPoster({ jsPDF, QRCode, listing, url, logo: null });
  const pdf = doc.output();
  assert.match(pdf.slice(0, 8), /^%PDF-1\./);
  assert.equal(doc.getNumberOfPages(), 1);
  assert.match(pdf, /SE ALQUILA/);
  assert.match(pdf, /Quincho Los/);
  assert.match(pdf, /\/Subtype \/Image/);
  assert.equal(posterFileName("Quincho Los Álamos, con pileta"), "cartel-quincho-los-alamos-con-pileta.pdf");
});

// ------------------------------------------------------------------ pantallas (modo ejemplo)

test("aviso: reseñas con promedio, respuesta del dueño, denuncia y formulario según quién mira", async () => {
  const win = installDom();
  const api = await import("../src/api.js");
  const { renderDetail } = await import("../src/pages/detail.js");
  const view = document.createElement("div");
  document.body.append(view);

  await renderDetail(view, route("aviso", IDS.quincho), null);
  const section = view.querySelector("[data-testid=reviews]");
  assert.ok(section);
  assert.equal(section.querySelectorAll("[data-testid=review]").length, 2);
  assert.match(view.querySelector(".detail-rating").textContent, /4,5.*2 reseñas/);
  assert.match(section.querySelector("[data-testid=review-reply]").textContent, /Gracias, Carlos/);
  assert.ok(section.querySelector("[data-testid=reviews-login]"), "sin cuenta: invita a entrar");
  assert.equal(section.querySelectorAll("[data-testid=report-review]").length, 2, "cualquiera puede denunciar");
  assert.doesNotMatch(view.textContent, /3 denuncias|tres denuncias|oculta sola/i);

  // Pedro opina.
  let session = await api.signInDemo(IDS.pedro);
  view.innerHTML = "";
  await renderDetail(view, route("aviso", IDS.quincho), session);
  const form = view.querySelector("[data-testid=review-form]");
  assert.ok(form);
  form.querySelector("#estrella-3").checked = true;
  form.querySelector("[name=comment]").value = "Lindo lugar, la música tenía que terminar temprano.";
  form.dispatchEvent(new win.Event("submit", { cancelable: true }));
  await tick();
  view.innerHTML = "";
  await renderDetail(view, route("aviso", IDS.quincho), session);
  assert.equal(view.querySelectorAll("[data-testid=review]").length, 3);
  assert.ok(view.querySelector("[data-testid=reviews-mine]"), "ya opinó: no hay formulario");
  assert.match(view.querySelector(".detail-rating").textContent, /4,0.*3 reseñas/);

  // Marina (dueña) contesta la de Pedro; no tiene formulario para opinar.
  session = await api.signInDemo(IDS.marina);
  view.innerHTML = "";
  await renderDetail(view, route("aviso", IDS.quincho), session);
  assert.equal(view.querySelector("[data-testid=review-form]"), null);
  assert.ok(view.querySelector("[data-testid=reviews-owner-note]"));
  const replies = view.querySelectorAll("[data-testid=reply-form]");
  assert.equal(replies.length, 2, "contesta las que no tienen respuesta");
  replies[0].querySelector("[name=reply]").value = "Gracias Pedro, ¡vuelvan cuando quieran!";
  replies[0].dispatchEvent(new win.Event("submit", { cancelable: true }));
  await tick();
  view.innerHTML = "";
  await renderDetail(view, route("aviso", IDS.quincho), session);
  assert.equal(view.querySelectorAll("[data-testid=reply-form]").length, 1);
  await assert.rejects(api.createReview(IDS.quincho, { rating: 5, comment: "Mi propio quincho es lo más" }), /propio aviso/);
  win.happyDOM.close();
});

test("tarjetas y ficha del anunciante muestran estrellas", async () => {
  const win = installDom();
  const { listingCard } = await import("../src/cards.js");
  const api = await import("../src/api.js");
  const listing = await api.getListing(IDS.casaTulumaya);
  assert.match(listingCard(listing), /card-rating[\s\S]*★ 5,0/);
  const { renderAdvertiser } = await import("../src/pages/advertiser.js");
  const view = document.createElement("div");
  document.body.append(view);
  await renderAdvertiser(view, { name: "advertiser", parts: ["anunciante", IDS.marina], params: new URLSearchParams() }, null);
  assert.match(view.querySelector("[data-testid=advertiser-rating]").textContent, /reseñas en todos sus avisos/);
  win.happyDOM.close();
});

test("Busco: formulario con tipo obligatorio, personas y fecha; lista con filtro por tipo", async () => {
  const win = installDom();
  const api = await import("../src/api.js");
  const { renderSeekNew, renderSeeks } = await import("../src/pages/seeks.js");
  const view = document.createElement("div");
  document.body.append(view);
  const session = await api.signInDemo(IDS.pedro);
  await renderSeekNew(view, { parts: ["busco", "nuevo"], params: new URLSearchParams() }, session);
  const type = view.querySelector("[data-testid=seek-type]");
  assert.ok(type.required);
  assert.equal([...type.options].some((o) => o.value === "cualquiera"), false, "ya no hay «Cualquier cosa»");
  assert.ok([...type.options].some((o) => o.value === "cabana"), "está Cabaña");
  type.value = "cabana";
  type.dispatchEvent(new win.Event("change"));
  assert.equal(view.querySelector("[data-testid=seek-people]").required, true, "cabaña pide personas");
  assert.match(view.querySelector("[data-budget-label]").textContent, /por noche/);
  type.value = "quincho";
  type.dispatchEvent(new win.Event("change"));
  assert.equal(view.querySelector("[data-testid=seek-people]").required, true);
  assert.match(view.querySelector("[data-budget-label]").textContent, /por día/);
  const form = view.querySelector("[data-testid=seek-form]");
  form.querySelector("[name=people]").value = "35";
  form.querySelector("[name=budget]").value = "150000";
  form.querySelector("[name=note]").value = "Asado de fin de año del club, 35 personas";
  form.dispatchEvent(new win.Event("submit", { cancelable: true }));
  await tick();
  view.innerHTML = "";
  await renderSeeks(view, { parts: ["busco"], params: new URLSearchParams("tipo=quincho") });
  const cards = view.querySelectorAll("[data-testid=seek-card]");
  assert.ok(cards.length >= 2);
  assert.ok([...cards].every((card) => /Quincho/.test(card.querySelector(".eyebrow").textContent)));
  assert.match(view.textContent, /Para 35 personas/);
  assert.ok(view.querySelector("[data-testid=seek-filter-quincho].on"));
  win.happyDOM.close();
});

test("moderación: sección de reseñas denunciadas, y ocultar una reseña", async () => {
  const win = installDom();
  const { renderAdmin } = await import("../src/pages/admin.js");
  const view = document.createElement("div");
  document.body.append(view);
  const bus = await import("../src/bus.js");
  let rerender = 0;
  bus.onRender(async () => { rerender += 1; });
  await renderAdmin(view, route("admin"), null);
  const cards = view.querySelectorAll("[data-testid=admin-review]");
  assert.equal(cards.length, 1);
  assert.match(cards[0].textContent, /Salón El Vergel/);
  assert.match(view.querySelector("[data-testid=admin-reports]").textContent, /Reseña/);
  cards[0].querySelector("[data-testid=hide-review]").click();
  await tick();
  assert.equal(rerender, 1);
  view.innerHTML = "";
  await renderAdmin(view, route("admin"), null);
  assert.equal(view.querySelector("[data-testid=admin-review]").dataset.status, "hidden");
  bus.onRender(async () => {});
  win.happyDOM.close();
});

test("«Yo»: Pro ve respuestas guardadas y «Descargar cartel»; Gratis ve el aviso del plan Pro", async () => {
  const win = installDom();
  const api = await import("../src/api.js");
  const { renderAccount } = await import("../src/pages/account.js");
  const view = document.createElement("div");
  document.body.append(view);
  let session = await api.signInDemo(IDS.marina);
  await renderAccount(view, route("cuenta"), session);
  const replies = view.querySelectorAll("[data-testid=saved-reply]");
  assert.equal(replies.length, 2);
  assert.match(replies[0].querySelector("[data-testid=reply-wa]").getAttribute("href"), /^https:\/\/wa\.me\/\?text=/);
  assert.ok(view.querySelectorAll("[data-testid=poster-button]").length >= 1);
  assert.equal(view.querySelector("[data-testid=pro-tools-upsell]"), null);
  assert.ok(view.querySelector("[data-testid=quick-replies]"), "en el pedido del turnero puede responder con una guardada");
  const form = view.querySelector("[data-testid=saved-reply-form]");
  form.querySelector("[name=title]").value = "Horarios";
  form.querySelector("[name=body]").value = "El turno noche es de 20 a 00:30.";
  form.dispatchEvent(new win.Event("submit", { cancelable: true }));
  await tick();
  assert.equal((await api.listSavedReplies()).length, 3);

  session = await api.signInDemo(IDS.carlos);
  view.innerHTML = "";
  await renderAccount(view, route("cuenta"), session);
  assert.ok(view.querySelector("[data-testid=pro-tools-upsell]"));
  assert.equal(view.querySelector("[data-testid=poster-button]"), null);
  assert.equal(view.querySelector("[data-testid=saved-replies]"), null);
  win.happyDOM.close();
});

test("planes y «Cómo funciona» cuentan las reseñas y los 3 beneficios Pro", async () => {
  const win = installDom();
  const { howHtml } = await import("../src/pages/how.js");
  const html = howHtml();
  assert.match(html, /Alertas de búsqueda/);
  assert.match(html, /Cartel con QR/);
  assert.match(html, /Respuestas guardadas/);
  assert.match(html, /Reseñas \(para todos\)/);
  assert.match(html, /cabañas/);
  assert.match(html, /por noche/);
  const { renderPlans } = await import("../src/pages/plans.js");
  const view = document.createElement("div");
  document.body.append(view);
  await renderPlans(view, route("planes"), null);
  const pro = view.querySelector("[data-testid=plan-pro]").textContent;
  assert.match(pro, /Alertas por mail/);
  assert.match(pro, /Cartel con QR/);
  assert.match(pro, /Respuestas guardadas/);
  assert.doesNotMatch(view.querySelector("[data-testid=plan-plus]").textContent, /Cartel con QR/);
  win.happyDOM.close();
});

test("demo: la cabaña de Julieta se muestra por noche y con capacidad", async () => {
  const win = installDom();
  const { listingCard } = await import("../src/cards.js");
  const api = await import("../src/api.js");
  const listing = await api.getListing(IDS.cabana);
  assert.equal(listing.price_unit, "dia");
  assert.equal(listing.capacity, 4);
  assert.match(listingCard(listing), /por noche/);
  assert.match(listingCard(listing), /Hasta 4 personas/);
  win.happyDOM.close();
});
