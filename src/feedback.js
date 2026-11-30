/** «Reportar un problema o sugerencia»: validación (la misma que hace la base) y anti-spam en el navegador. */
import { isValidEmail } from "./email.js";

export const FEEDBACK_HREF = "#/ayuda";
export const FEEDBACK_MAX = 2000;
export const FEEDBACK_MIN = 5;
/** Espera mínima entre dos envíos desde el mismo navegador. */
export const FEEDBACK_COOLDOWN_MS = 60_000;
const LAST_KEY = "la:feedback:last";

export function feedbackHref(fromPath = "") {
  const from = String(fromPath || "").trim();
  const here = from === "/sugerencias" || from === "/ayuda";
  return from && !here ? `${FEEDBACK_HREF}?desde=${encodeURIComponent(from)}` : FEEDBACK_HREF;
}

/** Limpia y valida. Tira un Error con un texto para mostrar. */
export function normalizeFeedback(fields = {}) {
  const kind = fields.kind === "suggestion" ? "suggestion" : "problem";
  const message = String(fields.message || "").trim().slice(0, FEEDBACK_MAX);
  const email = String(fields.email || "").trim().toLowerCase();
  const route = String(fields.route || "").trim().slice(0, 300);
  const userAgent = String(fields.userAgent || "").trim().slice(0, 300);
  if (message.length < FEEDBACK_MIN) throw new Error("Contanos un poco más: escribí al menos unas palabras.");
  if (email && (email.length > 200 || !isValidEmail(email))) throw new Error("Revisá tu mail o dejalo vacío.");
  return { kind, message, email, route, userAgent };
}

export function feedbackWaitMs(now = Date.now(), storage = globalThis.localStorage) {
  try {
    const last = Number(storage?.getItem(LAST_KEY) || 0);
    if (!last) return 0;
    return Math.max(0, last + FEEDBACK_COOLDOWN_MS - now);
  } catch {
    return 0;
  }
}

export function markFeedbackSent(now = Date.now(), storage = globalThis.localStorage) {
  try { storage?.setItem(LAST_KEY, String(now)); } catch { /* sin almacenamiento: no pasa nada */ }
}
