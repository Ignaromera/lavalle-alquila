import assert from "node:assert/strict";
import test from "node:test";
import { Window } from "happy-dom";

// Modo ejemplo (?demo=1): sin red, con las cuentas de ejemplo.
function installDom() {
  const win = new Window({ url: "https://lavallealquila.com.ar/?demo=1" });
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Node = win.Node;
  globalThis.Element = win.Element;
  globalThis.MutationObserver = win.MutationObserver;
  globalThis.localStorage = win.localStorage;
  globalThis.sessionStorage = win.sessionStorage;
  globalThis.location = win.location;
  globalThis.confirm = () => true;
  try { globalThis.getComputedStyle = win.getComputedStyle.bind(win); } catch { /* node ya trae uno */ }
  globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0);
  return win;
}

async function loginAs(id) {
  const api = await import("../src/api.js");
  if (!id) {
    await api.signOut();
    return null;
  }
  return api.signInDemo(id);
}

const route = (query = "") => ({ parts: [], params: new URLSearchParams(query) });
const tick = () => new Promise((resolve) => setTimeout(resolve, 20));

test("planes: arriba se ven los mensuales, Pro a $14.900, y abajo el anual con el ahorro", async () => {
  const win = installDom();
  const { renderPlans } = await import("../src/pages/plans.js");
  const view = document.createElement("div");
  document.body.append(view);
  await renderPlans(view, route(), await loginAs(null));
  assert.equal(view.querySelector(".plans-toggle, [data-interval=month].seg, [role=tablist]"), null, "no tiene que haber pestañas Mensual/Anual");
  const monthly = view.querySelector("[data-testid=planes-mensuales]");
  const yearly = view.querySelector("[data-testid=planes-anuales]");
  assert.ok(monthly && yearly);
  assert.equal(monthly.querySelectorAll("[data-plan]").length, 3);
  assert.equal(monthly.contains(yearly), false);
  assert.ok(monthly.compareDocumentPosition(yearly) & Node.DOCUMENT_POSITION_FOLLOWING, "los anuales van debajo");
  assert.match(yearly.querySelector("h2").textContent, /Pagá por año y ahorrá/);

  const pro = view.querySelector("[data-testid=plan-pro]").textContent;
  assert.match(pro, /\$14\.900/);
  assert.match(pro, /por mes/);
  assert.match(pro, /Más completo/);
  assert.match(pro, /\$100\.000 por año: ahorrás 44%/);
  assert.match(pro, /Avisos ilimitados/);
  assert.match(pro, /Turnero/);
  assert.match(pro, /destacados/);
  assert.doesNotMatch(pro, /Mejor precio/);
  const plus = view.querySelector("[data-testid=plan-plus]").textContent;
  assert.match(plus, /\$6\.900/);
  assert.match(plus, /por mes/);
  assert.doesNotMatch(plus, /Solo mensual|Ahorrás|\$49\.000|por año|\$82\.800/);
  assert.match(view.querySelector("[data-testid=plan-free]").textContent, /\$0/);

  const year = view.querySelector("[data-testid=plan-pro-year]").textContent;
  assert.match(year, /\$100\.000/);
  assert.match(year, /por año/);
  assert.match(year, /\$178\.800/);
  assert.match(year, /ahorrás \$78\.800 \(44%\)/);
  assert.match(year, /Equivale a \$8\.333 por mes/);
  assert.match(year, /Mejor precio/);
  assert.match(year, /Ahorrás 44%/);
  assert.match(year, /Suscribirme a Pro por un año/);
  assert.equal(view.querySelector("[data-testid=plan-plus-year]"), null);
  await win.happyDOM.abort();
});

