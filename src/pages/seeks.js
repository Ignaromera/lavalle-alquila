import { createSeek, deleteSeek, ensureDemoProfile, getSeek, isDemo, listSeeks, maybeTrackView, renewSeek, reportSeek, trackStat } from "../api.js";
import { render } from "../bus.js";
import { seekCard } from "../cards.js";
import { demoNoticeHtml } from "../demo-ui.js";
import { authBoxHtml, bindAuth, demoLoginsHtml } from "./auth-ui.js";
import { DEMO_LOGIN } from "../api.js";
import { esc, formatArs, formatWhen, isoDay, parseMoney, seekWaText, typeLabel, typesWithArticle, waLink } from "../format.js";
import { bindWhatsappFields } from "../whatsapp-field.js";
import { DISTRICTS, DISTRICT_NAMES } from "../geo.js";
import {
  SEEK_TYPES, STAY_KINDS, URGENCIES,
  filterSeeks, inferredStayKind, seekBudgetLabel, seekDetails, seekDistricts, seekHeadline,
  seekTypes, typesNeedCapacity,
} from "../seek-fields.js";
import { setPageMeta } from "../meta.js";
import { bindShare, seekUrl, shareFallbackHtml } from "../share.js";
import { bindReportSheet, reportSheetHtml } from "../reports.js";
import { toast } from "../toast.js";


const SEEK_TYPE_IDS = new Set(SEEK_TYPES.map((type) => type.id));

