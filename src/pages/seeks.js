import { createSeek, deleteSeek, ensureDemoProfile, getSeek, isDemo, listSeeks, maybeTrackView, renewSeek, reportSeek, trackStat } from "../api.js";
import { render } from "../bus.js";
import { districtOptions, seekCard } from "../cards.js";
import { demoNoticeHtml } from "../demo-ui.js";
import { authBoxHtml, bindAuth, demoLoginsHtml } from "./auth-ui.js";
import { DEMO_LOGIN } from "../api.js";
import { esc, formatArs, formatWhen, isoDay, parseMoney, seekWaText, typeLabel, typeWithArticle, waLink } from "../format.js";
import { DISTRICT_NAMES, isNightly, isVenue, needsCapacity } from "../geo.js";
import { SEEK_TYPES, filterSeeks, seekDetails } from "../seek-fields.js";
import { setPageMeta } from "../meta.js";
import { bindShare, seekUrl, shareFallbackHtml } from "../share.js";
import { bindReportSheet, reportSheetHtml } from "../reports.js";
import { toast } from "../toast.js";


const SEEK_TYPE_IDS = new Set(SEEK_TYPES.map((type) => type.id));

/** Lee tipo, distrito y presupuesto desde la URL de #/busco/nuevo. */
export function seekDefaultsFromParams(params) {
  const rawType = String(params?.get?.("tipo") || "");
  const rawDistrict = String(params?.get?.("distrito") || "");
  const budget = String(params?.get?.("max") || params?.get?.("presupuesto") || "").replace(/\D/g, "");
  return {
    type: SEEK_TYPE_IDS.has(rawType) ? rawType : "",
    district: DISTRICT_NAMES.includes(rawDistrict) ? rawDistrict : "",
    budget,
  };
}

/** Arma #/busco/nuevo con los filtros del listado (tipo, distrito, precio máximo). */
export function seekNewHref(filters = {}) {
  const params = new URLSearchParams();
  if (filters.type) params.set("tipo", filters.type);
  if (filters.district) params.set("distrito", filters.district);
  const budget = filters.maxPrice || filters.budget;
  if (budget) params.set("max", String(budget).replace(/\D/g, ""));
  const query = params.toString();
  return query ? `#/busco/nuevo?${query}` : "#/busco/nuevo";
}


/** Chips para filtrar los pedidos por tipo (#/busco?tipo=quincho). */
export function seekFilterHtml(active, seeks = []) {
  const present = new Set(seeks.map((seek) => seek.type));
  const chip = (id, label) => `<a class="filter-chip${active === id ? " on" : ""}" href="#/busco${id ? `?tipo=${id}` : ""}" data-testid="seek-filter-${id || "todos"}"${active === id ? ' aria-current="true"' : ""}>${esc(label)}</a>`;
  return `<nav class="filter-chips" aria-label="Filtrar búsquedas por tipo" data-testid="seek-filter">
    ${chip("", "Todos")}
    ${SEEK_TYPES.filter((type) => present.has(type.id) || active === type.id).map((type) => chip(type.id, type.label)).join("")}
  </nav>`;
}

export async function renderSeeks(view, route) {
  const all = await listSeeks();
  const rawType = String(route?.params?.get?.("tipo") || "");
  const active = SEEK_TYPE_IDS.has(rawType) ? rawType : "";
  const seeks = filterSeeks(all, active);
  view.innerHTML = `
    <section class="page-head">
      <h1 tabindex="-1">Busco alquiler</h1>
      <p class="lede">Si estás buscando, dejanos el aviso. Quien tenga algo te escribe por WhatsApp.</p>
    </section>
    ${isDemo() ? demoNoticeHtml() : ""}
    <p><a class="btn btn-primary" href="${esc(seekNewHref({ type: active }))}">Publicar lo que busco</a></p>
    ${all.length ? seekFilterHtml(active, all) : ""}
    <div class="stack" data-testid="seeks">
      ${seeks.length ? seeks.map((seek) => seekCard(seek)).join("") : all.length ? `<p class="empty">No hay búsquedas de ${esc(typeLabel(active).toLowerCase())} por ahora. <a href="#/busco">Ver todas</a>.</p>` : `<p class="empty">Todavía no hay búsquedas. Sé la primera.</p>`}
    </div>`;
  view.querySelectorAll("[data-stat=whatsapp]").forEach((link) => {
    link.addEventListener("click", () => trackStat("seek", link.dataset.id, "whatsapp"));
  });
}

