import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Window } from "happy-dom";
import { clearPasswordRecovery, markPasswordRecovery, parseAuthLinkParams, validatePasswords } from "../src/api.js";
import { authBoxHtml, bindAuth, bindPasswordForm, headerAccountLabel, recoveryPasswordHtml } from "../src/pages/auth-ui.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function installDom(url = "https://lavallealquila.com.ar/?demo=1#/cuenta") {
  const win = new Window({ url });
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Node = win.Node;
  globalThis.Element = win.Element;
  globalThis.MutationObserver = win.MutationObserver;
  globalThis.localStorage = win.localStorage;
  globalThis.sessionStorage = win.sessionStorage;
  globalThis.location = win.location;
  globalThis.history = win.history;
  globalThis.FormData = win.FormData;
  globalThis.Event = win.Event;
  try { globalThis.getComputedStyle = win.getComputedStyle.bind(win); } catch { /* node ya trae uno */ }
  return win;
}

test("shouldCreateUser no aparece en false: el alta es con mail y contraseña", () => {
  const src = readFileSync(join(root, "src/api.js"), "utf8");
  assert.equal(/shouldCreateUser\s*:\s*false/.test(src), false);
  assert.match(src, /signUpWithPassword/);
  assert.equal(/requestEmailCode/.test(src), false);
});

test("la contraseña pide 8 caracteres y que coincidan", () => {
  assert.throws(() => validatePasswords("corta", "corta"), /al menos 8/);
  assert.throws(() => validatePasswords("suficiente", "distinta1"), /no coinciden/);
  assert.doesNotThrow(() => validatePasswords("suficiente", "suficiente"));
});

test("el link de confirmación y el de contraseña se leen desde la URL", () => {
  const signup = parseAuthLinkParams("https://lavallealquila.com.ar/?token_hash=abc123&type=signup#/cuenta");
  assert.equal(signup.tokenHash, "abc123");
  assert.equal(signup.type, "signup");
  const recovery = parseAuthLinkParams("https://lavallealquila.com.ar/#/cuenta?token_hash=xyz&type=recovery");
  assert.equal(recovery.tokenHash, "xyz");
  assert.equal(recovery.type, "recovery");
  const broken = parseAuthLinkParams("https://lavallealquila.com.ar/#error=access_denied&error_description=otp_expired");
  assert.match(broken.error, /otp_expired|access_denied/);
});

