/**
 * Integration smoke: runs the REAL demo wiring (demo/demo.js) against the REAL
 * demo markup (demo/index.html) inside jsdom.
 *
 * The unit smoke test exercises each effect in isolation; this one catches the
 * class of bug that only shows up when they are wired together against real
 * markup — e.g. an effect silently no-oping because a call passed the target in
 * the wrong position, leaving a fixed overlay covering the page forever.
 *
 *   node scripts/demo-smoke.mjs        (expects dist/ + demo/ to exist)
 */
import { strict as assert } from "node:assert";
import { readFileSync, writeFileSync, rmSync, readdirSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";
import { setupDom } from "./env.mjs";
import { buildFiles, SITE_URL } from "./sync-demo-live.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

/* ---------------- real demo markup ---------------- */
const html = readFileSync(path.join(root, "demo", "index.html"), "utf8");
const { dom, window, errors } = setupDom(html, { verbose: false });
const doc = window.document;

// The import map must carry the /three entry + a local three build — without
// both, the WebGL section is dead on arrival. The generator rewrites each to
// a version-pinned CDN URL (asserted further down against demo_live/).
const importMapBlock = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
assert.ok(importMapBlock, "demo index.html must ship an import map");
assert.ok(
  importMapBlock[1].includes('"/dist/three/index.js"') &&
    importMapBlock[1].includes("/node_modules/three/build/three.module.js"),
  "import map must map @cosmictraveler002/anim-kit/three and the three build",
);

/* ---------------- run the real demo wiring ---------------- */
// demo.js imports the scoped specifier "@cosmictraveler002/anim-kit"; Node has
// no import maps, so rewrite it to the built bundle and execute it as a module.
const demoSrc = readFileSync(path.join(root, "demo", "demo.js"), "utf8")
  .replace('from "@cosmictraveler002/anim-kit"', 'from "../dist/index.js"')
  .replace('from "@cosmictraveler002/anim-kit/three"', 'from "../dist/three/index.js"')
  // The reel rolls and restores itself ~2s after wiring — by the time this
  // module finishes evaluating, the mounted state is already gone (jsdom
  // wiring takes seconds). Snapshot it AT the call site instead, or the
  // structure assert below races the animation.
  .replace(
    'cleanups.push(reelText("[data-reel]", { mode: "scroll", frames: 4 }));',
    `const __reel = reelText("[data-reel]", { mode: "scroll", frames: 4 });
  globalThis.__reelAtWire = {
    stamped: document.querySelector("[data-reel]")?.dataset.akReel,
    cells: document.querySelectorAll("[data-reel] .ak-reel__ch").length,
    strips: document.querySelectorAll("[data-reel] .ak-reel__strip").length,
  };
  cleanups.push(__reel);`,
  );
const tmp = path.join(here, ".tmp-demo-run.mjs");
writeFileSync(tmp, demoSrc, "utf8");

/* ---------------- geometry + markup snapshots (before wiring) ---------------- */
// jsdom reports 0 for every layout value. dragStrip only tiles when one tile
// is ≥ the viewport, so fake a 6-card / 1280px strip whose width follows its
// child count — that exercises the real seamless-loop math.
const dragTrackEl = doc.querySelector("[data-drag]");
const dragCountBefore = dragTrackEl?.children.length ?? 0;
const perCard = dragCountBefore ? 1280 / dragCountBefore : 0;
if (dragTrackEl) {
  const widthOf = () => dragTrackEl.children.length * perCard;
  Object.defineProperty(dragTrackEl, "scrollWidth", { configurable: true, get: widthOf });
  Object.defineProperty(dragTrackEl, "clientWidth", { configurable: true, get: widthOf });
  const vp = dragTrackEl.parentElement;
  if (vp) Object.defineProperty(vp, "clientWidth", { configurable: true, get: () => 1280 });
}
const marqueeTracks = [...doc.querySelectorAll("[data-marquee-track]")];
const marqueeCounts = marqueeTracks.map((t) => t.children.length);

/* ---------------- real prompt payload (GET /api/prompts) ---------------- */
// demo.js fetches the catalogue at module scope; serve the REAL payload so the
// dock renders exactly what scripts/serve.mjs ships.
const {
  PROMPT_ENTRIES,
  renderPrompt,
  classify,
  taxonomyEffects,
  promptsPayload,
  THREE_VERSION,
} = await import("../scripts/prompts.mjs");
const payload = promptsPayload();
const promptIds = new Set(PROMPT_ENTRIES.map((e) => e.id));
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  if (String(url).includes("/api/prompts")) {
    return { ok: true, status: 200, json: async () => payload };
  }
  throw new Error(`unexpected fetch: ${url}`);
};