export async function renderSeek(view, route, session) {
  const seek = await getSeek(route.parts[1]);
  const visible = seek && seek.status !== "deleted" && new Date(seek.expires_at) > new Date();
  if (!visible) {
    view.innerHTML = `<section class="page-head"><h1>Búsqueda no disponible</h1><p>Puede haber vencido.</p><p><a class="btn btn-primary" href="#/busco">Ver búsquedas</a></p></section>`;
    return;
  }
  const url = seekUrl(seek.id);
  const title = `Busco ${typeWithArticle(seek.type)} en ${seek.district || "Lavalle"}`;
  const details = seekDetails(seek);
  const text = `${title}. ${details ? `${details}. ` : ""}Hasta ${formatArs(seek.budget_ars)}. ${seek.note}`;
  setPageMeta({ title, description: text.slice(0, 180), url });
  view.innerHTML = `
    <article class="detail" data-testid="seek-detail">
      <a class="back" href="#/busco">← Búsquedas</a>
      <p class="eyebrow">${esc(typeLabel(seek.type))}${seek.district ? ` · ${esc(seek.district)}` : " · cualquier distrito"}</p>
      <h1>${esc(title)}</h1>
      <p class="price">${esc(formatArs(seek.budget_ars))}</p>
      ${details ? `<p class="seek-details" data-testid="seek-details">${esc(details)}</p>` : ""}
      <p>${esc(seek.note)}</p>
      <p class="fine">${esc(seek.owner_name || "Vecino")}${seek.example ? " · ejemplo" : ""}</p>
      <button type="button" class="btn btn-ghost" data-share data-testid="share">Compartir</button>
      <p><a class="btn btn-wa" data-stat="whatsapp" target="_blank" rel="noopener noreferrer" href="${esc(waLink(seek.whatsapp, seekWaText(seek)))}">Escribir por WhatsApp</a></p>
      ${session?.user?.id && seek.owner_id === session.user.id ? "" : `<div class="row"><button type="button" class="btn btn-danger btn-block" data-report data-testid="report">Denunciar búsqueda</button></div>`}
      ${session?.user?.id && seek.owner_id === session.user.id ? "" : reportSheetHtml({ kind: "seek" })}
      ${shareFallbackHtml({ title, text, url })}
    </article>`;
  bindShare(view, { title, text, url, onShare: () => trackStat("seek", seek.id, "share") });
  view.querySelectorAll("[data-stat=whatsapp]").forEach((link) => {
    link.addEventListener("click", () => trackStat("seek", seek.id, "whatsapp"));
  });
  if (!(session?.user?.id && seek.owner_id === session.user.id)) {
    bindReportSheet(view, async ({ reason, details, close }) => {
      try {
        await reportSeek(seek.id, { reason, details });
        toast("Recibimos tu denuncia. Gracias.");
        close();
      } catch (error) {
        toast(error.message);
      }
    });
  }
  maybeTrackView("seek", seek.id);
}