test("planes: el parámetro periodo no esconde el Pro mensual ni preselecciona el anual", async () => {
  const win = installDom();
  const { renderPlans } = await import("../src/pages/plans.js");
  const view = document.createElement("div");
  document.body.append(view);
  for (const query of ["", "periodo=anual", "periodo=mensual"]) {
    await renderPlans(view, route(query), null);
    assert.match(view.querySelector("[data-testid=plan-pro]").textContent, /\$14\.900/);
    assert.match(view.querySelector("[data-testid=plan-pro]").textContent, /por mes/);
    assert.match(view.querySelector("[data-testid=plan-plus]").textContent, /\$6\.900/);
    assert.equal(/Ahorrás 44%\s*<\/span>/.test(view.querySelector("[data-testid=plan-pro]").innerHTML), false);
    assert.match(view.querySelector("[data-testid=plan-pro-year]").textContent, /\$100\.000/);
    assert.equal(view.querySelector(".plans-toggle"), null);
  }
  await win.happyDOM.abort();
});

test("planes: sin sesión, «Suscribirme» pide entrar; con sesión y sin pagos habilitados avisa «muy pronto» sin romper", async () => {
  const win = installDom();
  const { renderPlans } = await import("../src/pages/plans.js");
  const view = document.createElement("div");
  document.body.append(view);

  await renderPlans(view, route(), await loginAs(null));
  view.querySelector('[data-subscribe="pro"]').click();
  await tick();
  const msg = view.querySelector('[data-plan="pro"] [data-msg]');
  assert.equal(msg.hidden, false);
  assert.match(msg.textContent, /Primero entrá a tu cuenta/);

  const { IDS } = await import("../src/demo-store.js");
  const session = await loginAs(IDS.carlos);
  await renderPlans(view, route(), session);
  const button = view.querySelector('[data-subscribe="pro"]');
  button.click();
  await tick();
  const soon = view.querySelector('[data-plan="pro"] [data-msg]');
  assert.equal(soon.hidden, false);
  assert.match(soon.textContent, /Muy pronto/);
  assert.match(soon.textContent, /no se cobra nada/);
  assert.equal(view.querySelector('[data-subscribe="pro"]').disabled, false, "el botón vuelve a quedar usable");
  assert.match(view.querySelector('[data-subscribe="pro"]').textContent, /Suscribirme a Pro/);
  await win.happyDOM.abort();
});

test("planes: la persona con plan Pro ve «Tu plan actual» en Pro", async () => {
  const win = installDom();
  const { renderPlans } = await import("../src/pages/plans.js");
  const { IDS } = await import("../src/demo-store.js");
  const view = document.createElement("div");
  document.body.append(view);
  await renderPlans(view, route(), await loginAs(IDS.marina));
  assert.match(view.querySelector("[data-testid=plan-pro]").textContent, /Tu plan actual/);
  assert.equal(view.querySelector('[data-subscribe="pro"]'), null);
  assert.ok(view.querySelector('[data-subscribe="plus"]'));
  await win.happyDOM.abort();
});

test("mi suscripción: Pro anual activa muestra renovación, uso sin tope, destacados y cancelar", async () => {
  const win = installDom();
  const { renderSubscription } = await import("../src/pages/subscription.js");
  const { IDS } = await import("../src/demo-store.js");
  const view = document.createElement("div");
  document.body.append(view);
  await renderSubscription(view, route(), await loginAs(IDS.marina));
  const text = view.textContent;
  assert.match(text, /Pro/);
  assert.match(text, /Activo/);
  assert.match(text, /\$100\.000 por año/);
  assert.match(text, /Próxima renovación/);
  assert.match(view.querySelector("[data-testid=sub-usage]").textContent, /sin tope/);
  assert.match(text, /Destacados: 2 de 2/);
  assert.match(text, /Turnero habilitado/);
  assert.ok(view.querySelector("[data-cancel]"));
  assert.match(text, /Si cancelás o falla un pago/);

  view.querySelector("[data-cancel]").click();
  await tick();
  await renderSubscription(view, route(), await loginAs(IDS.marina));
  assert.match(view.textContent, /Cancelaste la suscripción/);
  assert.match(view.textContent, /no te vamos a cobrar más/);
  assert.equal(view.querySelector("[data-cancel]"), null);
  await win.happyDOM.abort();
});

