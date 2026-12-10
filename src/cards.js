import { photoUrl } from "./api.js";
import { isNewListing } from "./filter.js";
import { amenityLabel, esc, formatArs, priceLabel, seekWaText, typeLabel, waLink } from "./format.js";
import { seekDetails, seekHeadline } from "./seek-fields.js";
import { ratingSummaryHtml } from "./reviews.js";
import { DISTRICTS, isVenue } from "./geo.js";

export function districtOptions(selected, anyLabel = "Todos los distritos") {
  const options = [`<option value="">${esc(anyLabel)}</option>`];
  for (const district of DISTRICTS) {
    options.push(`<option value="${esc(district.name)}"${district.name === selected ? " selected" : ""}>${esc(district.name)}</option>`);
  }
  return options.join("");
}

function photoVariants(src) {
  const match = String(src).match(/^(.*?)(demo\/fotos\/[a-z0-9-]+)\.webp([?#].*)?$/i);
  if (!match || /-400$/i.test(match[2])) return null;
  const small = `${match[1]}${match[2]}-400.webp${match[3] || ""}`;
  return { small, large: src };
}

export function photoTag(src, alt, { priority = false, sizes = "(min-width: 1000px) 360px, (min-width: 600px) 46vw, 92vw" } = {}) {
  const attrs = [
    `src="${esc(src)}"`,
    `alt="${esc(alt)}"`,
    `width="700"`,
    `height="756"`,
  ];
  if (priority) attrs.push(`fetchpriority="high"`);
  else attrs.push(`loading="lazy"`, `decoding="async"`);
  const variants = photoVariants(src);
  if (variants) {
    attrs.push(`srcset="${esc(variants.small)} 400w, ${esc(variants.large)} 700w"`);
    attrs.push(`sizes="${esc(sizes)}"`);
  }
  return `<img ${attrs.join(" ")}>`;
}

export function preloadListingPhoto(path, sizes = "(min-width: 1000px) 360px, (min-width: 600px) 46vw, 92vw") {
  if (typeof document === "undefined") return;
  const existing = document.head.querySelector("link[data-lcp-photo]");
  if (!path) {
    existing?.remove();
    return;
  }
  const src = photoUrl(path);
  const link = existing || document.createElement("link");
  link.rel = "preload";
  link.as = "image";
  link.href = src;
  link.fetchPriority = "high";
  link.setAttribute("data-lcp-photo", "");
  const variants = photoVariants(src);
  if (variants) {
    link.imageSrcset = `${variants.small} 400w, ${variants.large} 700w`;
    link.imageSizes = sizes;
  } else {
    link.imageSrcset = "";
    link.imageSizes = "";
  }
  if (!existing) document.head.appendChild(link);
}

export function listingCard(listing, { priority = false } = {}) {
  const src = listing.photo_urls?.[0] ? photoUrl(listing.photo_urls[0]) : "";
  const alt = listing.example ? `Foto de ejemplo: ${listing.title}` : `Foto: ${listing.title}`;
  const chips = [];
  if (listing.capacity) chips.push(`Hasta ${listing.capacity} personas`);
  if (isVenue(listing.type)) {
    for (const amenity of (listing.amenities || []).slice(0, 3)) chips.push(amenityLabel(amenity));
    if (listing.booking_enabled) chips.push("Con turnero");
  } else {
    chips.push(listing.pets_allowed ? "Acepta mascotas" : "Sin mascotas");
    chips.push(listing.guarantee_required ? "Pide garantía" : "Sin garantía");
  }
  return `<a class="card" href="#/aviso/${esc(listing.id)}" data-testid="listing-card">
    <div class="card-photo">
      ${src ? photoTag(src, alt, { priority }) : `<div class="photo-fallback">${esc(typeLabel(listing.type))}</div>`}
      <div class="badges card-badges">
        ${listing.featured ? '<span class="badge badge-gold">Destacado</span>' : ""}
        ${isNewListing(listing) ? '<span class="badge badge-nuevo">Nuevo</span>' : ""}
        <span class="badge">${esc(typeLabel(listing.type))}</span>
        ${listing.example ? '<span class="badge badge-ejemplo">Ejemplo</span>' : ""}
      </div>
      <div class="card-over">
        <p class="eyebrow">${esc(listing.district)}</p>
        <h2>${esc(listing.title)}</h2>
        <p class="price">${esc(priceLabel(listing))}</p>
      </div>
    </div>
    <div class="card-body">
      ${listing.review_count ? `<p class="card-rating">${ratingSummaryHtml(listing.review_count, listing.rating_avg, { compact: true })}</p>` : ""}
      <p class="reqs">${esc(listing.requirements || "")}</p>
      <div class="chips">${chips.map((chip) => `<span class="chip">${esc(chip)}</span>`).join("")}</div>
    </div>
  </a>`;
}

export function upsellHtml() {
  return `<aside class="upsell" data-testid="turnero-upsell">
    <h2>El turnero viene con el plan Pro</h2>
    <p>Publicar un quincho, un salón o un puesto es gratis. Con el plan Pro sumás el calendario para que te reserven el día o el turno, avisos ilimitados y destacados. Mientras tanto, la consulta es por WhatsApp.</p>
    <p><a class="btn btn-small btn-primary" href="#/planes">Ver el plan Pro</a></p>
  </aside>`;
}

export function seekCard(seek, { hideOwner = false } = {}) {
  return `<article class="seek" data-testid="seek-card">
    <p class="eyebrow">${esc(seekHeadline(seek))}</p>
    <h2><a href="#/busco/${esc(seek.id)}">Hasta ${esc(formatArs(seek.budget_ars))}</a></h2>
    ${seekDetails(seek) ? `<p class="seek-details" data-testid="seek-details">${esc(seekDetails(seek))}</p>` : ""}
    <p>${esc(seek.note)}</p>
    ${hideOwner ? "" : `<p class="fine">${esc(seek.owner_name || "Vecino")}${seek.example ? " · ejemplo" : ""}</p>`}
    <div class="row-actions">
      <a class="btn btn-wa" data-stat="whatsapp" data-id="${esc(seek.id)}" target="_blank" rel="noopener noreferrer" href="${esc(waLink(seek.whatsapp, seekWaText(seek)))}">Escribir por WhatsApp</a>
      <a class="btn btn-ghost" href="#/busco/${esc(seek.id)}">Compartir</a>
    </div>
  </article>`;
}
