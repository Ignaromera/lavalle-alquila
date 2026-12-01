import { joinEs } from "./format.js";
import { ALL_TYPES, DISTRICT_NAMES, isNightly, isVenue, needsCapacity } from "./geo.js";

/** Tipos que se pueden elegir en una búsqueda nueva (la lista de publicar: viviendas + para eventos). */
export const SEEK_TYPES = ALL_TYPES;
const SEEK_TYPE_IDS = new Set(SEEK_TYPES.map((type) => type.id));
const DISTRICT_SET = new Set(DISTRICT_NAMES);

export const STAY_KINDS = [
  { id: "para_vivir", label: "Para vivir" },
  { id: "por_dias", label: "Por días (vacaciones, eventos)" },
];

export const URGENCIES = [
  { id: "ya", label: "Ya" },
  { id: "proximo_mes", label: "En el próximo mes" },
  { id: "mas_adelante", label: "Más adelante" },
  { id: "sin_apuro", label: "Sin apuro" },
];

const STAY_LABEL = Object.fromEntries(STAY_KINDS.map((item) => [item.id, item.label.split(" (")[0]]));
const URGENCY_LABEL = Object.fromEntries(URGENCIES.map((item) => [item.id, item.label]));

function todayInMendoza(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Mendoza" }).format(now);
}

function asList(value) {
  if (Array.isArray(value)) return value;
  if (value == null || value === "") return [];
  return [value];
}

