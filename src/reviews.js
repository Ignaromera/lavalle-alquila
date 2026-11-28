import { esc } from "./format.js";

/** Mismos topes que migration-resenas.sql. */
export const REVIEW_MIN = 10;
export const REVIEW_MAX = 800;
export const REPLY_MAX = 800;

/** Motivos para denunciar una reseña (usan los ids que ya acepta la tabla reports). */
export const REVIEW_REPORT_REASONS = [
  ["falso", "Reseña falsa o de alguien que no alquiló"],
  ["inapropiado", "Insultos o contenido inapropiado"],
  ["datos", "Datos personales de alguien"],
  ["otro", "Otro"],
];

export function reviewReasonLabel(reason) {
  return Object.fromEntries(REVIEW_REPORT_REASONS)[reason] || reason || "";
}

/** «Ana María Gómez» → «Ana G.» (igual que la vista reviews_public). */
export function shortName(full) {
  const parts = String(full || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Vecino";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1].charAt(0)}.`;
}

export function validateReview({ rating, comment }) {
  const n = Number(rating);
  if (!Number.isInteger(n) || n < 1 || n > 5) throw new Error("Elegí de 1 a 5 estrellas");
  const text = String(comment || "").trim();
  if (text.length < REVIEW_MIN) throw new Error(`Contá un poco más (al menos ${REVIEW_MIN} letras)`);
  if (text.length > REVIEW_MAX) throw new Error(`Hasta ${REVIEW_MAX} letras`);
  return { rating: n, comment: text };
}

export function validateReply(reply) {
  const text = String(reply || "").trim();
  if (text.length < 2) throw new Error("Escribí la respuesta");
  if (text.length > REPLY_MAX) throw new Error(`Hasta ${REPLY_MAX} letras`);
  return text;
}

/** Promedio con una decimal, o null si no hay reseñas. */
export function averageRating(reviews) {
  const list = (reviews || []).filter((item) => Number(item.rating) >= 1);
  if (!list.length) return null;
  return Math.round((list.reduce((sum, item) => sum + Number(item.rating), 0) / list.length) * 10) / 10;
}

/** Junta el resumen de varios avisos (cantidad y promedio ponderado), para la ficha del anunciante. */
export function combineRatings(listings) {
  let count = 0;
  let total = 0;
  for (const item of listings || []) {
    const n = Number(item.review_count) || 0;
    const avg = Number(item.rating_avg);
    if (!n || !Number.isFinite(avg)) continue;
    count += n;
    total += avg * n;
  }
  return { count, avg: count ? Math.round((total / count) * 10) / 10 : null };
}

/** «4,5» con coma, como se escribe acá. */
export function ratingText(avg) {
  const n = Number(avg);
  return Number.isFinite(n) ? n.toFixed(1).replace(".", ",") : "";
}

/** Estrellas llenas (redondeo a la más cercana) para mostrar, con texto para lectores de pantalla. */
export function starsHtml(avg, { size = "" } = {}) {
  const n = Math.max(0, Math.min(5, Math.round(Number(avg) || 0)));
  return `<span class="stars${size ? ` stars-${size}` : ""}" aria-hidden="true">${"★".repeat(n)}<span class="stars-off">${"★".repeat(5 - n)}</span></span>`;
}

/** «★★★★☆ 4,5 · 2 reseñas»; vacío si no hay. */
export function ratingSummaryHtml(count, avg, { compact = false } = {}) {
  const n = Number(count) || 0;
  if (!n || avg == null) return "";
  const label = `${ratingText(avg)} de 5, ${n} reseña${n === 1 ? "" : "s"}`;
  if (compact) return `<span class="rating rating-compact" data-testid="rating" aria-label="${esc(label)}">★ ${esc(ratingText(avg))} <span class="muted">(${n})</span></span>`;
  return `<span class="rating" data-testid="rating" aria-label="${esc(label)}">${starsHtml(avg)} <b>${esc(ratingText(avg))}</b> <span class="muted">· ${n} reseña${n === 1 ? "" : "s"}</span></span>`;
}

export function reviewDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(+d)) return "";
  return new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric", timeZone: "America/Argentina/Mendoza" }).format(d);
}
