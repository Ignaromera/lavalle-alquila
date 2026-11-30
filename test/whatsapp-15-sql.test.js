import assert from "node:assert/strict";
import test from "node:test";
import { fullDb } from "./full-db.js";

test("la base normaliza el 15 y rechaza un número argentino que no cierra", async () => {
  const t = await fullDb(["migration-whatsapp-opcional.sql", "migration-whatsapp-15.sql"]);

  assert.equal((await t.one("select public.normalize_whatsapp($1) as n", ["0261 15 555-1234"])).n, "5492615551234");
  assert.equal((await t.one("select public.normalize_whatsapp($1) as n", ["011 15 2345 6789"])).n, "5491123456789");
  assert.equal((await t.one("select public.normalize_whatsapp($1) as n", ["02622 15 12-3456"])).n, "5492622123456");
  assert.equal((await t.one("select public.normalize_whatsapp($1) as n", ["54 261 555-1234"])).n, "5492615551234");
  assert.equal((await t.one("select public.normalize_whatsapp($1) as n", ["+54 9 261 15 555-1234"])).n, "5492615551234");
  assert.equal((await t.one("select public.normalize_whatsapp($1) as n", ["261 555-1234"])).n, "5492615551234");
  assert.equal((await t.one("select public.is_whatsapp(public.normalize_whatsapp($1)) as ok", ["15 555 1234"])).ok, false);
  assert.equal((await t.one("select public.is_whatsapp(public.normalize_whatsapp($1)) as ok", ["0263 15 442123"])).ok, false);
  assert.equal((await t.one("select public.is_whatsapp($1) as ok", ["5492615551234"])).ok, true);
  assert.equal((await t.one("select public.is_whatsapp($1) as ok", ["542615551234"])).ok, false);
  assert.equal((await t.one("select public.is_whatsapp($1) as ok", ["59899123456"])).ok, true);

  const id = await t.user("Ana Gómez");
  await t.q("update public.profiles set whatsapp = $2 where id = $1", [id, "0261 15 555-1234"]);
  const row = await t.one("select whatsapp from public.profiles where id = $1", [id]);
  assert.equal(row.whatsapp, "5492615551234", "el trigger guarda el número ya normalizado");

  await assert.rejects(
    () => t.q("update public.profiles set whatsapp = $2 where id = $1", [id, "15 555 1234"]),
    /Revisá el WhatsApp/,
  );
  await t.q("update public.profiles set whatsapp = $2 where id = $1", [id, ""]);
  assert.equal((await t.one("select whatsapp from public.profiles where id = $1", [id])).whatsapp, null);
});
