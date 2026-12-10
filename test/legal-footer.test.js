import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Window } from "happy-dom";
import { appendLegalFooter, legalLinksHtml, REGRET_HREF } from "../src/pages/auth-ui.js";
import { parseRoute } from "../src/router.js";

test("el pie muestra Cómo funciona, Planes, contacto, Ayuda, Legales y el Botón de arrepentimiento", () => {
  const win = new Window({ url: "https://lavallealquila.com.ar/" });
  win.document.body.innerHTML = legalLinksHtml();
  const link = win.document.querySelector("[data-testid=boton-arrepentimiento]");
  assert.ok(link, "el pie tiene que mostrar el botón");
  assert.equal(link.textContent, "Botón de arrepentimiento");
  assert.equal(link.getAttribute("href"), "#/arrepentimiento");
  assert.equal(REGRET_HREF, "#/arrepentimiento");
  const labels = [...win.document.querySelectorAll("nav.legal a")].map((a) => a.textContent);
  assert.deepEqual(labels, ["Cómo funciona", "Planes", "Contacto", "Ayuda", "Legales", "Botón de arrepentimiento"]);
  assert.equal(win.document.querySelector("[data-testid=footer-como-funciona]").getAttribute("href"), "#/como-funciona");
  assert.equal(win.document.querySelector("[data-testid=footer-planes]").getAttribute("href"), "#/planes");
  assert.equal(win.document.querySelector("[data-testid=footer-contacto]").getAttribute("href"), "mailto:lavallealquila@gmail.com");
  const ayuda = win.document.querySelector("[data-testid=footer-ayuda]");
  assert.match(ayuda.getAttribute("href"), /#\/ayuda/);
  assert.match(win.document.querySelector("[data-testid=footer-legales]").getAttribute("href"), /legales\.html$/);
  assert.equal(win.document.querySelector("[data-testid=footer-soporte]"), null);
  assert.equal(win.document.querySelector("[data-testid=footer-feedback]"), null);
  assert.equal(win.document.body.textContent.includes("Soporte:"), false);
  assert.match(win.document.body.textContent, /lavallealquila@gmail\.com/);
  assert.equal(win.document.body.textContent.includes("Términos y condiciones"), false);
  assert.equal(win.document.body.textContent.includes("Política de privacidad"), false);
  win.happyDOM.close();
});

test("appendLegalFooter agrega el pie una sola vez", () => {
  const win = new Window({ url: "https://lavallealquila.com.ar/" });
  const view = win.document.createElement("div");
  win.document.body.append(view);
  appendLegalFooter(view);
  appendLegalFooter(view);
  assert.equal(view.querySelectorAll("nav.legal").length, 1);
  assert.equal(view.querySelectorAll("[data-testid=boton-arrepentimiento]").length, 1);
  win.happyDOM.close();
});

test("las rutas #/como-funciona, #/arrepentimiento, #/ayuda y el alias #/sugerencias", () => {
  globalThis.location = { hash: "#/como-funciona" };
  assert.equal(parseRoute().name, "how");
  globalThis.location = { hash: "#/arrepentimiento" };
  assert.equal(parseRoute().name, "regret");
  globalThis.location = { hash: "#/ayuda" };
  assert.equal(parseRoute().name, "feedback");
  globalThis.location = { hash: "#/sugerencias" };
  assert.equal(parseRoute().name, "feedback");
  delete globalThis.location;
});

test("legales.html junta Términos y Privacidad, con anclas, y el Botón de arrepentimiento queda visible", () => {
  const html = readFileSync(new URL("../public/legales.html", import.meta.url), "utf8");
  assert.match(html, /id="terminos"/);
  assert.match(html, /id="privacidad"/);
  assert.match(html, /id="arrepentimiento"/);
  assert.match(html, /<a class="regret" href="\.\/#\/arrepentimiento"[^>]*>Botón de arrepentimiento<\/a>/);
  // Cómo funciona y Planes están en el menú de arriba, no en el pie.
  assert.match(html, /<nav class="foot"[^>]*>\s*<a href="\.\/#\/ayuda">Ayuda<\/a> <a href="\.\/legales\.html">Legales<\/a> <a href="\.\/#\/arrepentimiento">Botón de arrepentimiento<\/a>\s*<\/nav>/);
  for (const href of ["./#/como-funciona", "./#/planes", "./#/ayuda", "./legales.html", "./#/arrepentimiento"]) {
    assert.ok(html.includes(`href="${href}"`), `falta ${href}`);
  }
  assert.doesNotMatch(html, /borrador|pendiente de revisión/i, "la nota de borrador no va en el sitio público");
  assert.doesNotMatch(html, /\b(3|tres)\s+denuncias\b/i, "nunca se publica el umbral de ocultamiento");
  assert.match(html, /mailto:lavallealquila@gmail\.com/);
  assert.doesNotMatch(html, /jirfcarp@gmail\.com/, "el mail viejo no tiene que quedar como contacto");
  assert.match(html, /Última actualización: 30 de noviembre de 2026/);
});

for (const [page, dest] of [["terminos", "#terminos"], ["privacidad", "#privacidad"]]) {
  test(`${page}.html redirige a la sección correspondiente de Legales`, () => {
    const html = readFileSync(new URL(`../public/${page}.html`, import.meta.url), "utf8");
    assert.match(html, /location\.replace\(dest \+ hash\)/);
    assert.match(html, new RegExp(`hash = "${dest}"`));
    assert.match(html, /legales\.html/);
    assert.match(html, new RegExp(`href="./legales.html${dest}"`));
  });
}

test("términos: arrepentimiento de 10 días, renovación, cancelar, jurisdicción Mendoza y Defensa del Consumidor", () => {
  const html = readFileSync(new URL("../public/legales.html", import.meta.url), "utf8");
  for (const re of [/id="arrepentimiento"/, /10 días corridos/, /artículo 34 de la Ley 24\.240/, /Resolución 424\/2020/,
    /renuevan solos/, /«Mi suscripción»/, /Monotributo/, /CUIT 20-44438000-5/, /Barrio Epi Equen casa 8, Tulumaya, Lavalle, Mendoza/, /Provincia de Mendoza/, /No es una inmobiliaria ni un intermediario/i,
    /https:\/\/www\.argentina\.gob\.ar\/produccion\/defensadelconsumidor\/formulario/, /Vigentes desde el 27 de noviembre de 2026/,
    /\$6\.900/, /\$14\.900/, /\$100\.000/, /no verifica la identidad/i]) {
    assert.match(html, re);
  }
});

test("privacidad: Ley 25.326, proveedores y la leyenda de la AAIP", () => {
  const html = readFileSync(new URL("../public/legales.html", import.meta.url), "utf8");
  for (const re of [/Ley 25\.326/, /CUIT 20-44438000-5/, /Barrio Epi Equen casa 8, Tulumaya, Lavalle, Mendoza/, /Supabase/, /Mercado Pago/, /nunca los ve ni los guarda/, /Google/, /Resend/,
    /La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley N° 25\.326, tiene la atribución de atender las denuncias y reclamos/,
    /artículo 14, inciso 3/, /borrar tu cuenta entera/, /Google Analytics/, /cookies de medición/]) {
    assert.match(html, re);
  }
});
