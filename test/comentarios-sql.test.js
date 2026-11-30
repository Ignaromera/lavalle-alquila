import assert from "node:assert/strict";
import test from "node:test";
import { makeDb } from "./sql-helpers.js";

async function fbDb() {
  const t = await makeDb();
  await t.db.exec(t.read("migration-comentarios.sql"));
  t.send = async (args, uid = null) => {
    try {
      const [row] = await t.as(uid, "select public.enviar_comentario($1, $2, $3, $4, $5) as ok", args);
      return row.ok;
    } catch (error) {
      return { error: error.message };
    }
  };
  return t;
}

test("un comentario se guarda sin cuenta y avisa por mail", async () => {
  const t = await fbDb();
  assert.equal(await t.send(["problem", "  El mapa no carga en el celular  ", " Ana@Test.ar ", "/mapa", "Chrome"]), true);
  const row = await t.one("select kind, message, contact_email, route, user_agent, user_id, resolved_at from public.feedback");
  assert.deepEqual(row, {
    kind: "problem", message: "El mapa no carga en el celular", contact_email: "ana@test.ar",
    route: "/mapa", user_agent: "Chrome", user_id: null, resolved_at: null,
  });
  const mail = await t.one("select payload from private.mails");
  assert.equal(mail.payload.type, "feedback_received");
  assert.equal(mail.payload.kind, "problem");
  assert.equal(mail.payload.email, "ana@test.ar");
  assert.equal(mail.payload.route, "/mapa");
});

test("con sesión guarda la cuenta; el mail es opcional; valida tipo y mensaje; tope de 5 por hora", async () => {
  const t = await fbDb();
  const ana = await t.user("ana@test.ar");
  assert.equal(await t.send(["suggestion", "Sumar filtros por dormitorios", "", "/como-funciona", ""], ana), true);
  assert.equal((await t.one("select user_id, contact_email from public.feedback")).user_id, ana);
  assert.equal((await t.one("select contact_email from public.feedback")).contact_email, null);
  assert.ok((await t.send(["otro", "Mensaje válido de prueba", "", "", ""])).error);
  assert.ok((await t.send(["problem", "hey", "", "", ""])).error);
  assert.ok((await t.send(["problem", "Un mensaje correcto", "no-es-un-mail", "", ""])).error);
  for (let i = 0; i < 4; i++) assert.equal(await t.send(["problem", `Otro mensaje de Ana número ${i}`, "ana@test.ar", "", ""], ana), true);
  assert.match((await t.send(["problem", "Uno de más", "ana@test.ar", "", ""], ana)).error, /varios mensajes/);
});

test("RLS: solo un admin lee y resuelve; el insert anónimo no puede venir resuelto", async () => {
  const t = await fbDb();
  const sql = t.read("migration-comentarios.sql");
  assert.match(sql, /create policy feedback_insert on public\.feedback\s+for insert to anon, authenticated/);
  assert.match(sql, /create policy feedback_admin_read on public\.feedback\s+for select to authenticated using \(public\.is_admin\(\)\)/);
  assert.match(sql, /create policy feedback_admin_update on public\.feedback\s+for update to authenticated using \(public\.is_admin\(\)\)/);
  assert.doesNotMatch(sql, /grant select[^;]*feedback to anon/);
  await t.db.exec("insert into public.feedback (kind, message, resolved_at) values ('problem', 'Un mensaje de prueba válido', now())");
  const row = await t.one("select resolved_at from public.feedback");
  assert.equal(row.resolved_at, null);
});
