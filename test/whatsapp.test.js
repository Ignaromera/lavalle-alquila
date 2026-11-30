import assert from "node:assert/strict";
import test from "node:test";
import { Window } from "happy-dom";
import {
  formatWhatsapp,
  isWhatsapp,
  normalizeWhatsapp,
  optionalWhatsapp,
  waLink,
  WHATSAPP_ERROR,
} from "../src/format.js";
import { bindWhatsappFields } from "../src/whatsapp-field.js";

function installDom() {
  const win = new Window({ url: "https://lavallealquila.com.ar/?demo=1#/publicar" });
  globalThis.window = win;
  globalThis.document = win.document;
  return win;
}

const CASES = [
  // Los que ya andaban
  ["261 555-1234", "5492615551234"],
  ["0261 5551234", "5492615551234"],
  ["+54 9 261 555 1234", "5492615551234"],
  ["5492615551234", "5492615551234"],
  ["2634421234", "5492634421234"],
  ["00 54 9 261 555 1234", "5492615551234"],
  // Nacional con 15, característica de 3 (Mendoza)
  ["0261 15 555-1234", "5492615551234"],
  ["261 15 5551234", "5492615551234"],
  ["0263 15 442-1234", "5492634421234"],
  ["0260 15 444-1234", "5492604441234"],
  // Característica de 2 (Buenos Aires)
  ["011 15 2345 6789", "5491123456789"],
  ["11 15 2345-6789", "5491123456789"],
  // Característica de 4
  ["02622 15 12-3456", "5492622123456"],
  ["2622 15 123456", "5492622123456"],
  // 54 sin el 9
  ["54 261 555-1234", "5492615551234"],
  ["+54 2615551234", "5492615551234"],
  ["542615551234", "5492615551234"],
  // 54 9 con 15 en el medio
  ["+54 9 261 15 555-1234", "5492615551234"],
  ["+54 9 11 15 2345 6789", "5491123456789"],
  ["+54 9 2622 15 123456", "5492622123456"],
  ["+54 9 0261 15 555-1234", "5492615551234"],
  // 54 sin 9, con 15
  ["54 261 15 555-1234", "5492615551234"],
];

test("normaliza celulares argentinos, con o sin el 15", () => {
  for (const [input, expected] of CASES) {
    assert.equal(normalizeWhatsapp(input), expected, input);
    assert.equal(isWhatsapp(normalizeWhatsapp(input)), true, input);
  }
});

test("sin característica, el 15 solo no es un número válido", () => {
  assert.equal(isWhatsapp(normalizeWhatsapp("15 555 1234")), false);
  assert.throws(() => optionalWhatsapp("15 555 1234"), new RegExp(WHATSAPP_ERROR.slice(0, 18)));
});

test("un 15 con el número corto se rechaza", () => {
  assert.equal(isWhatsapp(normalizeWhatsapp("0263 15 442123")), false);
  assert.equal(isWhatsapp(normalizeWhatsapp("011 15 2345 678")), false);
});

test("si empieza con 54, tiene que quedar 549 y 10 dígitos", () => {
  assert.equal(isWhatsapp(normalizeWhatsapp("54123")), false);
  assert.equal(isWhatsapp("542615551234"), false);
  assert.equal(isWhatsapp("5492615551234"), true);
});

test("un número de otro país sigue pasando la regla general", () => {
  assert.equal(normalizeWhatsapp("+598 99 123 456"), "59899123456");
  assert.equal(isWhatsapp(normalizeWhatsapp("+598 99 123 456")), true);
  assert.equal(isWhatsapp(normalizeWhatsapp("+56 9 8765 4321")), true);
});

test("formatea el número para mostrarlo", () => {
  assert.equal(formatWhatsapp("0261 15 555-1234"), "+54 9 261 555-1234");
  assert.equal(formatWhatsapp("011 15 2345 6789"), "+54 9 11 2345-6789");
  assert.equal(formatWhatsapp("02622 15 12-3456"), "+54 9 2622 12-3456");
  assert.equal(formatWhatsapp("123"), "");
});

test("el link de WhatsApp usa el número ya normalizado", () => {
  assert.equal(waLink("0261 15 555-1234"), "https://wa.me/5492615551234");
  assert.equal(waLink("261 555-1234", "Hola"), "https://wa.me/5492615551234?text=Hola");
});

test("en el campo se ve cómo se guarda y un link para probarlo", () => {
  const win = installDom();
  document.body.innerHTML = `<label class="field">WhatsApp
    <input name="whatsapp" value="" data-testid="wa" />
    <span class="fine wa-hint" data-wa-hint data-testid="hint">Lo vas a necesitar para publicar.</span>
  </label>`;
  bindWhatsappFields(document.body);
  const input = document.querySelector("[data-testid=wa]");
  const hint = document.querySelector("[data-testid=hint]");
  assert.match(hint.textContent, /Lo vas a necesitar para publicar/);

  input.value = "0261 15 555-1234";
  input.dispatchEvent(new win.Event("input", { bubbles: true }));
  assert.match(hint.textContent, /Se va a guardar como \+54 9 261 555-1234/);
  const link = hint.querySelector("a");
  assert.equal(link.getAttribute("href"), "https://wa.me/5492615551234");
  assert.equal(link.getAttribute("target"), "_blank");
  assert.equal(input.getAttribute("aria-invalid"), null);

  input.value = "15 555 1234";
  input.dispatchEvent(new win.Event("input", { bubbles: true }));
  assert.equal(hint.textContent, WHATSAPP_ERROR);
  assert.equal(hint.querySelector("a"), null);
  assert.equal(input.getAttribute("aria-invalid"), "true");

  input.value = "";
  input.dispatchEvent(new win.Event("input", { bubbles: true }));
  assert.match(hint.textContent, /Lo vas a necesitar para publicar/);
  assert.equal(input.getAttribute("aria-invalid"), null);
  win.happyDOM.close();
});
