import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

/**
 * La base completa de Lavalle Alquila en un Postgres real (PGlite, en memoria):
 * stubs de Supabase + schema.sql + todas las migraciones en el orden en que se corrieron
 * en producción. Sirve para probar las migraciones nuevas con RLS y triggers de verdad.
 * Tarda unos segundos: armala una vez por archivo de test.
 */
export const BASE_MIGRATIONS = [
  "migration-direccion-turnos.sql",
  "migration-estadisticas.sql",
  "migration-advertiser-public.sql",
  "migration-reports-moderacion.sql",
  "migration-reports-reporter-id.sql",
  "migration-mails-automaticos.sql",
  "migration-mail-aviso-payload.sql",
  "migration-suscripciones.sql",
  "migration-promo-pro.sql",
  "migration-arrepentimiento.sql",
];

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8").replace(/create extension[^;]*;/gi, "");

export async function fullDb(extra = []) {
  const db = new PGlite();
  await db.exec(`
    create schema extensions; create schema private; create schema net; create role service_role;
    create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int)
      returns bigint language sql as 'select 1::bigint';`);
  await db.exec(read("scripts/supabase-stubs.sql"));
  await db.exec(`alter table auth.users add column if not exists email_confirmed_at timestamptz default now(),
    add column if not exists raw_user_meta_data jsonb default '{}'`);
  await db.exec(read("supabase/schema.sql"));
  for (const file of [...BASE_MIGRATIONS, ...extra]) {
    try {
      await db.exec(read(`supabase/${file}`));
    } catch (error) {
      error.message = `${file}: ${error.message}`;
      throw error;
    }
  }
  // Los mails quedan en una tabla en vez de salir por pg_net.
  await db.exec(`
    create table private.mails (payload jsonb, at timestamptz default clock_timestamp());
    create or replace function private.avisar_mail(payload jsonb) returns void language sql security definer as $$
      insert into private.mails (payload) values (payload) $$;
    grant usage on schema auth to anon, authenticated;
    insert into public.admin_emails (email) values ('admin@test.ar') on conflict do nothing;`);

  let n = 0;
  const t = {
    db,
    async q(sql, params) { return (await db.query(sql, params)).rows; },
    async one(sql, params) { return (await db.query(sql, params)).rows[0]; },
    /** Crea una cuenta con nombre y WhatsApp; plan free | plus | pro. */
    async user(name = "Ana Gómez", plan = "free", email) {
      n += 1;
      const mail = email || `u${n}@test.ar`;
      const { id } = (await db.query("insert into auth.users (email) values ($1) returning id", [mail])).rows[0];
      const max = plan === "pro" ? 1000 : plan === "plus" ? 3 : 1;
      await db.query("update public.profiles set full_name = $2, whatsapp = $3, plan = $4, max_listings = $5 where id = $1",
        [id, name, `26155500${String(n).padStart(2, "0")}`, plan, max]);
      return id;
    },
    /** Aviso activo en Tulumaya (lo inserta la base, sin pasar por RLS). */
    async listing(owner, type = "casa", extra = {}) {
      const venue = type === "quincho" || type === "salon" || type === "puesto";
      const nightly = type === "cabana";
      const row = {
        owner_id: owner, type, title: extra.title || "Aviso de prueba lindo", description: "Una descripción suficientemente larga.",
        price_ars: 100000, price_unit: venue || nightly ? "dia" : "mes", district: "Villa Tulumaya", address: "San Martín 100",
        lat: -32.7215, lng: -68.5958, capacity: venue || nightly ? (extra.capacity ?? 50) : (extra.capacity ?? null), ...extra,
      };
      const cols = Object.keys(row);
      const { id } = (await db.query(
        `insert into public.listings (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
        cols.map((c) => row[c]),
      )).rows[0];
      return id;
    },
    /** Corre sql como esa cuenta desde el navegador: rol authenticated (o anon) y auth.uid(). */
    async as(uid, sql, params, { email = "" } = {}) {
      await db.exec(`select set_config('request.jwt.claim.sub', '${uid || ""}', false);
        select set_config('request.jwt.claim.email', '${email}', false);
        set role ${uid ? "authenticated" : "anon"};`);
      try {
        return (await db.query(sql, params)).rows;
      } finally {
        await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); select set_config('request.jwt.claim.email', '', false);`);
      }
    },
    async fails(promise) {
      try { await promise; } catch (error) { return error.message; }
      return null;
    },
    async mails(type) {
      return (await db.query("select payload from private.mails where ($1::text is null or payload->>'type' = $1) order by at", [type || null])).rows.map((r) => r.payload);
    },
  };
  return t;
}
