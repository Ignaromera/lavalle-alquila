import assert from "node:assert/strict";
import { before, test } from "node:test";
import { fullDb } from "./full-db.js";

// Prueba las migraciones nuevas sobre la base completa (schema + todas las migraciones).
const NEW = ["migration-cabana-busco.sql", "migration-resenas.sql", "migration-pro-extras.sql", "migration-cabana-noche.sql", "migration-whatsapp-opcional.sql", "migration-busco-multiple.sql", "migration-busco-urgency-opcional.sql", "migration-puesto.sql"];
let t;

before(async () => {
  t = await fullDb(NEW);
  // Correr de nuevo la última migración no rompe nada (las viejas dejan la vista con menos columnas).
  for (const file of NEW.slice(-1)) await t.db.exec((await import("node:fs")).readFileSync(new URL(`../supabase/${file}`, import.meta.url), "utf8"));
});

const review = (uid, listing, rating = 5, comment = "Muy buena atención, todo como en las fotos.") =>
  t.as(uid, "insert into public.reviews (listing_id, rating, comment) values ($1, $2, $3) returning id", [listing, rating, comment]).then((r) => r[0].id);

const seek = (uid, fields) => {
  const row = { type: "casa", district: null, budget_ars: 300000, note: "Busco algo tranquilo cerca de la plaza", ...fields };
  const cols = Object.keys(row);
  return t.as(uid, `insert into public.seeks (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) returning id`, cols.map((c) => row[c]))
    .then((r) => r[0].id);
};

// ---------------------------------------------------------------- Cabaña y Busco

test("cabaña se publica por noche con capacidad, y se puede buscar", async () => {
  const owner = await t.user("Carla Ruiz");
  const id = await t.listing(owner, "cabana", { price_unit: "mes", capacity: 6, price_ars: 55000 });
  const listing = await t.one("select type, price_unit, capacity, price_ars from public.listings_public where id = $1", [id]);
  assert.deepEqual(listing, { type: "cabana", price_unit: "dia", capacity: 6, price_ars: 55000 });
  assert.match(await t.fails(t.listing(owner, "cabana", { capacity: null })), /capacidad del lugar/);
  const seeker = await t.user("Sergio Paz");
  const s = await seek(seeker, { type: "cabana", people: 4, wanted_date: "2099-01-10" });
  const row = await t.one("select type, people, wanted_date::text as d from public.seeks_public where id = $1", [s]);
  assert.deepEqual(row, { type: "cabana", people: 4, d: "2099-01-10" });
});

test("Busco nuevo: tipo obligatorio, personas para cabaña, quincho y salón, fecha no pasada", async () => {
  const u = await t.user("Pía Sosa");
  assert.match(await t.fails(seek(u, { type: "cualquiera" })), /Elegí qué tipo de lugar/);
  assert.match(await t.fails(seek(u, { type: "quincho" })), /cuántas personas/);
  assert.match(await t.fails(seek(u, { type: "cabana" })), /cuántas personas/);
  assert.match(await t.fails(seek(u, { type: "salon", people: 0 })), /seeks_people_check/);
  assert.match(await t.fails(seek(u, { type: "casa", wanted_date: "2020-01-01" })), /La fecha ya pasó/);
  assert.ok(await seek(u, { type: "casa" }), "casa sin personas ni fecha está bien");
});

test("las búsquedas viejas (cualquiera, sin campos nuevos) siguen visibles", async () => {
  const u = await t.user("Vieja Búsqueda");
  await t.db.query("insert into public.seeks (owner_id, type, budget_ars, note) values ($1, 'cualquiera', 200000, 'Lo que haya, gracias de antemano')", [u]);
  const row = await t.one("select type, people, wanted_date from public.seeks_public where owner_id = $1", [u]);
  assert.deepEqual(row, { type: "cualquiera", people: null, wanted_date: null });
});

// ---------------------------------------------------------------- Reseñas

test("reseña: con cuenta, una por aviso, no en el propio, y sale el promedio", async () => {
  const owner = await t.user("Dueño Uno");
  const l = await t.listing(owner, "casa");
  const a = await t.user("Ana María Gómez");
  const b = await t.user("Bruno Díaz");
  await review(a, l, 5);
  await review(b, l, 4);
  assert.match(await t.fails(review(a, l, 3)), /Ya dejaste una reseña/);
  assert.match(await t.fails(review(owner, l, 5)), /propio aviso/);
  assert.match(await t.fails(t.as(null, "insert into public.reviews (listing_id, rating, comment) values ($1, 5, 'Sin cuenta no se puede')", [l])), /permission denied/);
  assert.match(await t.fails(review(await t.user("Carlos Seis"), l, 6)), /review_rating/);
  const stats = await t.one("select review_count, rating_avg::text as avg from public.listings_public where id = $1", [l]);
  assert.deepEqual(stats, { review_count: 2, avg: "4.5" });
  const names = (await t.as(null, "select author_name from public.reviews_public where listing_id = $1 order by rating desc", [l])).map((r) => r.author_name);
  assert.deepEqual(names, ["Ana G.", "Bruno D."], "anónimos ven las reseñas con nombre corto");
});

