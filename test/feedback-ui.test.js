import assert from "node:assert/strict";
import test from "node:test";
import { Window } from "happy-dom";
import { feedbackHref, feedbackWaitMs, markFeedbackSent, normalizeFeedback } from "../src/feedback.js";
import { bindFeedbackForm, feedbackFormHtml, renderFeedback } from "../src/pages/feedback.js";
import { legalLinksHtml } from "../src/pages/auth-ui.js";
import { parseRoute } from "../src/router.js";

function mount(html) {
  const win = new Window({ url: "https://lavallealquila.com.ar/#/sugerencias" });
  globalThis.FormData = win.FormData;
  win.document.body.innerHTML = html;
  return win;
}

test("normaliza tipo, recorta y exige un mensaje; el mail es opcional", () => {
  const clean = normalizeFeedback({ kind: "suggestion", message: "  Más filtros  ", email: " Ana@Test.ar ", route: "/mapa" });
  assert.deepEqual({ kind: clean.kind, message: clean.message, email: clean.email, route: clean.route }, {
    kind: "suggestion", message: "Más filtros", email: "ana@test.ar", route: "/mapa",
  });
  assert.equal(normalizeFeedback({ message: "Hola, esto es un problema" }).kind, "problem");
  assert.throws(() => normalizeFeedback({ message: "hey" }), /unas palabras/);
  assert.throws(() => normalizeFeedback({ message: "Mensaje correcto", email: "mal" }), /mail/);
  assert.equal(normalizeFeedback({ message: "Mensaje correcto", email: "" }).email, "");
  const mem = { store: {}, getItem(k) { return this.store[k] ?? null; }, setItem(k, v) { this.store[k] = String(v); } };
  assert.equal(feedbackWaitMs(1_000, mem), 0);
  mem.setItem("la:feedback:last", "1000");
  assert.equal(feedbackWaitMs(1_000 + 10_000, mem) > 0, true);
  assert.equal(feedbackWaitMs(1_000 + 60_000, mem), 0);
});

test("el formulario aclara cómo mandar una captura, sin aceptar archivos", () => {
  const win = mount(feedbackFormHtml());
  const hint = win.document.querySelector("[data-testid=feedback-capture-hint]");
  assert.ok(hint);
  assert.equal(hint.textContent, "Si querés mandarnos una captura, escribinos a lavallealquila@gmail.com.");
  assert.equal(hint.querySelector("a").getAttribute("href"), "mailto:lavallealquila@gmail.com");
  assert.ok(hint.classList.contains("fine"));
  assert.equal(win.document.querySelector("input[type=file]"), null);
  win.happyDOM.close();
});

test("el pie tiene Ayuda y recuerda la pantalla; #/sugerencias sigue abriendo el formulario", () => {
  const win = new Window({ url: "https://lavallealquila.com.ar/#/mapa" });
  globalThis.location = win.location;
  win.document.body.innerHTML = legalLinksHtml("", "/mapa");
  const link = win.document.querySelector("[data-testid=footer-ayuda]");
  assert.equal(link.textContent, "Ayuda");
  assert.equal(link.getAttribute("href"), "#/ayuda?desde=%2Fmapa");
  assert.equal(feedbackHref("/como-funciona"), "#/ayuda?desde=%2Fcomo-funciona");
  assert.equal(feedbackHref("/ayuda"), "#/ayuda");
  assert.equal(feedbackHref("/sugerencias"), "#/ayuda");
  globalThis.location = { hash: "#/ayuda" };
  assert.equal(parseRoute().name, "feedback");
  globalThis.location = { hash: "#/sugerencias" };
  assert.equal(parseRoute().name, "feedback");
  delete globalThis.location;
  win.happyDOM.close();
});

test("el formulario manda el mensaje, muestra las gracias y espera entre envíos", async () => {
  const storage = { store: {}, getItem(k) { return this.store[k] ?? null; }, setItem(k, v) { this.store[k] = String(v); } };
  const sent = [];
  const win = mount(`<div data-feedback-slot>${feedbackFormHtml("ana@test.ar")}</div>`);
  bindFeedbackForm(win.document.body, {
    route: "/mapa",
    submit: async (fields) => { sent.push(fields); return true; },
    storage,
    now: () => 1_000,
  });
  const form = win.document.querySelector("[data-feedback-form]");
  form.querySelector("[data-testid=feedback-kind-suggestion]").checked = true;
  form.querySelector("[name=message]").value = "Estaría bueno filtrar por dormitorios";
  form.dispatchEvent(new win.Event("submit", { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].kind, "suggestion");
  assert.equal(sent[0].email, "ana@test.ar");
  assert.equal(sent[0].route, "/mapa");
  assert.ok(win.document.querySelector("[data-testid=feedback-done]"));
  assert.match(win.document.body.textContent, /¡Gracias por avisarnos!/);
  assert.ok(feedbackWaitMs(1_000 + 10_000, storage) > 0);
  markFeedbackSent(1_000, storage);
  win.happyDOM.close();
});

test("el honeypot no manda nada y igual muestra las gracias", async () => {
  const sent = [];
  const win = mount(`<div data-feedback-slot>${feedbackFormHtml()}</div>`);
  bindFeedbackForm(win.document.body, { submit: async (f) => { sent.push(f); }, storage: { getItem() { return null; }, setItem() {} } });
  const form = win.document.querySelector("[data-feedback-form]");
  form.querySelector("[name=message]").value = "Un mensaje largo de prueba";
  form.querySelector("[name=website]").value = "http://spam.example";
  form.dispatchEvent(new win.Event("submit", { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(sent.length, 0);
  assert.ok(win.document.querySelector("[data-testid=feedback-done]"));
  win.happyDOM.close();
});

test("Ayuda muestra el mail de soporte, el formulario y un link destacado a Cómo funciona", async () => {
  const win = new Window({ url: "https://lavallealquila.com.ar/#/ayuda" });
  globalThis.document = win.document;
  const view = win.document.createElement("div");
  win.document.body.append(view);
  await renderFeedback(view, { parts: ["ayuda"], params: new URLSearchParams() }, null);
  assert.equal(view.querySelector("h1").textContent, "Ayuda");
  assert.match(view.textContent, /lavallealquila@gmail\.com/);
  const how = view.querySelector("[data-testid=ayuda-como-funciona]");
  assert.ok(how, "tiene que haber un link destacado a Cómo funciona");
  assert.equal(how.getAttribute("href"), "#/como-funciona");
  assert.ok(view.querySelector("[data-testid=feedback-form]"));
  assert.ok(view.querySelector("[data-testid=feedback-capture-hint]"));
  win.happyDOM.close();
});