let wiringError = null;
try {
  await import(pathToFileURL(tmp).href);
} catch (err) {
  wiringError = err;
} finally {
  rmSync(tmp, { force: true });
}

assert.equal(wiringError, null, `demo wiring threw: ${wiringError?.stack ?? wiringError}`);
assert.deepEqual(
  errors.map((e) => String(e?.message ?? e?.error?.message ?? e)),
  [],
  "demo wiring must not log errors",
);
console.log("ok  demo.js wires up against demo/index.html without errors");

/* ---------------- each effect actually did something ---------------- */
const kit = window.__animKit;
assert.ok(kit, "demo should expose window.__animKit");

// lineReveal split the hero heading (synchronous split, before the delayed tween).
assert.ok(
  doc.querySelectorAll("[data-hero-text] .ak-line").length > 0,
  "hero lineReveal should produce .ak-line masks",
);

// preloader — the positional call form against real markup must tick.
const preCounter = doc.querySelector("#preloader [data-counter]");
assert.ok(preCounter, "preloader counter element missing");
assert.equal(preCounter.textContent, "0", "preloader counter should start at 0");
await new Promise((r) => setTimeout(r, 500));
assert.notEqual(preCounter.textContent, "0", `preloader must tick (saw "${preCounter.textContent}")`);

// marquee duplicated its track for the seamless wrap.
assert.equal(
  doc.querySelector("[data-marquee-track]")?.dataset.marqueeCloned,
  "true",
  "marquee should duplicate track content",
);

// liquid buttons: direction applies per call, so the scoped call must win.
assert.equal(
  doc.querySelector('[data-liquid][data-dir="down"]')?.dataset.akLiquid,
  "down",
  "down-filling button should be stamped data-ak-liquid=down",
);
assert.equal(
  doc.querySelector("[data-liquid]:not([data-dir])")?.dataset.akLiquid,
  "up",
  "default button should be stamped data-ak-liquid=up",
);

// handles are wired and in their initial state.
assert.equal(kit.menu.isOpen(), false, "curtain menu starts closed");
assert.equal(kit.theme.current(), "light", "theme should follow <html class=\"light\">");
assert.equal(typeof kit.scroller.scrollTo, "function", "smoothScroll handle missing");
console.log("ok  lineReveal / preloader / marquee / liquid / menu / theme / smoothScroll all live");

// scroll effects registered real ScrollTriggers; drag strip a Draggable.
const lib = await import("../dist/index.js");
const dragTrack = doc.querySelector("[data-drag]");
const triggers = lib.ScrollTrigger.getAll();
assert.ok(triggers.length >= 8, `expected many ScrollTriggers, saw ${triggers.length}`);
assert.ok(lib.Draggable.get(dragTrack), "dragStrip should create a Draggable");
console.log(`ok  effects mounted — ${triggers.length} ScrollTriggers, 1 Draggable`);

// dragStrip tiled its content: one tile ≥ viewport → duplicated exactly once
// (loop distance = one whole tile, so the seam never shows).
assert.equal(
  dragTrackEl.children.length,
  dragCountBefore * 2,
  `dragStrip should duplicate content for a seamless loop (saw ${dragTrackEl.children.length}, want ${dragCountBefore * 2})`,
);
const dragLiveTweens = lib.gsap.getTweensOf(Array.from(dragTrackEl.children));
assert.ok(dragLiveTweens.length >= 1, "dragStrip rotation tweens should exist while mounted");
console.log("ok  dragStrip tiled the strip for the infinite wrap");

/* ---------------- rollText / scrambleText build their structure ------------ */
const rollMounted = doc.querySelector("[data-roll]");
assert.equal(
  rollMounted?.dataset.akRoll,
  "3",
  "rollText should stamp the row count on the demo rotator",
);
assert.ok(
  rollMounted?.querySelector("[data-ak-roll-clone]"),
  "rollText should clone the first row for the seamless wrap",
);
assert.equal(
  doc.querySelector("[data-scramble]")?.dataset.akScramble,
  "true",
  "scrambleText should stamp its target while mounted",
);
console.log("ok  rollText wrapped its rows + clone, scrambleText stamped");

