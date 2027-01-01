// The search of the documentation: over the names of pages, headings, functions, codes and recipes first, and then over the
// words below them. The index is made by search.py. Everything happens in the browser.

import { inscribe } from "./runes.js";

const ROOT = new URL(".", import.meta.url);
// The same order as KINDS in search.py: name, how much it is worth where two results are alike, and what one of them is called.
const KINDS = [
  { id: "guide", many: "Guides", worth: 20 },
  { id: "function", many: "Built-ins", worth: 34 },
  { id: "code", many: "Error codes", worth: 30 },
  { id: "recipe", many: "Recipes", worth: 26 },
  { id: "spec", many: "Specification", worth: 0 },
];
const TRIES = ["db.query", "B035", "requires", "log in", "api key", "sql injection"];
const SHORT = 4; // results of a kind while all kinds are shown
const LONG = 60;

let index = null;
let loading = null;

/** Fetches the index: the names first, because they answer most searches, and the texts right behind them. */
export function fetched() {
  const get = async (name) => {
    const answer = await fetch(new URL(`search/${name}.json`, ROOT));
    if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
    return answer.json();
  };
  loading ??= (async () => {
    const texts = get("texts");
    texts.catch(() => {});
    const { pages, names } = await get("names");
    index = {
      pages,
      entries: names.map(([kind, name, page, id, also]) => ({ kind, name, page, id, says: also, low: name.toLowerCase(), also: also.toLowerCase(), text: "", lowText: "" })),
    };
    const rest = texts.then((all) => {
      index.entries.forEach((entry, i) => {
        entry.text = all[i];
        entry.lowText = all[i].toLowerCase();
      });
      index.whole = true;
      index.words = null;
    });
    return { rest };
  })();
  loading.catch(() => (loading = null));
  return loading;
}

const LETTER = /[\p{L}\p{N}_]/u;

/** How often `term` begins a word of `text`, up to five times, and how often it is a whole word. */
function counts(text, term) {
  let begins = 0, whole = 0, inside = 0;
  for (let at = text.indexOf(term); at >= 0 && begins < 5; at = text.indexOf(term, at + term.length)) {
    if (at > 0 && LETTER.test(text[at - 1])) { inside = 1; continue; }
    begins++;
    if (!LETTER.test(text[at + term.length] ?? " ")) whole++;
  }
  return { begins, whole, inside };
}

/** What one word of the question is worth in one entry, or 0 if it is not there. */
function worth(entry, term) {
  let points = 0;
  if (entry.low === term) points = 1000;
  else if (entry.low.startsWith(term)) points = 420;
  else {
    const { begins, whole } = counts(entry.low, term);
    if (whole) points = 460;
    else if (begins) points = 300;
    else if (term.length > 2 && entry.low.includes(term)) points = 120;
  }
  if (!points && entry.also) {
    const { begins, whole } = counts(entry.also, term);
    points = whole ? 260 : begins ? 130 : 0;
  }
  const { begins, whole, inside } = counts(entry.lowText, term);
  return points + whole * 14 + begins * 8 + (inside && term.length > 3 ? 4 : 0);
}

/** How many letters have to change, be added, left out or swapped to make one word from the other. Stops above `most`. */
function apart(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before = [], last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
      least = Math.min(least, row[j]);
    }
    if (least > most) return most + 1;
    [before, last] = [last, row];
  }
  return last[b.length];
}

/** The word of the index that somebody probably meant. */
function meant(term) {
  const most = term.length < 4 ? 0 : term.length < 8 ? 1 : 2;
  if (!most) return null;
  if (!index.words) {
    index.words = new Map();
    const add = (text, points) => {
      for (const word of text.match(/[\p{L}\p{N}_.]{3,}/gu) ?? []) {
        const plain = word.replace(/^\.+|\.+$/g, "");
        index.words.set(plain, (index.words.get(plain) ?? 0) + points);
      }
    };
    for (const entry of index.entries) {
      add(entry.low, 50);
      add(entry.also, 20);
      add(entry.lowText, 1);
    }
  }
  let best = null, least = Infinity;
  for (const [word, seen] of index.words) {
    // Whoever is still typing has only the beginning of the word.
    const begun = word.length > term.length ? apart(term, word.slice(0, term.length), most) + 0.5 : Infinity;
    const far = Math.min(apart(term, word, most), begun);
    if (far > most + 0.5) continue;
    const points = far - Math.min(0.45, Math.log2(seen + 1) / 20);
    if (points < least) [best, least] = [word, points];
  }
  return best;
}