test("reseña: el dueño contesta una sola vez y no puede cambiar estrellas; el autor solo borra", async () => {
  const owner = await t.user("Dueña Dos");
  const l = await t.listing(owner, "quincho");
  const a = await t.user("Alma Ríos");
  const id = await review(a, l, 2, "La pileta estaba sucia cuando llegamos.");
  await t.as(owner, "update public.reviews set reply = 'Gracias, ya cambiamos el filtro.', rating = 5 where id = $1", [id]);
  const row = await t.one("select rating, reply, replied_at is not null as dated from public.reviews where id = $1", [id]);
  assert.deepEqual(row, { rating: 2, reply: "Gracias, ya cambiamos el filtro.", dated: true });
  assert.match(await t.fails(t.as(owner, "update public.reviews set reply = 'Otra' where id = $1", [id])), /Ya contestaste/);
  assert.match(await t.fails(t.as(a, "update public.reviews set rating = 5 where id = $1", [id])), /no se edita/);
  const other = await t.user("Metido");
  assert.equal((await t.as(other, "update public.reviews set reply = 'hola' where id = $1 returning id", [id])).length, 0, "otro no ve la fila para editarla");
  await t.as(a, "update public.reviews set status = 'deleted' where id = $1", [id]);
  assert.equal((await t.one("select review_count from public.listings_public where id = $1", [l])).review_count, 0);
  assert.ok(await review(a, l, 4, "Volvimos y ahora estaba impecable."), "después de borrar puede dejar otra");
});

test("denuncias de reseñas: anónimas cuentan para el equipo pero no ocultan; con cuenta se ocultan solas", async () => {
  const owner = await t.user("Dueño Tres");
  const l = await t.listing(owner, "salon");
  const author = await t.user("Autor Falso");
  const id = await review(author, l, 1, "Esto es una reseña falsa para molestar.");
  const report = (uid, visitor) => t.as(uid, "insert into public.reports (review_id, reason, visitor_id) values ($1, 'falso', $2)", [id, visitor]);
  assert.match(await t.fails(report(author, "visitante-autor-1")), /row-level security/, "el autor no denuncia su reseña");
  for (let i = 0; i < 4; i += 1) await report(null, `anonimo-visitante-${i}`);
  assert.equal((await t.one("select status from public.reviews where id = $1", [id])).status, "visible");
  await report(owner, "visitante-dueno-1");
  await report(await t.user("Vecino A"), "visitante-vecino-a");
  assert.equal((await t.one("select status from public.reviews where id = $1", [id])).status, "visible");
  await report(await t.user("Vecino B"), "visitante-vecino-b");
  assert.deepEqual(await t.one("select status, hidden_reason from public.reviews where id = $1", [id]), { status: "hidden", hidden_reason: "reports" });
  assert.equal((await t.as(null, "select count(*)::int as n from public.reviews_public where id = $1", [id]))[0].n, 0);
  const mail = (await t.mails("report_received")).find((m) => m.review_id === id);
  assert.equal(mail.listing_id, l);
  assert.match(mail.title, /^Reseña: Esto es una reseña falsa/);
  // El admin la puede restaurar.
  await t.as(owner, "select 1");
  await t.as("00000000-0000-4000-8000-000000000001", "update public.reviews set status = 'visible', hidden_reason = null where id = $1", [id], { email: "admin@test.ar" });
  assert.equal((await t.one("select status from public.reviews where id = $1", [id])).status, "visible");
});

test("una denuncia tiene un solo sujeto (aviso, búsqueda o reseña)", async () => {
  const owner = await t.user("Dueño Cuatro");
  const l = await t.listing(owner);
  const id = await review(await t.user("Opinante"), l);
  assert.match(await t.fails(t.db.query("insert into public.reports (listing_id, review_id, reason, visitor_id) values ($1, $2, 'otro', 'visitante-doble')", [l, id])), /reports_subject_check/);
});

// ---------------------------------------------------------------- Pro: respuestas guardadas