test("las plantillas de confirmación y de contraseña usan token_hash y el botón pedido", () => {
  const confirm = readFileSync(join(root, "supabase/emails/01-confirmar-mail.html"), "utf8");
  assert.match(confirm, /Confirmar mi cuenta/);
  assert.match(confirm, /token_hash=\{\{ \.TokenHash \}\}/);
  assert.match(confirm, /type=signup/);
  assert.match(confirm, /#\/cuenta/);
  const reset = readFileSync(join(root, "supabase/emails/02-recuperar-contrasena.html"), "utf8");
  assert.match(reset, /token_hash=\{\{ \.TokenHash \}\}/);
  assert.match(reset, /type=recovery/);
  assert.match(reset, /#\/cuenta/);
});

test("la pantalla de ingreso muestra un título corto, Entrar, Creá tu cuenta y que el mail no se muestra", async () => {
  const win = installDom();
  const { renderAccount } = await import("../src/pages/account.js");
  const view = document.createElement("div");
  document.body.append(view);
  await renderAccount(view, { parts: ["cuenta"], params: new URLSearchParams(), name: "account" }, null);
  assert.equal(view.querySelector("h1").textContent, "Tu cuenta");
  assert.match(view.querySelector(".lede").textContent, /Es gratis\. Tu mail no se muestra en el sitio\./);
  assert.equal(view.querySelector(".auth-box h2"), null);
  assert.equal(view.querySelector("[data-testid=auth-first]"), null);
  assert.equal(view.textContent.includes("Después te pedimos tu nombre"), false);
  assert.equal(view.textContent.includes("El WhatsApp lo vas a completar"), false);
  assert.equal(view.querySelector("[data-testid=auth-tab-signup]").textContent, "Creá tu cuenta");
  assert.equal(view.querySelector("[data-testid=google-login]").textContent, "Continuar con Google");
  assert.match(view.textContent, /Olvidé mi contraseña/);
  assert.match(view.textContent, /Creá tu contraseña/);
  assert.equal(view.querySelector("[data-auth-panel=login]").hidden, false);
  assert.equal(view.querySelector("[data-auth-panel=signup]").hidden, true);
  view.querySelector("[data-testid=auth-tab-signup]").click();
  assert.equal(view.querySelector("[data-auth-panel=signup]").hidden, false);
  assert.equal(view.querySelector("[data-auth-panel=login]").hidden, true);
  assert.ok(view.querySelector("[data-auth-panel=signup] input[name=repeat]"));
  assert.equal(view.querySelector("[data-auth-panel=signup] button[type=submit]").textContent, "Creá tu cuenta");
  assert.match(view.querySelector("[data-testid=auth-signup-hint]").textContent, /Te mandamos un mail para confirmar la cuenta/);
  view.querySelector("[data-testid=auth-forgot-link]").click();
  assert.equal(view.querySelector("[data-auth-panel=forgot]").hidden, false);
  assert.match(view.querySelector("[data-auth-panel=forgot]").textContent, /crear o cambiar la contraseña/);
  win.happyDOM.close();
});

test("después de registrarse se muestra el aviso de confirmar el mail, con reenvío", () => {
  const win = installDom();
  document.body.innerHTML = authBoxHtml({ mode: "check-email", email: "juan@ejemplo.test" });
  const notice = document.querySelector("[data-testid=auth-check-email]");
  assert.equal(notice.hidden, false);
  assert.match(notice.textContent, /Te mandamos un mail a juan@ejemplo\.test para confirmar tu cuenta/);
  assert.match(notice.textContent, /Promociones\/Spam/);
  assert.match(notice.textContent, /Confirmar mi cuenta/);
  assert.ok(document.querySelector("[data-auth-resend]"));
  document.body.innerHTML = authBoxHtml({ mode: "unconfirmed", email: "juan@ejemplo.test" });
  const blocked = document.querySelector("[data-testid=auth-unconfirmed]");
  assert.equal(blocked.hidden, false);
  assert.match(blocked.textContent, /Primero tenés que confirmar tu mail/);
  assert.match(blocked.textContent, /Reenviar el mail de confirmación/);
  win.happyDOM.close();
});

test("el encabezado dice Entrar / Crear cuenta sin sesión y Mi cuenta con sesión", () => {
  assert.equal(headerAccountLabel(""), "Entrar / Crear cuenta");
  assert.equal(headerAccountLabel(null), "Entrar / Crear cuenta");
  assert.equal(headerAccountLabel(undefined), "Entrar / Crear cuenta");
  assert.equal(headerAccountLabel({ user: { id: "1" } }), "Mi cuenta");
});

test("mi cuenta muestra Cerrar sesión arriba, junto al saludo, y también abajo", async () => {
  const win = installDom();
  const api = await import("../src/api.js");
  const session = await api.signInDemo(api.DEMO_LOGIN[0].id);
  const { renderAccount } = await import("../src/pages/account.js");
  const view = document.createElement("div");
  document.body.append(view);
  await renderAccount(view, { parts: ["cuenta"], params: new URLSearchParams(), name: "account" }, session);
  const top = view.querySelector("[data-testid=logout-top]");
  const bottom = view.querySelector("[data-testid=logout-bottom]");
  assert.ok(top, "tiene que haber un Cerrar sesión arriba, junto al saludo");
  assert.ok(bottom, "el de abajo también tiene que seguir");
  assert.equal(top.textContent, "Cerrar sesión");
  assert.equal(bottom.textContent, "Cerrar sesión");
  assert.equal(view.querySelectorAll("[data-logout]").length, 2);
  assert.match(view.querySelector(".account-welcome").textContent, /Hola,/);
  assert.equal(view.textContent.includes("Salir"), false);
  const profile = view.querySelector("[data-testid=profile-form]");
  const panel = view.querySelector("[data-testid=password-panel]");
  const form = view.querySelector("[data-testid=password-form]");
  assert.ok(profile, "tiene que estar el formulario de perfil");
  assert.ok(panel, "tiene que estar el bloque de contraseña");
  const kids = [...view.children];
  const profileAt = kids.indexOf(profile);
  assert.equal(kids[profileAt + 1]?.getAttribute("data-testid"), "password-panel", "el enlace de contraseña va debajo de Guardar perfil");
  assert.equal(view.querySelector("[data-testid=password-open]").textContent.trim(), "Cambiar contraseña");
  assert.equal(form.hidden, true);
  assert.equal(form.classList.contains("auth-box"), false);
  assert.equal(view.querySelector(".password-edit h2"), null);
  win.happyDOM.close();
});

test("el formulario de contraseña nueva aparece en la cuenta cuando hay que crearla", () => {
  const win = installDom();
  document.body.innerHTML = recoveryPasswordHtml();
  const form = document.querySelector("[data-testid=password-form]");
  assert.ok(form);
  assert.ok(form.querySelector("input[name=repeat]"));
  win.happyDOM.close();
});

test("en Mi cuenta la contraseña queda detrás de un enlace discreto", async () => {
  const win = installDom();
  document.body.innerHTML = recoveryPasswordHtml();
  bindPasswordForm(document.body, async () => {});
  const form = document.querySelector("[data-testid=password-form]");
  const toggle = document.querySelector("[data-testid=password-open]");
  assert.ok(toggle);
  assert.equal(toggle.textContent.trim(), "Cambiar contraseña");
  assert.equal(form.hidden, true);
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
  assert.equal(form.querySelector("h2"), null);
  assert.equal(form.classList.contains("auth-box"), false);
  assert.match(form.querySelector(".fine").textContent, /todavía no tiene contraseña/);
  const save = form.querySelector("button[type=submit]");
  assert.equal(save.textContent, "Guardar contraseña");
  assert.equal(save.classList.contains("btn-primary"), false);
  assert.ok(save.classList.contains("btn-ghost"));
  toggle.click();
  assert.equal(form.hidden, false);
  assert.equal(toggle.getAttribute("aria-expanded"), "true");
  form.querySelector("[name=password]").value = "suficiente";
  form.querySelector("[name=repeat]").value = "suficiente";
  document.querySelector("[data-testid=password-cancel]").click();
  assert.equal(form.hidden, true);
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
  assert.equal(form.querySelector("[name=password]").value, "");
  document.body.innerHTML = recoveryPasswordHtml({ hasPassword: false });
  assert.equal(document.querySelector("[data-testid=password-open]").textContent.trim(), "Crear contraseña");
  win.happyDOM.close();
});

test("si venís de recuperar la contraseña, el formulario ya está abierto", () => {
  const win = installDom();
  markPasswordRecovery();
  document.body.innerHTML = recoveryPasswordHtml();
  bindPasswordForm(document.body, async () => {});
  const form = document.querySelector("[data-testid=password-form]");
  assert.equal(form.hidden, false);
  assert.equal(document.querySelector("[data-testid=password-open]").getAttribute("aria-expanded"), "true");
  assert.match(form.querySelector(".fine").textContent, /contraseña nueva/);
  clearPasswordRecovery();
  win.happyDOM.close();
});

test("al guardar la contraseña se cierra el formulario", async () => {
  const win = installDom();
  document.body.innerHTML = recoveryPasswordHtml({ open: true });
  let resolveReady;
  const ready = new Promise((resolve) => { resolveReady = resolve; });
  bindPasswordForm(document.body, async () => { resolveReady("ok"); });
  const form = document.querySelector("[data-testid=password-form]");
  assert.equal(form.hidden, false);
  form.querySelector("[name=password]").value = "suficiente";
  form.querySelector("[name=repeat]").value = "suficiente";
  form.querySelector("button[type=submit]").click();
  const result = await Promise.race([
    ready,
    new Promise((_, reject) => setTimeout(() => reject(new Error("no se terminó de guardar la contraseña")), 1000)),
  ]);
  assert.equal(result, "ok");
  assert.equal(form.hidden, true);
  win.happyDOM.close();
});

// Evita que bindAuth quede sin usar en el árbol de tests.
test("bindAuth conecta las pestañas de Entrar y Creá tu cuenta", () => {
  const win = installDom();
  document.body.innerHTML = authBoxHtml({ mode: "login" });
  bindAuth(document.body, async () => {});
  document.querySelector("[data-testid=auth-tab-signup]").click();
  assert.equal(document.querySelector("[data-auth-panel=signup]").hidden, false);
  win.happyDOM.close();
});

test("los campos de contraseña tienen un ojito para mostrarlas y ocultarlas", () => {
  const win = installDom();
  document.body.innerHTML = authBoxHtml({ mode: "signup" });
  bindAuth(document.body, async () => {});
  const signup = document.querySelector("[data-auth-panel=signup]");
  const password = signup.querySelector("input[name=password]");
  const repeat = signup.querySelector("input[name=repeat]");
  const toggles = signup.querySelectorAll("[data-password-toggle]");
  assert.equal(toggles.length, 2, "contraseña y repetir, cada una con su ojo");
  assert.equal(password.type, "password");
  assert.equal(repeat.type, "password");
  assert.equal(toggles[0].type, "button");
  assert.equal(toggles[0].getAttribute("aria-label"), "Mostrar contraseña");
  password.value = "secreto12";
  repeat.value = "secreto12";
  let submitted = false;
  signup.addEventListener("submit", (event) => { event.preventDefault(); submitted = true; });
  toggles[0].click();
  assert.equal(password.type, "text");
  assert.equal(repeat.type, "password", "cada ojo funciona por su cuenta");
  assert.equal(toggles[0].getAttribute("aria-label"), "Ocultar contraseña");
  assert.equal(toggles[0].getAttribute("aria-pressed"), "true");
  assert.equal(submitted, false, "el ojo no tiene que enviar el formulario");
  toggles[0].click();
  assert.equal(password.type, "password");
  assert.equal(toggles[0].getAttribute("aria-label"), "Mostrar contraseña");

  const login = document.querySelector("[data-auth-panel=login]");
  assert.equal(login.querySelectorAll("[data-password-toggle]").length, 1);
  document.body.innerHTML = recoveryPasswordHtml();
  bindPasswordForm(document.body, async () => {});
  const form = document.querySelector("[data-testid=password-form]");
  assert.equal(form.querySelectorAll("[data-password-toggle]").length, 2);
  const neu = form.querySelector("input[name=password]");
  form.querySelector("[data-password-toggle]").click();
  assert.equal(neu.type, "text");
  win.happyDOM.close();
});

test("si el mail no tiene un dominio válido, muestra un aviso y no envía el formulario", () => {
  const win = installDom();
  document.body.innerHTML = authBoxHtml({ mode: "signup" });
  bindAuth(document.body, async () => {});
  const form = document.querySelector("[data-testid=auth-signup]");
  form.querySelector("[name=email]").value = "lavallealquila@gmailcom";
  form.querySelector("[name=password]").value = "suficiente";
  form.querySelector("[name=repeat]").value = "suficiente";
  form.querySelector("button[type=submit]").click();
  const error = form.querySelector("[data-email-error]");
  assert.equal(error.hidden, false);
  assert.match(error.textContent, /Ese mail no es válido/);
  assert.match(error.textContent, /lavallealquila@gmail\.com/);
  assert.equal(form.querySelector("[name=email]").getAttribute("aria-invalid"), "true");
  assert.equal(document.querySelector("[data-testid=auth-check-email]").hidden, true, "no tiene que pasar al aviso de mail enviado");
  win.happyDOM.close();
});

test("en Yo el WhatsApp del perfil no es obligatorio y avisa que hace falta para publicar", async () => {
  const win = installDom();
  const api = await import("../src/api.js");
  const session = await api.signInDemo(api.DEMO_LOGIN[0].id);
  const { renderAccount } = await import("../src/pages/account.js");
  const view = document.createElement("div");
  document.body.append(view);
  await renderAccount(view, { parts: ["cuenta"], params: new URLSearchParams(), name: "account" }, session);
  const input = view.querySelector("[data-testid=profile-whatsapp]");
  assert.ok(input);
  assert.equal(input.required, false);
  assert.equal(input.hasAttribute("required"), false);
  const hint = view.querySelector("[data-testid=profile-whatsapp-hint]");
  assert.match(hint.textContent, /Se va a guardar como \+54 9 261/);
  assert.ok(hint.querySelector("a[href^='https://wa.me/']"));
  input.value = "";
  input.dispatchEvent(new win.Event("input", { bubbles: true }));
  assert.match(hint.textContent, /Lo vas a necesitar para publicar/);
  win.happyDOM.close();
});
