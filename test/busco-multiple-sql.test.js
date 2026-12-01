import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, test } from "node:test";
import { fullDb } from "./full-db.js";

// «Busco» con varios tipos y distritos, tipo de alquiler y «¿Para cuándo?».
const PREV = ["migration-cabana-busco.sql", "migration-resenas.sql", "migration-pro-extras.sql", "migration-cabana-noche.sql", "migration-whatsapp-opcional.sql"];
const MIGRATION = readFileSync(new URL("../supabase/migration-busco-multiple.sql", import.meta.url), "utf8");
const NEXT = readFileSync(new URL("../supabase/migration-busco-urgency-opcional.sql", import.meta.url), "utf8");
const PUESTO = readFileSync(new URL("../supabase/migration-puesto.sql", import.meta.url), "utf8");
let t;
let oldCasa;
let oldAny;
let oldQuincho;

before(async () => {
  t = await fullDb(PREV);
  // Pedidos viejos, cargados antes de la migración.
  const u = await t.user("Pedido Viejo");
  const insert = (type, district, wanted, people = null) => t.db.query(
    "insert into public.seeks (owner_id, type, district, budget_ars, note, people, wanted_date) values ($1, $2, $3, 200000, 'Pedido de antes de la migración', $4, $5) returning id",
    [u, type, district, people, wanted],
  ).then((r) => r.rows[0].id);
  oldCasa = await insert("casa", "Jocolí", null);
  oldAny = await insert("cualquiera", null, null);
  oldQuincho = await insert("quincho", null, "2099-12-20", 40);
  await t.db.exec(MIGRATION);
  await t.db.exec(NEXT);
  await t.db.exec(NEXT); // se puede correr dos veces
  await t.db.exec(PUESTO);
  await t.db.exec(PUESTO); // se puede correr dos veces
});

const seek = (uid, fields) => {
  const row = { budget_ars: 300000, note: "Busco algo tranquilo cerca de la plaza", ...fields };
  const cols = Object.keys(row);
  return t.as(uid, `insert into public.seeks (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) returning id`, cols.map((c) => row[c]))
    .then((r) => r[0].id);
};

test("migración: los pedidos viejos pasan a arrays sin perder datos y se siguen viendo", async () => {
  const rows = await t.q("select id, type, district, types, districts, stay_kind, urgency, check_in::text as check_in, wanted_date::text as wanted_date from public.seeks_public where id = any($1)", [[oldCasa, oldAny, oldQuincho]]);
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  assert.deepEqual(
    { types: byId[oldCasa].types, districts: byId[oldCasa].districts, stay: byId[oldCasa].stay_kind, type: byId[oldCasa].type, district: byId[oldCasa].district },
    { types: ["casa"], districts: ["Jocolí"], stay: "para_vivir", type: "casa", district: "Jocolí" },
  );
  assert.deepEqual(byId[oldAny].types, [], "«cualquiera» queda sin tipos");
  assert.equal(byId[oldAny].type, "cualquiera");
  assert.equal(byId[oldQuincho].stay_kind, "por_dias");
  assert.equal(byId[oldQuincho].check_in, "2099-12-20", "la fecha vieja pasa a fecha de entrada");
  assert.equal(byId[oldQuincho].wanted_date, "2099-12-20");
  assert.equal(byId[oldQuincho].urgency, null, "en «Por días» no queda «para cuándo»");
});

test("nuevo pedido con varios tipos y distritos: columnas viejas alineadas y validaciones", async () => {
  const u = await t.user("Lucía Paz");
  const id = await seek(u, { types: ["casa", "departamento", "casa"], districts: ["Villa Tulumaya", "Costa de Araujo"], urgency: "ya" });
  const row = await t.one("select type, district, types, districts, stay_kind, urgency from public.seeks_public where id = $1", [id]);
  assert.deepEqual(row, { type: "casa", district: "Villa Tulumaya", types: ["casa", "departamento"], districts: ["Villa Tulumaya", "Costa de Araujo"], stay_kind: "para_vivir", urgency: "ya" });
  assert.match(await t.fails(seek(u, { types: [] })), /Elegí qué tipo de lugar/);
  assert.match(await t.fails(seek(u, { types: ["casa", "ovni"] })), /seeks_types_check/);
  assert.match(await t.fails(seek(u, { types: ["casa"], districts: ["Madrid"] })), /Revisá los distritos/);
  assert.match(await t.fails(seek(u, { types: ["casa", "cabana"] })), /cuántas personas/);
  assert.match(await t.fails(seek(u, { types: ["cabana"], people: 2, stay_kind: "por_dias", check_in: "2020-01-01" })), /La fecha ya pasó/);
  assert.match(await t.fails(seek(u, { types: ["cabana"], people: 2, stay_kind: "por_dias", check_in: "2099-01-10", check_out: "2099-01-05" })), /seeks_dates_check/);
  const odd = await seek(u, { types: ["casa"], urgency: "mañana" });
  assert.equal((await t.one("select urgency from public.seeks where id = $1", [odd])).urgency, null, "un valor raro o vacío queda sin «para cuándo»");
  const empty = await seek(u, { types: ["casa"] });
  assert.equal((await t.one("select urgency from public.seeks where id = $1", [empty])).urgency, null);
  const days = await seek(u, { types: ["cabana"], people: 2, stay_kind: "por_dias", urgency: "ya", check_in: "2099-01-10" });
  assert.equal((await t.one("select urgency from public.seeks where id = $1", [days])).urgency, null, "por días descarta el «para cuándo»");
});

