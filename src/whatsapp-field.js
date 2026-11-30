import { esc, formatWhatsapp, isWhatsapp, normalizeWhatsapp, waLink, WHATSAPP_ERROR } from "./format.js";

function hintFor(input) {
  const field = input.closest(".field") || input.parentElement;
  let box = field?.querySelector("[data-wa-hint]");
  if (!box) {
    box = document.createElement("span");
    box.className = "fine wa-hint";
    box.setAttribute("data-wa-hint", "");
    input.insertAdjacentElement("afterend", box);
  }
  if (box.dataset.waEmpty == null) {
    box.dataset.waEmpty = box.getAttribute("data-wa-empty") || box.textContent.trim();
  }
  return box;
}

function renderHint(input, box) {
  const raw = String(input.value || "");
  if (!raw.trim()) {
    input.removeAttribute("aria-invalid");
    box.classList.remove("is-bad");
    box.innerHTML = esc(box.dataset.waEmpty || "");
    return;
  }
  const phone = normalizeWhatsapp(raw);
  if (!isWhatsapp(phone)) {
    input.setAttribute("aria-invalid", "true");
    box.classList.add("is-bad");
    box.textContent = WHATSAPP_ERROR;
    return;
  }
  input.removeAttribute("aria-invalid");
  box.classList.remove("is-bad");
  const pretty = formatWhatsapp(phone);
  box.innerHTML = `Se va a guardar como ${esc(pretty)} <a href="${esc(waLink(phone))}" target="_blank" rel="noopener noreferrer">Probar en WhatsApp</a>`;
}

/** En cada campo WhatsApp, muestra el número normalizado y un link para probarlo. */
export function bindWhatsappFields(root) {
  if (!root) return;
  root.querySelectorAll("input[name=whatsapp]").forEach((input) => {
    const box = hintFor(input);
    const update = () => renderHint(input, box);
    input.addEventListener("input", update);
    input.addEventListener("blur", update);
    update();
  });
}
