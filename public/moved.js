// The site had other addresses before this one. A visitor at one of them is taken to the same page at the address of today.

const FORMER = ["doom.anahatmudgal.com", "doom-lang.pages.dev"];

/** Leads on only once the address of today answers with this site, so that nobody lands where the site is not yet. */
export function moved() {
  if (!FORMER.includes(location.hostname)) return;
  // Every page names the site in the picture for previews, also the page for what is not there.
  const named = document.querySelector('meta[property="og:image"]');
  const home = named && new URL(named.content).origin;
  if (!home || home === location.origin) return;
  const probe = new Image();
  probe.onload = () => location.replace(home + location.pathname + location.search + location.hash);
  probe.src = home + "/assets/logo.svg";
}