/** Lee tipo, distrito y presupuesto desde la URL de #/busco/nuevo. */
export function seekDefaultsFromParams(params) {
  const rawType = String(params?.get?.("tipo") || "");
  const rawDistrict = String(params?.get?.("distrito") || "");
  const type = SEEK_TYPE_IDS.has(rawType) ? rawType : "";
  const district = DISTRICT_NAMES.includes(rawDistrict) ? rawDistrict : "";
  const budget = String(params?.get?.("max") || params?.get?.("presupuesto") || "").replace(/\D/g, "");
  return {
    type,
    district,
    types: type ? [type] : [],
    districts: district ? [district] : [],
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
  const present = new Set(seeks.flatMap((seek) => seekTypes(seek)));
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
  const where = seekDistricts(seek).length ? seekDistricts(seek).join(", ") : "Lavalle";
  const title = `Busco ${typesWithArticle(seekTypes(seek))} en ${where}`;
  const details = seekDetails(seek);
  const text = `${title}. ${details ? `${details}. ` : ""}Hasta ${formatArs(seek.budget_ars)}. ${seek.note}`;
  setPageMeta({ title, description: text.slice(0, 180), url });
  view.innerHTML = `
    <article class="detail" data-testid="seek-detail">
      <a class="back" href="#/busco">← Búsquedas</a>
      <p class="eyebrow">${esc(seekHeadline(seek))}</p>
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
        <label class="field">WhatsApp<input name="whatsapp" required inputmode="tel" placeholder="2615551234" value="${esc(session?.profile.whatsapp || "")}" data-testid="seek-whatsapp" /><span class="fine wa-hint" data-wa-hint data-testid="seek-whatsapp-hint">Lo usamos para que te escriban los que tienen algo para ofrecerte.</span></label>`}
      <fieldset class="checks tight cols" data-testid="seek-types">
        <legend>Qué tipo de lugar buscás</legend>
        ${SEEK_TYPES.map((type) => `<label class="checkline"><input type="checkbox" name="types" value="${type.id}" ${defaults.types.includes(type.id) ? "checked" : ""} data-testid="seek-type-${type.id}" />${esc(type.label)}</label>`).join("")}
      </fieldset>
      <fieldset class="checks" data-testid="seek-stay">
        <legend>Qué tipo de alquiler</legend>
        ${STAY_KINDS.map((item, i) => `<label class="checkline"><input type="radio" name="stay_kind" value="${item.id}" ${i === 0 ? "checked" : ""} data-testid="seek-stay-${item.id}" />${esc(item.label)}</label>`).join("")}
      </fieldset>
      <fieldset class="checks tight cols" data-testid="seek-urgency">
        <legend>¿Para cuándo? <span class="opt">(opcional)</span></legend>
        ${URGENCIES.map((item) => `<label class="checkline"><input type="radio" name="urgency" value="${item.id}" data-testid="seek-urgency-${item.id}" />${esc(item.label)}</label>`).join("")}
      </fieldset>
      <div class="field-row" data-seek-dates hidden>
        <label class="field">Fecha de entrada <span class="opt">(opcional)</span>
          <input name="check_in" type="date" min="${isoDay(new Date())}" data-testid="seek-check-in" />
        </label>
        <label class="field">Fecha de salida <span class="opt">(opcional)</span>
          <input name="check_out" type="date" min="${isoDay(new Date())}" data-testid="seek-check-out" />
        </label>
      </div>
      <label class="field">Cuántas personas <span class="opt" data-people-opt>(opcional)</span>
        <input name="people" inputmode="numeric" maxlength="4" placeholder="Ej.: 4" data-testid="seek-people" />
      </label>
      <p class="fine" data-people-hint hidden>Si buscás cabaña, quincho o salón, decinos cuántos son: así te escriben los que tienen lugar.</p>
      <fieldset class="checks tight cols" data-testid="seek-districts">
        <legend>Distrito</legend>
        <label class="checkline check-any"><input type="checkbox" name="district_any" value="1" ${defaults.districts.length ? "" : "checked"} data-testid="seek-district-any" />Cualquier distrito de Lavalle</label>
        ${DISTRICTS.map((district) => `<label class="checkline"><input type="checkbox" name="districts" value="${esc(district.name)}" ${defaults.districts.includes(district.name) ? "checked" : ""} data-testid="seek-district-${esc(district.name)}" />${esc(district.name)}</label>`).join("")}
      </fieldset>
      <label class="field"><span data-budget-label>Presupuesto por mes</span>
        <input name="budget" inputmode="numeric" required placeholder="400000" value="${esc(defaults.budget)}" />
      </label>
      <label class="field">Nota
        <textarea name="note" required maxlength="500" placeholder="Familia, mascota, desde cuándo…"></textarea>
      </label>
      <button class="btn btn-primary" type="submit">Publicar búsqueda</button>
    </form>`;
  const form = view.querySelector("[data-testid=seek-form]");
  const selectedTypes = () => [...form.querySelectorAll("[name=types]:checked")].map((input) => input.value);
  const selectedDistricts = () => [...form.querySelectorAll("[name=districts]:checked")];
  const stayInput = () => form.querySelector("[name=stay_kind]:checked");
  const syncForm = ({ autoStay = false } = {}) => {
    const types = selectedTypes();
    if (autoStay) {
      const next = inferredStayKind(types);
      const radio = form.querySelector(`[name=stay_kind][value="${next}"]`);
      if (radio) radio.checked = true;
    }
    const stay = stayInput()?.value || "para_vivir";
    const needPeople = typesNeedCapacity(types);
    form.elements.people.required = needPeople;
    view.querySelector("[data-people-opt]").hidden = needPeople;
    view.querySelector("[data-people-hint]").hidden = !needPeople;
    view.querySelector("[data-budget-label]").textContent = seekBudgetLabel(types, stay);
    form.elements.people.placeholder = types.some((type) => type === "quincho" || type === "salon") ? "Ej.: 50" : "Ej.: 4";
    view.querySelector("[data-testid=seek-urgency]").hidden = stay === "por_dias";
    view.querySelector("[data-seek-dates]").hidden = stay !== "por_dias";
    if (stay === "por_dias") {
      form.querySelectorAll("[name=urgency]").forEach((input) => { input.checked = false; });
    } else {
      form.elements.check_in.value = "";
      form.elements.check_out.value = "";
    }
  };
  form.querySelector("[data-testid=seek-types]").addEventListener("change", () => syncForm({ autoStay: true }));
  form.querySelector("[data-testid=seek-stay]").addEventListener("change", () => syncForm());
  form.querySelector("[data-testid=seek-districts]").addEventListener("change", (event) => {
    const target = event.target;
    if (target.name === "district_any" && target.checked) {
      selectedDistricts().forEach((input) => { input.checked = false; });
    } else if (target.name === "districts") {
      form.elements.district_any.checked = selectedDistricts().length === 0;
    }
  });
  syncForm({ autoStay: true });
  if (defaults.budget) form.elements.budget.value = defaults.budget;
  bindAuth(view, () => render());
  bindWhatsappFields(view);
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
        types: data.getAll("types"),
        districts: data.getAll("districts"),
        stay_kind: String(data.get("stay_kind") || ""),
        urgency: String(data.get("urgency") || ""),
        people: String(data.get("people") || ""),
        check_in: String(data.get("check_in") || ""),
        check_out: String(data.get("check_out") || ""),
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
    <p class="eyebrow">${esc(seekHeadline(seek))}</p>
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
