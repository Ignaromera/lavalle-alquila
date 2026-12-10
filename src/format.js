import { isNightly, isVenue } from "./geo.js";

export function givenName(fullName) {
  const name = String(fullName || "").trim().split(/\s+/)[0];
  return name || "";
}

export function advertiserName(fullName) {
  const name = String(fullName || "").trim();
  return name || "Un vecino de Lavalle";
}

export function activeListingsLabel(count) {
  const n = Number(count) || 0;
  return n === 1 ? "1 aviso activo" : `${n} avisos activos`;
}

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

export function formatArs(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return "";
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(n);
}

const UNIT = { mes: "mes", dia: "día", turno: "turno" };

export function clock(value) {
  const match = String(value ?? "").match(/(\d{1,2}):(\d{2})/);
  if (!match) return "";
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

export function hoursLabel(start, end) {
  const from = clock(start);
  const to = clock(end);
  if (!from || !to) return "";
  return `${from}–${to}`;
}

export function offerLine(offer) {
  return `${offer.name} · ${hoursLabel(offer.starts_at, offer.ends_at)} · ${formatArs(offer.price_ars)}`;
}

export function priceLabel(listing) {
  if (isVenue(listing.type)) {
    const prices = (listing.offers || []).map((offer) => Number(offer.price_ars)).filter((n) => Number.isFinite(n) && n > 0);
    const min = prices.length ? Math.min(...prices) : Number(listing.price_ars);
    return Number.isFinite(min) && min > 0 ? `desde ${formatArs(min)}` : "";
  }
  if (isNightly(listing.type)) {
    return `${formatArs(listing.price_ars)} por noche`;
  }
  const unit = UNIT[listing.price_unit] || "mes";
  return `${formatArs(listing.price_ars)} / ${unit}`;
}

export function parseMoney(raw) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return null;
  return Number(digits);
}

export const WHATSAPP_ERROR = "Revisá el WhatsApp. Ejemplo: 261 555-1234 o 0261 15 555-1234";

/** Característica de 3 dígitos (el resto de las que empiezan con 2 o 3 son de 4). */
const AREA_3 = new Set([
  "220", "221", "223", "225", "229", "230", "236", "237", "249",
  "260", "261", "263", "264", "266", "280", "291", "294", "297", "298", "299",
  "336", "341", "342", "343", "345", "348", "351", "353", "358", "362", "364",
  "370", "376", "379", "380", "381", "383", "385", "387", "388",
]);

function stripTrunkZero(digits) {
  return digits.startsWith("0") ? digits.slice(1) : digits;
}

/** Saca el 15 después de una característica de 3, 2 o 4 dígitos. */
function stripMobile15(digits) {
  if (digits.length !== 12) return null;
  for (const areaLen of [3, 2, 4]) {
    if (digits.slice(areaLen, areaLen + 2) === "15") {
      const national = digits.slice(0, areaLen) + digits.slice(areaLen + 2);
      if (national.length === 10) return national;
    }
  }
  return null;
}

/** 10 dígitos nacionales (característica + número, sin 0 ni 15). */
function national10(rest) {
  const digits = stripTrunkZero(rest);
  if (digits.length === 10) return digits;
  return stripMobile15(digits);
}

function brokenArgentina15(digits) {
  if (digits.startsWith("54") || (digits.length !== 11 && digits.length !== 13 && digits.length !== 14)) return false;
  for (const areaLen of [3, 2, 4]) {
    if (digits.length > areaLen + 2 && digits.slice(areaLen, areaLen + 2) === "15") {
      const needed = 10 - areaLen;
      if (digits.slice(areaLen + 2).length !== needed) return true;
    }
  }
  return false;
}

export function normalizeWhatsapp(raw) {
  let digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);

  if (digits.startsWith("549") || digits.startsWith("54")) {
    const rest = digits.startsWith("549") ? digits.slice(3) : digits.slice(2);
    const national = national10(rest);
    if (national) return `549${national}`;
    return digits;
  }

  const national = national10(digits);
  if (national) return `549${national}`;
  return digits;
}

export function isWhatsapp(digits) {
  if (!/^[0-9]{10,15}$/.test(digits)) return false;
  if (digits.startsWith("54")) return /^549[0-9]{10}$/.test(digits);
  if (brokenArgentina15(digits)) return false;
  return true;
}

/** Vacío es válido en el perfil; si hay número, tiene que estar bien. Tira Error si no. */
export function optionalWhatsapp(raw) {
  if (!String(raw ?? "").trim()) return "";
  const phone = normalizeWhatsapp(raw);
  if (!isWhatsapp(phone)) {
    throw new Error(WHATSAPP_ERROR);
  }
  return phone;
}

export function splitArea(national) {
  const n = String(national || "");
  if (n.startsWith("11")) return { area: "11", local: n.slice(2) };
  if (AREA_3.has(n.slice(0, 3))) return { area: n.slice(0, 3), local: n.slice(3) };
  return { area: n.slice(0, 4), local: n.slice(4) };
}

