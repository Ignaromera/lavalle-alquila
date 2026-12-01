// Edge Function «enviar-mail» de Lavalle Alquila.
// La llaman los triggers de la base (pg_net) con el header x-webhook-secret.
// Manda por Resend (API HTTP) los mails de bienvenida, «aviso publicado» y los 4 de suscripción
// (subscription_started, payment_failed, subscription_cancelled, subscription_ended),
// la denuncia al equipo, el botón de arrepentimiento (equipo + quien lo pide), el código de regalo
// la alerta de búsqueda del plan Pro (seek_alert) y los reportes/sugerencias (feedback_received).
// Secrets necesarios: RESEND_API_KEY, WEBHOOK_SECRET.
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ya los inyecta Supabase solo.
// Desplegar SIN verificación de JWT (la autenticación es el secreto compartido).
import { createClient } from "npm:@supabase/supabase-js@2";

const FROM = "Lavalle Alquila <no-responder@lavallealquila.com.ar>";
const SITE = "https://lavallealquila.com.ar";

const TEMPLATES: Record<string, { subject: string; html: string }> = {
  welcome: {
    subject: "Te damos la bienvenida a Lavalle Alquila",
    html: __HTML_WELCOME__,
  },
  listing_published: {
    subject: "Tu aviso ya está publicado",
    html: __HTML_PUBLISHED__,
  },
  subscription_started: {
    subject: "Ya sos {{PLAN}} en Lavalle Alquila",
    html: __HTML_SUB_STARTED__,
  },
  payment_failed: {
    subject: "No pudimos cobrar tu suscripción",
    html: __HTML_SUB_FAILED__,
  },
  subscription_cancelled: {
    subject: "Cancelaste tu suscripción",
    html: __HTML_SUB_CANCELLED__,
  },
  subscription_ended: {
    subject: "Volviste al plan Gratis",
    html: __HTML_SUB_ENDED__,
  },
  report_received: {
    subject: "Nueva denuncia en Lavalle Alquila",
    html: __HTML_REPORT__,
  },
  regret_team: {
    subject: "Pedido de arrepentimiento {{CODIGO}}",
    html: __HTML_REGRET_TEAM__,
  },
  regret_requester: {
    subject: "Recibimos tu pedido de arrepentimiento ({{CODIGO}})",
    html: __HTML_REGRET_REQUESTER__,
  },
  promo_started: {
    subject: "Tenés Pro de regalo por {{DIAS}} días",
    html: __HTML_PROMO__,
  },
  seek_alert: {
    subject: "Alguien busca {{TIPO_ARTICULO}} en Lavalle",
    html: __HTML_SEEK_ALERT__,
  },
};

const TEAM = "lavallealquila@gmail.com";
const MAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

async function resend(apiKey: string, to: string, subject: string, html: string) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [to], subject, html }),
  });
  if (!r.ok) {
    console.error("Resend", r.status, await r.text());
    return { ok: false, status: r.status, id: null };
  }
  const sent = await r.json().catch(() => ({}));
  return { ok: true, status: r.status, id: sent?.id ?? null };
}

const SUB_KINDS = new Set(["subscription_started", "payment_failed", "subscription_cancelled", "subscription_ended"]);
const PLAN_NAMES: Record<string, string> = { free: "Gratis", plus: "Plus", pro: "Pro" };
const GRACE_DAYS = 3; // mismo número que supabase/migration-suscripciones.sql y src/plans.js

function ars(n: unknown): string {
  const v = Math.round(Number(n));
  return Number.isFinite(v) && v > 0 ? "$" + String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ".") : "";
}

// «12 de diciembre de 2026» en hora de Argentina; vacío si la fecha no sirve.
function longDate(iso: unknown, minusDays = 0): string {
  const t = new Date(String(iso ?? "")).getTime();
  if (!Number.isFinite(t)) return "";
  return new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Argentina/Mendoza" })
    .format(new Date(t - minusDays * 86400000));
}

