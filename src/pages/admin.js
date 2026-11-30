import { adminFeedback, adminHideListing, adminListings, adminRegrets, adminResolveFeedback, adminResolveRegret, adminRemove, adminRemoveSeek, adminReports, adminResolveReport, adminRestore, adminReviews, adminSetFlags, adminSetReviewStatus, isDemo } from "../api.js";
import { reviewReasonLabel, starsHtml } from "../reviews.js";
import { render } from "../bus.js";
import { esc, typeLabel } from "../format.js";
import { isVenue } from "../geo.js";
import { reportReasonLabel } from "../reports.js";

function reportDay(iso) {
  const date = new Date(iso);
  if (Number.isNaN(+date)) return "";
  return new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long" }).format(date);
}
import { toast } from "../toast.js";

export async function renderAdmin(view, route, session) {
  if (!isDemo() && !session?.profile?.is_admin) {
    view.innerHTML = `<section class="page-head"><h1 tabindex="-1">Moderación</h1><p>Esta sección es solo para el equipo de Lavalle Alquila. El email tiene que estar en la tabla <strong>admin_emails</strong>.</p><p><a href="#/cuenta">Volver</a></p></section>`;
    return;
  }
  let listings = [];
  let reports = [];
  let regrets = [];
  let reviews = [];
  let feedback = [];
  try {
    [listings, reports, regrets, reviews, feedback] = await Promise.all([adminListings(), adminReports(), adminRegrets().catch(() => []), adminReviews().catch(() => []), adminFeedback().catch(() => [])]);
  } catch (error) {
    view.innerHTML = `<section class="page-head"><h1 tabindex="-1">Moderación</h1><p class="error">${esc(error.message)}</p></section>`;
    return;
  }
  const openRegrets = regrets.filter((item) => !item.resolved_at);
  const doneRegrets = regrets.filter((item) => item.resolved_at);
  const openFeedback = feedback.filter((item) => !item.resolved_at);
  const doneFeedback = feedback.filter((item) => item.resolved_at);
  const openReports = reports.filter((item) => !item.resolved_at);
  const resolvedReports = reports.filter((item) => item.resolved_at);
  const review = listings.filter((item) => item.status === "hidden" || item.report_count > 0);
  const venues = listings.filter((item) => isVenue(item.type));
  view.innerHTML = `
    <section class="page-head">
      <h1 tabindex="-1">Moderación</h1>
      <p class="lede">${isDemo() ? "Estás viendo datos de ejemplo. En producción esto solo lo abre quien esté en admin_emails." : "Denuncias, reportes, avisos ocultos, destacados y turnero."}</p>
    </section>
    <h2 data-testid="regrets-heading">Arrepentimientos</h2>
    <div class="stack" data-testid="admin-regrets">
      ${openRegrets.length ? openRegrets.map(regretCard).join("") : `<p class="empty">No hay pedidos de arrepentimiento pendientes.</p>`}
    </div>
    ${doneRegrets.length ? `<details class="admin-done"><summary>Arrepentimientos resueltos (${doneRegrets.length})</summary><div class="stack">${doneRegrets.map(regretCard).join("")}</div></details>` : ""}
    <h2 data-testid="feedback-heading">Reportes y sugerencias</h2>
    <div class="stack" data-testid="admin-feedback">
      ${openFeedback.length ? openFeedback.map(feedbackCard).join("") : `<p class="empty">No hay reportes ni sugerencias pendientes.</p>`}
    </div>
    ${doneFeedback.length ? `<details class="admin-done"><summary>Resueltos (${doneFeedback.length})</summary><div class="stack">${doneFeedback.map(feedbackCard).join("")}</div></details>` : ""}
    <h2 data-testid="reports-heading">Denuncias</h2>
    <div class="stack" data-testid="admin-reports">
      ${openReports.length ? openReports.map(reportCard).join("") : `<p class="empty">No hay denuncias pendientes.</p>`}
    </div>
    ${resolvedReports.length ? `<h2>Resueltas</h2><div class="stack" data-testid="admin-reports-resolved">${resolvedReports.map(reportCard).join("")}</div>` : ""}
    <h2 data-testid="reviews-heading">Reseñas denunciadas</h2>
    <div class="stack" data-testid="admin-reviews">
      ${reviews.length ? reviews.map(reviewAdminCard).join("") : `<p class="empty">No hay reseñas denunciadas ni ocultas.</p>`}
    </div>
    <h2>Ocultos y denunciados</h2>
    <div class="stack">${review.length ? review.map(adminCard).join("") : `<p class="empty">No hay avisos en revisión.</p>`}</div>
    <h2>Quinchos y salones</h2>
    <div class="stack">${venues.length ? venues.map(adminCard).join("") : `<p class="muted">No hay quinchos ni salones.</p>`}</div>`;

  view.querySelectorAll("[data-resolve-regret]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!confirm("¿Marcar este pedido como resuelto? Hacelo después de cancelar la suscripción y devolver el pago.")) return;
      run(() => adminResolveRegret(button.dataset.resolveRegret), "Pedido marcado como resuelto.");
    });
  });
  view.querySelectorAll("[data-resolve-feedback]").forEach((button) => {
    button.addEventListener("click", () => run(() => adminResolveFeedback(button.dataset.resolveFeedback), "Marcado como resuelto."));
  });
  view.querySelectorAll("[data-resolve]").forEach((button) => {
    button.addEventListener("click", () => run(() => adminResolveReport(button.dataset.resolve), "Denuncia marcada como resuelta."));
  });
  view.querySelectorAll("[data-hide]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!confirm("¿Ocultar este aviso?")) return;
      run(() => adminHideListing(button.dataset.hide), "Aviso oculto.");
    });
  });
  view.querySelectorAll("[data-remove-seek]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!confirm("¿Quitar esta búsqueda?")) return;
      run(() => adminRemoveSeek(button.dataset.removeSeek), "Búsqueda quitada.");
    });
  });
  view.querySelectorAll("[data-review-status]").forEach((button) => {
    button.addEventListener("click", () => {
      const status = button.dataset.reviewStatus;
      if (status === "deleted" && !confirm("¿Quitar esta reseña para siempre?")) return;
      run(() => adminSetReviewStatus(button.dataset.review, status), status === "visible" ? "Reseña visible de nuevo." : status === "hidden" ? "Reseña oculta." : "Reseña quitada.");
    });
  });
  view.querySelectorAll("[data-restore]").forEach((button) => {
    button.addEventListener("click", () => run(() => adminRestore(button.dataset.restore), "Aviso restaurado."));
  });
  view.querySelectorAll("[data-remove]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!confirm("¿Quitar este aviso?")) return;
      run(() => adminRemove(button.dataset.remove), "Aviso quitado.");
    });
  });
  view.querySelectorAll("[data-feature]").forEach((button) => {
    button.addEventListener("click", () => run(() => adminSetFlags(button.dataset.feature, { featured: button.dataset.on !== "1" }), "Listo."));
  });
  view.querySelectorAll("[data-booking]").forEach((button) => {
    button.addEventListener("click", () => run(() => adminSetFlags(button.dataset.booking, { booking_enabled: button.dataset.on !== "1" }), "Turnero actualizado."));
  });
  void route;
}