test("mi suscripción: el plan Gratis ofrece ver los planes y no tiene cancelar; sin sesión pide entrar", async () => {
  const win = installDom();
  const { renderSubscription } = await import("../src/pages/subscription.js");
  const { IDS } = await import("../src/demo-store.js");
  const view = document.createElement("div");
  document.body.append(view);
  await renderSubscription(view, route(), await loginAs(IDS.carlos));
  assert.match(view.textContent, /plan\s*Gratis/);
  assert.match(view.querySelector("[data-testid=sub-usage]").textContent, /Usás 1 de 1 aviso activo/);
  assert.equal(view.querySelector("[data-cancel]"), null);
  assert.ok(view.querySelector('a[href="#/planes"]'));
  await renderSubscription(view, route(), null);
  assert.match(view.textContent, /Entrá a tu cuenta/);
  await win.happyDOM.abort();
});

test("publicar: con el tope alcanzado se ve el aviso con «Ver planes» y el botón queda frenado", async () => {
  const win = installDom();
  const { renderPublish } = await import("../src/pages/publish.js");
  const { IDS } = await import("../src/demo-store.js");
  const view = document.createElement("div");
  document.body.append(view);
  await renderPublish(view, { parts: [] }, await loginAs(IDS.carlos), { mountMap: () => {} });
  const box = view.querySelector("[data-testid=limit-reached]");
  assert.ok(box, "debe verse el aviso de tope");
  assert.match(box.textContent, /Ya tenés 1 aviso activo/);
  assert.match(box.textContent, /Plus publicás hasta 3 avisos/);
  assert.ok(box.querySelector('a[href="#/planes"]'));
  const submit = view.querySelector("[type=submit]");
  assert.equal(submit.disabled, true);
  assert.match(submit.textContent, /Llegaste al tope/);
  assert.equal(view.textContent.includes("Más adelante vas a poder ampliarlo"), false);
  assert.match(view.querySelector("[data-testid=plan-note]").textContent, /Plan\s*Gratis/);
  assert.match(view.querySelector("[data-testid=plan-note]").textContent, /usás 1 de 1 aviso activo/);
  await win.happyDOM.abort();
});

test("publicar: Pro no tiene tope ni aviso de límite; editar un aviso propio tampoco se frena", async () => {
  const win = installDom();
  const { renderPublish } = await import("../src/pages/publish.js");
  const { IDS } = await import("../src/demo-store.js");
  const view = document.createElement("div");
  document.body.append(view);
  await renderPublish(view, { parts: [] }, await loginAs(IDS.marina), { mountMap: () => {} });
  assert.equal(view.querySelector("[data-testid=limit-reached]"), null);
  assert.equal(view.querySelector("[type=submit]").disabled, false);
  assert.match(view.querySelector("[data-testid=plan-note]").textContent, /avisos ilimitados/);

  const carlos = await loginAs(IDS.carlos);
  const { myListings } = await import("../src/api.js");
  const mine = (await myListings()).find((item) => item.status === "active");
  const edit = document.createElement("div");
  document.body.append(edit);
  await renderPublish(edit, { parts: ["publicar", mine.id] }, carlos, { mountMap: () => {} });
  assert.equal(edit.querySelector("[data-testid=limit-reached]"), null);
  assert.equal(edit.querySelector("[type=submit]").disabled, false);
  await win.happyDOM.abort();
});