export async function renderSeekNew(view, route, session) {
  const ready = !!(session?.profile.full_name && session?.profile.whatsapp);
  const defaults = seekDefaultsFromParams(route?.params);
  view.innerHTML = `
    <section class="page-head">
      <h1 tabindex="-1">Qué estás buscando</h1>
      <p class="lede">Dura 60 días. Después lo podés renovar desde tu cuenta.</p>
    </section>
    ${isDemo() ? demoNoticeHtml() : ""}
    ${session ? "" : authBoxHtml()}
    ${!session ? demoLoginsHtml(DEMO_LOGIN) : ""}
    <form class="stack" data-testid="seek-form">
      ${ready ? "" : `<label class="field">Tu nombre<input name="full_name" required value="${esc(session?.profile.full_name || "")}" /></label>
        <label class="field">WhatsApp<input name="whatsapp" required inputmode="tel" placeholder="2615551234" value="${esc(session?.profile.whatsapp || "")}" /></label>`}
      <label class="field">Qué tipo de lugar buscás
        <select name="type" required data-testid="seek-type">
          <option value="" disabled${defaults.type ? "" : " selected"}>Elegí uno</option>
          ${SEEK_TYPES.map((type) => `<option value="${type.id}"${defaults.type === type.id ? " selected" : ""}>${type.label}</option>`).join("")}
        </select>
      </label>
      <div class="field-row">
        <label class="field">Cuántas personas <span class="opt" data-people-opt>(opcional)</span>
          <input name="people" inputmode="numeric" maxlength="4" placeholder="Ej.: 4" data-testid="seek-people" />
        </label>
        <label class="field">Para qué fecha <span class="opt">(opcional)</span>
          <input name="wanted_date" type="date" min="${isoDay(new Date())}" data-testid="seek-date" />
        </label>
      </div>
      <p class="fine" data-people-hint hidden>Para cabañas, quinchos y salones, decinos cuántos son: así te escriben los que tienen lugar.</p>
      <label class="field">Distrito
        <select name="district">${districtOptions(defaults.district, "Cualquier distrito de Lavalle")}</select>
      </label>
      <label class="field"><span data-budget-label>Presupuesto por mes</span>
        <input name="budget" inputmode="numeric" required placeholder="400000" value="${esc(defaults.budget)}" />
      </label>
      <label class="field">Nota
        <textarea name="note" required maxlength="500" placeholder="Familia, mascota, desde cuándo…"></textarea>
      </label>
      <button class="btn btn-primary" type="submit">Publicar búsqueda</button>
    </form>`;
  const form = view.querySelector("[data-testid=seek-form]");
  form.elements.type.value = defaults.type;
  const syncType = () => {
    const type = form.elements.type.value;
    const needPeople = needsCapacity(type);
    form.elements.people.required = needPeople;
    view.querySelector("[data-people-opt]").hidden = needPeople;
    view.querySelector("[data-people-hint]").hidden = !needPeople;
    view.querySelector("[data-budget-label]").textContent = isNightly(type)
      ? "Presupuesto por noche"
      : isVenue(type)
        ? "Presupuesto por día o turno"
        : "Presupuesto por mes";
    form.elements.people.placeholder = isVenue(type) ? "Ej.: 50" : "Ej.: 4";
  };
  form.elements.type.addEventListener("change", syncType);
  syncType();
  form.elements.district.value = defaults.district;
  if (defaults.budget) form.elements.budget.value = defaults.budget;
  bindAuth(view, () => render());
  view.querySelectorAll("[data-demo]").forEach((button) => {
    button.addEventListener("click", async () => {
      const { signInDemo } = await import("../api.js");
      await signInDemo(button.dataset.demo);
      render();
    });
  });
  view.querySelector("[data-testid=seek-form]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      if (!session) {
        if (!isDemo()) throw new Error("Entrá con tu email para publicar");
        await ensureDemoProfile({ full_name: data.get("full_name"), whatsapp: data.get("whatsapp") });
      } else if (!ready) {
        const { saveProfile } = await import("../api.js");
        await saveProfile({ full_name: data.get("full_name"), whatsapp: data.get("whatsapp") });
      }
      await createSeek({
        type: String(data.get("type") || ""),
        people: String(data.get("people") || ""),
        wanted_date: String(data.get("wanted_date") || ""),
        district: String(data.get("district") || ""),
        budget_ars: parseMoney(data.get("budget")),
        note: String(data.get("note") || ""),
      });
      toast(isDemo() ? "Listo. En el modo ejemplo queda solo en este navegador." : "Listo, tu búsqueda ya se ve.");
      location.hash = "#/busco";
    } catch (error) {
      toast(error.message);
    }
  });
}

export function seekOwnerCard(seek) {
  return `<article class="seek">
    <p class="eyebrow">${esc(typeLabel(seek.type))}${seek.district ? ` · ${esc(seek.district)}` : ""}</p>
    <h2>Hasta ${esc(formatArs(seek.budget_ars))}</h2>
    ${seekDetails(seek) ? `<p class="seek-details">${esc(seekDetails(seek))}</p>` : ""}
    <p>${esc(seek.note)}</p>
    <p class="fine">${esc(formatWhen(seek.expires_at))}</p>
    <div class="row-actions">
      <button type="button" class="btn btn-small" data-renew-seek="${esc(seek.id)}">Renovar 60 días</button>
      <button type="button" class="btn btn-small btn-ghost" data-delete-seek="${esc(seek.id)}">Borrar</button>
    </div>
  </article>`;
}

export function bindSeekActions(root) {
  root.querySelectorAll("[data-renew-seek]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await renewSeek(button.dataset.renewSeek);
        toast("Búsqueda renovada por 60 días.");
        render();
      } catch (error) {
        toast(error.message);
      }
    });
  });
  root.querySelectorAll("[data-delete-seek]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (!confirm("¿Borrar esta búsqueda?")) return;
      try {
        await deleteSeek(button.dataset.deleteSeek);
        render();
      } catch (error) {
        toast(error.message);
      }
    });
  });
}