export function feedbackCard(item) {
  const done = !!item.resolved_at;
  const tipo = item.kind === "suggestion" ? "Sugerencia" : "Problema";
  const mail = item.contact_email
    ? `<a href="mailto:${esc(item.contact_email)}?subject=${encodeURIComponent("Tu mensaje en Lavalle Alquila")}">${esc(item.contact_email)}</a>`
    : "sin mail";
  const owner = item.user_id ? ` · <a href="#/admin/anunciante/${esc(item.user_id)}">Ver la cuenta</a>` : "";
  return `<article class="owner-card" data-testid="admin-feedback-item" data-resolved="${done ? "1" : "0"}">
    <p class="eyebrow">${esc(tipo)} · ${esc(reportDay(item.created_at))}</p>
    <p>${esc(item.message)}</p>
    <p class="fine">Contacto: ${mail}${owner}${item.route ? ` · Pantalla: ${esc(item.route)}` : ""}${item.user_agent ? ` · ${esc(item.user_agent)}` : ""}</p>
    ${done ? `<p class="fine">Resuelto el ${esc(reportDay(item.resolved_at))}</p>` : `<div class="row-actions">
      <button type="button" class="btn btn-small" data-resolve-feedback="${esc(item.id)}" data-testid="resolve-feedback">Marcar resuelto</button>
    </div>`}
  </article>`;
}
export function regretCard(item) {
  const done = !!item.resolved_at;
  const owner = item.user_id ? `<a href="#/admin/anunciante/${esc(item.user_id)}">Ver la cuenta</a>` : "";
  return `<article class="owner-card" data-testid="admin-regret" data-resolved="${done ? "1" : "0"}">
    <p class="eyebrow">${esc(item.code)} · ${esc(reportDay(item.created_at))}</p>
    <h3>${esc(item.full_name)}</h3>
    <p class="fine">Contacto: <a href="mailto:${esc(item.contact_email)}?subject=${encodeURIComponent(`Tu pedido de arrepentimiento ${item.code}`)}">${esc(item.contact_email)}</a>${item.account_email && item.account_email !== item.contact_email ? ` · Cuenta: ${esc(item.account_email)}` : ""}${owner ? ` · ${owner}` : ""}</p>
    ${item.reason ? `<p class="fine">${esc(item.reason)}</p>` : ""}
    ${done ? `<p class="fine">Resuelto el ${esc(reportDay(item.resolved_at))}</p>` : `<p class="fine">Cancelá la suscripción y devolvé el total desde Mercado Pago (Actividad → el cobro → Devolver). Después marcalo resuelto.</p>
    <div class="row-actions">
      <a class="btn btn-small btn-ghost" href="https://www.mercadopago.com.ar/activities" target="_blank" rel="noopener">Abrir Mercado Pago</a>
      <button type="button" class="btn btn-small" data-resolve-regret="${esc(item.id)}" data-testid="resolve-regret">Marcar resuelto</button>
    </div>`}
  </article>`;
}

