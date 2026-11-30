import assert from "node:assert/strict";
import test from "node:test";
import { fullDb } from "./full-db.js";

test("repaso de suscripciones: llama a mp-webhook con el secreto de los mails solo si hay algo que repasar", async () => {
  const t = await fullDb(["migration-mp-repaso.sql"]);
  await t.db.exec(`
    create table net.calls (url text, body jsonb, headers jsonb);
    create or replace function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int)
      returns bigint language sql as $$ insert into net.calls values (url, body, headers); select 1::bigint $$;`);
  const run = async () => (await t.one("select private.repasar_suscripciones() as r")).r;

  // Sin suscripciones vivas no se llama a nada.
  assert.equal(await run(), "nada");
  const user = await t.user("Ana Gómez");
  await t.q(`insert into public.subscriptions (user_id, plan_id, billing_interval, amount_ars, status, mp_preapproval_id)
             values ($1, 'plus', 'month', 6900, 'pending', 'mp-1')`, [user]);

  // Sin el secreto real (avisar_mail de prueba) avisa y no llama.
  assert.equal(await run(), "sin_secreto");
  assert.equal((await t.q("select * from net.calls")).length, 0);

  await t.db.exec(`create or replace function private.avisar_mail(payload jsonb) returns void language plpgsql as $f$
    begin perform net.http_post(url := 'x', body := payload, headers := jsonb_build_object('x-webhook-secret', 'secreto-de-prueba'), timeout_milliseconds := 1); end $f$;`);
  assert.equal(await run(), "enviado");
  const [call] = await t.q("select * from net.calls");
  assert.match(call.url, /\/functions\/v1\/mp-webhook$/);
  assert.deepEqual(call.body, { action: "reconcile" });
  assert.equal(call.headers["x-webhook-secret"], "secreto-de-prueba");

  // Un pendiente viejo (más de 2 días) ya no se repasa.
  await t.q("update public.subscriptions set created_at = now() - interval '3 days'");
  assert.equal(await run(), "nada");
});
