import assert from "node:assert/strict";
import test from "node:test";
import { emailErrorMessage, isValidEmail, suggestEmail } from "../src/email.js";

test("un mail válido tiene @, un punto en el dominio y una terminación de 2 o más letras", () => {
  assert.equal(isValidEmail("lavallealquila@gmail.com"), true);
  assert.equal(isValidEmail("  ANA@Test.ar  "), true);
  assert.equal(isValidEmail("juan@correo.com.ar"), true);
  assert.equal(isValidEmail("lavallealquila@gmailcom"), false);
  assert.equal(isValidEmail("hola@algo"), false);
  assert.equal(isValidEmail("hola@.com"), false);
  assert.equal(isValidEmail("sin arroba.com"), false);
  assert.equal(isValidEmail("a @gmail.com"), false);
  assert.equal(isValidEmail(""), false);
});

test("sugiere correcciones para errores típicos como gmailcom o gmail.con", () => {
  assert.equal(suggestEmail("lavallealquila@gmailcom"), "lavallealquila@gmail.com");
  assert.equal(suggestEmail("ana@gmail.con"), "ana@gmail.com");
  assert.equal(suggestEmail("ana@gmial.com"), "ana@gmail.com");
  assert.equal(suggestEmail("ana@hotmail.con"), "ana@hotmail.com");
  assert.equal(suggestEmail("ana@gmail.com"), null);
  assert.equal(emailErrorMessage("lavallealquila@gmailcom"), "Ese mail no es válido. ¿Quisiste decir lavallealquila@gmail.com?");
  assert.equal(emailErrorMessage("hola@algo"), "Ese mail no es válido. Revisalo (por ejemplo: nombre@gmail.com)");
  assert.equal(emailErrorMessage("   "), "Escribí tu mail.");
});
