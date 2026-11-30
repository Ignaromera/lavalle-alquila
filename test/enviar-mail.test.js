import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { transformSync } from "esbuild";

// Se carga la Edge Function real (TypeScript) con un Deno, un Supabase y un Resend de mentira.
async function loadFunction() {
  const src = readFileSync(new URL("../supabase/functions/enviar-mail/index.ts", import.meta.url), "utf8")
    .replace('import { createClient } from "npm:@supabase/supabase-js@2";', "const createClient = globalThis.__createClient;");
  const js = transformSync(src, { loader: "ts", format: "esm" }).code;
  const file = path.join(mkdtempSync(path.join(tmpdir(), "la-mail-")), "enviar-mail.mjs");
  writeFileSync(file, js);
  let handler;
  const env = { WEBHOOK_SECRET: "s3", RESEND_API_KEY: "re_test", SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k" };
  globalThis.Deno = { serve: (h) => { handler = h; }, env: { get: (k) => env[k] } };
  globalThis.__createClient = () => ({
    auth: { admin: { getUserById: async () => ({ data: { user: { email: "ana@example.com", user_metadata: {} } }, error: null }) } },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { full_name: "Ana María Pérez" } }) }) }) }),
  });
  await import(`${pathToFileURL(file).href}?t=${Date.now()}`);
  return handler;
}

async function send(handler, payload) {
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { sent.push({ url: String(url), body: JSON.parse(init.body) }); return new Response("{}", { status: 200 }); };
  try {
    const res = await handler(new Request("https://x.supabase.co/functions/v1/enviar-mail", {
      method: "POST",
      headers: { "content-type": "application/json", "x-webhook-secret": "s3" },
      body: JSON.stringify({ user_id: "11111111-1111-4111-8111-111111111111", ...payload }),
    }));
    return { res, sent };
  } finally {
    globalThis.fetch = realFetch;
  }
}