function reportCard(report) {
  const done = !!report.resolved_at;
  const listing = report.subject_type === "listing";
  const review = report.subject_type === "review";
  return `<article class="owner-card" data-testid="admin-report" data-resolved="${done ? "1" : "0"}">
    <p class="eyebrow">${review ? "Reseña · " : ""}${esc(review ? reviewReasonLabel(report.reason) : reportReasonLabel(report.reason))}${report.subject_status ? ` · ${esc(report.subject_status)}` : ""} · <span data-testid="report-origin">${report.reporter_id ? "Con cuenta" : "Anónima"}</span> · ${esc(reportDay(report.created_at))}</p>
    <h3><a href="${esc(report.subject_href)}">${esc(report.subject_title || "Publicación")}</a></h3>
    ${report.details ? `<p class="fine">${esc(report.details)}</p>` : ""}
    ${done ? `<p class="fine">Resuelta el ${esc(reportDay(report.resolved_at))}</p>` : `<div class="row-actions">
      <button type="button" class="btn btn-small" data-resolve="${esc(report.id)}" data-testid="resolve-report">Marcar resuelta</button>
      ${listing && report.listing_id && report.subject_status !== "hidden" && report.subject_status !== "deleted" ? `<button type="button" class="btn btn-small btn-danger" data-hide="${esc(report.listing_id)}" data-testid="hide-listing">Ocultar aviso</button>` : ""}
      ${review && report.review_id && report.subject_status === "visible" ? `<button type="button" class="btn btn-small btn-danger" data-review="${esc(report.review_id)}" data-review-status="hidden">Ocultar reseña</button>` : ""}
      ${!listing && !review && report.seek_id && report.subject_status !== "deleted" ? `<button type="button" class="btn btn-small btn-danger" data-remove-seek="${esc(report.seek_id)}">Quitar búsqueda</button>` : ""}
    </div>`}
  </article>`;
}

