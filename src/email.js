/** Validación de mails de contacto e ingreso, más sugerencias para errores típicos. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;

const DOMAIN_TYPOS = {
  "gmailcom": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmial.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gnail.com": "gmail.com",
  "hotmailcom": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "hotmail.co": "hotmail.com",
  "hotmial.com": "hotmail.com",
  "outlookcom": "outlook.com",
  "outlook.con": "outlook.com",
  "yahoocom": "yahoo.com",
  "yahoo.con": "yahoo.com",
  "icloudcom": "icloud.com",
  "icloud.con": "icloud.com",
};

const GLUED_PROVIDER = /^(gmail|hotmail|outlook|yahoo|icloud|live|msn)(com|com\.ar|es|net)$/i;

export function isValidEmail(value) {
  const email = String(value || "").trim();
  if (!email || /\s/.test(email)) return false;
  return EMAIL_RE.test(email);
}

export function suggestEmail(value) {
  const email = String(value || "").trim();
  const at = email.lastIndexOf("@");
  if (at < 1 || at === email.length - 1) return null;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const fixed = fixDomain(domain);
  if (!fixed || fixed.toLowerCase() === domain.toLowerCase()) return null;
  const suggestion = `${local}@${fixed}`;
  return isValidEmail(suggestion) ? suggestion : null;
}

function fixDomain(domain) {
  const lower = domain.toLowerCase();
  if (DOMAIN_TYPOS[lower]) return DOMAIN_TYPOS[lower];
  const glued = lower.match(GLUED_PROVIDER);
  if (glued) return `${glued[1]}.${glued[2]}`;
  if (lower.endsWith(".con") && lower.length > 4) return `${lower.slice(0, -4)}.com`;
  return null;
}

export function emailErrorMessage(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "Escribí tu mail.";
  const suggestion = suggestEmail(trimmed);
  if (suggestion) return `Ese mail no es válido. ¿Quisiste decir ${suggestion}?`;
  return "Ese mail no es válido. Revisalo (por ejemplo: nombre@gmail.com)";
}

function errorBox(input) {
  return input.closest(".field")?.querySelector("[data-email-error]");
}

function isOptionalEmpty(input) {
  return input.hasAttribute("data-email-optional") && !String(input.value || "").trim();
}

export function showEmailError(input) {
  if (isOptionalEmpty(input)) {
    clearEmailError(input);
    return;
  }
  const box = errorBox(input);
  const msg = emailErrorMessage(input.value);
  if (box) {
    box.textContent = msg;
    box.hidden = false;
  }
  input.setAttribute("aria-invalid", "true");
}

export function clearEmailError(input) {
  const box = errorBox(input);
  if (box) {
    box.textContent = "";
    box.hidden = true;
  }
  input.removeAttribute("aria-invalid");
}

export function bindEmailFields(root) {
  if (!root) return;
  root.querySelectorAll("[data-email-input]").forEach((input) => {
    input.addEventListener("blur", () => {
      if (isOptionalEmpty(input)) {
        clearEmailError(input);
        return;
      }
      if (String(input.value || "").trim()) {
        if (isValidEmail(input.value)) clearEmailError(input);
        else showEmailError(input);
      }
    });
    input.addEventListener("input", () => {
      if (input.getAttribute("aria-invalid") !== "true") return;
      if (isOptionalEmpty(input) || isValidEmail(input.value)) clearEmailError(input);
    });
  });
}

/** Devuelve true si todos los mails del formulario están bien. Si no, muestra el aviso y enfoca el primero. */
export function validateEmailFields(root) {
  let ok = true;
  let first = null;
  root.querySelectorAll("[data-email-input]").forEach((input) => {
    if (isOptionalEmpty(input) || isValidEmail(input.value)) {
      clearEmailError(input);
      return;
    }
    showEmailError(input);
    ok = false;
    first ||= input;
  });
  first?.focus?.();
  return ok;
}
