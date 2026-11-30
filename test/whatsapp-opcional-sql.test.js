import assert from "node:assert/strict";
import test from "node:test";
import { fullDb } from "./full-db.js";

test("el perfil acepta WhatsApp vacío y publicar sigue pidiendo el número", async () => {
  const t = await fullDb(["migration-whatsapp-opcional.sql"]);
  const id = await t.user("Ana Gómez");
  await t.q("update public.profiles set whatsapp = $2 where id = $1", [id, ""]);
  const row = await t.one("select whatsapp, full_name from public.profiles where id = $1", [id]);
  assert.equal(row.whatsapp, null, "el vacío se guarda como null");
  assert.equal(row.full_name, "Ana Gómez");
  await assert.rejects(
    () => t.listing(id, "casa"),
    /WhatsApp antes de publicar/,
  );
  await t.q("update public.profiles set whatsapp = $2 where id = $1", [id, "2615550099"]);
  const listingId = await t.listing(id, "casa");
  assert.ok(listingId);
});