test("mi cuenta: Pro ve destacados y puede quitar uno; Gratis ve la invitación al plan Pro", async () => {
  const win = installDom();
  const { renderAccount } = await import("../src/pages/account.js");
  const { IDS } = await import("../src/demo-store.js");
  const view = document.createElement("div");
  document.body.append(view);
  await renderAccount(view, route(), await loginAs(IDS.marina));
  assert.match(view.querySelector("[data-testid=plan-note]").textContent, /Plan\s*Pro/);
  assert.match(view.querySelector("[data-testid=featured-count]").textContent, /Destacados: 2 de 2/);
  assert.equal(view.querySelectorAll('[data-feature][data-on="0"]').length, 2);
  view.querySelector('[data-feature][data-on="0"]').click();
  await tick();
  await renderAccount(view, route(), await loginAs(IDS.marina));
  assert.match(view.querySelector("[data-testid=featured-count]").textContent, /Destacados: 1 de 2/);
  assert.ok(view.querySelector('[data-feature][data-on="1"]'), "ahora se puede destacar otro");

  const free = document.createElement("div");
  document.body.append(free);
  await renderAccount(free, route(), await loginAs(IDS.carlos));
  assert.match(free.querySelector("[data-testid=plan-note]").textContent, /Plan\s*Gratis/);
  assert.equal(free.querySelector("[data-feature]"), null);
  const cta = free.querySelector("[data-testid=plans-cta]");
  assert.ok(cta);
  assert.match(cta.textContent, /Pasá a Plus o Pro/);
  assert.ok(cta.querySelector('a[href="#/planes"]'));
  const feature = free.querySelector("[data-testid=feature-upsell]");
  assert.ok(feature);
  assert.match(feature.textContent, /Destacá tu aviso con Pro/);
  assert.ok(feature.querySelector('a[href="#/planes"]'));
  assert.equal(view.querySelector("[data-testid=plans-cta]"), null, "Pro no ve el banner de pasar de plan");
  assert.equal(view.querySelector("[data-testid=feature-upsell]"), null);
  await win.happyDOM.abort();
});

test("mi cuenta: las estadísticas quedan para Plus y Pro solo cuando se enciende el cobro", async () => {
  const win = installDom();
  const { renderAccount } = await import("../src/pages/account.js");
  const { config } = await import("../src/config.js");
  const { IDS } = await import("../src/demo-store.js");
  const view = document.createElement("div");
  document.body.append(view);
  const billingOriginal = config.billingLive;
  config.billingLive = false;
  await renderAccount(view, route(), await loginAs(IDS.carlos));
  assert.ok(view.querySelector("[data-testid=stats-panel]"), "con el cobro apagado, nadie pierde lo que ya tenía");
  config.billingLive = true;
  try {
    const gated = document.createElement("div");
    document.body.append(gated);
    await renderAccount(gated, route(), await loginAs(IDS.carlos));
    assert.equal(gated.querySelector("[data-testid=stats-panel]"), null);
    assert.ok(gated.querySelector("[data-testid=plans-cta]"));
    assert.match(gated.querySelector("[data-testid=plans-cta]").textContent, /Pasá a Plus o Pro/);
    const pro = document.createElement("div");
    document.body.append(pro);
    await renderAccount(pro, route(), await loginAs(IDS.marina));
    assert.ok(pro.querySelector("[data-testid=stats-panel]"));
  } finally {
    config.billingLive = billingOriginal;
  }
  await win.happyDOM.abort();
});

test("planes: sin sesión se invita a entrar para cargar el código; con Pro no aparece el formulario", async () => {
  const win = installDom();
  const { renderPlans } = await import("../src/pages/plans.js");
  const { IDS } = await import("../src/demo-store.js");
  const view = document.createElement("div");
  document.body.append(view);
  await renderPlans(view, route(), await loginAs(null));
  const guest = view.querySelector("[data-testid=code-box]");
  assert.ok(guest, "sin sesión también se ve el bloque");
  assert.match(guest.textContent, /Entrá a tu cuenta para cargarlo/);
  assert.equal(guest.querySelector("[data-code-form]"), null);
  assert.equal(guest.querySelector("[data-testid=code-login]").getAttribute("href"), "#/cuenta");

  await renderPlans(view, route(), await loginAs(IDS.marina));
  assert.equal(view.querySelector("[data-testid=code-box]"), null, "Pro no ve el formulario");
  assert.equal(view.querySelector("[data-code-form]"), null);
  await win.happyDOM.abort();
});
