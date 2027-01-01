// The form above the built-in functions and the error codes. Its state is in the address, so a filtered list can be shared.
//
// An item (`data-item`) is shown if it has the chosen value for each choice of the form, as `data-<name>`, and every word that
// was typed. A row of the index (`data-row`) is shown like its item and is not counted.

export function start(form) {
  const items = [...document.querySelectorAll("[data-item]")];
  const groups = [...document.querySelectorAll("[data-group]")];
  const nothing = document.querySelector(".nothing");
  const count = form.querySelector("output");
  const clear = form.querySelector("[type=reset]");
  const names = [...new Set([...form.elements].map((field) => field.name).filter(Boolean))];
  const total = items.filter((item) => !("row" in item.dataset)).length;
  let words, later;

  /** What an item says, in small letters. It is read once, when somebody types. */
  const read = () => (words ??= new Map(items.map((item) => [item, `${item.id} ${item.dataset.words ?? ""} ${item.textContent}`.toLowerCase()])));

  function apply() {
    const chosen = names.map((name) => [name, form.elements[name].value.trim()]).filter(([, value]) => value);
    const typed = form.elements.find.value.toLowerCase().split(/\s+/).filter(Boolean);
    const choices = chosen.filter(([name]) => name !== "find");
    let shown = 0;
    for (const item of items) {
      const fits = choices.every(([name, value]) => item.dataset[name] === value) && typed.every((word) => read().get(item).includes(word));
      item.hidden = !fits;
      if (fits && !("row" in item.dataset)) shown++;
    }
    for (const group of groups) group.hidden = !group.querySelector("[data-item]:not([hidden])");
    nothing.hidden = shown > 0;
    clear.hidden = !chosen.length;
    const word = total === 1 ? form.dataset.one : form.dataset.many;
    count.textContent = chosen.length ? `${shown} of ${total} ${word}` : `${total} ${word}`;
    clearTimeout(later);
    later = setTimeout(remember, 250, chosen);
  }

  /** Browsers allow only so many changes of the address, so it follows when the typing pauses. */
  function remember(chosen) {
    const address = new URL(location.href);
    for (const name of names) address.searchParams.delete(name);
    for (const [name, value] of chosen) address.searchParams.set(name, value);
    if (address.href !== location.href) history.replaceState(history.state, "", address);
  }

  /** A link to an item that is filtered out shows the whole list again. */
  function reveal() {
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!target?.closest("[hidden]")) return;
    form.reset();
    apply();
    target.scrollIntoView();
  }

  const wanted = new URLSearchParams(location.search);
  for (const name of names) if (wanted.has(name)) form.elements[name].value = wanted.get(name);
  let waiting;
  form.addEventListener("input", (event) => {
    clearTimeout(waiting);
    // Letters come quickly, and one answer for a few of them is enough.
    waiting = setTimeout(apply, event.target.name === "find" ? 60 : 0);
  });
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("reset", () => setTimeout(apply));
  nothing.querySelector("button").addEventListener("click", () => {
    form.reset();
    form.elements.find.focus();
  });
  addEventListener("hashchange", reveal);
  apply();
  reveal();
}
