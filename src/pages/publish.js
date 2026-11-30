import { icon } from "../icons.js";
import {
  createListing,
  ensureDemoProfile,
  getListing,
  isDemo,
  myListings,
  updateListing,
} from "../api.js";
import { render } from "../bus.js";
import { districtOptions, upsellHtml } from "../cards.js";
import { demoNoticeHtml } from "../demo-ui.js";
import { authBoxHtml, bindAuth, demoLoginsHtml } from "./auth-ui.js";
import { DEMO_LOGIN } from "../api.js";
import { esc, parseMoney } from "../format.js";
import { bindWhatsappFields } from "../whatsapp-field.js";
import { AMENITIES, HOUSING_TYPES, VENUE_TYPES, isNightly, isVenue, needsCapacity, pointInLavalle } from "../geo.js";
import { mountMap } from "../map.js";
import { photoUrl } from "../api.js";
import { activeCount, canPublishMore, planNote, planOf } from "../plans.js";
import { toast } from "../toast.js";

function limitReachedHtml(plan, used) {
  const next = plan.id === "free"
    ? "Con Plus publicás hasta 3 avisos; con Pro, todos los que quieras."
    : "Con el plan Pro publicás todos los avisos que quieras.";
  return `<div class="error limit" data-testid="limit-reached">
    <p>Ya tenés ${used} aviso${used === 1 ? "" : "s"} activo${used === 1 ? "" : "s"}, el máximo de tu plan ${esc(plan.name)}. Marcá uno como alquilado o eliminalo para publicar otro.</p>
    <p>${esc(next)}</p>
    <p><a class="btn btn-small btn-primary" href="#/planes">Ver planes</a></p>
  </div>`;
}

