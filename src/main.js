import "./styles.css";
import { consumeAuthRedirect, getSession, isDemo, watchAuth } from "./api.js";
import { bindDemoBanner, demoBannerHtml } from "./demo-ui.js";
import { onRender } from "./bus.js";
import { createRenderQueue } from "./render-queue.js";
import { icon } from "./icons.js";
import { renderHome, renderVenues } from "./pages/home.js";
import { bindPublishChoice, publishChoiceHtml } from "./publish-choice.js";
import { appendLegalFooter, headerAccountLabel, sessionEmail } from "./pages/auth-ui.js";
import { preloadListingPhoto } from "./cards.js";
import { resetPageMeta } from "./meta.js";
import { parseRoute } from "./router.js";
import { trackPageView } from "./analytics.js";

const pageLoaders = {
  map: () => import("./pages/map.js").then((mod) => mod.renderMap),
  detail: () => import("./pages/detail.js").then((mod) => mod.renderDetail),
  publish: () => import("./pages/publish.js").then((mod) => mod.renderPublish),
  seeks: () => import("./pages/seeks.js").then((mod) => mod.renderSeeks),
  seek: () => import("./pages/seeks.js").then((mod) => mod.renderSeek),
  "seek-new": () => import("./pages/seeks.js").then((mod) => mod.renderSeekNew),
  account: () => import("./pages/account.js").then((mod) => mod.renderAccount),
  plans: () => import("./pages/plans.js").then((mod) => mod.renderPlans),
  subscription: () => import("./pages/subscription.js").then((mod) => mod.renderSubscription),
  admin: () => import("./pages/admin.js").then((mod) => mod.renderAdmin),
  advertiser: () => import("./pages/advertiser.js").then((mod) => mod.renderAdvertiser),
  "advertiser-admin": () => import("./pages/advertiser.js").then((mod) => mod.renderAdvertiser),
  turnero: () => import("./pages/account.js").then((mod) => mod.renderOwnerTurnero),
  how: () => import("./pages/how.js").then((mod) => mod.renderHow),
  regret: () => import("./pages/regret.js").then((mod) => mod.renderRegret),
  feedback: () => import("./pages/feedback.js").then((mod) => mod.renderFeedback),
};

const eagerPages = {
  home: renderHome,
  venues: renderVenues,
};

async function loadPage(name) {
  if (eagerPages[name]) return eagerPages[name];
  const load = pageLoaders[name];
  return load ? load() : renderHome;
}

const TITLES = {
  home: "Alquileres en Lavalle, Mendoza",
  venues: "Para eventos en Lavalle",
  map: "Mapa de alquileres",
  detail: "Aviso",
  publish: "Publicar aviso",
  seeks: "Busco alquiler",
  seek: "Búsqueda",
  "seek-new": "Publicar búsqueda",
  account: "Mi cuenta",
  plans: "Planes",
  subscription: "Mi suscripción",
  admin: "Moderación",
  advertiser: "Avisos del anunciante",
  "advertiser-admin": "Avisos del anunciante",
  turnero: "Turnero",
  how: "Cómo funciona",
  regret: "Botón de arrepentimiento",
  feedback: "Ayuda",
};

const app = document.querySelector("#app");

const FULL_SESSION = new Set(["account", "publish", "seek-new", "admin", "advertiser-admin", "subscription", "turnero"]);

function storedSessionHint() {
  if (isDemo() || typeof localStorage === "undefined") return null;
  try {
    const key = Object.keys(localStorage).find((item) => item.startsWith("sb-") && item.endsWith("-auth-token"));
    if (!key) return null;
    const data = JSON.parse(localStorage.getItem(key) || "");
    const user = data?.user || data?.currentSession?.user;
    if (!user && !data?.access_token) return null;
    return { user: { id: user?.id || "", email: user?.email || "" }, profile: null, hint: true };
  } catch {
    return null;
  }
}