test("mails de suscripción: los 4 salen por Resend, con nombre, plan y sin variables sin completar", async () => {
  const handler = await loadFunction();

  let { res, sent } = await send(handler, { type: "subscription_started", plan: "pro", interval: "year", amount: 100000, until: "2027-12-04T12:00:00.000Z" });
  assert.equal(res.status, 200);
  assert.equal(sent[0].body.subject, "Ya sos Pro en Lavalle Alquila");
  assert.deepEqual(sent[0].body.to, ["ana@example.com"]);
  assert.match(sent[0].body.html, /¡Hola, Ana!/);
  assert.match(sent[0].body.html, /\$100\.000 por año/);
  assert.match(sent[0].body.html, /El próximo cobro es el 1 de diciembre de 2027\./);
  for (const item of ["Avisos ilimitados", "Hasta 2 avisos destacados", "Turnero para quinchos y salones", "«Busco»", "Cartel con QR", "Respuestas guardadas"]) {
    assert.ok(sent[0].body.html.includes(item), item);
  }
  assert.match(sent[0].body.html, /Cancelar suscripción/);
  assert.match(sent[0].body.html, /dentro de los 10 días/);
  assert.match(sent[0].body.html, /#\/arrepentimiento/);
  assert.match(sent[0].body.html, /mailto:lavallealquila@gmail\.com/);
  assert.match(sent[0].body.html, /https:\/\/lavallealquila\.com\.ar\/#\/suscripcion/);
  assert.equal(/\{\{/.test(sent[0].body.html), false);

  ({ res, sent } = await send(handler, { type: "payment_failed", plan: "plus", until: "2027-01-04T03:00:00.000Z" }));
  assert.equal(res.status, 200);
  assert.equal(sent[0].body.subject, "No pudimos cobrar tu suscripción");
  assert.match(sent[0].body.html, /plan <strong>Plus<\/strong>/);
  assert.match(sent[0].body.html, /sigue activo hasta el 4 de enero de 2027/);
  assert.equal(/\{\{/.test(sent[0].body.html), false);

  ({ res, sent } = await send(handler, { type: "subscription_cancelled", plan: "pro", until: "2027-01-04T15:00:00.000Z" }));
  assert.equal(sent[0].body.subject, "Cancelaste tu suscripción");
  assert.match(sent[0].body.html, /no te vamos a cobrar más/);
  assert.equal(/\{\{/.test(sent[0].body.html), false);

  ({ res, sent } = await send(handler, { type: "subscription_ended", plan: "pro" }));
  assert.equal(sent[0].body.subject, "Volviste al plan Gratis");
  assert.match(sent[0].body.html, /#\/planes/);
  assert.equal(/\{\{/.test(sent[0].body.html), false);
});

test("mails de suscripción: sin fecha, la frase queda vacía y el mail no se rompe; tipos viejos siguen andando", async () => {
  const handler = await loadFunction();
  let { res, sent } = await send(handler, { type: "subscription_started", plan: "plus", interval: "month", amount: 6900 });
  assert.equal(res.status, 200);
  assert.match(sent[0].body.html, /\$6\.900 por mes/);
  assert.equal(/próximo cobro es/.test(sent[0].body.html), false);
  assert.match(sent[0].body.html, /Hasta 3 avisos activos/);
  assert.equal(/Avisos ilimitados/.test(sent[0].body.html), false);
  ({ res, sent } = await send(handler, { type: "subscription_started", plan: "plus", interval: "month", amount: 6900, next: "2026-12-30T13:55:36.000Z", until: "2027-01-02T13:55:36.000Z" }));
  assert.match(sent[0].body.html, /El próximo cobro es el 30 de diciembre de 2026\./);
  ({ res, sent } = await send(handler, { type: "subscription_started", plan: "plus", interval: "month", amount: 6900, since: "2026-11-30T13:55:38.000Z" }));
  assert.match(sent[0].body.html, /se renueva sola cada mes desde el 30\/11\./);
  assert.match(sent[0].body.html, /href="https:\/\/lavallealquila\.com\.ar\/#\/arrepentimiento"[^>]*>Botón de arrepentimiento<\/a>/);
  assert.match(sent[0].body.html, /href="https:\/\/lavallealquila\.com\.ar\/#\/suscripcion"[^>]*>Cancelar suscripción<\/a>/);
  ({ res, sent } = await send(handler, { type: "welcome" }));
  assert.equal(res.status, 200);
  assert.equal(sent[0].body.subject, "Te damos la bienvenida a Lavalle Alquila");
  ({ res } = await send(handler, { type: "nada" }));
  assert.equal(res.status, 400);
});

test("la denuncia le llega a soporte y no busca un usuario denunciante", async () => {
  const handler = await loadFunction();
  const { res, sent } = await send(handler, {
    type: "report_received",
    reason: "estafa",
    details: "Pide seña por transferencia",
    title: "Casa con patio cerca de la plaza",
    link: "https://lavallealquila.com.ar/#/aviso/d39cd325-0ba5-47d6-a6b8-9b1913cfb4ff",
  });
  assert.equal(res.status, 200);
  assert.deepEqual(sent[0].body.to, ["lavallealquila@gmail.com"]);
  assert.equal(sent[0].body.subject, "Nueva denuncia en Lavalle Alquila");
  assert.match(sent[0].body.html, /Casa con patio cerca de la plaza/);
  assert.match(sent[0].body.html, /estafa/);
  assert.match(sent[0].body.html, /Pide seña por transferencia/);
  assert.match(sent[0].body.html, /#\/aviso\/d39cd325-0ba5-47d6-a6b8-9b1913cfb4ff/);
  assert.equal(/\{\{/.test(sent[0].body.html), false);
});

test("arrepentimiento: sale un mail al equipo y otro a quien lo pidió, los dos con el código", async () => {
  const handler = await loadFunction();
  const { res, sent } = await send(handler, {
    type: "regret_requested", code: "ARR-20261127-0007", name: "Beto Gómez", contact_email: "beto@example.com",
    account_email: "cuenta@example.com", reason: "<b>me arrepentí</b>",
  });
  assert.equal(res.status, 200);
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0].body.to, ["lavallealquila@gmail.com"]);
  assert.equal(sent[0].body.subject, "Pedido de arrepentimiento ARR-20261127-0007");
  assert.match(sent[0].body.html, /cuenta@example\.com/);
  assert.match(sent[0].body.html, /&lt;b&gt;me arrepentí/);
  assert.deepEqual(sent[1].body.to, ["beto@example.com"]);
  assert.equal(sent[1].body.subject, "Recibimos tu pedido de arrepentimiento (ARR-20261127-0007)");
  assert.match(sent[1].body.html, /¡Hola, Beto!/);
  assert.match(sent[1].body.html, /ARR-20261127-0007/);
  for (const m of sent) assert.equal(/\{\{/.test(m.body.html), false);

  const bad = await send(handler, { type: "regret_requested", code: "x", contact_email: "beto@example.com" });
  assert.equal(bad.res.status, 400);
  assert.equal(bad.sent.length, 0);
});

test("código de regalo: mail con los días y la fecha de fin", async () => {
  const handler = await loadFunction();
  const { res, sent } = await send(handler, { type: "promo_started", plan: "pro", days: 15, until: "2026-12-12T15:00:00.000Z" });
  assert.equal(res.status, 200);
  assert.equal(sent[0].body.subject, "Tenés Pro de regalo por 15 días");
  assert.deepEqual(sent[0].body.to, ["ana@example.com"]);
  assert.match(sent[0].body.html, /gratis por 15 días, hasta el <strong>12 de diciembre de 2026<\/strong>/);
  assert.equal(/\{\{/.test(sent[0].body.html), false);
});

test("alerta de búsqueda (Pro): mail al dueño con el pedido y botón de WhatsApp a quien busca", async () => {
  const handler = await loadFunction();
  const seek = "5b3c9a2e-1d4f-4c6b-9e8a-7f6d5c4b3a21";
  const listing = "d39cd325-0ba5-47d6-a6b8-9b1913cfb4ff";
  let { res, sent } = await send(handler, {
    type: "seek_alert", user_id: "11111111-1111-4111-8111-111111111111", seek_id: seek, listing_id: listing,
    listing_title: "Quincho Los Álamos", seek_type: "quincho", district: "", people: 50, wanted_date: "2026-12-20",
    budget: 250000, note: "Cumple de 15 <b>con DJ</b>", seeker_name: "Julián Gómez", seeker_whatsapp: "2615550188",
  });
  assert.equal(res.status, 200);
  assert.deepEqual(sent[0].body.to, ["ana@example.com"]);
  assert.equal(sent[0].body.subject, "Alguien busca un quincho en Lavalle");
  const html = sent[0].body.html;
  assert.match(html, /¡Hola, Ana!/);
  assert.match(html, /Quincho Los Álamos/);
  assert.match(html, /<strong>Personas:<\/strong> 50/);
  assert.match(html, /20 de diciembre de 2026/);
  assert.match(html, /cualquier distrito de Lavalle/);
  assert.match(html, /hasta \$250\.000/);
  assert.match(html, /Cumple de 15 &lt;b&gt;con DJ&lt;\/b&gt;/);
  assert.match(html, /https:\/\/wa\.me\/5492615550188\?text=Hola%20Juli%C3%A1n/);
  ({ res, sent } = await send(handler, { type: "seek_alert", seek_id: seek, seek_type: "quincho", district: "Villa Tulumaya",
    seeker_name: "Ana", seeker_whatsapp: "0261 15 555-1234" }));
  assert.equal(res.status, 200);
  assert.match(sent.at(-1).body.html, /https:\/\/wa\.me\/5492615551234\?text=/);

  assert.match(html, /Escribir por WhatsApp/);
  assert.match(html, new RegExp(`#/busco/${seek}`));
  assert.equal(/\{\{/.test(html), false);

  ({ res, sent } = await send(handler, { type: "seek_alert", seek_id: seek, seek_type: "cabana", seeker_whatsapp: "" }));
  assert.equal(res.status, 200);
  assert.equal(sent[0].body.subject, "Alguien busca una cabaña en Lavalle");
  assert.match(sent[0].body.html, /Ver el pedido/, "sin WhatsApp, el botón lleva al pedido");
  assert.equal(/\{\{/.test(sent[0].body.html), false);

  ({ res } = await send(handler, { type: "seek_alert", seek_id: "nada", seek_type: "quincho" }));
  assert.equal(res.status, 400);
});

test("feedback_received: va al equipo, con reply-to si hay mail, y sin él si no lo dejó", async () => {
  const handler = await loadFunction();
  let { res, sent } = await send(handler, {
    type: "feedback_received", user_id: undefined,
    kind: "suggestion", message: "  Estaría bueno filtrar por dormitorios  ",
    email: "ana@test.ar", route: "/mapa", user_agent: "Chrome", user_id: "11111111-1111-4111-8111-111111111111",
  });
  assert.equal(res.status, 200);
  assert.deepEqual(sent[0].body.to, ["lavallealquila@gmail.com"]);
  assert.equal(sent[0].body.reply_to, "ana@test.ar");
  assert.match(sent[0].body.subject, /^Sugerencia:/);
  assert.match(sent[0].body.html, /Estaría bueno filtrar por dormitorios/);
  assert.match(sent[0].body.html, /\/mapa/);
  assert.match(sent[0].body.html, /ana@test\.ar/);
  assert.equal(sent[0].body.from, "Lavalle Alquila <no-responder@lavallealquila.com.ar>");
  ({ res, sent } = await send(handler, { type: "feedback_received", user_id: undefined, kind: "problem", message: "El mapa no carga" }));
  assert.equal(res.status, 200);
  assert.equal(sent[0].body.reply_to, undefined);
  assert.match(sent[0].body.subject, /^Problema:/);
  assert.match(sent[0].body.html, /no dejó/);
  ({ res } = await send(handler, { type: "feedback_received", user_id: undefined, kind: "problem", message: "   " }));
  assert.equal(res.status, 400);
});
