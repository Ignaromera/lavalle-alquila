import assert from "node:assert/strict";
import test from "node:test";
import { fullDb } from "./full-db.js";

test("mail de confirmación de suscripción: sale una sola vez por suscripción, con el próximo cobro", async () => {
  const t = await fullDb(["migration-mail-confirmacion.sql"]);
  const user = await t.user("Ana Gómez");
  const { id } = await t.one(`insert into public.subscriptions (user_id, plan_id, billing_interval, amount_ars, status, mp_preapproval_id, confirmation_sent_at)
    values ($1, 'pro', 'month', 14900, 'pending', 'mp-1', now()) returning id`, [user]);
  const started = async () => (await t.q("select payload from private.mails where payload->>'type' = 'subscription_started'")).map((r) => r.payload);

  const row0 = await t.one("select confirmation_sent_at from public.subscriptions where id = $1", [id]);
  assert.equal(row0.confirmation_sent_at, null, "al crearla no se puede marcar como enviada");
  assert.equal((await started()).length, 0);

  // Webhook: pasa a authorized → 1 mail con plan, monto y próximo cobro.
  await t.q(`update public.subscriptions set status = 'authorized', next_payment_at = '2026-12-30T13:55:36Z',
             access_until = '2027-01-02T13:55:36Z' where id = $1`, [id]);
  let mails = await started();
  assert.equal(mails.length, 1);
  assert.equal(mails[0].plan, "pro");
  assert.equal(Number(mails[0].amount), 14900);
  assert.ok(String(mails[0].next).startsWith("2026-12-30"));

  // El repaso escribe lo mismo, se pausa y vuelve, o alguien intenta borrar la marca: no sale otro.
  await t.q("update public.subscriptions set status = 'authorized', mp_status = 'authorized' where id = $1", [id]);
  await t.q("update public.subscriptions set status = 'paused' where id = $1", [id]);
  await t.q("update public.subscriptions set status = 'authorized' where id = $1", [id]);
  await t.q("update public.subscriptions set confirmation_sent_at = null where id = $1", [id]);
  await t.q("update public.subscriptions set status = 'authorized' where id = $1", [id]);
  assert.equal((await started()).length, 1);
  assert.ok((await t.one("select confirmation_sent_at from public.subscriptions where id = $1", [id])).confirmation_sent_at);

  // La cancelación sigue mandando su propio mail.
  await t.q("update public.subscriptions set status = 'cancelled' where id = $1", [id]);
  assert.equal((await t.q("select 1 from private.mails where payload->>'type' = 'subscription_cancelled'")).length, 1);

  // Otra suscripción nueva del mismo usuario sí recibe su confirmación.
  await t.q(`insert into public.subscriptions (user_id, plan_id, billing_interval, amount_ars, status, mp_preapproval_id)
             values ($1, 'plus', 'month', 6900, 'authorized', 'mp-2')`, [user]);
  assert.equal((await started()).length, 2);
});