export async function renderPublish(view, route, session, hooks = {}) {
  const editingId = route.parts[1] || "";
  let existing = null;
  if (editingId) {
    existing = await getListing(editingId);
    if (!session || !existing || existing.owner_id !== session.user.id) {
      view.innerHTML = `<section class="page-head"><h1 tabindex="-1">No podés editar este aviso</h1><p><a class="btn btn-primary" href="#/cuenta">Entrá con tu cuenta</a></p></section>`;
      return;
    }
  }
  const loadMine = hooks.loadListings || myListings;
  const mine = session ? await loadMine() : [];
  const used = activeCount(mine, { exceptId: editingId });
  const max = session?.profile.max_listings ?? 1;
  const plan = planOf(session?.profile);
  const note = planNote(session?.profile || { plan: "free", max_listings: 1 }, session ? used : null);
  const atLimit = !!session && !editingId && !canPublishMore(used, max);
  const kind = existing && isVenue(existing.type) ? "venue" : "housing";
  const profileReady = !!(session?.profile.full_name && session?.profile.whatsapp);
  view.innerHTML = `
    <section class="page-head">
      <h1 tabindex="-1">${editingId ? "Editar aviso" : "Publicá tu aviso"}</h1>
      <p class="lede">En el teléfono, en un par de minutos. Sale publicado al toque: no hay aprobación previa.</p>
    </section>
    <p class="plan-note" data-testid="plan-note">Plan <strong>${esc(plan.name)}</strong> · ${esc(note.text)} ${note.cta ? `${esc(note.cta)} ` : ""}${plan.id === "pro" ? "" : `<a href="#/planes">${plan.id === "plus" ? "Pasá a Pro" : "Ver planes"}</a>`}</p>
    ${isDemo() ? demoNoticeHtml() : ""}
    ${atLimit ? limitReachedHtml(plan, used) : ""}
    ${session ? "" : authBoxHtml()}
    ${!session ? demoLoginsHtml(DEMO_LOGIN) : ""}
    <form class="stack" data-testid="publish-form" novalidate>
      ${profileReady ? `<p class="note">Publicás como <strong>${esc(session.profile.full_name)}</strong> · ${esc(session.profile.whatsapp)}</p>` : `
        <label class="field">Tu nombre
          <input name="full_name" required maxlength="80" autocomplete="name" value="${esc(session?.profile.full_name || "")}" placeholder="Cómo te ven los vecinos" />
        </label>
        <label class="field">WhatsApp
          <input name="whatsapp" required inputmode="tel" autocomplete="tel" placeholder="2615551234" value="${esc(session?.profile.whatsapp || "")}" data-testid="publish-whatsapp" />
          <span class="fine wa-hint" data-wa-hint data-testid="publish-whatsapp-hint">Lo usamos para el botón de consulta. Podés escribirlo con o sin el 15 o el 54.</span>
        </label>`}
      <div class="segment" role="tablist">
        <button type="button" class="seg${kind === "housing" ? " is-on" : ""}" data-kind="housing">Para vivir o trabajar</button>
        <button type="button" class="seg${kind === "venue" ? " is-on" : ""}" data-kind="venue">Quincho o salón</button>
      </div>
      <label class="field">Tipo
        <select name="type" data-type></select>
      </label>
      <label class="field">Título
        <input name="title" maxlength="80" required placeholder="Casa con patio cerca de la plaza" value="${esc(existing?.title || "")}" />
      </label>
      <label class="field">Descripción
        <textarea name="description" maxlength="2000" required placeholder="Contá cómo es, qué tiene y cuándo se puede ver.">${esc(existing?.description || "")}</textarea>
      </label>
      <label class="field" data-price ${kind === "venue" ? "hidden" : ""}><span data-price-label>${existing && isNightly(existing.type) ? "Precio por noche, en pesos" : "Precio por mes, en pesos"}</span>
        <input name="price" inputmode="numeric" placeholder="${existing && isNightly(existing.type) ? "55000" : "450000"}" value="${existing && !isVenue(existing.type) ? esc(existing.price_ars) : ""}" />
      </label>
      <p class="fine" data-month ${kind === "venue" ? "hidden" : ""} data-price-hint>${existing && isNightly(existing.type) ? "El precio de las cabañas es por noche." : "El precio de casas, departamentos, locales y terrenos es por mes. Las cabañas van por noche."}</p>
      <label class="field">Distrito
        <select name="district">${districtOptions(existing?.district || "", "Elegí un distrito")}</select>
      </label>
      <label class="field">Dirección
        <input name="address" maxlength="160" required placeholder="Calle y número, o una referencia" value="${esc(existing?.address || "")}" data-testid="address-input" />
      </label>
      <p class="fine">Obligatoria. Por ejemplo: San Martín 450, o «casa colorada a 4 cuadras de la plaza».</p>
      <label class="field">Requisitos
        <textarea name="requirements" maxlength="500" placeholder="Garantía, depósito, contrato…">${esc(existing?.requirements || "")}</textarea>
      </label>
      <div class="checks" data-housing ${kind === "venue" ? "hidden" : ""}>
        <label class="checkline"><input type="checkbox" name="pets" ${existing?.pets_allowed ? "checked" : ""} /> Acepta mascotas</label>
        <label class="checkline"><input type="checkbox" name="guarantee" ${existing ? (existing.guarantee_required ? "checked" : "") : "checked"} /> Pide garantía</label>
      </div>
      <label class="field" data-capacity ${existing && needsCapacity(existing.type) ? "" : "hidden"}>Capacidad (cantidad de personas)
        <input name="capacity" inputmode="numeric" placeholder="${existing && isVenue(existing.type) ? "40" : "4"}" value="${existing?.capacity ? esc(existing.capacity) : ""}" data-testid="publish-capacity" />
      </label>
      <div data-venue ${kind === "housing" ? "hidden" : ""}>
        <fieldset class="slot-editor" data-testid="slot-editor">
          <legend>Horarios y precios</legend>
          <p class="fine">Armá los horarios que ofrecés. Cada uno lleva nombre, hora de inicio, hora de fin y precio. Si el fin es más temprano que el inicio, se entiende que termina al día siguiente (por ejemplo 20:00–04:00).</p>
          <div class="segment">
            <button type="button" class="seg" data-offer-mode="turnos">Por turnos</button>
            <button type="button" class="seg" data-offer-mode="dia">Día completo</button>
          </div>
          <p class="fine" data-offer-help></p>
          <div data-offer-rows></div>
          <button type="button" class="btn btn-ghost" data-add-offer>Agregar turno</button>
        </fieldset>
        <fieldset class="checks">
          <legend>Comodidades</legend>
          ${AMENITIES.map((item) => `<label class="checkline"><input type="checkbox" name="amenities" value="${item.id}" ${(existing?.amenities || []).includes(item.id) ? "checked" : ""} /> ${item.label}</label>`).join("")}
        </fieldset>
        <div data-upsell></div>
      </div>
      <div class="field">
        <span>Fotos <span class="fine">· hasta 6, se achican en tu teléfono</span></span>
        <div class="thumbs">
          <span class="thumbs-list" data-thumbs></span>
          <label class="thumb thumb-add">${icon("cam")}Agregar<input class="sr-only" name="photos" type="file" accept="image/*" multiple /></label>
        </div>
      </div>
      <div class="field">
        <span>Ubicación en el mapa</span>
        <p class="fine">Tocá donde está la propiedad. Tiene que caer dentro de Lavalle.</p>
        <div class="map-canvas map-short" data-map data-testid="publish-map"></div>
        <p class="fine" data-pin>${existing ? "Ubicación marcada dentro de Lavalle." : "Todavía no marcaste el punto."}</p>
      </div>
      <p class="error" data-form-error hidden></p>
      <button class="btn btn-primary btn-block" type="submit"${atLimit ? " disabled" : ""}>${editingId ? "Guardar cambios" : atLimit ? "Llegaste al tope de tu plan" : "Publicar aviso"}</button>
    </form>`;

  const form = view.querySelector("[data-testid=publish-form]");
  const typeSelect = form.querySelector("[data-type]");
  const upsell = form.querySelector("[data-upsell]");
  let currentKind = kind;
  let offerMode = existing?.price_unit === "dia" ? "dia" : "turnos";
  let offers = (existing?.offers || []).map((offer) => ({ ...offer }));
  if (!offers.length) {
    offers = [
      { name: "Mediodía", starts_at: "11:00", ends_at: "18:00", price_ars: "" },
      { name: "Noche", starts_at: "20:00", ends_at: "04:00", price_ars: "" },
    ];
  }
  let picked = existing ? { lat: Number(existing.lat), lng: Number(existing.lng) } : null;
  let kept = [...(existing?.photo_urls || [])];
  const files = [];

  const paintOffers = () => {
    const box = form.querySelector("[data-offer-rows]");
    const help = form.querySelector("[data-offer-help]");
    const add = form.querySelector("[data-add-offer]");
    if (!box || !help || !add) return;
    help.textContent = offerMode === "dia"
      ? "Un solo bloque, de la hora que abrís hasta la que cerrás, con un precio para todo el día."
      : "Ejemplo: Mediodía 11:00–18:00 y Noche 20:00–04:00. Cada turno tiene su precio.";
    add.hidden = offerMode === "dia";
    form.querySelectorAll("[data-offer-mode]").forEach((button) => {
      button.classList.toggle("is-on", button.dataset.offerMode === offerMode);
    });
    box.innerHTML = offers.map((offer, index) => `<div class="offer-edit">
      <label class="field">Nombre
        <input data-offer-name="${index}" value="${esc(offer.name)}" ${offerMode === "dia" ? "readonly" : ""} maxlength="40" />
      </label>
      <div class="split">
        <label class="field">Desde<input type="time" data-offer-start="${index}" value="${esc(offer.starts_at)}" /></label>
        <label class="field">Hasta<input type="time" data-offer-end="${index}" value="${esc(offer.ends_at)}" /></label>
      </div>
      <label class="field">Precio de este horario
        <input inputmode="numeric" data-offer-price="${index}" value="${esc(offer.price_ars)}" placeholder="180000" />
      </label>
      ${offerMode === "turnos" && offers.length > 1 ? `<button type="button" class="btn btn-small btn-ghost" data-drop-offer="${index}">Quitar turno</button>` : ""}
    </div>`).join("");
    box.querySelectorAll("[data-drop-offer]").forEach((button) => {
      button.addEventListener("click", () => {
        syncOffers();
        offers.splice(Number(button.dataset.dropOffer), 1);
        paintOffers();
      });
    });
  };
  const syncOffers = () => {
    offers = offers.map((offer, index) => ({
      ...offer,
      name: form.querySelector(`[data-offer-name="${index}"]`)?.value || offer.name,
      starts_at: form.querySelector(`[data-offer-start="${index}"]`)?.value || offer.starts_at,
      ends_at: form.querySelector(`[data-offer-end="${index}"]`)?.value || offer.ends_at,
      price_ars: form.querySelector(`[data-offer-price="${index}"]`)?.value ?? offer.price_ars,
    }));
  };
  const readOffers = () => {
    syncOffers();
    return offers.map((offer) => ({
      id: offer.id,
      name: offer.name,
      starts_at: offer.starts_at,
      ends_at: offer.ends_at,
      price_ars: parseMoney(offer.price_ars),
    }));
  };
  form.querySelector("[data-add-offer]")?.addEventListener("click", () => {
    syncOffers();
    offers.push({ name: "", starts_at: "11:00", ends_at: "18:00", price_ars: "" });
    paintOffers();
  });
  form.querySelectorAll("[data-offer-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      syncOffers();
      offerMode = button.dataset.offerMode;
      if (offerMode === "dia") {
        const current = offers[0] || {};
        offers = [{ id: current.id, name: "Día completo", starts_at: current.starts_at || "11:00", ends_at: current.ends_at || "02:00", price_ars: current.price_ars || "" }];
      } else if (offers.length < 2 || offers[0]?.name === "Día completo") {
        offers = [
          { name: "Mediodía", starts_at: "11:00", ends_at: "18:00", price_ars: "" },
          { name: "Noche", starts_at: "20:00", ends_at: "04:00", price_ars: "" },
        ];
      }
      paintOffers();
    });
  });
  paintOffers();

  const willTurnero = !!(session?.profile.booking_enabled || plan.turnero);
  const paintUpsell = () => {
    upsell.innerHTML = currentKind === "venue" && !willTurnero ? upsellHtml() : "";
  };
  const paintTypes = () => {
    const types = currentKind === "venue" ? VENUE_TYPES : HOUSING_TYPES;
    const current = existing?.type;
    typeSelect.innerHTML = types.map((type) => `<option value="${type.id}"${type.id === current ? " selected" : ""}>${type.label}</option>`).join("");
    if (![...typeSelect.options].some((option) => option.selected)) typeSelect.selectedIndex = 0;
  };
  const paintTypeExtras = () => {
    const type = typeSelect.value;
    const cabana = isNightly(type);
    const showCapacity = needsCapacity(type);
    const priceLabel = form.querySelector("[data-price-label]");
    const priceHint = form.querySelector("[data-price-hint]");
    const priceInput = form.querySelector("[name=price]");
    const cap = form.querySelector("[data-capacity]");
    const capInput = form.querySelector("[name=capacity]");
    if (priceLabel) priceLabel.textContent = cabana ? "Precio por noche, en pesos" : "Precio por mes, en pesos";
    if (priceHint) priceHint.textContent = cabana
      ? "El precio de las cabañas es por noche."
      : "El precio de casas, departamentos, locales y terrenos es por mes. Las cabañas van por noche.";
    if (priceInput) priceInput.placeholder = cabana ? "55000" : "450000";
    if (cap) cap.hidden = !showCapacity;
    if (capInput) {
      capInput.required = showCapacity;
      capInput.placeholder = isVenue(type) ? "40" : "4";
    }
  };
  const paintKind = () => {
    for (const [selector, hidden] of [
      ["[data-housing]", currentKind === "venue"],
      ["[data-venue]", currentKind === "housing"],
      ["[data-price]", currentKind === "venue"],
      ["[data-month]", currentKind === "venue"],
    ]) {
      const node = form.querySelector(selector);
      if (node) node.hidden = hidden;
    }
    view.querySelectorAll("[data-kind]").forEach((button) => {
      button.classList.toggle("is-on", button.dataset.kind === currentKind);
    });
    paintTypes();
    paintTypeExtras();
    paintUpsell();
  };
  typeSelect.addEventListener("change", paintTypeExtras);
  paintKind();

  const paintThumbs = () => {
    const box = form.querySelector("[data-thumbs]");
    const previews = [
      ...kept.map((src, index) => `<button type="button" class="thumb" data-drop-kept="${index}" aria-label="Quitar foto ${index + 1}"><img src="${esc(photoUrl(src))}" alt="" /><span aria-hidden="true">×</span></button>`),
      ...files.map((file, index) => `<button type="button" class="thumb" data-drop-file="${index}" aria-label="Quitar foto nueva ${index + 1}"><img src="${esc(URL.createObjectURL(file))}" alt="" /><span aria-hidden="true">×</span></button>`),
    ];
    box.innerHTML = previews.join("");
    box.querySelectorAll("[data-drop-kept]").forEach((button) => {
      button.addEventListener("click", () => {
        kept.splice(Number(button.dataset.dropKept), 1);
        paintThumbs();
      });
    });
    box.querySelectorAll("[data-drop-file]").forEach((button) => {
      button.addEventListener("click", () => {
        files.splice(Number(button.dataset.dropFile), 1);
        paintThumbs();
      });
    });
  };
  paintThumbs();

  form.querySelector("[name=photos]").addEventListener("change", (event) => {
    const pickedFiles = [...event.target.files];
    for (const file of pickedFiles) {
      if (kept.length + files.length >= 6) {
        toast("Máximo 6 fotos.");
        break;
      }
      files.push(file);
    }
    event.target.value = "";
    paintThumbs();
  });

  view.querySelectorAll("[data-kind]").forEach((button) => {
    button.addEventListener("click", () => {
      currentKind = button.dataset.kind;
      existing = existing ? { ...existing, type: "" } : existing;
      paintKind();
    });
  });

  const pinText = form.querySelector("[data-pin]");
  const drawMap = hooks.mountMap || mountMap;
  drawMap(form.querySelector("[data-map]"), {
    polygon: true,
    pin: picked,
    pinType: currentKind === "venue" ? "quincho" : "casa",
    onPick(lat, lng) {
      if (!pointInLavalle(lat, lng)) {
        pinText.textContent = "Esa ubicación queda fuera de Lavalle.";
        toast("Esa ubicación queda fuera de Lavalle. Tocá dentro del departamento.");
        return false;
      }
      picked = { lat, lng };
      pinText.textContent = "Ubicación marcada dentro de Lavalle.";
      return true;
    },
  });

  const showError = (message) => {
    const box = form.querySelector("[data-form-error]");
    box.hidden = !message;
    box.textContent = message || "";
  };

  bindAuth(view, () => render());
  bindWhatsappFields(form);
  view.querySelectorAll("[data-demo]").forEach((button) => {
    button.addEventListener("click", async () => {
      const { signInDemo } = await import("../api.js");
      await signInDemo(button.dataset.demo);
      toast("Entraste con la cuenta de ejemplo.");
      render();
    });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("");
    const data = new FormData(form);
    const submit = form.querySelector("[type=submit]");
    submit.disabled = true;
    try {
      if (!session) {
        if (!isDemo()) throw new Error("Entrá con tu email para publicar");
        await ensureDemoProfile({
          full_name: data.get("full_name"),
          whatsapp: data.get("whatsapp"),
        });
      } else if (!profileReady) {
        const { saveProfile } = await import("../api.js");
        await saveProfile({ full_name: data.get("full_name"), whatsapp: data.get("whatsapp") });
      }
      const type = String(data.get("type") || "");
      const venue = isVenue(type);
      const nightly = isNightly(type);
      const offers = venue ? readOffers() : [];
      const fields = {
        type,
        title: String(data.get("title") || ""),
        description: String(data.get("description") || ""),
        price_ars: venue ? Math.min(...offers.map((offer) => offer.price_ars)) : parseMoney(data.get("price")),
        price_unit: venue ? (offerMode === "dia" ? "dia" : "turno") : nightly ? "dia" : "mes",
        district: String(data.get("district") || ""),
        address: String(data.get("address") || ""),
        requirements: String(data.get("requirements") || ""),
        pets_allowed: !venue && data.get("pets") === "on",
        guarantee_required: !venue && data.get("guarantee") === "on",
        capacity: needsCapacity(type) ? Number(String(data.get("capacity") || "").replace(/\D/g, "")) : null,
        amenities: venue ? data.getAll("amenities").map(String) : [],
        offers,
        lat: picked?.lat,
        lng: picked?.lng,
      };
      if (!kept.length && !files.length) throw new Error("Subí al menos una foto");
      let saved;
      if (editingId) saved = await updateListing(editingId, fields, files, kept);
      else saved = await createListing(fields, files);
      toast(isDemo() ? "Listo. En el modo ejemplo queda solo en este navegador." : "Listo, tu aviso ya está publicado.");
      location.hash = `#/aviso/${saved.id}`;
    } catch (error) {
      showError(error.message);
      toast(error.message);
      submit.disabled = false;
    }
  });
}
