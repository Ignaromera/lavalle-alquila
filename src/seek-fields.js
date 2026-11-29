import { ALL_TYPES, needsCapacity } from "./geo.js";

/** Tipos que se pueden elegir en una búsqueda nueva (la lista de publicar: viviendas + quinchos y salones). */
export const SEEK_TYPES = ALL_TYPES;
const SEEK_TYPE_IDS = new Set(SEEK_TYPES.map((type) => type.id));

function todayInMendoza(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Mendoza" }).format(now);
}

/**
 * Valida los campos nuevos de «Busco» (mismas reglas que migration-cabana-busco.sql):
 * tipo obligatorio, personas obligatorio para cabaña, quincho y salón (1 a 2000), fecha opcional y no pasada.
 */
export function validateSeekFields(input = {}, now = new Date()) {
  const type = String(input.type || "");
  if (!SEEK_TYPE_IDS.has(type)) throw new Error("Elegí qué tipo de lugar buscás");
  const rawPeople = String(input.people ?? "").replace(/\D/g, "");
  const people = rawPeople ? Number(rawPeople) : null;
  if (people != null && (people < 1 || people > 2000)) throw new Error("La cantidad de personas va de 1 a 2000");
  if (needsCapacity(type) && people == null) throw new Error("Indicá para cuántas personas es");
  const rawDate = String(input.wanted_date || "").trim();
  let wanted_date = null;
  if (rawDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate) || Number.isNaN(Date.parse(`${rawDate}T12:00:00`))) throw new Error("Revisá la fecha");
    if (rawDate < todayInMendoza(now)) throw new Error("La fecha ya pasó");
    wanted_date = rawDate;
  }
  return { type, people, wanted_date };
}

/** «Para 60 personas · Para el sábado 20 de diciembre». Vacío si no hay datos. */
export function seekDetails(seek) {
  const parts = [];
  if (Number(seek?.people) > 0) parts.push(`Para ${Number(seek.people)} persona${Number(seek.people) === 1 ? "" : "s"}`);
  if (seek?.wanted_date) {
    const d = new Date(`${String(seek.wanted_date).slice(0, 10)}T12:00:00`);
    if (!Number.isNaN(+d)) {
      parts.push(`Fecha: ${new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long" }).format(d)}`);
    }
  }
  return parts.join(" · ");
}

/** Filtro de la lista de pedidos por tipo. Sin tipo, todos; los pedidos viejos («cualquiera») salen siempre. */
export function filterSeeks(seeks, type) {
  if (!type || !SEEK_TYPE_IDS.has(type)) return seeks || [];
  return (seeks || []).filter((seek) => seek.type === type || seek.type === "cualquiera");
}
