import { isDemo, listListings } from "../api.js";
import { render } from "../bus.js";
import { districtOptions, listingCard, preloadListingPhoto } from "../cards.js";
import { activeFilterCount, filtersFromParams, queryFromFilters, SORT_OPTIONS, storeSort } from "../filter.js";
import { esc } from "../format.js";
import { icon } from "../icons.js";
import { HOUSING_TYPES, VENUE_TYPES } from "../geo.js";
import { navigate } from "../router.js";
import { bindRadioGroup } from "../segment.js";
import { seekNewHref } from "../seek-href.js";

export async function renderHome(view, route) {
  await renderCatalog(view, route, {
    kind: "housing",
    title: "Alquileres en Lavalle",
    lede: "Publicá gratis y te escriben por WhatsApp.",
    base: "#/",
    testid: "home-list",
  });
}

export async function renderVenues(view, route) {
  await renderCatalog(view, route, {
    kind: "venue",
    title: "Para eventos",
    lede: "Quinchos, salones y puestos.",
    base: "#/quinchos",
    testid: "venue-list",
  });
}

let filterKeys;

function skeletonCards(count = 3) {
  return Array.from({ length: count }, () => `<div class="card card-skeleton" aria-hidden="true">
    <div class="card-photo sk-block"></div>
    <div class="card-body"><span class="sk-line"></span><span class="sk-line sk-short"></span></div>
  </div>`).join("");
}

function catalogSwitch(kind) {
  const housingOn = kind !== "venue";
  return `<div class="segment catalog-switch" role="radiogroup" aria-label="Qué querés ver">
    <a class="seg${housingOn ? " is-on" : ""}" role="radio" aria-checked="${housingOn ? "true" : "false"}" href="#/">Alquileres</a>
    <a class="seg${housingOn ? "" : " is-on"}" role="radio" aria-checked="${housingOn ? "false" : "true"}" href="#/quinchos">Para eventos</a>
  </div>`;
}

async function renderCatalog(view, route, config) {
  const filters = filtersFromParams(route.params, config.kind);
  const count = activeFilterCount(filters);
  const query = queryFromFilters(filters, config.kind === "venue" ? { vista: "quinchos" } : {});
  const types = config.kind === "venue" ? VENUE_TYPES : HOUSING_TYPES;
  const paintListings = (listings) => {
    const box = view.querySelector(".cards");
    const countEl = view.querySelector(".result-count");
    if (!box || !view.isConnected) return;
    box.removeAttribute("aria-busy");
    if (countEl) countEl.textContent = `${listings.length} aviso${listings.length === 1 ? "" : "s"}`;
    box.innerHTML = listings.length
      ? listings.map((listing, index) => listingCard(listing, { priority: index === 0 })).join("")
      : `<div class="empty" data-testid="empty-results"><p>${count ? "Ningún aviso coincide con esos filtros. Probá ampliar la búsqueda." : "Todavía no hay avisos publicados."}</p></div>`;
  };

  if (isDemo()) {
    const listings = await listListings(filters);
    if (!view.isConnected) return;
    preloadListingPhoto(listings[0]?.photo_urls?.[0] || "");
    view.innerHTML = catalogHtml(config, filters, query, count, listings, types);
  } else {
    view.innerHTML = catalogHtml(config, filters, query, count, null, types);
  }

  const sheet = view.querySelector("[data-testid=filter-sheet]");
  const open = () => {
    if (typeof sheet.showModal === "function" && !sheet.open) sheet.showModal();
    document.body.classList.add("sheet-open");
  };
  const close = () => {
    if (sheet.open && typeof sheet.close === "function") sheet.close();
    document.body.classList.remove("sheet-open");
  };
  view.querySelector("[data-open-filters]").addEventListener("click", open);
  sheet.addEventListener("close", () => document.body.classList.remove("sheet-open"));
  filterKeys?.abort();
  const keys = new AbortController();
  filterKeys = keys;
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && sheet.isConnected && sheet.open) close();
  }, { signal: keys.signal });
  sheet.addEventListener("click", (event) => {
    const rect = sheet.getBoundingClientRect();
    const inside = event.clientX >= rect.left && event.clientX <= rect.right
      && event.clientY >= rect.top && event.clientY <= rect.bottom;
    if (!inside) close();
  });
  view.querySelector("[data-clear-filters]").addEventListener("click", () => {
    close();
    navigate(`${config.base}${queryFromFilters({ kind: config.kind, sort: filters.sort })}`);
  });
  view.querySelector("[data-sort]").addEventListener("change", (event) => {
    const sort = storeSort(event.target.value);
    navigate(`${config.base}${queryFromFilters({ ...filters, sort })}`);
  });
  sheet.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next = {
      kind: config.kind,
      type: String(data.get("tipo") || ""),
      district: String(data.get("distrito") || ""),
      maxPrice: String(data.get("max") || "").replace(/\D/g, ""),
      pets: String(data.get("mascotas") || ""),
      guarantee: String(data.get("garantia") || ""),
      minCapacity: String(data.get("capacidad") || "").replace(/\D/g, ""),
      priceUnit: String(data.get("unidad") || ""),
      amenities: data.getAll("comodidades").map(String),
      sort: filters.sort,
    };
    close();
    navigate(`${config.base}${queryFromFilters(next)}`);
  });
  bindRadioGroup(view.querySelector(".catalog-switch"));
  if (route.params.get("filtros") === "1") open();
  if (!isDemo()) {
    const listings = await listListings(filters);
    if (!view.isConnected) return;
    preloadListingPhoto(listings[0]?.photo_urls?.[0] || "");
    paintListings(listings);
  }
  void render;
}

