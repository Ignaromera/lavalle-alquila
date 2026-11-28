import { createReview, deleteReview, replyReview, reportReview } from "./api.js";
import { render } from "./bus.js";
import { esc } from "./format.js";
import { REVIEW_MAX, REVIEW_REPORT_REASONS, REPLY_MAX, ratingSummaryHtml, reviewDate, starsHtml } from "./reviews.js";
import { toast } from "./toast.js";

function starPicker() {
  return `<fieldset class="star-pick" data-testid="star-pick">
    <legend>Tu puntaje</legend>
    <div class="star-pick-row">
      ${[5, 4, 3, 2, 1].map((n) => `<input type="radio" id="estrella-${n}" name="rating" value="${n}" required /><label for="estrella-${n}" title="${n} estrella${n === 1 ? "" : "s"}"><span class="sr-only">${n} estrella${n === 1 ? "" : "s"}</span>★</label>`).join("")}
    </div>
  </fieldset>`;
}

function formHtml({ session, listing, mine, myReview }) {
  if (mine) return `<p class="fine" data-testid="reviews-owner-note">Las reseñas las dejan quienes alquilaron o visitaron el lugar. Podés contestar cada una, una sola vez.</p>`;
  if (!session) return `<p class="fine" data-testid="reviews-login">Para dejar una reseña, <a href="#/cuenta">entrá con tu cuenta</a>. Solo cuentan las de personas con cuenta.</p>`;
  if (myReview) {
    return myReview.status === "hidden"
      ? `<p class="fine" data-testid="reviews-mine">Tu reseña está en revisión por denuncias y por ahora no se ve.</p>`
      : `<p class="fine" data-testid="reviews-mine">Ya dejaste tu reseña en este aviso. ¡Gracias!</p>`;
  }
  return `<form class="review-form" data-review-form data-testid="review-form">
    <h3>¿Alquilaste o visitaste ${esc(listing.title)}?</h3>
    ${starPicker()}
    <label class="field">Tu reseña
      <textarea name="comment" required minlength="10" maxlength="${REVIEW_MAX}" placeholder="Contá cómo te fue: el lugar, la atención, si era como en las fotos."></textarea>
    </label>
    <p class="fine">Se publica con tu nombre y la inicial del apellido. Una reseña por aviso.</p>
    <button class="btn btn-primary" type="submit">Publicar reseña</button>
  </form>`;
}

function reviewHtml(review, { session, mine }) {
  const me = session?.user?.id;
  const isAuthor = me && review.author_id === me;
  return `<article class="review" data-testid="review" data-review="${esc(review.id)}">
    <header class="review-head">
      <strong>${esc(review.author_name || "Vecino")}</strong>
      ${starsHtml(review.rating)}<span class="sr-only">${esc(review.rating)} de 5</span>
      <span class="fine">${esc(reviewDate(review.created_at))}</span>
    </header>
    <p class="prose">${esc(review.comment)}</p>
    ${review.reply ? `<div class="review-reply" data-testid="review-reply"><strong>Respuesta de quien publica</strong><p>${esc(review.reply)}</p></div>` : ""}
    ${mine && !review.reply ? `<details class="review-reply-box"><summary>Contestar</summary>
      <form data-reply-form="${esc(review.id)}" data-testid="reply-form">
        <label class="field">Tu respuesta (una sola vez)
          <textarea name="reply" required maxlength="${REPLY_MAX}" placeholder="Agradecé o aclarale algo a quien opinó."></textarea>
        </label>
        <button class="btn btn-small btn-primary" type="submit">Publicar respuesta</button>
      </form>
    </details>` : ""}
    <div class="review-actions">
      ${isAuthor
        ? `<button type="button" class="link-btn" data-delete-review="${esc(review.id)}">Borrar mi reseña</button>`
        : `<button type="button" class="link-btn" data-report-review="${esc(review.id)}" data-testid="report-review">Denunciar reseña</button>`}
    </div>
  </article>`;
}

function reportSheet() {
  return `<div class="sheet-back" data-close-review-report hidden></div>
    <form class="sheet" data-review-report-form data-testid="review-report-form" hidden>
      <div class="sheet-grab"></div>
      <h2>Denunciar reseña</h2>
      <p class="fine">No hace falta crear una cuenta. El equipo revisa cada denuncia.</p>
      <input type="hidden" name="review_id" />
      <label class="field">Motivo
        <select name="reason" required>${REVIEW_REPORT_REASONS.map(([id, label]) => `<option value="${id}">${esc(label)}</option>`).join("")}</select>
      </label>
      <label class="field">Comentario (opcional)<textarea name="details" maxlength="500" placeholder="Qué viste"></textarea></label>
      <button class="btn btn-danger" type="submit">Enviar denuncia</button>
    </form>`;
}

/** Sección de reseñas del aviso: resumen, formulario (si corresponde), lista y hoja para denunciar. */
export function reviewsSectionHtml({ listing, reviews = [], session, mine, myReview }) {
  const shown = [...reviews];
  // Si la reseña propia está oculta no viene en la lista pública; no se agrega.
  return `<section class="reviews" id="resenas" data-testid="reviews">
    <div class="reviews-head">
      <h2>Reseñas</h2>
      ${ratingSummaryHtml(listing.review_count ?? shown.length, listing.rating_avg) || `<span class="fine">Todavía no hay reseñas.</span>`}
    </div>
    ${formHtml({ session, listing, mine, myReview })}
    <div class="review-list" data-testid="review-list">${shown.map((review) => reviewHtml(review, { session, mine })).join("")}</div>
    ${reportSheet()}
  </section>`;
}

export function bindReviews(root, { listing }) {
  const form = root.querySelector("[data-review-form]");
  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      await createReview(listing.id, { rating: Number(data.get("rating")), comment: String(data.get("comment") || "") });
      toast("¡Gracias! Tu reseña ya se ve en el aviso.");
      render({ scroll: false });
    } catch (error) {
      button.disabled = false;
      toast(error.message);
    }
  });
  root.querySelectorAll("[data-reply-form]").forEach((reply) => {
    reply.addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        await replyReview(reply.dataset.replyForm, String(new FormData(reply).get("reply") || ""));
        toast("Respuesta publicada.");
        render({ scroll: false });
      } catch (error) {
        toast(error.message);
      }
    });
  });
  root.querySelectorAll("[data-delete-review]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (!confirm("¿Borrar tu reseña? Después podés escribir otra.")) return;
      try {
        await deleteReview(button.dataset.deleteReview);
        toast("Reseña borrada.");
        render({ scroll: false });
      } catch (error) {
        toast(error.message);
      }
    });
  });
  const sheet = root.querySelector("[data-review-report-form]");
  const back = root.querySelector("[data-close-review-report]");
  if (!sheet || !back) return;
  const close = () => { sheet.hidden = true; back.hidden = true; };
  back.addEventListener("click", close);
  root.querySelectorAll("[data-report-review]").forEach((button) => {
    button.addEventListener("click", () => {
      sheet.elements.review_id.value = button.dataset.reportReview;
      sheet.hidden = false;
      back.hidden = false;
    });
  });
  sheet.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(sheet);
    try {
      await reportReview(String(data.get("review_id")), { reason: String(data.get("reason")), details: String(data.get("details") || "") });
      toast("Recibimos tu denuncia. Gracias.");
      sheet.reset();
      close();
    } catch (error) {
      toast(error.message);
    }
  });
}