/** Cómo se muestra un número ya normalizado: +54 9 261 555-1234. */
export function formatWhatsapp(raw) {
  const phone = normalizeWhatsapp(raw);
  if (!isWhatsapp(phone)) return "";
  if (phone.startsWith("549") && phone.length === 13) {
    const { area, local } = splitArea(phone.slice(3));
    const grouped = local.length === 8
      ? `${local.slice(0, 4)}-${local.slice(4)}`
      : local.length === 7
        ? `${local.slice(0, 3)}-${local.slice(3)}`
        : local.length === 6
          ? `${local.slice(0, 2)}-${local.slice(2)}`
          : local;
    return `+54 9 ${area} ${grouped}`.trim();
  }
  return `+${phone}`;
}

export function waLink(phone, text) {
  const n = normalizeWhatsapp(phone);
  const url = `https://wa.me/${n}`;
  return text ? `${url}?text=${encodeURIComponent(text)}` : url;
}

export function mapsEmbedUrl(lat, lng) {
  return `https://maps.google.com/maps?q=${Number(lat)},${Number(lng)}&z=16&output=embed`;
}

export function mapsDirectionsUrl(lat, lng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${Number(lat)},${Number(lng)}`;
}

export function listingWaText(listing, url = "") {
  const who = listing.owner_name ? `, ${listing.owner_name}` : "";
  const link = url ? ` ${url}` : "";
  return `Hola${who}. Vi tu aviso en Lavalle Alquila: "${listing.title}" (${listing.district}).${link} ¿Sigue disponible?`;
}

export function joinEs(parts) {
  const items = (parts || []).map((part) => String(part || "").trim()).filter(Boolean);
  if (items.length <= 2) return items.join(" o ");
  return `${items.slice(0, -1).join(", ")} o ${items.at(-1)}`;
}

export function seekWaText(seek) {
  const types = Array.isArray(seek.types) && seek.types.length ? seek.types : seek.type;
  const districts = Array.isArray(seek.districts) && seek.districts.length ? seek.districts : seek.district;
  const who = seek.owner_name ? `, ${seek.owner_name}` : "";
  const whereList = (Array.isArray(districts) ? districts : districts ? [districts] : []).map((d) => String(d || "").trim()).filter(Boolean);
  const where = whereList.length ? ` en ${joinEs(whereList)}` : "";
  const kind = typesWithArticle(types);
  return `Hola${who}. Vi en Lavalle Alquila que buscás ${kind}${where}. Tengo algo que te puede servir.`;
}

export function confirmWaText({ ownerName, guestName, title, dateLabel, shiftLabel, guests }) {
  const who = guestName ? ` ${guestName}` : "";
  const me = ownerName ? `, soy ${ownerName}` : "";
  return `Hola${who}${me}. Te confirmo la reserva en ${title} para el ${dateLabel} (${shiftLabel}), ${guests} personas. Coordinemos el detalle por acá. — Lavalle Alquila`;
}

function labelType(type) {
  return (
    {
      casa: "Casa",
      departamento: "Departamento",
      cabana: "Cabaña",
      local: "Local",
      terreno: "Terreno",
      quincho: "Quincho",
      salon: "Salón",
      puesto: "Puesto",
      cualquiera: "Cualquiera",
    }[type] || "Aviso"
  );
}

export function isoDay(date) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseDay(iso) {
  const [y, m, d] = String(iso).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(days, base = new Date()) {
  const d = new Date(base);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d;
}

export function plusDaysISO(days) {
  return addDays(days).toISOString();
}

export function formatDay(iso) {
  return new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(parseDay(iso));
}

export function daysUntil(iso) {
  const target = new Date(iso).getTime();
  return Math.ceil((target - Date.now()) / 86400000);
}

export function formatWhen(iso) {
  const days = daysUntil(iso);
  if (days < 0) return `Venció hace ${Math.abs(days)} día${Math.abs(days) === 1 ? "" : "s"}`;
  if (days === 0) return "Vence hoy";
  if (days === 1) return "Vence mañana";
  return `Vence en ${days} días`;
}

export function shiftLabel(shift) {
  return (
    {
      dia: "Día completo",
      mediodia: "Turno mediodía",
      noche: "Turno noche",
    }[shift] || shift
  );
}

export function typeLabel(type) {
  return labelType(type);
}

/** «una casa», «un quincho», «una cabaña»; «un alquiler» si no dice el tipo. */
export function typeWithArticle(type) {
  const feminine = new Set(["casa", "cabana"]);
  if (!type || type === "cualquiera" || labelType(type) === "Aviso") return "un alquiler";
  return `${feminine.has(type) ? "una" : "un"} ${labelType(type).toLowerCase()}`;
}

/** «una casa o un departamento». */
export function typesWithArticle(types) {
  const ids = (Array.isArray(types) ? types : types ? [types] : []).filter((id) => id && id !== "cualquiera" && labelType(id) !== "Aviso");
  return ids.length ? joinEs(ids.map((id) => typeWithArticle(id))) : "un alquiler";
}

export function amenityLabel(id) {
  return (
    {
      pileta: "Pileta",
      parrilla: "Parrilla",
      cocina: "Cocina",
      banos: "Baños",
      estacionamiento: "Estacionamiento",
    }[id] || id
  );
}