function uniqueInOrder(items) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    if (seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

/** Tipos de un pedido, en el orden de la lista. Los viejos «cualquiera» quedan en un array vacío. */
export function seekTypes(seek) {
  const raw = asList(seek?.types);
  const fromArray = uniqueInOrder(raw.map(String).filter((id) => SEEK_TYPE_IDS.has(id)));
  if (fromArray.length) return fromArray;
  const legacy = String(seek?.type || "");
  return SEEK_TYPE_IDS.has(legacy) ? [legacy] : [];
}

/** Distritos de un pedido. Vacío significa cualquier distrito de Lavalle. */
export function seekDistricts(seek) {
  const raw = asList(seek?.districts);
  const fromArray = uniqueInOrder(raw.map(String).filter((name) => DISTRICT_SET.has(name)));
  if (fromArray.length) return fromArray;
  const legacy = String(seek?.district || "");
  return DISTRICT_SET.has(legacy) ? [legacy] : [];
}

export function typesNeedCapacity(types) {
  return (types || []).some((type) => needsCapacity(type));
}

/** Si todos los tipos son cabaña, quincho, salón o puesto, el alquiler es por días; si no, para vivir. */
export function inferredStayKind(types) {
  const list = types || [];
  return list.length && list.every((type) => isNightly(type) || isVenue(type)) ? "por_dias" : "para_vivir";
}

/** Un aviso es «por días» si es cabaña o se cobra por día o por turno. */
export function listingStayKind(listing) {
  if (!listing) return "para_vivir";
  if (listing.type === "cabana" || isNightly(listing.type)) return "por_dias";
  if (listing.price_unit === "dia" || listing.price_unit === "turno") return "por_dias";
  return "para_vivir";
}

export function seekBudgetLabel(types, stayKind) {
  if (stayKind !== "por_dias") return "Presupuesto por mes";
  const nightly = (types || []).some((type) => isNightly(type));
  const venue = (types || []).some((type) => isVenue(type));
  if (nightly && !venue) return "Presupuesto por noche";
  if (venue && !nightly) return "Presupuesto por día o turno";
  return "Presupuesto por noche o por día";
}

function parseDay(raw, now, label) {
  const value = String(raw || "").trim();
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T12:00:00`))) throw new Error(`Revisá ${label}`);
  if (value < todayInMendoza(now)) throw new Error("La fecha ya pasó");
  return value;
}

function formatDay(value) {
  const d = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(+d)) return "";
  return new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long" }).format(d);
}

/**
 * Valida los campos de «Busco»: al menos un tipo, distritos opcionales (vacío = cualquiera),
 * tipo de alquiler, «¿Para cuándo?» (opcional, solo en «Para vivir»), personas si hay cabaña/quincho/salón,
 * y fechas de entrada y salida si eligió «Por días».
 */
export function validateSeekFields(input = {}, now = new Date()) {
  const types = uniqueInOrder(asList(input.types ?? input.type).map(String).filter((id) => SEEK_TYPE_IDS.has(id)));
  if (!types.length) throw new Error("Elegí qué tipo de lugar buscás");
  const districts = uniqueInOrder(asList(input.districts ?? input.district).map(String).filter((name) => DISTRICT_SET.has(name)));
  const stay_kind = STAY_LABEL[input.stay_kind] ? input.stay_kind : inferredStayKind(types);
  const urgency = stay_kind === "por_dias" || !URGENCY_LABEL[input.urgency] ? null : input.urgency;
  const rawPeople = String(input.people ?? "").replace(/\D/g, "");
  const people = rawPeople ? Number(rawPeople) : null;
  if (people != null && (people < 1 || people > 2000)) throw new Error("La cantidad de personas va de 1 a 2000");
  if (typesNeedCapacity(types) && people == null) throw new Error("Indicá para cuántas personas es");
  let check_in = null;
  let check_out = null;
  if (stay_kind === "por_dias") {
    check_in = parseDay(input.check_in ?? input.wanted_date, now, "la fecha de entrada");
    check_out = parseDay(input.check_out, now, "la fecha de salida");
    if (check_out && !check_in) throw new Error("Indicá también la fecha de entrada");
    if (check_in && check_out && check_out < check_in) throw new Error("La fecha de salida tiene que ser el mismo día o después");
  }
  const wanted_date = stay_kind === "por_dias" ? check_in : null;
  return {
    types,
    districts,
    stay_kind,
    urgency,
    people,
    check_in,
    check_out,
    type: types[0],
    district: districts[0] || null,
    wanted_date,
  };
}

/** Completa types/districts/stay_kind/urgency a partir de las columnas viejas, si hace falta. */
export function normalizeSeek(seek) {
  if (!seek) return seek;
  const types = seekTypes(seek);
  const districts = seekDistricts(seek);
  const stay_kind = STAY_LABEL[seek.stay_kind] ? seek.stay_kind : inferredStayKind(types);
  const urgency = stay_kind === "por_dias" || !URGENCY_LABEL[seek.urgency] ? null : seek.urgency;
  return {
    ...seek,
    types,
    districts,
    stay_kind,
    urgency,
    type: types[0] || seek.type || "cualquiera",
    district: districts[0] || seek.district || null,
    check_in: seek.check_in || (stay_kind === "por_dias" ? seek.wanted_date : null) || null,
    check_out: seek.check_out || null,
  };
}

/** «Casa o departamento». */
export function seekTypesLabel(seek) {
  const types = seekTypes(seek);
  const labels = types
    .map((id) => SEEK_TYPES.find((type) => type.id === id)?.label)
    .filter(Boolean)
    .map((label, i) => (i === 0 ? label : label.toLowerCase()));
  return labels.length ? joinEs(labels) : "Cualquiera";
}

/** «Villa Tulumaya, Costa de Araujo». Vacío si eligió cualquier distrito. */
export function seekDistrictsLabel(seek) {
  return seekDistricts(seek).join(", ");
}

/** «Casa o departamento · Tulumaya, Costa de Araujo · Para vivir · Ya». */
export function seekHeadline(seek) {
  const normalized = normalizeSeek(seek);
  const parts = [seekTypesLabel(normalized)];
  const districts = seekDistrictsLabel(normalized);
  if (districts) parts.push(districts);
  if (STAY_LABEL[normalized.stay_kind]) parts.push(STAY_LABEL[normalized.stay_kind]);
  if (URGENCY_LABEL[normalized.urgency]) parts.push(URGENCY_LABEL[normalized.urgency]);
  return parts.join(" · ");
}

/** «Para 60 personas · Del sábado 20 al lunes 22 de diciembre». Vacío si no hay datos. */
export function seekDetails(seek) {
  const normalized = normalizeSeek(seek);
  const parts = [];
  if (Number(normalized.people) > 0) {
    parts.push(`Para ${Number(normalized.people)} persona${Number(normalized.people) === 1 ? "" : "s"}`);
  }
  if (normalized.stay_kind === "por_dias" && (normalized.check_in || normalized.wanted_date)) {
    const start = formatDay(normalized.check_in || normalized.wanted_date);
    const end = normalized.check_out && normalized.check_out !== (normalized.check_in || normalized.wanted_date)
      ? formatDay(normalized.check_out)
      : "";
    if (start && end) parts.push(`Del ${start} al ${end}`);
    else if (start) parts.push(`Fecha: ${start}`);
  } else if (normalized.wanted_date && normalized.stay_kind !== "para_vivir") {
    const start = formatDay(normalized.wanted_date);
    if (start) parts.push(`Fecha: ${start}`);
  }
  return parts.join(" · ");
}

/** Filtro de la lista de pedidos por tipo. Sin tipo, todos; los pedidos viejos («cualquiera») salen siempre. */
export function filterSeeks(seeks, type) {
  if (!type || !SEEK_TYPE_IDS.has(type)) return seeks || [];
  return (seeks || []).filter((seek) => {
    const types = seekTypes(seek);
    return types.length === 0 || types.includes(type);
  });
}
