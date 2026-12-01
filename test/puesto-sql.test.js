import assert from "node:assert/strict";
import test from "node:test";
import { fullDb } from "./full-db.js";

const MIGRATIONS = [
  "migration-cabana-busco.sql",
  "migration-resenas.sql",
  "migration-pro-extras.sql",
  "migration-cabana-noche.sql",
  "migration-whatsapp-opcional.sql",
  "migration-busco-multiple.sql",
  "migration-busco-urgency-opcional.sql",
  "migration-whatsapp-15.sql",
  "migration-puesto.sql",
];

test("la base acepta un aviso y un Busco de tipo puesto, y pide personas", async () => {
  const t = await fullDb(MIGRATIONS);
  const owner = await t.user("Puestera", "pro");
  const id = await t.listing(owner, "puesto", { title: "Puesto El Retamo de prueba linda", price_unit: "dia", capacity: 20 });
  const row = await t.one("select type, price_unit, capacity from public.listings where id = $1", [id]);
  assert.equal(row.type, "puesto");
  assert.equal(row.price_unit, "dia");
  assert.equal(row.capacity, 20);

  assert.match(await t.fails(t.listing(owner, "ovni", { title: "No debería existir este tipo de aviso" })), /listings_type_check|violates check constraint/i);

  const seeker = await t.user("Quien busca");
  const insertSeek = (uid, fields) => {
    const row = { budget_ars: 200000, note: "Busco un puesto para un finde en el secano", ...fields };
    const cols = Object.keys(row);
    return t.as(uid, `insert into public.seeks (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) returning id`, cols.map((c) => row[c]))
      .then((r) => r[0].id);
  };
  assert.match(await t.fails(insertSeek(seeker, { types: ["puesto"] })), /cuántas personas/);
  const seekId = await insertSeek(seeker, { types: ["puesto"], people: 12, stay_kind: "por_dias", check_in: "2099-03-15" });
  const seek = await t.one("select type, types, stay_kind, people from public.seeks where id = $1", [seekId]);
  assert.equal(seek.type, "puesto");
  assert.deepEqual(seek.types, ["puesto"]);
  assert.equal(seek.stay_kind, "por_dias");
  assert.equal(seek.people, 12);
});