// New expansion effects: dragRail stamps its track and keeps it until
// teardown; webglMedia must no-op silently under jsdom (no WebGLRenderingContext
// — it exits before any context probe, the probe itself logs a jsdom error).
// The reel's mounted state is snapshotted at its call site (see the demoSrc
// rewrite above) because its roll restores the markup mid-test.
assert.equal(
  globalThis.__reelAtWire?.stamped,
  "true",
  "reelText should stamp + split its chars when demo.js wires it",
);
assert.ok(
  (globalThis.__reelAtWire?.cells ?? 0) > 0 && (globalThis.__reelAtWire?.strips ?? 0) > 0,
  "reelText should build roll strips + cells at wiring (reel did not split)",
);
assert.equal(
  doc.querySelector("[data-rail]")?.dataset.akRail,
  "true",
  "dragRail should stamp the demo rail track",
);
// glRail drives the demo rail — jsdom has no WebGL, so the GL layer must
// mount nothing while the flat physics fallback still stamps the track.
const railStage = doc.querySelector("[data-rail]")?.parentElement;
assert.equal(
  railStage?.querySelector("canvas") ?? null,
  null,
  "jsdom has no WebGL — glRail must mount no canvas (flat rail fallback)",
);
assert.equal(
  railStage?.dataset.akGlRail,
  undefined,
  "glRail must not stamp the stage it never mounted",
);
const glCards = [...doc.querySelectorAll("[data-gl]")];
assert.ok(glCards.length >= 3, `demo should show at least 3 WebGL cards (saw ${glCards.length})`);
assert.equal(
  doc.querySelectorAll("[data-gl] canvas").length,
  0,
  "jsdom has no WebGL — webglMedia must mount nothing (plain <img> fallback)",
);
console.log("ok  reelText split, dragRail stamped, glRail + webglMedia no-oped without WebGL");

/* ---------------- copy-prompt catalogue ---------------- */
// (entries, classify, payload — imported above so the dock could fetch them)

// every effect the page advertises has a prompt behind its chip...
const pageEffects = [...doc.querySelectorAll("[data-effect]")].flatMap((el) =>
  el.dataset.effect.split(/\s+/).filter(Boolean),
);
for (const id of pageEffects) {
  assert.ok(promptIds.has(id), `no /api/prompts entry for on-page effect "${id}"`);
}
// ...and the reverse holds too: the demo page demonstrates EVERY effect in
// the catalogue — no dead prompts, each one has an on-page chip.
const chipIds = new Set(pageEffects);
for (const id of promptIds) {
  assert.ok(
    chipIds.has(id),
    `effect "${id}" has a prompt but is not demonstrated on the demo page (missing data-effect chip)`,
  );
}
// every in-page hash link resolves — a dead anchor silently "loses" a whole
// section from the nav (this once hid the entire Scroll & media cluster
// behind an href="#scroll" that pointed at nothing).
for (const a of [...doc.querySelectorAll('a[href^="#"]')]) {
  const href = a.getAttribute("href");
  if (href === "#") continue; // placeholder card links
  assert.ok(doc.querySelector(href), `nav link "${href}" points at nothing`);
}
// each prompt is a self-contained implementation guide.
for (const entry of PROMPT_ENTRIES) {
  const text = renderPrompt(entry);
  // Most effects import from the core barrel; WebGL effects come from /three.
  const pkg = entry.importsFrom ?? "@cosmictraveler002/anim-kit";
  assert.ok(
    text.includes(`import { ${entry.imports.join(", ")} } from "${pkg}"`),
    `prompt "${entry.id}" must show the import from ${pkg}`,
  );
  assert.ok(text.includes("destroy()"), `prompt "${entry.id}" must show teardown`);
  assert.ok(text.includes("## 1. Markup"), `prompt "${entry.id}" must include markup`);
  const cls = classify(entry.id);
  assert.ok(cls, `effect "${entry.id}" must be classified in the taxonomy`);
  assert.ok(
    text.includes(`**Category:** ${cls.categoryLabel} → ${cls.subcategoryLabel}`),
    `prompt "${entry.id}" must state its category`,
  );
}

/* Categorised layout: one <article data-fx> per catalogue effect, filed in
   the <section class="cat"> of its taxonomy category, sections in taxonomy
   order with the taxonomy's names — the page, the index tiles, the dock and
   the docs can never disagree about where an effect lives. */