export function reviewAdminCard(review) {
  const reports = (review.reports || []).map((report) => `<li>${esc(reviewReasonLabel(report.reason))}${report.details ? `: ${esc(report.details)}` : ""} · ${report.reporter_id ? "con cuenta" : "anónima"}</li>`).join("");
  const hidden = review.status === "hidden";
  return `<article class="owner-card" data-testid="admin-review" data-status="${esc(review.status)}">
    <p class="eyebrow">${hidden ? "Oculta" : "Visible"}${review.report_count ? ` · ${review.report_count} denuncia${review.report_count === 1 ? "" : "s"} sin resolver` : ""}</p>
    <h3>${starsHtml(review.rating)} <a href="#/aviso/${esc(review.listing_id)}">${esc(review.listing_title || "Aviso")}</a></h3>
    <p class="prose">${esc(review.comment)}</p>
    <p class="fine">De ${esc(review.author_full_name || review.author_name || "una cuenta")}</p>
    ${reports ? `<ul class="fine">${reports}</ul>` : ""}
    <div class="row-actions">
      ${hidden
        ? `<button type="button" class="btn btn-small" data-review="${esc(review.id)}" data-review-status="visible">Volver a mostrar</button>`
        : `<button type="button" class="btn btn-small btn-danger" data-review="${esc(review.id)}" data-review-status="hidden" data-testid="hide-review">Ocultar reseña</button>`}
      <button type="button" class="btn btn-small btn-danger" data-review="${esc(review.id)}" data-review-status="deleted">Quitar</button>
    </div>
    ${review.report_count ? `<p class="fine">Las denuncias se marcan como resueltas en la lista de Denuncias, arriba.</p>` : ""}
  </article>`;
}

function adminCard(listing) {
  const reports = (listing.reports || []).map((report) => `<li>${esc(reportReasonLabel(report.reason))}${report.details ? `: ${esc(report.details)}` : ""}</li>`).join("");
  return `<article class="owner-card">
    <p class="eyebrow">${esc(typeLabel(listing.type))} · ${esc(listing.status)}${listing.report_count ? ` · ${listing.report_count} denuncia${listing.report_count === 1 ? "" : "s"}` : ""}</p>
    <h3><a href="#/aviso/${esc(listing.id)}">${esc(listing.title)}</a></h3>
    <p class="fine">${ownerLink(listing)} · ${esc(listing.district)}</p>
    ${reports ? `<ul class="fine">${reports}</ul>` : ""}
    <div class="row-actions">
      ${listing.status === "hidden" ? `<button type="button" class="btn btn-small" data-restore="${esc(listing.id)}">Restaurar</button>` : `<button type="button" class="btn btn-small btn-danger" data-hide="${esc(listing.id)}">Ocultar</button>`}
      <button type="button" class="btn btn-small btn-danger" data-remove="${esc(listing.id)}">Quitar</button>
      <button type="button" class="btn btn-small btn-ghost" data-feature="${esc(listing.id)}" data-on="${listing.featured ? "1" : "0"}">${listing.featured ? "Quitar destacado" : "Destacar"}</button>
      ${isVenue(listing.type) ? `<button type="button" class="btn btn-small btn-ghost" data-booking="${esc(listing.id)}" data-on="${listing.booking_enabled ? "1" : "0"}">${listing.booking_enabled ? "Apagar turnero" : "Activar turnero"}</button>` : ""}
    </div>
  </article>`;
}

async function run(fn, ok) {
  try {
    await fn();
    toast(ok);
    render();
  } catch (error) {
    toast(error.message);
  }
}

function ownerLink(listing) {
  const name = listing.owner_name || "Un vecino de Lavalle";
  if (!listing.owner_id) return esc(name);
  return `<a class="admin-owner" href="#/admin/anunciante/${esc(listing.owner_id)}" data-testid="admin-advertiser">${esc(name)}</a>`;
}
