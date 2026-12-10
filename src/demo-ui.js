export const LIVE_SITE_URL = "https://lavallealquila.com.ar/";

export function liveSiteUrl() {
  return LIVE_SITE_URL;
}

export function demoNoticeHtml() {
  return `<div class="demo-notice" data-testid="demo-notice" role="status">
    <p>Estás en la versión de prueba: lo que publiques no se guarda. Para publicar de verdad entrá a <a href="${LIVE_SITE_URL}">lavallealquila.com.ar</a>.</p>
  </div>`;
}

export function demoBannerHtml() {
  return `<p class="demo-banner" data-testid="demo-banner">
    <span class="demo-banner-line">Modo ejemplo: avisos ficticios.</span>
    <button type="button" class="demo-more" aria-expanded="false" aria-controls="demo-extra">Más info</button>
    <span id="demo-extra" class="demo-extra" hidden>Estos avisos son ficticios y lo que publiques no se guarda. Para publicar de verdad entrá a <a href="${LIVE_SITE_URL}">lavallealquila.com.ar</a>.</span>
  </p>`;
}

export function bindDemoBanner(root) {
  const button = root.querySelector(".demo-more");
  const extra = root.querySelector("#demo-extra");
  if (!button || !extra) return;
  button.addEventListener("click", () => {
    const open = extra.hidden;
    extra.hidden = !open;
    button.setAttribute("aria-expanded", open ? "true" : "false");
  });
}