const articles = [...doc.querySelectorAll("article[data-fx]")];
const articleIds = articles.map((a) => a.dataset.fx);
assert.equal(new Set(articleIds).size, articleIds.length, "each effect gets exactly one <article data-fx>");
assert.deepEqual(
  [...promptIds].filter((id) => !articleIds.includes(id)),
  [],
  "every catalogue effect needs its own <article data-fx> (its window renders it)",
);
assert.deepEqual(
  articleIds.filter((id) => !promptIds.has(id)),
  [],
  "no <article data-fx> without a catalogue entry",
);
for (const a of articles) {
  const sec = a.closest("section.cat[data-cat]");
  const cls = classify(a.dataset.fx);
  assert.equal(
    sec?.dataset.cat,
    cls.category,
    `effect "${a.dataset.fx}" sits in section "${sec?.dataset.cat}" but its taxonomy category is "${cls.category}"`,
  );
  assert.ok(
    a.querySelector(`[data-effect~="${a.dataset.fx}"]`),
    `article "${a.dataset.fx}" must carry its own labelled chip`,
  );
}
const catSections = [...doc.querySelectorAll("section.cat[data-cat]")];
assert.deepEqual(
  catSections.map((s) => s.dataset.cat),
  payload.categories.map((c) => c.id),
  "category sections must follow taxonomy order",
);
for (const s of catSections) {
  const cat = payload.categories.find((c) => c.id === s.dataset.cat);
  assert.equal(s.dataset.catName, cat.name, `section "${cat.id}" must use the taxonomy name`);
  assert.equal(
    s.querySelector(".cat-blurb")?.textContent.trim(),
    cat.blurb,
    `section "${cat.id}" blurb must match the taxonomy blurb`,
  );
}
const tiles = [...doc.querySelectorAll("#cat-index .cat-tile")];
assert.equal(tiles.length, payload.categories.length, "index renders one tile per category");
assert.equal(
  doc.querySelectorAll("#cat-index [data-open-fx]").length,
  PROMPT_ENTRIES.length,
  "index pills open every effect exactly once",
);
// Side rail: one group per category in taxonomy order, every effect linked
// exactly once (to its article) with an open-window button beside it.
const sideGroups = [...doc.querySelectorAll("#side-nav [data-side-cat]")];
assert.deepEqual(
  sideGroups.map((g) => g.dataset.sideCat),
  payload.categories.map((c) => c.id),
  "side rail must list the categories in taxonomy order",
);
const sideLinks = [...doc.querySelectorAll("#side-nav [data-fx-link]")];
assert.deepEqual(
  sideLinks.map((a) => a.dataset.fxLink).sort(),
  [...promptIds].sort(),
  "side rail must link every effect exactly once",
);
for (const a of sideLinks) {
  assert.equal(a.getAttribute("href"), `#fx-${a.dataset.fxLink}`, `side link "${a.dataset.fxLink}" must target its article`);
  const g = a.closest("[data-side-cat]");
  assert.equal(g.dataset.sideCat, classify(a.dataset.fxLink).category, `side link "${a.dataset.fxLink}" is filed under the wrong category`);
}
assert.equal(doc.querySelectorAll("#side-nav .side__open[data-open-fx]").length, PROMPT_ENTRIES.length, "every side link gets an open button");
assert.equal(
  doc.querySelectorAll("#cat-chips .cat-chip").length,
  payload.categories.length + 1,
  "index chips: All + one per category",
);
assert.ok(doc.getElementById("fx-window")?.hasAttribute("hidden"), "effect window starts hidden");
assert.equal(typeof kit.openFxWindow, "function", "effect window opener exposed");
console.log(`ok  layout — ${catSections.length} category sections, ${articles.length} effect articles, index + window wired`);

/* Prompt hygiene: every selector a prompt's usage initialises must exist in
   that prompt's own markup — otherwise the copy-paste index.html silently
   no-ops for that call. */