test("respuestas guardadas: solo Pro, hasta 5, cada uno ve las suyas", async () => {
  const pro = await t.user("Pro Uno", "pro");
  const free = await t.user("Gratis Uno");
  const add = (uid, title) => t.as(uid, "insert into public.saved_replies (title, body) values ($1, 'Hola, el precio es $100.000 la noche.') returning id", [title]);
  assert.match(await t.fails(add(free, "Precio")), /vienen con el plan Pro/);
  for (let i = 1; i <= 5; i += 1) await add(pro, `Respuesta ${i}`);
  assert.match(await t.fails(add(pro, "Sexta")), /hasta 5 respuestas/);
  assert.equal((await t.as(pro, "select count(*)::int as n from public.saved_replies"))[0].n, 5);
  assert.equal((await t.as(free, "select count(*)::int as n from public.saved_replies"))[0].n, 0);
  const [{ id }] = await t.as(pro, "select id from public.saved_replies limit 1");
  await t.as(pro, "update public.saved_replies set title = 'Seña' where id = $1", [id]);
  assert.equal((await t.one("select title from public.saved_replies where id = $1", [id])).title, "Seña");
  await t.as(pro, "delete from public.saved_replies where id = $1", [id]);
  assert.ok(await add(pro, "Otra vez 5"));
});

// ---------------------------------------------------------------- Pro: alertas de búsqueda

test("alertas: mail a los Pro con aviso del mismo tipo y capacidad suficiente, una vez y nunca al autor", async () => {
  await t.db.exec("delete from private.mails");
  const proQuincho = await t.user("Quinchera Pro", "pro");
  await t.listing(proQuincho, "quincho", { capacity: 80, title: "Quincho grande pro" });
  await t.listing(proQuincho, "quincho", { capacity: 100, title: "Otro quincho del mismo" });
  const proChico = await t.user("Quincho Chico", "pro");
  await t.listing(proChico, "quincho", { capacity: 20 });
  const freeQuincho = await t.user("Quincho Gratis");
  await t.listing(freeQuincho, "quincho", { capacity: 200 });
  const proCasa = await t.user("Casa Pro", "pro");
  await t.listing(proCasa, "casa");

  const seeker = await t.user("Busca Quincho");
  const s = await seek(seeker, { type: "quincho", people: 50, wanted_date: "2099-12-20" });
  const alerts = await t.mails("seek_alert");
  assert.equal(alerts.length, 1, "solo el Pro con capacidad suficiente, un mail aunque tenga 2 avisos");
  assert.equal(alerts[0].user_id, proQuincho);
  assert.equal(alerts[0].seek_id, s);
  assert.equal(alerts[0].people, 50);
  assert.equal(alerts[0].seeker_name, "Busca Quincho");
  assert.match(alerts[0].seeker_whatsapp, /^26155500/);
  assert.equal((await t.one("select count(*)::int as n from public.seek_alerts where seek_id = $1", [s])).n, 1);

  // El autor con aviso propio no se avisa a sí mismo.
  await t.db.exec("delete from private.mails");
  await seek(proQuincho, { type: "quincho", people: 10 });
  assert.deepEqual((await t.mails("seek_alert")).map((m) => m.user_id), [proChico]);

  // Casa sin personas: le llega al Pro de casas.
  await t.db.exec("delete from private.mails");
  await seek(seeker, { type: "casa" });
  assert.deepEqual((await t.mails("seek_alert")).map((m) => m.user_id), [proCasa]);
});

test("alertas: tope de 10 dueños por búsqueda", async () => {
  await t.db.exec("delete from private.mails");
  for (let i = 0; i < 12; i += 1) await t.listing(await t.user(`Cabañero ${i}`, "pro"), "cabana");
  await seek(await t.user("Busca Cabaña"), { type: "cabana", people: 2 });
  assert.equal((await t.mails("seek_alert")).length, 10);
});

test("alertas: una cabaña chica no coincide si buscan más personas", async () => {
  await t.db.exec("delete from private.mails; delete from public.seek_alerts; delete from public.listings where type = 'cabana'");
  const chica = await t.user("Cabaña de a dos", "pro");
  const grande = await t.user("Cabaña amplia", "pro");
  await t.listing(chica, "cabana", { capacity: 2, title: "Cabaña para dos" });
  await t.listing(grande, "cabana", { capacity: 8, title: "Cabaña para ocho" });
  await seek(await t.user("Familia de seis"), { type: "cabana", people: 6 });
  assert.deepEqual((await t.mails("seek_alert")).map((m) => m.user_id), [grande]);
});