// Lo que incluye cada plan pago (mismo contenido que src/plans.js y la página de Planes).
const PLAN_BENEFITS: Record<string, string[]> = {
  plus: ["Hasta 3 avisos activos", "Estadísticas de tus avisos"],
  pro: [
    "Avisos ilimitados",
    "Hasta 2 avisos destacados",
    "Turnero para eventos",
    "Alertas por mail cuando alguien publica un «Busco» que coincide con lo que ofrecés",
    "Cartel con QR para imprimir",
    "Respuestas guardadas para WhatsApp",
    "Estadísticas de tus avisos",
  ],
};
export function benefitsHtml(plan: string): string {
  const items = PLAN_BENEFITS[plan] ?? [];
  if (!items.length) return "";
  return '<ul style="margin:0 0 14px 0;padding:0 0 0 22px;font-family:\'Instrument Sans\',Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#323232;">'
    + items.map((t) => `<li style="margin:0 0 4px 0;">${t}</li>`).join("") + "</ul>";
}
function subscriptionVars(kind: string, p: Record<string, unknown>): Record<string, string> {
  const plan = PLAN_NAMES[String(p.plan ?? "")] ?? "";
  let frase = "";
  if (kind === "subscription_started") {
    // Próximo cobro: el que dice Mercado Pago (next) o, si no vino, el acceso menos los días de gracia.
    const d = p.next ? longDate(p.next) : longDate(p.until, GRACE_DAYS);
    const cada = p.interval === "year" ? "cada año" : "cada mes";
    if (d) frase = `se renueva sola ${cada}. El próximo cobro es el ${d}.`;
    else {
      const since = new Date(String(p.since ?? ""));
      const dm = Number.isFinite(since.getTime())
        ? new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Mendoza", day: "2-digit", month: "2-digit" }).format(since)
        : "";
      frase = dm ? `se renueva sola ${cada} desde el ${dm}.` : `se renueva sola ${cada}.`;
    }
  } else if (kind === "payment_failed") {
    const d = longDate(p.until);
    frase = d ? `Mientras tanto, tu plan sigue activo hasta el ${d}.` : "";
  } else if (kind === "subscription_cancelled") {
    const d = longDate(p.until);
    frase = d ? `Tu plan sigue activo hasta el ${d}.` : "";
  }
  return {
    PLAN: plan,
    PERIODO: p.interval === "year" ? "por año" : "por mes",
    IMPORTE: ars(p.amount),
    FRASE: frase,
    BENEFICIOS: kind === "subscription_started" ? benefitsHtml(String(p.plan ?? "")) : "",
    LINK: kind === "subscription_ended" ? `${SITE}/#/planes` : `${SITE}/#/suscripcion`,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function firstName(full: unknown): string {
  const s = typeof full === "string" ? full.trim() : "";
  return s ? s.split(/\s+/)[0].slice(0, 40) : "";
}

// Si no hay nombre, el saludo queda «¡Hola!» en vez de «¡Hola, !».
function fill(html: string, vars: Record<string, string>, name: string): string {
  let out = html;
  if (!name) out = out.replace(", {{NOMBRE}}", "");
  for (const [k, v] of Object.entries(vars)) out = out.split(`{{${k}}}`).join(v);
  return out;
}

function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}


const TIPOS: Record<string, [string, string]> = {
  casa: ["Casa", "una casa"], departamento: ["Departamento", "un departamento"], cabana: ["Cabaña", "una cabaña"],
  local: ["Local", "un local"], terreno: ["Terreno", "un terreno"], quincho: ["Quincho", "un quincho"], salon: ["Salón", "un salón"], puesto: ["Puesto", "un puesto"],
};

// Misma regla que src/format.js (normalizeWhatsapp + isWhatsapp).
function waNumber(raw: unknown): string {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  const national10 = (rest: string): string | null => {
    let n = rest.startsWith("0") ? rest.slice(1) : rest;
    if (n.length === 10) return n;
    if (n.length === 12) {
      for (const areaLen of [3, 2, 4]) {
        if (n.slice(areaLen, areaLen + 2) === "15") {
          const out = n.slice(0, areaLen) + n.slice(areaLen + 2);
          if (out.length === 10) return out;
        }
      }
    }
    return null;
  };
  if (d.startsWith("549") || d.startsWith("54")) {
    const rest = d.startsWith("549") ? d.slice(3) : d.slice(2);
    const national = national10(rest);
    if (national) d = `549${national}`;
  } else {
    const national = national10(d);
    if (national) d = `549${national}`;
  }
  if (/^549[0-9]{10}$/.test(d)) return d;
  if (/^[0-9]{10,15}$/.test(d) && !d.startsWith("54")) return d;
  return "";
}

// Variables del mail de alerta de búsqueda (todo escapado; los links se arman acá).
function seekAlertVars(p: Record<string, unknown>): Record<string, string> | null {
  const seekId = String(p.seek_id ?? "");
  const listingId = String(p.listing_id ?? "");
  const tipo = TIPOS[String(p.seek_type ?? "")];
  if (!UUID.test(seekId) || !tipo) return null;
  const pedido = `${SITE}/#/busco/${seekId}`;
  const aviso = UUID.test(listingId) ? `${SITE}/#/aviso/${listingId}` : SITE;
  const quien = String(p.seeker_name ?? "").trim().slice(0, 80);
  const lines = [`<strong>Busca:</strong> ${esc(tipo[0])}`];
  const people = Math.round(Number(p.people));
  if (Number.isFinite(people) && people > 0) lines.push(`<strong>Personas:</strong> ${people}`);
  const fecha = p.wanted_date ? longDate(`${String(p.wanted_date).slice(0, 10)}T12:00:00-03:00`) : "";
  if (fecha) lines.push(`<strong>Fecha:</strong> ${esc(fecha)}`);
  const district = String(p.district ?? "").trim();
  lines.push(`<strong>Dónde:</strong> ${esc(district || "cualquier distrito de Lavalle")}`);
  const budget = ars(p.budget);
  if (budget) lines.push(`<strong>Presupuesto:</strong> hasta ${budget}`);
  const wa = waNumber(p.seeker_whatsapp);
  const texto = `Hola${quien ? ` ${quien.split(/\s+/)[0]}` : ""}. Vi en Lavalle Alquila que buscás ${tipo[1]}. Tengo algo que te puede servir: ${aviso}`;
  return {
    TIPO_ARTICULO: tipo[1],
    RESUMEN: esc(`${tipo[0]}${people > 0 ? ` para ${people} personas` : ""}${fecha ? `, el ${fecha}` : ""}`),
    DETALLE: lines.join("<br>"),
    NOTA: esc(String(p.note ?? "").trim().slice(0, 500)),
    QUIEN: esc(quien || "un vecino"),
    LINK: wa ? `https://wa.me/${wa}?text=${encodeURIComponent(texto)}` : pedido,
    BOTON: wa ? "Escribir por WhatsApp" : "Ver el pedido",
    LINK_PEDIDO: pedido,
    TITULO_AVISO: esc(String(p.listing_title ?? "").slice(0, 120)),
  };
}

type ListingRow = { id?: string; owner_id?: string; title?: string; status?: string };

async function loadListing(sb: ReturnType<typeof createClient>, id: string): Promise<ListingRow | null> {
  for (const table of ["listings", "listings_public"] as const) {
    const { data, error } = await sb.from(table).select("id, owner_id, title, status").eq("id", id).maybeSingle();
    if (data) return data as ListingRow;
    if (error) console.error("lookup", table, error.message);
  }
  // Si el cliente de Supabase no puede leer la tabla, intentamos PostgREST a mano.
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!url || !key) return null;
  for (const table of ["listings", "listings_public"]) {
    try {
      const r = await fetch(`${url}/rest/v1/${table}?id=eq.${id}&select=id,owner_id,title,status`, {
        headers: { apikey: key, Authorization: `Bearer ${key}`, accept: "application/json" },
      });
      if (!r.ok) {
        console.error("lookup fetch", table, r.status, await r.text());
        continue;
      }
      const rows = await r.json();
      if (Array.isArray(rows) && rows[0]) return rows[0] as ListingRow;
    } catch (err) {
      console.error("lookup fetch", table, err);
    }
  }
  return null;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("WEBHOOK_SECRET") ?? "";
  const got = req.headers.get("x-webhook-secret") ?? "";
  if (req.method !== "POST" || !secret || !same(got, secret)) return json({ error: "no autorizado" }, 401);

  let payload: { type?: string; user_id?: string; listing_id?: string; owner_id?: string; title?: string; plan?: string; interval?: string; amount?: number; until?: string; reason?: string; details?: string; link?: string; seek_id?: string; report_id?: string };
  try { payload = await req.json(); } catch { return json({ error: "json inválido" }, 400); }

  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) return json({ error: "falta RESEND_API_KEY" }, 500);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  let userId = "";
  let title = "";
  let link = "";
  const kind = payload.type;

  if (kind === "welcome") {
    if (!payload.user_id || !UUID.test(payload.user_id)) return json({ error: "user_id inválido" }, 400);
    userId = payload.user_id;
  } else if (kind === "listing_published") {
    if (!payload.listing_id || !UUID.test(payload.listing_id)) return json({ error: "listing_id inválido" }, 400);
    // El trigger manda owner_id y title para no depender de un SELECT
    // (si el rol de la función no puede leer listings, el mail no salía).
    title = typeof payload.title === "string" ? payload.title : "";
    if (payload.owner_id && UUID.test(payload.owner_id)) userId = payload.owner_id;
    link = `${SITE}/#/aviso/${payload.listing_id}`;
    const listing = await loadListing(sb, payload.listing_id);
    if (listing) {
      if (listing.status && listing.status !== "active") return json({ skipped: "el aviso no está activo" });
      userId = listing.owner_id || userId;
      title = listing.title || title;
      link = `${SITE}/#/aviso/${listing.id || payload.listing_id}`;
    } else if (!userId) {
      return json({ error: "aviso no encontrado" }, 404);
    }
  } else if (kind && SUB_KINDS.has(kind)) {
    if (!payload.user_id || !UUID.test(payload.user_id)) return json({ error: "user_id inválido" }, 400);
    userId = payload.user_id;
  } else if (kind === "regret_requested") {
    const p = payload as Record<string, unknown>;
    const code = String(p.code ?? "").slice(0, 40);
    const contact = String(p.contact_email ?? "").trim();
    const account = String(p.account_email ?? "").trim();
    if (!/^ARR-\d{8}-\d{4,}$/.test(code) || !MAIL_RE.test(contact)) return json({ error: "pedido inválido" }, 400);
    const who = String(p.name ?? "").trim().slice(0, 120);
    const vars = {
      CODIGO: esc(code),
      NOMBRE_PEDIDO: esc(who || "sin nombre"),
      MAIL_CONTACTO: esc(contact),
      MAIL_CUENTA: esc(account || contact),
      MOTIVO: esc(String(p.reason ?? "").trim().slice(0, 1000) || "sin motivo"),
    };
    const team = TEMPLATES.regret_team;
    const mine = TEMPLATES.regret_requester;
    const name = firstName(who);
    const a = await resend(apiKey, TEAM, team.subject.split("{{CODIGO}}").join(code), fill(team.html, vars, ""));
    const b = await resend(apiKey, contact, mine.subject.split("{{CODIGO}}").join(code), fill(mine.html, { ...vars, NOMBRE: esc(name) }, name));
    console.log("enviado", kind, code, a.id ?? "sin id", b.id ?? "sin id");
    if (!a.ok || !b.ok) return json({ error: "Resend rechazó el envío", team: a.status, requester: b.status }, 502);
    return json({ ok: true, type: kind, ids: [a.id, b.id] });
  } else if (kind === "promo_started") {
    if (!payload.user_id || !UUID.test(payload.user_id)) return json({ error: "user_id inválido" }, 400);
    userId = payload.user_id;
  } else if (kind === "seek_alert") {
    if (!payload.user_id || !UUID.test(payload.user_id)) return json({ error: "user_id inválido" }, 400);
    if (!seekAlertVars(payload as Record<string, unknown>)) return json({ error: "pedido inválido" }, 400);
    userId = payload.user_id;
  } else if (kind === "feedback_received") {
    const p = payload as Record<string, unknown>;
    const tipo = p.kind === "suggestion" ? "Sugerencia" : "Problema";
    const msg = String(p.message ?? "").trim().slice(0, 2000);
    if (!msg) return json({ error: "pedido inválido" }, 400);
    const contact = String(p.email ?? "").trim().slice(0, 200);
    const replyTo = MAIL_RE.test(contact) ? contact : "";
    const row = (k: string, v: string) => `<tr><td style="padding:4px 12px 4px 0;color:#6b5a4a;vertical-align:top;white-space:nowrap;">${k}</td><td style="padding:4px 0;color:#323232;">${v}</td></tr>`;
    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"></head><body style="margin:0;padding:24px 12px;background:#FEE8D0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;">
<div style="max-width:600px;margin:0 auto;background:#FFF8F0;border:1px solid #EBD4B8;border-radius:20px;padding:28px 32px;">
<div style="font-size:12px;letter-spacing:1.5px;font-weight:700;color:#9E2B25;text-transform:uppercase;">${tipo} desde la página</div>
<p style="font-size:16px;line-height:25px;color:#323232;white-space:pre-wrap;margin:14px 0 18px;">${esc(msg)}</p>
<table role="presentation" style="font-size:13px;line-height:19px;border-collapse:collapse;">
${row("Mail", replyTo ? esc(replyTo) : "no dejó")}${row("Pantalla", esc(String(p.route ?? "").slice(0, 300) || "sin dato"))}${row("Cuenta", p.user_id ? esc(String(p.user_id)) : "sin sesión")}${row("Navegador", esc(String(p.user_agent ?? "").slice(0, 300) || "sin dato"))}
</table>
<p style="font-size:13px;color:#6b5a4a;margin:18px 0 0;">${replyTo ? "Respondé este mail para contestarle." : ""} Lo ves y lo marcás resuelto en <a href="${SITE}/#/admin" style="color:#9E2B25;">Moderación</a>.</p>
</div></body></html>`;
    const subject = `${tipo}: ${msg.replace(/\s+/g, " ").slice(0, 60)}${msg.length > 60 ? "…" : ""}`;
    const body: Record<string, unknown> = { from: FROM, to: [TEAM], subject, html };
    if (replyTo) body.reply_to = replyTo;
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      console.error("Resend", r.status, await r.text());
      return json({ error: "Resend rechazó el envío", status: r.status }, 502);
    }
    const sent = await r.json().catch(() => ({}));
    console.log("enviado", kind, TEAM, sent?.id ?? "sin id");
    return json({ ok: true, type: kind, id: sent?.id ?? null });
  } else if (kind === "report_received") {
    const tpl = TEMPLATES.report_received;
    const motivo = String(payload.reason ?? "");
    const detalle = String(payload.details ?? "").trim();
    const titulo = String(payload.title ?? "una publicación");
    const href = String(payload.link ?? `${SITE}/#/admin`);
    const html = fill(tpl.html, {
      TITULO: esc(titulo || "una publicación"),
      MOTIVO: esc(motivo || "sin motivo"),
      DETALLE: detalle ? esc(detalle) : "Sin comentario.",
      LINK: href,
    }, "");
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [TEAM], subject: tpl.subject, html }),
    });
    if (!r.ok) {
      console.error("Resend", r.status, await r.text());
      return json({ error: "Resend rechazó el envío", status: r.status }, 502);
    }
    const sent = await r.json().catch(() => ({}));
    console.log("enviado", kind, TEAM, sent?.id ?? "sin id");
    return json({ ok: true, type: kind, id: sent?.id ?? null });
  } else {
    return json({ error: "tipo desconocido" }, 400);
  }

  const { data: u, error: uerr } = await sb.auth.admin.getUserById(userId);
  const email = u?.user?.email;
  if (uerr || !email) return json({ error: "usuario sin mail" }, 404);

  const meta = (u.user.user_metadata ?? {}) as Record<string, unknown>;
  let name = firstName(meta.full_name ?? meta.name);
  const { data: p } = await sb.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  if (p?.full_name) name = firstName(p.full_name);

  const tpl = TEMPLATES[kind!];
  const extra: Record<string, string> = SUB_KINDS.has(kind!) ? subscriptionVars(kind!, payload as Record<string, unknown>) : {};
  if (kind === "promo_started") {
    const days = Math.max(1, Math.round(Number((payload as Record<string, unknown>).days) || 15));
    extra.DIAS = String(days);
    extra.HASTA = longDate(payload.until) || `dentro de ${days} días`;
  }
  if (kind === "seek_alert") Object.assign(extra, seekAlertVars(payload as Record<string, unknown>));
  const html = fill(tpl.html, { NOMBRE: esc(name), TITULO_AVISO: esc(title), LINK_AVISO: link, ...extra }, name);
  const subject = tpl.subject.split("{{PLAN}}").join(extra.PLAN ?? "").split("{{DIAS}}").join(extra.DIAS ?? "")
    .split("{{TIPO_ARTICULO}}").join(extra.TIPO_ARTICULO ?? "");

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [email], subject, html }),
  });
  if (!r.ok) {
    console.error("Resend", r.status, await r.text());
    return json({ error: "Resend rechazó el envío", status: r.status }, 502);
  }
  // Guardamos el id de Resend: queda en net._http_response y en los logs,
  // así se puede rastrear si el mail se entregó, rebotó o fue a spam.
  const sent = await r.json().catch(() => ({}));
  console.log("enviado", kind, userId, sent?.id ?? "sin id");
  return json({ ok: true, type: kind, id: sent?.id ?? null });
});