for (const entry of PROMPT_ENTRIES) {
  const box = doc.createElement("div");
  box.innerHTML = entry.markup;
  const sels = [...entry.usage.matchAll(/["']((?:[.#[]|[a-z]+[.[])[^"']*)["']/g)]
    .map((m) => m[1])
    .filter((s) => !/^#[0-9a-f]{3,8}$/i.test(s)); // colours, not selectors
  for (const sel of sels) {
    let hit = null;
    try {
      hit = box.querySelector(sel);
    } catch {
      continue; // not a selector (e.g. a CSS value string)
    }
    assert.ok(hit, `prompt "${entry.id}": usage targets ${sel} but its markup has no such element`);
  }
}
console.log("ok  prompt hygiene — every usage selector exists in its own markup");

/* Taxonomy: exactly one home per effect, no ghosts, payload mirrors it. */
const treeEffects = taxonomyEffects();
assert.equal(
  new Set(treeEffects).size,
  treeEffects.length,
  "an effect may sit in only one subcategory",
);
assert.deepEqual(
  [...promptIds].filter((id) => !treeEffects.includes(id)),
  [],
  "every catalogue entry must be classified",
);
assert.deepEqual(
  treeEffects.filter((id) => !promptIds.has(id)),
  [],
  "taxonomy must not reference unknown effects",
);
assert.equal(payload.count, PROMPT_ENTRIES.length, "payload count must match");
assert.ok(payload.categories.length >= 8, "payload should ship the category tree");
for (const p of payload.prompts) {
  assert.ok(p.category && p.categoryLabel, `payload entry "${p.id}" must carry its category`);
  assert.ok(p.subcategory && p.subcategoryLabel, `payload entry "${p.id}" must carry its subcategory`);
}
// the README documents the same tree (docs must not drift from the payload).
const readme = readFileSync(path.join(root, "README.md"), "utf8");
assert.ok(readme.includes("## Effect categories"), "README must document the effect categories");
for (const cat of payload.categories) {
  assert.ok(readme.includes(`| ${cat.name} |`), `README must list category "${cat.name}"`);
  for (const sub of cat.subcategories) {
    assert.ok(readme.includes(`| ${sub.name} |`), `README must list subcategory "${sub.name}"`);
  }
}
// The developer docs page (demo/docs.html) renders from this payload — ship
// the fields it needs, and keep every CDN pin on the release version (a
// drifted pin 404s for every reader who copies it).
assert.ok(payload.version, "payload must ship the CDN version");
assert.equal(
  payload.version,
  JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version,
  "CDN_VERSION must match package.json (bump both together on release)",
);
for (const p of payload.prompts) {
  assert.ok(Array.isArray(p.imports) && p.imports.length, `payload "${p.id}" must ship imports`);
  assert.ok(p.markup && p.usage, `payload "${p.id}" must ship markup + usage for the docs page`);
  assert.ok(p.text.includes(`@${payload.version}`), `prompt "${p.id}" must pin @${payload.version}`);
}
// The WebGL entry imports from the /three subpath (docs page renders it), and
// the three CDN pin must match what's actually installed — a drifted pin 404s.
const glEntry = payload.prompts.find((p) => p.id === "webglMedia");
assert.ok(glEntry, "payload must include webglMedia");
assert.equal(
  glEntry.importsFrom,
  "@cosmictraveler002/anim-kit/three",
  "webglMedia prompt must import from the /three subpath",
);
assert.equal(
  payload.threeVersion,
  JSON.parse(readFileSync(path.join(root, "node_modules", "three", "package.json"), "utf8")).version,
  "payload three pin must match the installed three",
);
assert.ok(readme.includes(`@${payload.version}`), `README must pin @${payload.version}`);
const docsHtml = readFileSync(path.join(root, "demo", "docs.html"), "utf8");
const docsJs = readFileSync(path.join(root, "demo", "docs.js"), "utf8");
assert.ok(docsHtml.includes('id="d-content"'), "docs.html must keep the catalogue mount point");
assert.ok(docsHtml.includes("/demo/docs.js"), "docs.html must load docs.js");
assert.ok(docsJs.includes("/api/prompts"), "docs.js must render from /api/prompts");
assert.ok(docsJs.includes("#cat-") && docsJs.includes("#fx-"), "docs.js must build category + effect sections");
console.log(`ok  docs page ships from the payload, all pins @${payload.version}`);

/* ---------------- colour & font library ---------------- */
// demo/library.html ships from scripts/design-library.mjs: every entry must
// be complete (7 tokens, free fonts only — original face + rationale), the
// payload must carry copy-ready CSS, and every page must link the library.
const { LIBRARY, libraryPayload, validateLibrary } = await import("../scripts/design-library.mjs");
const libCount = validateLibrary(); // throws with a slug-anchored message
assert.ok(libCount >= 7, `library should ship at least 7 systems (saw ${libCount})`);
const libPayload = libraryPayload();
assert.equal(libPayload.count, LIBRARY.length, "library payload count must match");
assert.equal(libPayload.version, payload.version, "library payload must carry the CDN version");
for (const e of libPayload.entries) {
  assert.ok(e.site && e.url.startsWith("https://"), `library "${e.slug}" must credit its source`);
  for (const [k, v] of Object.entries(e.palette)) {
    assert.ok(/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v), `library "${e.slug}" palette.${k} must be hex (saw ${v})`);
  }
  assert.ok(
    e.css.fontsUrl.startsWith("https://fonts.googleapis.com/css2?family="),
    `library "${e.slug}" must build its stylesheet URL on Google Fonts`,
  );
  assert.ok(
    e.css.vars.includes(`--font-display: "${e.fonts.display.family}"`) &&
      e.css.vars.includes(`--bg: ${e.palette.bg};`),
    `library "${e.slug}" must ship a copy-ready :root block`,
  );
}
// every page links the library, and the library links back both ways.
const libHtml = readFileSync(path.join(root, "demo", "library.html"), "utf8");
const libJs = readFileSync(path.join(root, "demo", "library.js"), "utf8");
assert.ok(html.includes("/demo/library.html"), "demo nav must link the library");
assert.ok(docsHtml.includes("/demo/library.html"), "docs header must link the library");
assert.ok(
  libHtml.includes('href="/demo/"') && libHtml.includes("/demo/docs.html"),
  "library must link back to the demo and the docs",
);
assert.ok(libHtml.includes("/demo/library.js"), "library.html must load library.js");
assert.ok(
  libJs.includes("/api/library") && libJs.includes("library.json"),
  "library.js must render from /api/library with a static library.json fallback",
);
console.log(`ok  library — ${libCount} systems validated (free fonts only), nav wired both ways`);

