// Colours for code: the same words in the editor, the examples and the guides. Gives HTML for each line.

const DOOM =
  /(\/\/.*)|("(?:[^"\\\n]|\\.)*"?)|\b(module|needs|import|fn|let|if|else|while|for|in|return|match|some|none|true|false|struct|enum|const|pub|break|continue|route|login|every(?= ")|daily(?= ")|migrate(?= ")|public|guard|shared|upload|accounts(?= (?:second_factor|mail|=>))|second_factor|open(?= =>)|fresh(?= ")|mail(?= ")|live(?= "| =>)|requires|ensures|invariant|decreases|keeps|check(?= )|(?:all|any)(?= \w+ in )|GET|POST|PUT|PATCH|DELETE|tools(?=\s+")|tool(?=\s+\w+\s+(?:public|guard)\b)|(?:json|reads|aside)(?=\s*(?:(?:json|live)\b[^=\n]*)?=>))(?!\w)|\b([A-Z]\w*)\b|\b([a-z_]\w*(?:\.\w+)?)(?=\(|\[\w+(?:\[\w+\])?\]\()|\b(\d+)\b|(=>|->|[=!<>]=|&&|\|\||\?\?|[{}()[\],;:=<>+*/%-])/g;
const KINDS = ["note", "text", "key", "type", "call", "count", "mark"];
const SHELL = /(#.*|\/\/.*)|("[^"]*"?|'[^']*'?)|(?:^|(?<=[|&;]\s*))(\s*\$?\s*)([\w./~-]+)|(?<=\s)(--?[\w-]+)|(https?:\/\/[^\s|]+)/g;
const DATA = /("(?:[^"\\]|\\.)*")(?=\s*:)|("(?:[^"\\]|\\.)*")|\b(true|false|null)\b|(-?\b\d+\b)|([{}[\],:])/g;

export function escaped(text) {
  return text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
}
const span = (kind, text) => `<span class="${kind}">${escaped(text)}</span>`;

function walk(line, pattern, paint) {
  let out = "";
  let at = 0;
  for (const match of line.matchAll(pattern)) {
    out += escaped(line.slice(at, match.index)) + paint(match);
    at = match.index + match[0].length;
  }
  return out + escaped(line.slice(at));
}

/** A text of the language: the values in it stand out, because they are what the compiler looks at. */
function woven(text) {
  let out = "";
  let at = 0;
  for (const hole of text.matchAll(/\{\{|\}\}|\{(\w+(?:\.\w+)*)\}/g)) {
    if (!hole[1]) continue;
    out += span("text", text.slice(at, hole.index)) + span("hole", hole[0]);
    at = hole.index + hole[0].length;
  }
  return out + span("text", text.slice(at));
}

/** The lines of a program. Only a long string goes on from one line to the next. */
export function doom(text) {
  let long = false;
  return text.split("\n").map((line) => {
    if (long) {
      const end = /^\s*"""/.exec(line)?.[0];
      if (!end) return woven(line);
      long = false;
      return span("text", end) + one(line.slice(end.length));
    }
    const start = /^(?!\s*\/\/)(.*)("""\s*)$/.exec(line);
    long = start !== null;
    return start ? one(start[1]) + span("text", start[2]) : one(line);
  });
}

function one(line) {
  return walk(line, DOOM, (match) => {
    const kind = KINDS[match.findIndex((group, i) => i > 0 && group !== undefined) - 1];
    return kind === "text" ? woven(match[0]) : span(kind, match[0]);
  });
}

function shell(line) {
  return walk(line, SHELL, ([all, note, text, space, word, flag]) => {
    if (note) return span("note", note);
    if (text) return span("text", text);
    if (word) return span("mark", space) + span("key", word);
    return span(flag ? "type" : "call", all);
  });
}

function data(line) {
  return walk(line, DATA, ([all, name, text, word, number]) => span(name ? "call" : text ? "text" : word ? "key" : number ? "count" : "mark", all));
}

/** Colours a block that is already on the page. What it is written in can be read off it. */
export function colour(block) {
  const text = block.textContent;
  const kind = /^(module|needs|login|route|every|daily|migrate|tools?|(pub )?fn|struct|enum|const|let|import|match|if|for) /m.test(text) ? doom : /^\s*[{["]/.test(text) && /":/.test(text) ? data : /^\s*(\$ |doom |cargo |git |curl |irm |python3? |cd |\.\/)/m.test(text) ? shell : null;
  if (kind) block.innerHTML = (kind === doom ? doom(text) : text.split("\n").map(kind)).join("\n");
}
