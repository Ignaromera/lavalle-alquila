import assert from "node:assert/strict";
import test from "node:test";
import { Window } from "happy-dom";
import { addReviewReport, addSeek, createDemoStore, IDS, listReviews, saveSavedReply } from "../src/demo-store.js";
import { combineRatings, ratingSummaryHtml, shortName, validateReview } from "../src/reviews.js";
import { filterSeeks, seekDetails, seekHeadline, validateSeekFields } from "../src/seek-fields.js";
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
  assert.throws(() => validateSeekFields({ types: [] }, now), /tipo de lugar/);
  assert.throws(() => validateSeekFields({ types: ["quincho"] }, now), /cuántas personas/);
  assert.throws(() => validateSeekFields({ types: ["casa", "cabana"], people: "" }, now), /cuántas personas/);
  assert.throws(() => validateSeekFields({ types: ["salon"], people: "80", stay_kind: "por_dias", check_in: "2026-11-27" }, now), /ya pasó/);
  assert.throws(() => validateSeekFields({ types: ["cabana"], people: "4", stay_kind: "por_dias", check_in: "2026-12-10", check_out: "2026-12-08" }, now), /salida/);
  const salon = validateSeekFields({ types: ["salon"], people: "80", stay_kind: "por_dias", check_in: "2026-11-28" }, now);
  assert.equal(salon.check_in, "2026-11-28");
  assert.equal(salon.wanted_date, "2026-11-28");
  const casa = validateSeekFields({ types: ["casa", "departamento", "casa"], districts: ["Villa Tulumaya", "Madrid"], urgency: "ya" }, now);
  assert.deepEqual(casa.types, ["casa", "departamento"]);
  assert.deepEqual(casa.districts, ["Villa Tulumaya"], "descarta distritos inventados");
  assert.equal(casa.stay_kind, "para_vivir", "por defecto, para vivir");
  assert.equal(casa.urgency, "ya");
  assert.equal(validateSeekFields({ types: ["casa"] }, now).urgency, null, "«para cuándo» es opcional");
  assert.equal(validateSeekFields({ types: ["cabana"], people: "2", stay_kind: "por_dias", urgency: "ya" }, now).urgency, null, "por días no guarda «para cuándo»");
  assert.equal(casa.check_in, null, "para vivir no lleva fechas");
  assert.equal(validateSeekFields({ types: ["cabana"], people: "2" }, now).stay_kind, "por_dias", "solo cabaña: por días");
  assert.match(seekDetails({ types: ["quincho"], stay_kind: "por_dias", people: 60, check_in: "2026-12-20" }), /^Para 60 personas · Fecha: domingo,? 20 de diciembre$/);
  assert.match(seekDetails({ types: ["cabana"], stay_kind: "por_dias", people: 4, check_in: "2026-12-20", check_out: "2026-12-22" }), /Del domingo,? 20 de diciembre al martes,? 22 de diciembre/);
  const seeks = [{ type: "casa" }, { types: ["quincho", "salon"] }, { type: "cualquiera" }];
  assert.equal(filterSeeks(seeks, "quincho").length, 2);
  assert.equal(filterSeeks(seeks, "salon").length, 2, "un pedido con varios tipos sale en cada filtro");
  assert.equal(filterSeeks(seeks, "").length, 3);
  assert.equal(typeWithArticle("cabana"), "una cabaña");
  assert.equal(typeWithArticle("salon"), "un salón");
  assert.match(seekWaText({ type: "casa", owner_name: "Pedro" }), /buscás una casa/);
  assert.match(seekWaText({ types: ["casa", "departamento"], districts: ["Villa Tulumaya", "El Vergel"], owner_name: "Pedro" }), /buscás una casa o un departamento en Villa Tulumaya o El Vergel/);
});