// demo_live/ = demo/ rewired for static hosting (generated by
// scripts/sync-demo-live.mjs): pinned CDN import map + stylesheet, relative
// internal links, and a static prompts.json so the dock + docs work without
// the Node server. Disk must equal a fresh transform — otherwise sync:live.
const liveFiles = buildFiles();
// Recursive: demo_live nests now (assets/…), and dotfiles at ANY depth
// (.vercel/, .gitignore) are host/CLI artifacts that aren't generated.
const walkLive = (dir, prefix = "") =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.name.startsWith(".")
      ? []
      : e.isDirectory()
        ? walkLive(path.join(dir, e.name), `${prefix}${e.name}/`)
        : [`${prefix}${e.name}`],
  );
const liveOnDisk = walkLive(path.join(root, "demo_live")).sort();
assert.deepEqual(
  liveOnDisk,
  Object.keys(liveFiles).sort(),
  "demo_live file set drifted — run `npm run sync:live`",
);
for (const [name, want] of Object.entries(liveFiles)) {
  const got = readFileSync(path.join(root, "demo_live", name));
  const same = Buffer.isBuffer(want) ? got.equals(want) : got.toString("utf8") === want;
  assert.ok(same, `demo_live/${name} is stale — run \`npm run sync:live\``);
}
const liveIndex = liveFiles["index.html"];
assert.ok(
  liveIndex.includes(`anim-kit@${payload.version}/dist/index.js`) &&
    liveIndex.includes(`anim-kit@${payload.version}/dist/styles/anim-kit.css`),
  `demo_live must pin the CDN build at @${payload.version}`,
);
assert.ok(!liveIndex.includes('"/dist/index.js"'), "demo_live must not fall back to the local bundle");
assert.ok(
  liveIndex.includes(`three@${payload.threeVersion}/build/three.module.js`) &&
    liveIndex.includes(`anim-kit@${payload.version}/dist/three/index.js`),
  "demo_live must pin three + the anim-kit /three entry on the CDN",
);
assert.ok(
  liveFiles["prompts.json"].includes(`"version": "${payload.version}"`),
  `demo_live/prompts.json must carry the release version @${payload.version}`,
);
assert.ok(liveFiles["demo.js"].includes("prompts.json"), "demo.js must fall back to static prompts.json");
assert.ok(liveFiles["docs.js"].includes("prompts.json"), "docs.js must fall back to static prompts.json");
// agent entry points: allow-all robots + sitemap/llms.txt with absolute URLs
assert.ok(
  liveFiles["robots.txt"].includes("User-agent: *") &&
    liveFiles["robots.txt"].includes("Allow: /") &&
    liveFiles["robots.txt"].includes(`Sitemap: ${SITE_URL}/sitemap.xml`),
  "robots.txt must allow every agent and point at the sitemap on SITE_URL",
);
for (const p of ["/", "/docs.html", "/library.html", "/prompts.json"]) {
  assert.ok(
    liveFiles["sitemap.xml"].includes(`<loc>${SITE_URL}${p}</loc>`),
    `sitemap must list ${SITE_URL}${p}`,
  );
}
assert.ok(
  liveFiles["llms.txt"].includes(`${SITE_URL}/prompts.json`) &&
    liveFiles["llms.txt"].includes(`${SITE_URL}/library.json`) &&
    liveFiles["llms.txt"].includes(`v${payload.version}`),
  "llms.txt must point agents at prompts.json + library.json and carry the release version",
);
assert.ok(
  liveFiles["vercel.json"].includes('"/api/library"') &&
    liveFiles["vercel.json"].includes("/library.json"),
  "vercel.json must rewrite /api/library to the static library.json",
);
console.log(`ok  demo_live mirrors demo on the pinned CDN build (static-host ready, crawler files → ${SITE_URL})`);
// chips were injected next to each labelled section.
assert.ok(doc.querySelectorAll("[data-copy-prompt]").length >= pageEffects.length,
  "copy-prompt chips should be injected for every data-effect");