function catalogHtml(config, filters, query, count, listings, types = config.kind === "venue" ? VENUE_TYPES : HOUSING_TYPES) {
  const loading = listings == null;
  const cards = loading
    ? skeletonCards()
    : listings.length
      ? listings.map((listing, index) => listingCard(listing, { priority: index === 0 })).join("")
      : `<div class="empty" data-testid="empty-results"><p>${count ? "Ningún aviso coincide con esos filtros. Probá ampliar la búsqueda." : "Todavía no hay avisos publicados."}</p></div>`;
  return `
    <section class="page-head">
      <h1 tabindex="-1">${esc(config.title)}</h1>
      <p class="lede">${esc(config.lede)}</p>
      ${catalogSwitch(config.kind)}
    </section>
    <div class="toolbar">
      <button type="button" class="btn btn-dark" data-open-filters>
        ${icon("filter")} Filtrar ${count ? `<span class="count">${count}</span>` : ""}
      </button>
      <a class="btn btn-ghost" href="#/mapa${esc(query)}">${icon("map")} <span class="map-label">Mapa</span></a>
      <label class="sort-field">
        <span class="sr-only">Ordenar</span>
        <select data-sort data-testid="sort-select" aria-label="Ordenar avisos">
          ${SORT_OPTIONS.map((option) => `<option value="${option.id}"${filters.sort === option.id ? " selected" : ""}>${option.label}</option>`).join("")}
        </select>
      </label>
    </div>
    <p class="result-count">${loading ? "Cargando avisos" : `${listings.length} aviso${listings.length === 1 ? "" : "s"}`}</p>
    <div class="cards" data-testid="${config.testid}" ${loading ? 'aria-busy="true"' : ""}>
      ${cards}
    </div>
    <aside class="seek-cta" data-testid="seek-cta">
      <h2>¿No encontrás lo que buscás?</h2>
      <p class="seek-cta-actions">
        <a class="btn btn-primary" href="${esc(seekNewHref(filters))}">Publicar lo que busco</a>
        <a class="seek-cta-link" href="#/busco">Ver búsquedas</a>
      </p>
    </aside>
    <p class="safety-inline">Nunca pagues una seña sin ver la propiedad.</p>
    <dialog class="sheet" data-testid="filter-sheet" aria-labelledby="filter-title">
      <form method="dialog">
        <div class="sheet-scroll">
          <div class="sheet-grab"></div>
          <h2 id="filter-title">Filtrá la búsqueda</h2>
      <label class="field">Tipo
        <select name="tipo">
          <option value="">Todos</option>
          ${types.map((type) => `<option value="${type.id}"${filters.type === type.id ? " selected" : ""}>${type.label}</option>`).join("")}
        </select>
      </label>
      <label class="field">Distrito
        <select name="distrito">${districtOptions(filters.district)}</select>
      </label>
      <label class="field">Precio máximo
        <input name="max" inputmode="numeric" placeholder="Ej. 400000" value="${esc(filters.maxPrice)}" />
      </label>
      ${config.kind === "housing" ? `
        <label class="field">Mascotas
          <select name="mascotas">
            <option value="">Cualquiera</option>
            <option value="si"${filters.pets === "si" ? " selected" : ""}>Acepta mascotas</option>
            <option value="no"${filters.pets === "no" ? " selected" : ""}>No acepta</option>
          </select>
        </label>
        <label class="field">Garantía
          <select name="garantia">
            <option value="">Cualquiera</option>
            <option value="si"${filters.guarantee === "si" ? " selected" : ""}>Pide garantía</option>
            <option value="no"${filters.guarantee === "no" ? " selected" : ""}>Sin garantía</option>
          </select>
        </label>
        <label class="field">Capacidad mínima
          <input name="capacidad" inputmode="numeric" placeholder="Ej. 4" value="${esc(filters.minCapacity)}" />
        </label>
        <p class="fine">En las cabañas el precio es por noche y se indica para cuántas personas es.</p>` : `
        <label class="field">Capacidad mínima
          <input name="capacidad" inputmode="numeric" placeholder="Ej. 30" value="${esc(filters.minCapacity)}" />
        </label>
        <label class="field">Precio
          <select name="unidad">
            <option value="">Día o turno</option>
            <option value="dia"${filters.priceUnit === "dia" ? " selected" : ""}>Por día</option>
            <option value="turno"${filters.priceUnit === "turno" ? " selected" : ""}>Por turno</option>
          </select>
        </label>
        <fieldset class="checks">
          <legend>Comodidades</legend>
          ${["pileta", "parrilla", "cocina", "banos", "estacionamiento"].map((id) => {
            const label = { pileta: "Pileta", parrilla: "Parrilla", cocina: "Cocina", banos: "Baños", estacionamiento: "Estacionamiento" }[id];
            const on = filters.amenities.includes(id);
            return `<label class="checkline"><input type="checkbox" name="comodidades" value="${id}"${on ? " checked" : ""} /> ${label}</label>`;
          }).join("")}
        </fieldset>`}
        </div>
        <div class="sheet-actions">
          <button type="button" class="btn btn-ghost" data-clear-filters>Limpiar</button>
          <button type="submit" class="btn btn-primary">Ver avisos</button>
        </div>
      </form>
    </dialog>`;
}
