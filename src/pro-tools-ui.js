import { deleteSavedReply, saveSavedReply } from "./api.js";
import { render } from "./bus.js";
import { esc, waLink } from "./format.js";
import { MAX_SAVED_REPLIES, hasFeature } from "./plans.js";
import { toast } from "./toast.js";

/** Aviso para quien no es Pro: los tres beneficios nuevos. */
export function proToolsUpsellHtml() {
  return `<aside class="upsell pro-tools-upsell" data-testid="pro-tools-upsell">
    <h2>Herramientas del plan Pro</h2>
    <ul class="pro-tools-list">
      <li><strong>Alertas de búsqueda.</strong> Cuando alguien publica en «Busco» lo que vos ofrecés, te llega un mail antes que a nadie.</li>
      <li><strong>Cartel con QR.</strong> Un PDF listo para imprimir y pegar en el lugar: lo escanean y ven tu aviso.</li>
      <li><strong>Respuestas guardadas.</strong> Hasta ${MAX_SAVED_REPLIES} mensajes armados (precio, seña, cómo llegar) para mandar por WhatsApp con un toque.</li>
    </ul>
    <p><a class="btn btn-small btn-primary" href="#/planes">Ver el plan Pro</a></p>
  </aside>`;
}

/** Botón «Descargar cartel» en la tarjeta del aviso (solo Pro). */
export function posterButtonHtml(listing, profile) {
  if (!hasFeature(profile, "qrPoster")) return "";
  if (listing.status !== "active") return "";
  return `<button type="button" class="btn btn-small btn-ghost" data-poster="${esc(listing.id)}" data-testid="poster-button">Descargar cartel</button>`;
}

export function bindPosterButtons(root, listings) {
  root.querySelectorAll("[data-poster]").forEach((button) => {
    button.addEventListener("click", async () => {
      const listing = listings.find((item) => item.id === button.dataset.poster);
      if (!listing) return;
      const label = button.textContent;
      button.disabled = true;
      button.textContent = "Armando el cartel…";
      try {
        const { downloadPoster } = await import("./poster.js");
        await downloadPoster(listing);
        toast("Listo, se descargó el cartel en PDF.");
      } catch (error) {
        toast("No se pudo armar el cartel. Probá de nuevo.");
        console.warn(error);
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
    });
  });
}

function replyCard(reply) {
  return `<article class="saved-reply" data-testid="saved-reply" data-reply-id="${esc(reply.id)}">
    <div class="saved-reply-view">
      <h3>${esc(reply.title)}</h3>
      <p class="prose">${esc(reply.body)}</p>
      <div class="row-actions">
        <button type="button" class="btn btn-small" data-copy-reply="${esc(reply.id)}">Copiar</button>
        <a class="btn btn-small btn-wa-soft" target="_blank" rel="noopener noreferrer" href="${esc(waLink("", reply.body))}" data-testid="reply-wa">Abrir en WhatsApp</a>
        <button type="button" class="btn btn-small btn-ghost" data-edit-reply="${esc(reply.id)}">Editar</button>
        <button type="button" class="btn btn-small btn-danger" data-delete-reply="${esc(reply.id)}">Borrar</button>
      </div>
    </div>
    <form class="saved-reply-form" data-reply-edit="${esc(reply.id)}" hidden>
      ${fieldsHtml(reply)}
      <div class="row-actions">
        <button class="btn btn-small btn-primary" type="submit">Guardar</button>
        <button class="btn btn-small btn-ghost" type="button" data-cancel-edit>Cancelar</button>
      </div>
    </form>
  </article>`;
}

function fieldsHtml(reply = {}) {
  return `<label class="field">Título<input name="title" required maxlength="40" placeholder="Ej.: Precio y seña" value="${esc(reply.title || "")}" /></label>
    <label class="field">Mensaje<textarea name="body" required maxlength="1000" placeholder="Hola, el precio es… La seña se paga en persona cuando venís a ver el lugar.">${esc(reply.body || "")}</textarea></label>`;
}

/** Sección «Respuestas guardadas» de «Yo». Pro: lista y formulario; si no, nada (el upsell va aparte). */
export function savedRepliesHtml(replies, profile) {
  if (!hasFeature(profile, "savedReplies")) return "";
  const full = replies.length >= MAX_SAVED_REPLIES;
  return `<section class="saved-replies" data-testid="saved-replies">
    <h2>Respuestas guardadas</h2>
    <p class="fine">Mensajes que mandás siempre, listos para copiar o abrir en WhatsApp. Tenés ${replies.length} de ${MAX_SAVED_REPLIES}.</p>
    <div class="stack">${replies.map(replyCard).join("") || `<p class="muted">Todavía no guardaste ninguna.</p>`}</div>
    ${full ? `<p class="fine">Llegaste a ${MAX_SAVED_REPLIES}. Editá o borrá una para sumar otra.</p>` : `<details class="saved-reply-new"${replies.length ? "" : " open"}>
      <summary>Agregar una respuesta</summary>
      <form class="saved-reply-form" data-reply-new data-testid="saved-reply-form">
        ${fieldsHtml()}
        <button class="btn btn-small btn-primary" type="submit">Guardar respuesta</button>
      </form>
    </details>`}
  </section>`;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand?.("copy");
    area.remove();
    return !!ok;
  }
}