console.log(
  `ok  prompts — ${PROMPT_ENTRIES.length} entries, ${pageEffects.length} on-page chips covered, ` +
    `${payload.categories.length} categories, ${new Set(treeEffects).size} classified effects`,
);

/* ---------------- dock groups the catalogue by category ---------------- */
const dockEl = doc.getElementById("prompt-dock");
const dockToggle = doc.getElementById("prompt-toggle");
assert.ok(dockEl.hasAttribute("hidden"), "prompt dock starts hidden");
dockToggle.click();
await new Promise((r) => setTimeout(r, 0)); // let the async click handler finish
assert.ok(!dockEl.hasAttribute("hidden"), "clicking the toggle should open the dock");

const groups = [...dockEl.querySelectorAll("#prompt-list > li.prompt-dock__group")];
assert.equal(
  groups.length,
  payload.categories.length,
  `dock should render one group per category (saw ${groups.length}, want ${payload.categories.length})`,
);
const dockItems = [...dockEl.querySelectorAll("#prompt-list [data-copy-prompt]")];
assert.equal(
  dockItems.length,
  PROMPT_ENTRIES.length,
  "every effect must be reachable exactly once in the dock",
);
for (const g of groups) {
  const head = g.querySelector(".prompt-dock__cat");
  const n = g.querySelectorAll(".prompt-dock__sublist [data-copy-prompt]").length;
  const label = head.textContent;
  const m = label.match(/\((\d+)\)$/);
  assert.ok(m, `group header "${label}" should end with a count`);
  assert.equal(Number(m[1]), n, `group header "${label}" count must match its items`);
}
for (const item of dockItems) {
  const cls = classify(item.dataset.copyPrompt);
  assert.equal(
    item.querySelector(".prompt-sub").textContent,
    cls.subcategoryLabel,
    `dock item "${item.dataset.copyPrompt}" must show its subcategory`,
  );
}
console.log(`ok  prompt dock — ${groups.length} category groups, sticky headers + subcategory tags`);
if (realFetch === undefined) delete globalThis.fetch;
else globalThis.fetch = realFetch;

/* ---------------- teardown kills everything ---------------- */
const failures = [];
for (const fn of kit.cleanups) {
  try {
    fn();
  } catch (err) {
    failures.push(String(err?.stack ?? err));
  }
}
assert.deepEqual(failures, [], `cleanup must not throw: ${failures.join("\n")}`);

const leaked = lib.ScrollTrigger.getAll();
assert.equal(leaked.length, 0, `${leaked.length} ScrollTrigger(s) leaked after teardown`);
assert.ok(!lib.Draggable.get(dragTrack), "Draggable leaked after teardown");

