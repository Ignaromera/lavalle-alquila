/** Flechas del teclado para un control segmentado (role="radiogroup"). */
export function bindRadioGroup(group) {
  if (!group) return;
  group.addEventListener("keydown", (event) => {
    const key = event.key;
    if (key !== "ArrowRight" && key !== "ArrowLeft" && key !== "ArrowDown" && key !== "ArrowUp") return;
    const items = [...group.querySelectorAll("[role=radio]")];
    const index = items.indexOf(document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    const dir = key === "ArrowRight" || key === "ArrowDown" ? 1 : -1;
    const next = items[(index + dir + items.length) % items.length];
    next.focus();
    if (next.tagName === "BUTTON") next.click();
  });
}