function shell(route, session) {
  const base = import.meta.env.BASE_URL;
  const tab = (id, href, label, glyph) => {
    const on = route.name === id
      || (id === "account" && (route.name === "plans" || route.name === "subscription"))
      || (id === "publish" && route.name === "seek-new");
    if (id === "publish") {
      return `<button type="button" class="tab tab-plus${on ? " is-on" : ""}" data-open-publish data-testid="tab-publish" aria-haspopup="dialog" aria-expanded="false" aria-controls="publish-choice">${icon(glyph)}<span>${label}</span></button>`;
    }
    return `<a class="tab${on ? " is-on" : ""}" href="${href}" ${on ? 'aria-current="page"' : ""}>${icon(glyph)}<span>${label}</span></a>`;
  };
  return `
    <header class="topbar">
      <a class="wordmark" href="#/" aria-label="Lavalle Alquila, inicio">
        <img src="${base}brand/lavalle-alquila-marca.svg" width="30" height="24" alt="" />
        <span class="wm-text">Lavalle Alquila <small>Mendoza</small></span>
      </a>
      <nav class="top-nav" aria-label="Información">
        <a class="top-plans top-how" href="#/como-funciona" data-testid="header-como-funciona"${route.name === "how" ? ' aria-current="page"' : ""}>Cómo funciona</a>
        <a class="top-plans" href="#/planes" data-testid="header-planes"${route.name === "plans" ? ' aria-current="page"' : ""}>Planes</a>
        <button type="button" class="btn btn-primary top-publish" data-open-publish data-testid="header-publish" aria-haspopup="dialog" aria-expanded="false" aria-controls="publish-choice">Publicar gratis</button>
      </nav>
      <a class="who" href="#/cuenta" data-testid="header-auth">
        <span class="who-icon" aria-hidden="true">${icon("user")}</span>
        <span class="who-label who-full">${esc(headerAccountLabel(session))}</span>
        <span class="who-label who-short">${esc(session ? "Mi cuenta" : "Entrar")}</span>
      </a>
    </header>
    <main id="main">
    ${isDemo() ? demoBannerHtml() : ""}
    <div id="view" class="view"></div>
    </main>
    <nav class="tabbar" aria-label="Secciones">
      ${tab("home", "#/", "Inicio", "home")}
      ${tab("map", "#/mapa", "Mapa", "map")}
      ${tab("publish", "#/publicar", "Publicar", "plus")}
      ${tab("venues", "#/quinchos", "Para eventos", "grill")}
      ${tab("account", "#/cuenta", "Yo", "user")}
    </nav>
    ${publishChoiceHtml()}`;
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

let lastTrackedPath;
let watchingAuth = false;

function needsFullSession(route, hint) {
  if (isDemo()) return true;
  if (FULL_SESSION.has(route.name)) return true;
  if (hint && (route.name === "plans" || route.name === "detail" || route.name === "advertiser")) return true;
  return false;
}

function focusHeading(view) {
  const heading = view?.querySelector("h1");
  if (!heading) return;
  if (!heading.hasAttribute("tabindex")) heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

function ensureAuthWatch() {
  if (watchingAuth || isDemo()) return;
  watchingAuth = true;
  watchAuth(() => {
    void renderApp({ scroll: false });
  });
}

async function renderOnce({ scroll = true } = {}) {
  const route = parseRoute();
  resetPageMeta();
  document.title = `${TITLES[route.name] || "Lavalle Alquila"} · Lavalle Alquila`;
  if (route.path !== lastTrackedPath) {
    lastTrackedPath = route.path;
    trackPageView();
  }
  if (route.name !== "home" && route.name !== "venues" && route.name !== "detail") preloadListingPhoto("");
  const hint = storedSessionHint();
  let session = isDemo() ? null : hint;
  if (isDemo()) {
    try {
      session = await getSession();
    } catch (error) {
      session = null;
      console.warn(error);
    }
  }
  app.innerHTML = shell(route, session);
  bindPublishChoice(app);
  bindDemoBanner(app);
  const view = document.querySelector("#view");
  if (!isDemo() && needsFullSession(route, hint)) {
    ensureAuthWatch();
    try {
      session = await getSession();
    } catch (error) {
      session = hint;
      console.warn(error);
    }
    const whoFull = app.querySelector(".who-full");
    const whoShort = app.querySelector(".who-short");
    if (whoFull) whoFull.textContent = headerAccountLabel(session);
    if (whoShort) whoShort.textContent = session?.user ? "Mi cuenta" : "Entrar";
  }
  const page = await loadPage(route.name);
  try {
    await page(view, route, session);
  } catch (error) {
    if (!view?.isConnected) return;
    view.innerHTML = `<p class="error">${esc(error.message || "No se pudo abrir esta pantalla")}</p>`;
  }
  if (view?.isConnected) appendLegalFooter(view, sessionEmail(session), route.path);
  if (scroll) {
    window.scrollTo(0, 0);
    document.body.classList.remove("header-away");
    if (view?.isConnected) focusHeading(view);
  }
}

const renderApp = createRenderQueue(renderOnce);

onRender((options) => {
  void renderApp(options);
});
window.addEventListener("hashchange", () => {
  void renderApp({ scroll: true });
});
watchAuth(() => {
  void renderApp({ scroll: false });
});

async function boot() {
  let redirect = { kind: "none" };
  try {
    redirect = await consumeAuthRedirect();
  } catch (error) {
    console.warn(error);
    redirect = { kind: "error", message: error.message };
  }
  if (redirect.kind === "error" && redirect.message) {
    const { toast } = await import("./toast.js");
    toast(redirect.message);
  }
  if ((redirect.kind === "confirmed" || redirect.kind === "recovery") && location.hash !== "#/cuenta") {
    location.hash = "#/cuenta";
    return;
  }
  void renderApp();
}

let lastScroll = 0;
window.addEventListener("scroll", () => {
  if (window.matchMedia("(min-width: 1000px)").matches) {
    document.body.classList.remove("header-away");
    return;
  }
  const y = window.scrollY;
  const delta = y - lastScroll;
  if (y > 64 && delta > 8) document.body.classList.add("header-away");
  else if (delta < -8) document.body.classList.remove("header-away");
  lastScroll = y;
}, { passive: true });

void boot();