// Audit contract: teardown restores the original markup and kills our tweens.
assert.equal(
  dragTrackEl.children.length,
  dragCountBefore,
  `dragStrip must remove its cloned tiles (saw ${dragTrackEl.children.length}, want ${dragCountBefore})`,
);
marqueeTracks.forEach((t, i) => {
  assert.equal(t.children.length, marqueeCounts[i], `marquee track ${i} must lose its duplicated copy`);
});
assert.equal(
  doc.querySelector("[data-marquee-track]")?.dataset.marqueeCloned,
  undefined,
  "marquee teardown must clear the data-marquee-cloned flag",
);

// Expansion effects: stamps cleared, text / rows / transforms restored.
const scrAfter = doc.querySelector("[data-scramble]");
assert.equal(scrAfter?.dataset.akScramble, undefined, "scrambleText teardown must clear its stamp");
assert.ok(
  scrAfter?.textContent.includes("churn through the alphabet"),
  `scrambleText must restore the original text (saw "${scrAfter?.textContent}")`,
);
const rollAfter = doc.querySelector("[data-roll]");
assert.equal(rollAfter?.dataset.akRoll, undefined, "rollText teardown must clear its stamp");
assert.equal(
  rollAfter?.children.length,
  3,
  "rollText must restore the original rows (no inner box, no clone)",
);
assert.equal(
  rollAfter?.querySelector("[data-ak-roll-clone]"),
  null,
  "rollText teardown must remove the cloned row",
);
const unfoldAfter = doc.querySelector("[data-unfold]");
assert.equal(unfoldAfter?.style.transform, "", "unfoldReveal teardown must clear transform");
const clipAfter = doc.querySelector("[data-clip-left]");
assert.equal(clipAfter?.style.clipPath, "", "clipWipe teardown must clear clip-path");
const reelAfter = doc.querySelector("[data-reel]");
assert.equal(reelAfter?.dataset.akReel, undefined, "reelText teardown must clear its stamp");
assert.ok(
  reelAfter && !reelAfter.querySelector(".ak-reel__ch"),
  "reelText teardown must unwind the reel masks",
);
assert.ok(
  reelAfter?.textContent.includes("rolls into place"),
  `reelText must restore the original line (saw "${reelAfter?.textContent}")`,
);
const railAfter = doc.querySelector("[data-rail]");
assert.equal(railAfter?.dataset.akRail, undefined, "dragRail teardown must clear its stamp");
assert.equal(railAfter?.style.touchAction ?? "", "", "dragRail teardown must restore touch-action");
assert.equal(railAfter?.style.transform, "", "dragRail teardown must clear the track transform");
assert.equal(
  doc.querySelectorAll("[data-gl] canvas").length,
  0,
  "webglMedia teardown must leave no canvas behind",
);
assert.equal(
  doc.querySelector("[data-gl]")?.dataset.akGl,
  undefined,
  "webglMedia teardown must clear its stamp",
);
console.log("ok  expansion effects restore text / rows / transforms on teardown");
assert.equal(
  lib.gsap.getTweensOf(Array.from(dragTrackEl.children)).length,
  0,
  "dragStrip rotation tweens leaked after teardown",
);
// No tween may survive teardown **on our elements**. GSAP/Draggable
// internals (delayed refreshes — their targets are functions) are not ours
// to kill; they self-remove once the ticker runs.
const survivors = lib.gsap.globalTimeline
  .getChildren(true, true, true)
  .filter((t) =>
    (typeof t.targets === "function" ? t.targets() : []).some(
      (el) => typeof el === "object" && el !== null,
    ),
  );
assert.deepEqual(
  survivors.map((t) => {
    const tgts = t.targets?.() ?? [];
    return `${t.vars?.data ?? "Tween"}→${tgts
      .map((el) =>
        el.nodeName
          ? `${el.nodeName}.${el.className || ""}#${el.id || ""}[${el.getAttribute?.("data-eq") !== null ? "data-eq" : [...(el.attributes ?? [])].map((a) => a.name).join("|")}] html=${String(el.outerHTML ?? "").slice(0, 80)} vars=${JSON.stringify(t.vars)} paused=${t.paused()}`
          : `?${el}`,
      )
      .join(",")}`;
  }),
  [],
  `${survivors.length} tween(s) still targeting page elements after teardown`,
);
console.log("ok  teardown leaves 0 ScrollTriggers / 0 Draggables / 0 tweens, markup restored");

console.log("\ndemo smoke test passed");

dom.window.close();
process.exit(0);