/** The words of a question. `db.query("...")` means `db.query`, and `b35` means B035. */
export function terms(question) {
  return question.toLowerCase().trim().split(/\s+/).map((word) => word.replace(/[([{].*$/, "").replace(/^[^\p{L}\p{N}_#]+|[^\p{L}\p{N}_+#.]+$/gu, ""))
    .map((word) => word.replace(/^([bjr])(\d{1,3})$/, (_, phase, number) => (number.length < 3 && !number.startsWith("0") ? phase + number.padStart(3, "0") : word))).filter(Boolean);
}

/** The entries that answer a question, best first, and what had to be changed in it to find any. */
export function find(question) {
  let asked = terms(question);
  const swapped = [];
  asked = asked.map((term) => {
    if (index.entries.some((entry) => entry.low.includes(term) || entry.also.includes(term) || entry.lowText.includes(term))) return term;
    const better = index.whole ? meant(term) : null;
    if (better) swapped.push([term, better]);
    return better ?? term;
  });
  const phrase = asked.join(" ");
  const score = (entry, needAll) => {
    let points = 0;
    for (const term of asked) {
      const part = worth(entry, term);
      if (!part && needAll) return 0;
      points += part;
    }
    if (!points) return 0;
    if (entry.low === phrase) points += 2000;
    else if (asked.length > 1 && entry.low.includes(phrase)) points += 500;
    else if (asked.length > 1 && entry.lowText.includes(phrase)) points += 90;
    return points + KINDS[entry.kind].worth;
  };
  const search = (needAll) => index.entries.map((entry) => [score(entry, needAll), entry]).filter(([points]) => points > 0).sort((a, b) => b[0] - a[0]);
  let hits = asked.length ? search(true) : [];
  const loose = !hits.length && asked.length > 1;
  if (loose) hits = search(false);
  return { asked, hits, swapped, loose: loose && hits.length > 0 };
}

const element = (name, className, ...inside) => {
  const made = document.createElement(name);
  if (className) made.className = className;
  made.append(...inside);
  return made;
};
const button = (className, text, press) => {
  const made = element("button", className, text);
  made.type = "button";
  made.addEventListener("click", press);
  return made;
};

/** A text with the words of the question marked. Built from text nodes, so nothing in it is read as markup. */
function marked(text, asked) {
  const low = text.toLowerCase();
  const out = [];
  let at = 0;
  while (at < text.length) {
    let next = -1, long = 0;
    for (const term of asked) {
      let found = low.indexOf(term, at);
      // Inside of a word a short term would only be noise.
      while (found > 0 && term.length < 4 && LETTER.test(low[found - 1])) found = low.indexOf(term, found + 1);
      if (found >= 0 && (next < 0 || found < next || (found === next && term.length > long))) [next, long] = [found, term.length];
    }
    if (next < 0) break;
    out.push(text.slice(at, next), element("mark", "", text.slice(next, next + long)));
    at = next + long;
  }
  return [...out, text.slice(at)];
}

/** The piece of the text around the place with the most words of the question. */
function piece(entry, asked) {
  const WIDE = 150;
  const together = asked.length > 1 && entry.lowText.includes(asked.join(" "));
  const places = (together ? [asked.join(" ")] : asked).map((term) => {
    let at = entry.lowText.indexOf(term);
    while (at > 0 && LETTER.test(entry.lowText[at - 1]) && entry.lowText.indexOf(term, at + 1) >= 0) at = entry.lowText.indexOf(term, at + 1);
    return at;
  }).filter((at) => at >= 0);
  if (!places.length) return entry.text.slice(0, WIDE);
  const crowd = (at) => places.filter((other) => other >= at && other < at + WIDE).length;
  const best = places.reduce((a, b) => (crowd(b) > crowd(a) ? b : a));
  let from = Math.max(0, best - 45);
  if (from) from = entry.text.indexOf(" ", from) + 1;
  return (from ? "… " : "") + entry.text.slice(from, from + WIDE);
}

let boxes = 0;

/** Makes a field with its label into a search. In a dialog, `leave` is called with the result that somebody goes to, and
 *  without one when somebody gives up. */
function build(box, leave) {
  const id = `search-${++boxes}`;
  const input = box.querySelector("input");
  const kinds = element("div", "kinds");
  const found = element("div", "found");
  const status = element("p", "hide");
  const list = element("div", "");
  const rest = element("div", "");
  let kind = null;
  let hits = [];
  let at = 0;

  Object.entries({ role: "combobox", "aria-expanded": "false", "aria-controls": id, "aria-autocomplete": "list", enterkeyhint: "go" }).forEach(([k, v]) => input.setAttribute(k, v));
  kinds.setAttribute("role", "group");
  kinds.setAttribute("aria-label", "Show only");
  status.setAttribute("role", "status");
  list.id = id;
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", "Results");
  // The page shows the beginning of the search before this module is there.
  box.querySelector(".found")?.remove();
  found.append(list, rest);
  box.append(kinds, status, found);

  const choices = [[null, "All"], ...KINDS.map((k, i) => [i, k.many])].map(([value, text]) => {
    const chip = button("chip", text, () => {
      kind = kind === value ? null : value;
      show();
      input.focus();
    });
    kinds.append(chip);
    return [value, chip];
  });

  /** The question and the kind are in the address, so a search can be sent to somebody. Browsers allow only so many changes
   *  of the address, so it follows when the typing pauses. */
  let later;
  function remember() {
    clearTimeout(later);
    later = setTimeout(address, 250);
  }
  function address() {
    clearTimeout(later);
    const to = new URL(location.href);
    const question = input.value.trim();
    for (const [name, value] of [["q", question], ["kind", question && kind !== null ? KINDS[kind].id : ""]]) {
      if (value) to.searchParams.set(name, value);
      else to.searchParams.delete(name);
    }
    if (to.href !== location.href) history.replaceState(history.state, "", to);
  }

  function point(to) {
    hits[at]?.setAttribute("aria-selected", "false");
    at = to;
    const hit = hits[at];
    if (!hit) return input.removeAttribute("aria-activedescendant");
    hit.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", hit.id);
    const [box_, own] = [found.getBoundingClientRect(), hit.getBoundingClientRect()];
    if (own.top < box_.top + 30) found.scrollTop -= box_.top + 40 - own.top;
    else if (own.bottom > box_.bottom) found.scrollTop += own.bottom - box_.bottom + 8;
  }

  function hit(entry, asked) {
    const [page, title] = index.pages[entry.page];
    const title_ = element("b", "", ...marked(entry.name, asked));
    const made = element("a", `hit${entry.kind === 1 || entry.kind === 2 ? " exact-name" : ""}`, title_);
    // A code says nothing by itself, so its meaning stands beside it.
    const beside = entry.kind === 2 && entry.says ? entry.says : entry.name === title ? "" : KINDS[entry.kind].many === title ? "" : title;
    if (beside) made.append(element("i", "", beside));
    const line = piece(entry, asked);
    if (line) made.append(element("span", "", ...marked(line, asked)));
    made.href = new URL(`docs/${page}${entry.id ? `#${entry.id}` : ""}`, ROOT);
    made.addEventListener("click", (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      // So that the way back leads to these results.
      address();
      leave?.(made);
    });
    return made;
  }

  /** Something in the list that the arrow keys reach. */
  function option(made) {
    made.id = `${id}-${hits.length}`;
    made.tabIndex = -1;
    made.setAttribute("role", "option");
    made.setAttribute("aria-selected", "false");
    hits.push(made);
    return made;
  }

  const help = () => {
    const links = [["docs/", "All pages"], ["docs/functions", "Built-in functions"], ["docs/errors", "Error codes"], ["docs/questions", "Questions"]];
    return element("ul", "plain", ...links.map(([to, text]) => {
      const link = element("a", "", text);
      link.href = new URL(to, ROOT);
      return element("li", "", link);
    }));
  };
  const tries = () => element("div", "tries", ...TRIES.map((text) => button("chip", text, () => {
    input.value = text;
    show();
    input.focus();
  })));

  function show() {
    for (const [value, chip] of choices) chip.setAttribute("aria-pressed", String(value === kind));
    remember();
    hits = [];
    at = 0;
    const question = input.value.trim();
    input.setAttribute("aria-expanded", String(Boolean(question)));
    kinds.hidden = !question;
    list.replaceChildren();
    rest.replaceChildren();
    status.textContent = "";
    if (!question) {
      input.removeAttribute("aria-activedescendant");
      rest.append(element("p", "told", "Try one of these:"), tries());
      return;
    }
    if (!index) {
      rest.append(element("p", "told", "Loading the index …"));
      return;
    }
    const { asked, hits: answers, swapped, loose } = find(question);
    const shown = kind === null ? answers : answers.filter(([, entry]) => entry.kind === kind);
    if (!shown.length) return empty(question, answers.length);
    if (swapped.length) list.before(note(element("p", "told", "Nothing has ", ...swapped.flatMap(([was, now], i) => [i ? ", " : "", element("b", "", was), ". This is for ", element("b", "", now)]), ".")));
    else if (loose) list.before(note(element("p", "told", "Nothing has all of these words. These have some of them.")));
    else note(null);
    // The kinds stand in the order of their best results.
    const groups = new Map();
    for (const [, entry] of shown) groups.set(entry.kind, [...(groups.get(entry.kind) ?? []), entry]);
    for (const [which, entries] of groups) {
      const few = entries.slice(0, kind === null ? SHORT : LONG);
      const group = element("div", "", element("span", "kind", KINDS[which].many), ...few.map((entry) => option(hit(entry, asked))));
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", KINDS[which].many);
      if (entries.length > few.length && kind === null) group.append(option(button("hit more", `All ${entries.length} in ${KINDS[which].many}`, () => { kind = which; show(); input.focus(); })));
      list.append(group);
    }
    found.scrollTop = 0;
    status.textContent = `${shown.length} ${shown.length === 1 ? "result" : "results"}`;
    point(0);
  }

  let noted = null;
  function note(line) {
    noted?.remove();
    noted = line;
    return line;
  }

  function empty(question, elsewhere) {
    note(null);
    status.textContent = "No results";
    input.removeAttribute("aria-activedescendant");
    const line = element("p", "told", "Nothing found for ", element("b", "", question), kind === null ? "." : ` under ${KINDS[kind].many}.`);
    rest.append(line);
    if (elsewhere) rest.append(element("p", "told", button("chip", `Show ${elsewhere} in everything else`, () => { kind = null; show(); input.focus(); })));
    else rest.append(element("p", "told", "Fewer or shorter words find more. Or look here:"), help());
  }

  let waiting = 0;
  input.addEventListener("input", () => {
    cancelAnimationFrame(waiting);
    waiting = requestAnimationFrame(show);
  });
  input.addEventListener("keydown", (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && hits.length) {
      event.preventDefault();
      point((at + step + hits.length) % hits.length);
    } else if (event.key === "Enter" && hits[at]) {
      event.preventDefault();
      hits[at].dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: event.ctrlKey, metaKey: event.metaKey }));
    } else if (event.key === "Escape" && (leave || input.value)) {
      // A browser would only empty the field first, and close the dialog the second time.
      event.preventDefault();
      if (leave) return leave();
      input.value = "";
      show();
    }
  });

  async function load() {
    try {
      const { rest: texts } = await fetched();
      show();
      await texts;
      show();
    } catch {
      loading = null;
      list.replaceChildren();
      rest.replaceChildren(element("p", "told", "The index of the search did not load. ", button("chip", "Try again", load)));
    }
  }
  return {
    input,
    begin() {
      const wanted = new URLSearchParams(location.search);
      if (wanted.has("q")) input.value = wanted.get("q");
      const which = KINDS.findIndex((k) => k.id === wanted.get("kind"));
      kind = which < 0 ? null : which;
      show();
      load();
    },
    /** Takes the question out of the address again. */
    end() {
      input.value = "";
      kind = null;
      address();
    },
    show,
  };
}

/** The search of a page that has it in its text. The index waits until somebody types or comes with a question. */
export function settle(box) {
  const search = build(box, null);
  const early = search.input.value || new URLSearchParams(location.search).has("q");
  if (early) search.begin();
  else {
    search.show();
    search.input.addEventListener("focus", () => search.begin(), { once: true });
    if (document.activeElement === search.input) search.begin();
  }
}

let dialog = null;

/** The search as a dialog, over any other page. */
export function open() {
  if (!dialog) {
    const field = element("div", "search");
    field.innerHTML = '<label class="find"><span class="hide">Search the documentation</span><input type="search" placeholder="Search the docs" autocomplete="off" autocapitalize="off" spellcheck="false"></label>';
    field.firstChild.prepend(document.querySelector("#seek .icon").cloneNode(true));
    const box = element("dialog", "finder", field, button("shut", "Close", () => box.close()));
    box.setAttribute("aria-label", "Search the documentation");
    box.dataset.runes = "ask and the machine will answer";
    const search = build(field, (link) => {
      if (link && link.pathname !== location.pathname) return;
      // The question has to be out of the address first, or the browser would load this page again to go to a heading in it.
      search.end();
      box.close();
    });
    const keys = element("p", "keys");
    keys.innerHTML = "<span><kbd>↑</kbd><kbd>↓</kbd>choose</span><span><kbd>Enter</kbd>open</span><span><kbd>Esc</kbd>close</span>";
    field.append(keys);
    // A click beside the dialog closes it.
    box.addEventListener("pointerdown", (event) => {
      const edge = box.getBoundingClientRect();
      if (event.target === box && (event.clientX < edge.left || event.clientX > edge.right || event.clientY < edge.top || event.clientY > edge.bottom)) box.close();
    });
    box.addEventListener("close", search.end);
    document.body.append(box);
    inscribe([box]);
    dialog = { box, search };
  }
  if (dialog.box.open) return;
  dialog.box.showModal();
  dialog.search.begin();
  dialog.search.input.focus();
}
