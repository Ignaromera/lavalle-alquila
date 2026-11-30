import { isDemo, sendFeedback } from "../api.js";
import { bindEmailFields, validateEmailFields } from "../email.js";
import { esc } from "../format.js";
import { FEEDBACK_MAX, feedbackWaitMs, markFeedbackSent } from "../feedback.js";
import { sessionEmail, SUPPORT_MAIL } from "./auth-ui.js";

export function feedbackFormHtml(email = "") {
  return `<form class="stack feedback-form" data-feedback-form data-testid="feedback-form" novalidate>
    <fieldset class="field feedback-kind">
      <legend>¿Qué nos querés contar?</legend>
      <label class="chip-radio"><input type="radio" name="kind" value="problem" checked data-testid="feedback-kind-problem" /> Un problema</label>
      <label class="chip-radio"><input type="radio" name="kind" value="suggestion" data-testid="feedback-kind-suggestion" /> Una sugerencia</label>
    </fieldset>
    <label class="field">Contanos
      <textarea name="message" rows="5" required maxlength="${FEEDBACK_MAX}" placeholder="Qué pasó o qué te gustaría ver en la página" data-testid="feedback-message"></textarea>
    </label>
    <label class="field">Tu mail <span class="muted">(opcional, si querés respuesta)</span>
      <input type="email" name="email" autocomplete="email" inputmode="email" maxlength="200" value="${esc(email)}" data-email-input data-email-optional data-testid="feedback-email" />
      <p class="field-error" data-email-error role="alert" hidden></p>
    </label>
    <p class="fine" data-testid="feedback-capture-hint">Si querés mandarnos una captura, escribinos a <a href="mailto:${SUPPORT_MAIL}">${SUPPORT_MAIL}</a>.</p>
    <label class="hp" aria-hidden="true">No completar <input name="website" tabindex="-1" autocomplete="off" /></label>
    <p class="form-error error" data-feedback-error role="alert" hidden></p>
    <button class="btn btn-primary btn-block" type="submit" data-testid="feedback-submit">Enviar</button>
  </form>`;
}

export function feedbackDoneHtml(back = "#/") {
  return `<div class="sub-card feedback-done" data-testid="feedback-done" tabindex="-1">
    <p class="eyebrow">Mensaje enviado</p>
    <h2>¡Gracias por avisarnos!</h2>
    <p>Lo leemos todo. Si dejaste tu mail y hace falta, te respondemos ahí.</p>
    ${isDemo() ? `<p class="fine">Ejemplo: en esta versión de prueba no se guarda ni se manda nada.</p>` : ""}
    <p><a href="${esc(back)}">Volver</a></p>
  </div>`;
}

function fromPath(route) {
  const raw = String(route?.params?.get?.("desde") || "").trim();
  return raw.startsWith("/") ? raw.slice(0, 300) : "";
}

export async function renderFeedback(view, route, session) {
  view.innerHTML = `
    <section class="page-head">
      <h1 tabindex="-1">Ayuda</h1>
      <p class="lede">Escribinos a <a href="mailto:${SUPPORT_MAIL}">${SUPPORT_MAIL}</a> o dejá un mensaje. No hace falta tener cuenta.</p>
      <p><a class="btn btn-ghost" href="#/como-funciona" data-testid="ayuda-como-funciona">Cómo funciona la página</a></p>
    </section>
    <div data-feedback-slot>${feedbackFormHtml(sessionEmail(session))}</div>
    <p class="fine">Para denunciar un aviso usá el botón «Denunciar» del aviso.</p>`;
  bindFeedbackForm(view, { route: fromPath(route) });
}

export function bindFeedbackForm(view, { route = "", submit = sendFeedback, storage = globalThis.localStorage, now = () => Date.now() } = {}) {
  const form = view.querySelector("[data-feedback-form]");
  if (!form) return;
  bindEmailFields(form);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const errorBox = form.querySelector("[data-feedback-error]");
    errorBox.hidden = true;
    const show = (msg) => { errorBox.textContent = msg; errorBox.hidden = false; };
    if (!validateEmailFields(form)) return;
    const data = new FormData(form);
    const slot = view.querySelector("[data-feedback-slot]");
    const back = route ? `#${route}` : "#/";
    // Honeypot: un humano no ve ese campo. Si viene lleno, hacemos como que salió.
    if (String(data.get("website") || "").trim()) {
      slot.innerHTML = feedbackDoneHtml(back);
      return;
    }
    const wait = feedbackWaitMs(now(), storage);
    if (wait > 0) {
      show(`Recién nos mandaste un mensaje. Esperá ${Math.ceil(wait / 1000)} segundos y probá de nuevo.`);
      return;
    }
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      await submit({
        kind: data.get("kind"),
        message: data.get("message"),
        email: data.get("email"),
        route: route || "/",
        userAgent: globalThis.navigator?.userAgent || "",
      });
      markFeedbackSent(now(), storage);
      slot.innerHTML = feedbackDoneHtml(back);
      slot.querySelector("[data-testid=feedback-done]")?.focus?.();
    } catch (error) {
      show(error.message || "No pudimos mandar tu mensaje. Probá de nuevo.");
      button.disabled = false;
    }
  });
}
