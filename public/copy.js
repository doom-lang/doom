// Buttons that copy a text, and say whether it worked.

/** Copies when the button is pressed. `text` gives what to copy at that moment. */
export function copies(button, text, word = "Copy") {
  let back;
  button.addEventListener("click", async () => {
    let said = "Copied";
    try {
      await navigator.clipboard.writeText(text());
    } catch {
      said = "Select the text and copy it";
    }
    button.textContent = said;
    button.classList.add("done");
    clearTimeout(back);
    back = setTimeout(() => {
      button.textContent = word;
      button.classList.remove("done");
    }, 2000);
  });
}

/** Wires every button that names what it copies: `data-copy` is the id of the element with the text. */
export function wire() {
  for (const button of document.querySelectorAll("[data-copy]")) copies(button, () => document.getElementById(button.dataset.copy).textContent);
}