export function bindSavedReplies(root, replies) {
  const byId = new Map(replies.map((reply) => [reply.id, reply]));
  root.querySelectorAll("[data-copy-reply]").forEach((button) => {
    button.addEventListener("click", async () => {
      const ok = await copyText(byId.get(button.dataset.copyReply)?.body || "");
      toast(ok ? "Copiado. Pegalo en el chat." : "No se pudo copiar. Mantené apretado el texto para copiarlo.");
    });
  });
  root.querySelectorAll("[data-edit-reply]").forEach((button) => {
    button.addEventListener("click", () => {
      const card = button.closest("[data-reply-id]");
      card.querySelector(".saved-reply-view").hidden = true;
      card.querySelector("[data-reply-edit]").hidden = false;
    });
  });
  root.querySelectorAll("[data-cancel-edit]").forEach((button) => {
    button.addEventListener("click", () => {
      const card = button.closest("[data-reply-id]");
      card.querySelector(".saved-reply-view").hidden = false;
      card.querySelector("[data-reply-edit]").hidden = true;
    });
  });
  const submit = async (form, id) => {
    const data = new FormData(form);
    try {
      await saveSavedReply({ id, title: String(data.get("title") || ""), body: String(data.get("body") || "") });
      toast("Respuesta guardada.");
      render({ scroll: false });
    } catch (error) {
      toast(error.message);
    }
  };
  root.querySelectorAll("[data-reply-edit]").forEach((form) => {
    form.addEventListener("submit", (event) => { event.preventDefault(); submit(form, form.dataset.replyEdit); });
  });
  root.querySelector("[data-reply-new]")?.addEventListener("submit", (event) => {
    event.preventDefault();
    submit(event.currentTarget, "");
  });
  root.querySelectorAll("[data-delete-reply]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (!confirm("¿Borrar esta respuesta guardada?")) return;
      try {
        await deleteSavedReply(button.dataset.deleteReply);
        toast("Respuesta borrada.");
        render({ scroll: false });
      } catch (error) {
        toast(error.message);
      }
    });
  });
}

/** En un pedido del turnero: responder con una respuesta guardada directo al WhatsApp de quien pidió. */
export function quickRepliesHtml(replies, phone) {
  if (!replies?.length || !phone) return "";
  return `<details class="quick-replies" data-testid="quick-replies"><summary>Responder con una respuesta guardada</summary>
    <div class="row-actions">${replies.map((reply) => `<a class="btn btn-small btn-wa-soft" target="_blank" rel="noopener noreferrer" href="${esc(waLink(phone, reply.body))}">${esc(reply.title)}</a>`).join("")}</div>
  </details>`;
}
