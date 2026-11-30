import assert from "node:assert/strict";
import test from "node:test";
import { addListing, addProfile, addSeek, emptyStore, updateProfile } from "../src/demo-store.js";
import { optionalWhatsapp } from "../src/format.js";

test("el perfil se puede guardar sin WhatsApp, pero publicar un aviso o un Busco lo exige", () => {
  const store = emptyStore();
  const person = addProfile(store, { full_name: "Eva Ríos", whatsapp: "2615550000" });
  updateProfile(store, person.id, { whatsapp: "" });
  assert.equal(person.whatsapp, "");
  updateProfile(store, person.id, { full_name: "Eva Ríos", whatsapp: "   " });
  assert.equal(person.whatsapp, "");
  assert.throws(() => addListing(store, person.id, {}), /WhatsApp antes de publicar/);
  assert.throws(() => addSeek(store, person.id, {}), /WhatsApp antes de publicar/);
  updateProfile(store, person.id, { whatsapp: "2615550000" });
  assert.match(person.whatsapp, /^5492615550000$/);
});

test("un WhatsApp mal escrito se rechaza, y el vacío es válido en el perfil", () => {
  assert.equal(optionalWhatsapp(""), "");
  assert.equal(optionalWhatsapp("   "), "");
  assert.equal(optionalWhatsapp("2615551234"), "5492615551234");
  assert.throws(() => optionalWhatsapp("123"), /Revisá el WhatsApp/);
});