test("Busco: renglón de resumen con tipos, distritos, tipo de alquiler y para cuándo", () => {
  assert.equal(
    seekHeadline({ types: ["casa", "departamento"], districts: ["Villa Tulumaya", "Costa de Araujo"], stay_kind: "para_vivir", urgency: "ya" }),
    "Casa o departamento · Villa Tulumaya, Costa de Araujo · Para vivir · Ya",
  );
  assert.equal(
    seekHeadline({ types: ["quincho", "salon", "cabana"], districts: [], stay_kind: "por_dias", urgency: "proximo_mes" }),
    "Quincho, salón o cabaña · Por días",
  );
  assert.equal(seekHeadline({ type: "cualquiera", district: null }), "Cualquiera · Para vivir", "pedido viejo sin «para cuándo» no lo inventa");
  assert.equal(seekHeadline({ type: "local", district: "Jocolí" }), "Local · Jocolí · Para vivir");
  assert.equal(seekHeadline({ types: ["casa"], stay_kind: "para_vivir", urgency: null }), "Casa · Para vivir");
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

test("Busco: casillas de tipo y distrito, para vivir o por días, ¿para cuándo? y lista con filtro", async () => {
  const win = installDom();
  const api = await import("../src/api.js");
  const { renderSeekNew, renderSeeks } = await import("../src/pages/seeks.js");
  const view = document.createElement("div");
  document.body.append(view);
  const session = await api.signInDemo(IDS.pedro);
  await renderSeekNew(view, { parts: ["busco", "nuevo"], params: new URLSearchParams() }, session);
  const form = view.querySelector("[data-testid=seek-form]");
  const check = (testid, on = true) => {
    const input = form.querySelector(`[data-testid='${testid}']`);
    input.checked = on;
    input.dispatchEvent(new win.Event("change", { bubbles: true }));
  };
  assert.equal(form.querySelectorAll("[name=types]").length, 7, "siete tipos con casillas");
  assert.equal(form.querySelector("[name=types][value=cualquiera]"), null, "ya no hay «Cualquier cosa»");
  assert.equal(form.querySelector("[data-testid=seek-stay-para_vivir]").checked, true, "para vivir por defecto");
  assert.equal(form.querySelector("[data-testid=seek-urgency]").hidden, false);
  assert.match(form.querySelector("[data-testid=seek-urgency] legend").textContent, /opcional/);
  assert.ok([...form.querySelectorAll("[name=urgency]")].every((input) => !input.checked), "ningún «para cuándo» marcado");
  assert.equal(form.querySelector("[data-testid=seek-district-any]").checked, true, "cualquier distrito por defecto");
  assert.equal(view.querySelector("[data-seek-dates]").hidden, true, "las fechas no aparecen para vivir");
  assert.equal(view.textContent.includes("Para qué fecha"), false);

  // Casa + departamento: para vivir, presupuesto por mes.
  check("seek-type-casa");
  check("seek-type-departamento");
  assert.match(view.querySelector("[data-budget-label]").textContent, /por mes/);
  assert.equal(view.querySelector("[data-testid=seek-people]").required, false);

  // Elegir distritos desmarca «Cualquier distrito»; desmarcarlos todos lo vuelve a marcar.
  check("seek-district-Villa Tulumaya");
  assert.equal(form.querySelector("[data-testid=seek-district-any]").checked, false);
  check("seek-district-Villa Tulumaya", false);
  assert.equal(form.querySelector("[data-testid=seek-district-any]").checked, true);
  check("seek-district-Villa Tulumaya");
  check("seek-district-Costa de Araujo");
  check("seek-urgency-ya");
  form.querySelector("[name=budget]").value = "450000";
  form.querySelector("[name=note]").value = "Pareja con un gato, buscamos algo con patio";
  form.dispatchEvent(new win.Event("submit", { cancelable: true }));
  await tick();
  const mine = (await api.mySeeks()).find((s) => /gato/.test(s.note));
  assert.deepEqual(mine.types, ["casa", "departamento"]);
  assert.deepEqual(mine.districts, ["Villa Tulumaya", "Costa de Araujo"]);
  assert.equal(mine.stay_kind, "para_vivir");
  assert.equal(mine.urgency, "ya");

  // Solo quincho: pasa solo a «Por días», pide personas y muestra entrada y salida.
  view.innerHTML = "";
  await renderSeekNew(view, { parts: ["busco", "nuevo"], params: new URLSearchParams() }, session);
  const form2 = view.querySelector("[data-testid=seek-form]");
  form2.querySelector("[data-testid=seek-urgency-ya]").checked = true;
  const quincho = form2.querySelector("[data-testid=seek-type-quincho]");
  quincho.checked = true;
  quincho.dispatchEvent(new win.Event("change", { bubbles: true }));
  assert.equal(form2.querySelector("[data-testid=seek-stay-por_dias]").checked, true);
  assert.equal(form2.querySelector("[data-testid=seek-urgency]").hidden, true, "en «Por días» se oculta «¿Para cuándo?»");
  assert.ok([...form2.querySelectorAll("[name=urgency]")].every((input) => !input.checked), "al pasar a por días se limpia el «para cuándo»");
  assert.equal(view.querySelector("[data-seek-dates]").hidden, false);
  assert.equal(view.querySelector("[data-testid=seek-people]").required, true);
  assert.match(view.querySelector("[data-budget-label]").textContent, /por día/);
  form2.querySelector("[name=people]").value = "35";
  form2.querySelector("[name=budget]").value = "150000";
  form2.querySelector("[name=note]").value = "Asado de fin de año del club, 35 personas";
  form2.dispatchEvent(new win.Event("submit", { cancelable: true }));
  await tick();

  view.innerHTML = "";
  await renderSeeks(view, { parts: ["busco"], params: new URLSearchParams("tipo=quincho") });
  const cards = view.querySelectorAll("[data-testid=seek-card]");
  assert.ok(cards.length >= 2);
  assert.ok([...cards].every((card) => /Quincho/.test(card.querySelector(".eyebrow").textContent)));
  assert.match(view.textContent, /Para 35 personas/);
  assert.ok(view.querySelector("[data-testid=seek-filter-quincho].on"));

  view.innerHTML = "";
  await renderSeeks(view, { parts: ["busco"], params: new URLSearchParams() });
  assert.match(view.textContent, /Casa o departamento · Villa Tulumaya, Costa de Araujo · Para vivir · Ya/);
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