test("por días: guarda entrada y salida; para vivir descarta fechas; solo cabaña infiere por días", async () => {
  const u = await t.user("Marcos Gil");
  const a = await seek(u, { types: ["cabana"], people: 4, stay_kind: "por_dias", check_in: "2099-01-10", check_out: "2099-01-12" });
  const b = await seek(u, { types: ["casa"], stay_kind: "para_vivir", check_in: "2099-01-10" });
  const c = await seek(u, { types: ["cabana"], people: 2 });
  const rows = Object.fromEntries((await t.q("select id, stay_kind, check_in::text as i, check_out::text as o, wanted_date::text as w from public.seeks where id = any($1)", [[a, b, c]])).map((r) => [r.id, r]));
  assert.deepEqual(rows[a], { id: a, stay_kind: "por_dias", i: "2099-01-10", o: "2099-01-12", w: "2099-01-10" });
  assert.deepEqual({ ...rows[b], id: undefined }, { id: undefined, stay_kind: "para_vivir", i: null, o: null, w: null });
  assert.equal(rows[c].stay_kind, "por_dias");
});

test("alertas Pro: coincide cualquier tipo y cualquier distrito marcado, y el tipo de alquiler", async () => {
  await t.db.exec("delete from private.mails; delete from public.seek_alerts; update public.listings set status = 'hidden'");
  const proCasaTulu = await t.user("Casa Tulumaya Pro", "pro");
  await t.listing(proCasaTulu, "casa", { district: "Villa Tulumaya", title: "Casa en Tulumaya" });
  const proDeptoCosta = await t.user("Depto Costa Pro", "pro");
  await t.listing(proDeptoCosta, "departamento", { district: "Costa de Araujo", title: "Depto en Costa" });
  const proCasaJocoli = await t.user("Casa Jocolí Pro", "pro");
  await t.listing(proCasaJocoli, "casa", { district: "Jocolí", title: "Casa en Jocolí" });
  const proLocal = await t.user("Local Pro", "pro");
  await t.listing(proLocal, "local", { district: "Villa Tulumaya", title: "Local céntrico" });
  const proCabana = await t.user("Cabaña Pro", "pro");
  await t.listing(proCabana, "cabana", { district: "Villa Tulumaya", capacity: 6, title: "Cabaña del río" });

  const seeker = await t.user("Busca Vivienda");
  await seek(seeker, { types: ["casa", "departamento", "cabana"], people: 4, stay_kind: "para_vivir", districts: ["Villa Tulumaya", "Costa de Araujo"] });
  const got = (await t.mails("seek_alert")).map((m) => m.user_id).sort();
  assert.deepEqual(got, [proCasaTulu, proDeptoCosta].sort(), "tipo y distrito marcados; ni Jocolí, ni local, ni la cabaña (es por noche)");
  const mail = (await t.mails("seek_alert")).find((m) => m.user_id === proDeptoCosta);
  assert.equal(mail.seek_type, "departamento", "el mail nombra el tipo del aviso que coincide");
  assert.deepEqual(mail.seek_types, ["casa", "departamento", "cabana"]);
  assert.equal(mail.stay_kind, "para_vivir");
  assert.equal(mail.district, "Villa Tulumaya, Costa de Araujo", "el mail actual muestra todos los distritos en «Dónde»");

  // Cualquier distrito: también le llega al de Jocolí.
  await t.db.exec("delete from private.mails");
  await seek(seeker, { types: ["casa"], districts: [] });
  assert.ok((await t.mails("seek_alert")).some((m) => m.user_id === proCasaJocoli));

  // Por días: casa o cabaña le llega solo a la cabaña, no a las casas mensuales.
  await t.db.exec("delete from private.mails");
  await seek(seeker, { types: ["casa", "cabana"], people: 4, stay_kind: "por_dias", check_in: "2099-02-01", check_out: "2099-02-03" });
  assert.deepEqual((await t.mails("seek_alert")).map((m) => m.user_id), [proCabana]);
});
