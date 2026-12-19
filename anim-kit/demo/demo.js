/**
 * anim-kit demo — wires up every exported effect.
 *
 * Run `npm run build && npm run demo`, then open http://localhost:4321/demo/
 *
 * Two modes, one page:
 *   • full  (/demo/)          — every category + every effect, live.
 *   • solo  (/demo/?fx=<id>)  — only that effect's <article>, only its wiring.
 *     The effect window loads this in an iframe beside the prompt/JS sidebar,
 *     so scroll-driven effects get their own isolated scroller.
 */
import {
  smoothScroll,
  preloader,
  lineReveal,
  maskReveal,
  revealRule,
  unfoldReveal,
  clipWipe,
  counter,
  audioBars,
  marquee,
  rollText,
  reelText,
  scrambleText,
  horizontalScroll,
  parallax,
  heroShrink,
  mediaSettle,
  stackedCards,
  stackedCardsPinned,
  scatterText,
  dragStrip,
  dragRail,
  flipWords,
  liquidButton,
  underlineLink,
  cursorFollower,
  magnetic,
  navHide,
  logoReveal,
  menuOverlay,
  themeReveal,
  inkWipe,
  compose,
  gsap,
  ScrollTrigger,
  initGSAP,
  EASES,
  prefersReducedMotion,
} from "@cosmictraveler002/anim-kit";
import { webglMedia, glRail, tearReveal, ditherReveal, wordmarkWave, coverflowWheel } from "@cosmictraveler002/anim-kit/three";

const cleanups = [];

/* ---------------------------------------------------------------- */
/* Mode — ?fx=<id> renders one effect alone (the window's iframe)     */
/* ---------------------------------------------------------------- */
const params = new URLSearchParams(window.location.search);
const SOLO = params.get("fx");

/* Effects that need no scrolling to show themselves — everything else
   gets scroll room above and below in its window. */
const STILL = new Set([
  "preloader", "themeReveal", "inkWipe", "menuOverlay", "cursorFollower",
  "liquidButton", "underlineLink", "magnetic", "audioBars", "marquee",
  "dragStrip", "dragRail", "rollText", "webglMedia", "glRail", "coverflowWheel",
]);

if (SOLO) {
  const root = document.documentElement;
  root.classList.add("solo");
  const t = params.get("theme"); // follow the parent page's theme
  if (t === "dark" || t === "light") {
    root.classList.remove("light", "dark");
    root.classList.add(t);
  }
  const keep = [...document.querySelectorAll("[data-fx]")].find((el) => el.dataset.fx === SOLO);
  // Page chrome declares which windows keep it: data-solo="navHide menuOverlay".
  document.querySelectorAll("[data-solo]").forEach((el) => {
    if (!el.dataset.solo.split(/\s+/).includes(SOLO)) el.remove();
  });
  document.querySelectorAll("[data-fx]").forEach((el) => el !== keep && el.remove());
  document.querySelectorAll("section.cat").forEach((s) => !s.contains(keep) && s.remove());
  const main = document.querySelector("main");
  if (!keep) {
    main.insertAdjacentHTML("afterbegin", '<p class="solo-unknown">Unknown effect.</p>');
  } else if (!STILL.has(SOLO)) {
    const spacer = (text) => {
      const d = document.createElement("div");
      d.className = "solo-spacer";
      d.textContent = text;
      return d;
    };
    keep.before(spacer(`scroll ↓ — ${SOLO} is scroll-driven`));
    keep.after(spacer("↑ scroll back — scrubbed effects reverse"));
  }
  // Esc inside the iframe closes the parent's window.
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") window.parent?.postMessage({ akFxWindow: "close" }, "*");
  });
}

/* ---------------------------------------------------------------- */
/* Wiring registry — one entry per effect id (prompt catalogue ids). */
/* Full mode runs them all, in this order; solo runs smoothScroll +  */
/* the one effect.                                                    */
/* ---------------------------------------------------------------- */
let scroller = { lenis: null, scrollTo: () => {}, active: false, destroy: () => {} };
let menu = null;
let theme = null;
let eq = null;

const WIRE = {
  /* Smooth scroll — must come first so ScrollTrigger sees the proxy. */
  smoothScroll() {
    scroller = smoothScroll({ lerp: 0.08, smoothWheel: true });
    cleanups.push(scroller.destroy);
  },

  preloader() {
    cleanups.push(
      preloader("[data-preloader]", {
        glyph: "[data-glyph]",
        counter: "[data-counter]",
        backdrop: "[data-backdrop]",
        duration: 4,
        step: 5,
        interval: 200,
        sessionGuard: false, // re-run every reload while demoing
        onComplete: () => {
          // Preloader overlays the page — kick ScrollTrigger once it is gone.
          window.dispatchEvent(new Event("resize"));
        },
      }),
    );
  },

  /* Nav + menu */
  navHide() {
    cleanups.push(navHide("[data-nav]", { threshold: 200 }));
  },

  menuOverlay() {
    menu = menuOverlay({
      overlay: "[data-menu]",
      openTrigger: "[data-menu-open], [data-menu-open-2]",
      closeTrigger: "[data-menu-close]",
      nav: "[data-nav]",
      link: ".menu-link a",
      chrome: "[data-menu-chrome]",
      duration: 1,
      stagger: 0.1,
    });
    cleanups.push(menu.destroy);
    // Clicking a menu link closes the curtain.
    document.querySelectorAll(".menu-link a").forEach((a) => {
      a.addEventListener("click", () => menu.close());
    });
  },

  /* Ink wipe — brush page transition */
  inkWipe() {
    const wipe = inkWipe();
    let wipeAlt = false;
    let wipeBusy = false;
    document.querySelector("[data-wipe-run]")?.addEventListener("click", async () => {
      const swap = document.querySelector("[data-wipe-swap]");
      if (!swap || wipeBusy) return;
      wipeBusy = true;
      await wipe.cover(); // resolves at full cover — swap here in a real app
      wipeAlt = !wipeAlt;
      swap.textContent = wipeAlt ? "Page B" : "Page A";
      swap.classList.toggle("wipe-swap--b", wipeAlt);
      await wipe.unveil();
      wipeBusy = false;
    });
    cleanups.push(wipe.destroy);
  },

  /* Text */
  lineReveal() {
    // Above the fold: plays immediately, like their `animateOnScroll:false`.
    cleanups.push(lineReveal("[data-hero-text]", { mode: "immediate", delay: 0.35 }));
    // Below the fold: plays on enter, reverses on leave.
    cleanups.push(lineReveal("[data-lines]", { mode: "scroll" }));
    cleanups.push(lineReveal("[data-chars-head]", { mode: "scroll", split: "chars", stagger: 0.03 }));
  },

  maskReveal() {
    cleanups.push(maskReveal("[data-mask]"));
  },

  revealRule() {
    cleanups.push(revealRule("[data-rule]"));
  },

  logoReveal() {
    cleanups.push(logoReveal("[data-logo]"));
  },

  counter() {
    cleanups.push(counter("[data-count]", { to: 240, duration: 3, suffix: "+" }));
    cleanups.push(
      counter("[data-count-scroll]", { to: 98, duration: 2, onScroll: true, ease: "power2.out" }),
    );
    cleanups.push(counter("[data-count-pad]", { to: 42, duration: 2.5, pad: 3 }));
    // Scroll-scrubbed readout — the number follows viewport progress.
    cleanups.push(counter("[data-count-progress]", { progress: true, to: 100, pad: 2, suffix: "%" }));
  },

  scrambleText() {
    cleanups.push(scrambleText("[data-scramble]", { mode: "scroll" }));
  },

  rollText() {
    cleanups.push(rollText("[data-roll]", { interval: 2.4, duration: 0.6 }));
  },

  // The column→row FLIP: scroll progress drives the transfer both ways.
  flipWords() {
    cleanups.push(flipWords("[data-flip-from]", { to: "[data-flip-to]", scrub: 0.6 }));
  },

  reelText() {
    cleanups.push(reelText("[data-reel]", { mode: "scroll", frames: 4 }));
  },

  /* WebGL (three.js) */
  // glRail = dragRail's physics under a WebGL overlay (bent cards + grid floor).
  glRail() {
    cleanups.push(glRail("[data-rail]", { radius: 1200, grid: true, throwScale: 14, wheel: true }));
  },

  webglMedia() {
    document.querySelectorAll("[data-gl]").forEach((el) => {
      cleanups.push(webglMedia(el, { corner: 18, dent: 70, chroma: 2 }));
    });
  },

  tearReveal() {
    document.querySelectorAll("[data-tear]").forEach((el) => {
      cleanups.push(
        tearReveal(el, {
          color: ["#ff8a1e", "#ff5252"],
          blend: "multiply", // tints the artwork instead of covering it
          scrub: 0.4, // boundary follows the scroll, both ways
          start: "top 90%",
          end: "top 30%",
          duration: 1.6,
        }),
      );
    });
  },

  ditherReveal() {
    document.querySelectorAll("[data-dither]").forEach((el) => {
      // Armed by a ScrollTrigger start line — plays where the reader is looking,
      // rewinds to the plate on leave-back so every pass develops again.
      cleanups.push(ditherReveal(el, { plate: "#14140f", duration: 2, start: "top 65%", replay: true }));
    });
  },

  wordmarkWave() {
    document.querySelectorAll("[data-wave]").forEach((el) => {
      cleanups.push(wordmarkWave(el, { push: 0.3 }));
    });
  },

  coverflowWheel() {
    document.querySelectorAll("[data-cover]").forEach((el) => {
      const wheel = coverflowWheel(el, {});
      cleanups.push(() => wheel.destroy());
    });
  },

  /* Loops */
  marquee() {
    cleanups.push(marquee("[data-marquee-track]", { speed: 40, pauseOnHover: false }));
  },

  dragStrip() {
    cleanups.push(dragStrip("[data-drag]", { maxRotation: 60, rotationScale: 120 }));
  },

  // The plain DOM rail — the same physics glRail draws in WebGL above.
  dragRail() {
    cleanups.push(dragRail("[data-rail-flat]", { tilt: 0.05, throwScale: 14, wheel: true, axis: "auto" }));
  },

  audioBars() {
    eq = audioBars("[data-eq]", { minHeight: 3, maxHeight: 16, interval: 100 });
    let playing = false;
    const eqBtn = document.querySelector("[data-eq-toggle]");
    const eqLabel = document.querySelector("[data-eq-label]");
    eqBtn?.addEventListener("click", () => {
      playing = !playing;
      eqBtn.setAttribute("aria-pressed", String(playing));
      if (eqLabel) eqLabel.textContent = playing ? "Pause" : "Play";
      playing ? eq.start() : eq.stop();
    });
    cleanups.push(eq.destroy);
  },

  /* Scroll-driven scenes */
  horizontalScroll() {
    cleanups.push(
      horizontalScroll("[data-htrack]", {
        section: "[data-hsection]",
        panelImage: "[data-speed-img]",
        scrub: 0.5,
        imageScrub: 0.2,
      }),
    );
  },

  parallax() {
    cleanups.push(parallax("[data-parallax]"));
  },

  /* Enter reveals — grow open, wipe in, settle down.
     `replay: true` reverses on leave-back and replays on re-enter, so every
     pass through the section animates (a one-shot would go static after the
     first pass — reload mid-page and it would never play at all). */
  unfoldReveal() {
    cleanups.push(unfoldReveal("[data-unfold]", { axis: "y", origin: "top", replay: true }));
    cleanups.push(unfoldReveal("[data-unfold-x]", { axis: "x", origin: "left", duration: 1.1, replay: true }));
  },

  clipWipe() {
    cleanups.push(clipWipe("[data-clip-left]", { from: "left", duration: 1.1, replay: true }));
    cleanups.push(clipWipe("[data-clip-frame]", { from: "frame", inset: 12, replay: true }));
    // Corner origin — wipes open toward the opposite corner.
    cleanups.push(clipWipe("[data-clip-corner]", { from: "bottom-right", duration: 1.1, replay: true }));
    // Scroll-bound wipe: opens as the figure travels through the viewport.
    cleanups.push(
      clipWipe("[data-clip-scrub]", {
        from: "frame",
        inset: 8,
        scrub: 0.5,
        start: "top bottom",
        end: "top 20%",
      }),
    );
  },

  mediaSettle() {
    cleanups.push(mediaSettle("[data-settle]", { from: 1.15, replay: true }));
    cleanups.push(mediaSettle("[data-settle-scrub]", { scrub: 0.6, from: 1.2 }));
  },

  heroShrink() {
    cleanups.push(heroShrink("[data-hero-media]", { offsetY: "49vh", scale: 0.23, scrub: 1 }));
  },

  stackedCards() {
    cleanups.push(
      stackedCards("[data-stack-wrap]", {
        viewport: "[data-stack-viewport]",
        card: ".ak-card",
        stagger: 0.12,
      }),
    );
  },

  // The sibling-viewport variant: viewport is NOT inside the wrapper.
  stackedCardsPinned() {
    cleanups.push(
      stackedCardsPinned("[data-stack-wrap-pinned]", {
        viewport: "[data-stack-viewport-pinned]",
        card: ".ak-card",
        scrub: 0.5,
        stagger: 0.12,
      }),
    );
  },

  scatterText() {
    cleanups.push(
      scatterText("[data-scatter-pin]", {
        line: "[data-scatter]",
        pinTarget: "[data-scatter-pin]",
        scatterY: 60,
        scatterRotation: 15,
      }),
    );
  },

  /* Micro-interactions */
  liquidButton() {
    liquidButton("[data-liquid]", { direction: "up", duration: 900, fill: "var(--ak-primary)" });
    // `direction` applies per call — scope the ones that should fill downward.
    liquidButton('[data-liquid][data-dir="down"]', { direction: "down", duration: 900 });
  },

  underlineLink() {
    underlineLink("a.ak-underline");
  },

  cursorFollower() {
    cleanups.push(
      cursorFollower("[data-showreel]", {
        follower: "[data-cursor]",
        offset: 14,
        spring: { mass: 0.1, stiffness: 120 },
      }),
    );
  },

  /* Magnetic buttons — pull toward the pointer, elastic snap back. */
  magnetic() {
    cleanups.push(magnetic("[data-magnet]", { strength: 0.5, rotation: 10, scale: 1.04 }));
  },

  /* Theme wipe */
  themeReveal() {
    theme = themeReveal({ toggle: "[data-theme]", duration: 1 });
    cleanups.push(theme.destroy);
  },
};

const toRun = SOLO ? [...new Set(["smoothScroll", SOLO])] : Object.keys(WIRE);
for (const id of toRun) WIRE[id]?.();

/* Page helpers: [data-scroll-to] buttons + in-page anchors glide via the
   smooth scroller instead of jumping. */
document.addEventListener("click", (e) => {
  const to = e.target.closest?.("[data-scroll-to]");
  if (to) {
    const el = document.querySelector(to.dataset.scrollTo);
    scroller.scrollTo(el ?? document.documentElement.scrollHeight, { duration: 1.6 });
    return;
  }
  const a = e.target.closest?.('a[href^="#"]');
  if (a && scroller.active) {
    const href = a.getAttribute("href");
    const el = href.length > 1 ? document.querySelector(href) : null;
    if (el) {
      e.preventDefault();
      scroller.scrollTo(el, { duration: 1.4 });
    }
  }
});

/* ---------------------------------------------------------------- */
/* Copy-prompt catalogue (GET /api/prompts from scripts/serve.mjs).   */
/* On a static host (demo_live/ without the Node server) the same    */
/* payload ships as prompts.json beside the page and is used as      */
/* fallback.                                                          */
/* ---------------------------------------------------------------- */
const promptApi = new URL("/api/prompts", document.baseURI);
const promptStatic = new URL("prompts.json", document.baseURI);
let promptCache = null;

const fetchJson = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url} → ${res.status}`);
  return res.json();
};

const loadPrompts = async () => {
  if (promptCache) return promptCache;
  let data;
  try {
    data = await fetchJson(promptApi);
  } catch {
    data = await fetchJson(promptStatic); /* static host: no /api/prompts */
  }
  promptCache = {
    count: data.count,
    version: data.version,
    categories: data.categories ?? [],
    map: Object.fromEntries(data.prompts.map((p) => [p.id, p])),
  };
  return promptCache;
};

const copyText = async (text) => {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* not permitted (permissions/insecure context) — fall through */
    }
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
};

const flash = (btn, msg) => {
  if (btn.dataset.flashing) return;
  const original = btn.innerHTML;
  btn.dataset.flashing = "1";
  btn.textContent = msg;
  setTimeout(() => {
    delete btn.dataset.flashing;
    btn.innerHTML = original;
  }, 1500);
};

const copyPrompt = async (id, btn) => {
  try {
    const { map } = await loadPrompts();
    const entry = map[id];
    if (!entry) return flash(btn, "no prompt");
    flash(btn, (await copyText(entry.text)) ? "copied ✓" : "copy failed");
  } catch (err) {
    console.warn(`prompt fetch failed: ${err.message}`);
    flash(btn, "start server");
  }
};

/* The JS an effect needs: its import line + the initialisation call. */
const jsFor = (p) =>
  `import { ${p.imports.join(", ")} } from "${p.importsFrom ?? "@cosmictraveler002/anim-kit"}";\n\n${p.usage}`;

/* Chips + dock + window buttons share one delegated handler. */
document.addEventListener("click", (e) => {
  const btn = e.target.closest?.("[data-copy-prompt]");
  if (btn) return void copyPrompt(btn.dataset.copyPrompt, btn);
  const open = e.target.closest?.("[data-open-fx]");
  if (open) {
    if (SOLO) window.location.reload(); // e.g. "Replay intro" inside its own window
    else openFxWindow(open.dataset.openFx);
  }
});

/* ---------------------------------------------------------------- */
/* Full mode only: chips, index, dock, effect window                  */
/* ---------------------------------------------------------------- */
const fxIds = [...document.querySelectorAll("article[data-fx]")].map((el) => el.dataset.fx);

if (!SOLO) {
  /* Two chips per labelled effect: open its window, copy its prompt. */
  document.querySelectorAll("[data-effect]").forEach((host) => {
    host.dataset.effect.split(/\s+/).filter(Boolean).forEach((id) => {
      const open = document.createElement("button");
      open.type = "button";
      open.className = "copy-prompt fx-open-chip";
      open.dataset.openFx = id;
      open.textContent = "open ↗";
      open.title = `Open ${id} in its own window — live demo, prompt and JS`;
      host.appendChild(open);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "copy-prompt";
      btn.dataset.copyPrompt = id;
      btn.textContent = "copy prompt";
      btn.title = `Copy a "how to implement ${id} with anim-kit" prompt`;
      host.appendChild(btn);
    });
  });

  /* Category numbering + the index tiles — built from the sections
     themselves, so the index can never list an effect the page lacks. */
  const cats = [...document.querySelectorAll("section.cat[data-cat]")];
  const pad2 = (n) => String(n).padStart(2, "0");
  const indexEl = document.getElementById("cat-index");
  cats.forEach((sec, i) => {
    const ids = [...sec.querySelectorAll("article[data-fx]")].map((a) => a.dataset.fx);
    const num = sec.querySelector("[data-cat-num]");
    const cnt = sec.querySelector("[data-cat-count]");
    if (num) num.textContent = `${pad2(i + 1)} / ${pad2(cats.length)}`;
    if (cnt) cnt.textContent = `${ids.length} effect${ids.length === 1 ? "" : "s"}`;
    if (!indexEl) return;

    const tile = document.createElement("div");
    tile.className = "cat-tile";
    const head = document.createElement("a");
    head.className = "cat-tile__head";
    head.href = `#${sec.id}`;
    head.innerHTML =
      '<span class="cat-tile__num"></span><span class="cat-tile__name"></span><span class="cat-tile__count"></span>';
    head.querySelector(".cat-tile__num").textContent = pad2(i + 1);
    head.querySelector(".cat-tile__name").textContent = sec.dataset.catName;
    head.querySelector(".cat-tile__count").textContent = String(ids.length);
    const blurb = document.createElement("p");
    blurb.className = "cat-tile__blurb";
    blurb.textContent = sec.querySelector(".cat-blurb")?.textContent ?? "";
    const pills = document.createElement("div");
    pills.className = "cat-tile__fx";
    ids.forEach((id) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "fx-pill";
      b.dataset.openFx = id;
      b.textContent = id;
      pills.appendChild(b);
    });
    tile.append(head, blurb, pills);
    indexEl.appendChild(tile);
  });
  const stat = document.getElementById("hero-stat");
  if (stat) stat.textContent = `anim-kit — ${fxIds.length} effects · ${cats.length} categories`;

  /* ---- filter chips over the index: All + one per category ---- */
  const chipsEl = document.getElementById("cat-chips");
  if (chipsEl && indexEl) {
    const tilesEls = [...indexEl.children];
    const chip = (label, count, cat) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cat-chip";
      b.dataset.chip = cat;
      b.setAttribute("aria-pressed", String(cat === "all"));
      b.textContent = label;
      const n = document.createElement("span");
      n.textContent = String(count);
      b.appendChild(n);
      return b;
    };
    chipsEl.appendChild(chip("All", fxIds.length, "all"));
    cats.forEach((sec) =>
      chipsEl.appendChild(chip(sec.dataset.catName, sec.querySelectorAll("article[data-fx]").length, sec.dataset.cat)),
    );
    chipsEl.addEventListener("click", (e) => {
      const b = e.target.closest(".cat-chip");
      if (!b) return;
      chipsEl.querySelectorAll(".cat-chip").forEach((c) => c.setAttribute("aria-pressed", String(c === b)));
      tilesEls.forEach((t, i) => {
        t.hidden = b.dataset.chip !== "all" && cats[i].dataset.cat !== b.dataset.chip;
      });
      ScrollTrigger.refresh(); // the index changed height — everything below moved
    });
  }

  /* ---- category side rail: Guide + one group per section ---- */
  const sideNav = document.getElementById("side-nav");
  if (sideNav) {
    const el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };
    const group = (title, numText, href, count) => {
      const g = el("div", "side__group");
      const head = el("a", "side__cat");
      head.href = href;
      head.append(el("span", "side__num", numText), el("span", null, title));
      if (count != null) head.appendChild(el("span", "side__count", String(count)));
      const list = el("ul", "side__list");
      g.append(head, list);
      sideNav.appendChild(g);
      return { g, list };
    };

    const guide = group("Guide", "◎", "#top");
    guide.g.classList.add("side__guide");
    [
      ["Overview", "#top"],
      ["Index", "#index"],
      ["Docs", "/demo/docs.html"],
      ["Colour & font library", "/demo/library.html"],
    ].forEach(([text, href]) => {
      const li = el("li", "side__item");
      const a = el("a", "side__fx", text);
      a.href = href;
      li.appendChild(a);
      guide.list.appendChild(li);
    });

    cats.forEach((sec, i) => {
      const arts = [...sec.querySelectorAll("article[data-fx]")];
      const { g, list } = group(sec.dataset.catName, pad2(i + 1), `#${sec.id}`, arts.length);
      g.dataset.sideCat = sec.dataset.cat;
      arts.forEach((art) => {
        const id = art.dataset.fx;
        const li = el("li", "side__item");
        li.dataset.sideFx = id;
        const a = el("a", "side__fx", id);
        a.href = `#${art.id}`;
        a.dataset.fxLink = id;
        const open = el("button", "side__open", "↗");
        open.type = "button";
        open.dataset.openFx = id;
        open.setAttribute("aria-label", `Open ${id} in its window`);
        open.title = "Open in its window — demo, prompt, JS";
        li.append(a, open);
        list.appendChild(li);
      });
    });

    /* Search: matches the effect id, its label text and (once loaded) its
       catalogue title/summary. Enter opens the first hit's window. */
    const search = document.getElementById("side-search");
    const empty = document.getElementById("side-empty");
    const haystack = Object.fromEntries(
      fxIds.map((id) => [
        id,
        `${id} ${document.querySelector(`[data-effect~="${id}"]`)?.textContent ?? ""}`.toLowerCase(),
      ]),
    );
    loadPrompts()
      .then(({ map }) => {
        for (const id of fxIds) {
          const p = map[id];
          if (p) haystack[id] += ` ${p.title} ${p.summary} ${p.categoryLabel} ${p.subcategoryLabel}`.toLowerCase();
        }
      })
      .catch(() => {});
    const runSearch = () => {
      const q = search.value.trim().toLowerCase();
      let hits = 0;
      sideNav.querySelectorAll("[data-side-cat]").forEach((g) => {
        let groupHits = 0;
        const catName = g.querySelector(".side__cat").textContent.toLowerCase();
        g.querySelectorAll("[data-side-fx]").forEach((li) => {
          const id = li.dataset.sideFx;
          const match = !q || haystack[id].includes(q) || catName.includes(q);
          li.hidden = !match;
          const a = li.querySelector(".side__fx");
          // highlight the matched part of the id
          const at = q ? id.toLowerCase().indexOf(q) : -1;
          if (at >= 0) {
            a.innerHTML = "";
            a.append(id.slice(0, at), el("mark", null, id.slice(at, at + q.length)), id.slice(at + q.length));
          } else a.textContent = id;
          if (match) groupHits++;
        });
        g.hidden = groupHits === 0;
        hits += groupHits;
      });
      guide.g.hidden = Boolean(q);
      empty.hidden = hits > 0;
    };
    search.addEventListener("input", runSearch);
    search.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        // Without this, focus lands on the window's ✕ during keydown and the
        // same Enter press then activates it — the window opens and shuts.
        e.preventDefault();
        const first = sideNav.querySelector("[data-side-fx]:not([hidden])");
        if (first) openFxWindow(first.dataset.sideFx);
      } else if (e.key === "Escape") {
        search.value = "";
        runSearch();
        search.blur();
      }
    });
    // "/" or Ctrl/⌘+K focuses the search, like any docs site.
    window.addEventListener("keydown", (e) => {
      const typing = e.target.closest?.("input, textarea, [contenteditable]");
      if ((e.key === "/" && !typing) || (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey))) {
        if (!document.getElementById("fx-window")?.hidden) return;
        e.preventDefault();
        openSide();
        search.focus();
        search.select();
      }
    });

    /* Scroll-spy: the effect crossing the middle band of the viewport lights
       up in the rail, its group header follows, and the rail scrolls itself
       to keep the active link in view (without moving the page). */
    const side = document.getElementById("side");
    const linkFor = Object.fromEntries(
      [...sideNav.querySelectorAll("[data-fx-link]")].map((a) => [a.dataset.fxLink, a]),
    );
    let activeId = null;
    const setActive = (id) => {
      if (id === activeId) return;
      activeId = id;
      sideNav.querySelectorAll(".side__fx.is-active").forEach((a) => {
        a.classList.remove("is-active");
        a.removeAttribute("aria-current");
      });
      sideNav.querySelectorAll(".side__group.is-current").forEach((g) => g.classList.remove("is-current"));
      const a = id && linkFor[id];
      if (!a) return;
      a.classList.add("is-active");
      a.setAttribute("aria-current", "true");
      a.closest(".side__group")?.classList.add("is-current");
      const r = a.getBoundingClientRect();
      const sr = side.getBoundingClientRect();
      if (r.top < sr.top + 90 || r.bottom > sr.bottom - 40) {
        side.scrollTo({ top: side.scrollTop + (r.top - sr.top) - sr.height / 2, behavior: "smooth" });
      }
    };
    if (typeof IntersectionObserver === "function") {
      const spy = new IntersectionObserver(
        (entries) => {
          for (const en of entries) if (en.isIntersecting) setActive(en.target.dataset.fx);
        },
        { rootMargin: "-45% 0px -50% 0px" },
      );
      document.querySelectorAll("article[data-fx]").forEach((art) => spy.observe(art));
      // Above the first category, nothing is active.
      const top = document.getElementById("index");
      if (top) {
        new IntersectionObserver(([en]) => en.isIntersecting && setActive(null), {
          rootMargin: "-45% 0px -50% 0px",
        }).observe(top);
      }
    }
  }

  /* ---- mobile: the rail as a drawer ---- */
  const sideEl = document.getElementById("side");
  const sideToggle = document.getElementById("side-toggle");
  const sideScrim = document.getElementById("side-scrim");
  const drawerMode = () => window.matchMedia?.("(max-width: 1024px)").matches;
  function openSide() {
    if (!drawerMode() || !sideEl) return;
    sideEl.classList.add("is-open");
    sideScrim.hidden = false;
    sideToggle.setAttribute("aria-expanded", "true");
  }
  function closeSide() {
    if (!sideEl?.classList.contains("is-open")) return;
    sideEl.classList.remove("is-open");
    sideScrim.hidden = true;
    sideToggle.setAttribute("aria-expanded", "false");
  }
  sideToggle?.addEventListener("click", () => (sideEl.classList.contains("is-open") ? closeSide() : openSide()));
  sideScrim?.addEventListener("click", closeSide);
  // Following a link (or opening a window) from the drawer closes it.
  sideEl?.addEventListener("click", (e) => {
    if (e.target.closest("a, [data-open-fx]")) closeSide();
  });
  window.addEventListener("keydown", (e) => e.key === "Escape" && closeSide());
}

/* ---- copy-prompt dock ---- */
const dock = document.getElementById("prompt-dock");
const dockToggle = document.getElementById("prompt-toggle");
const dockList = document.getElementById("prompt-list");
const dockCount = document.getElementById("prompt-count");

/* One item: effect id + subcategory tag on one row, title below. */
const dockItem = (p) => {
  const li = document.createElement("li");
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "copy-prompt";
  btn.dataset.copyPrompt = p.id;
  btn.title = `Copy a "how to implement ${p.id} with anim-kit" prompt · ${p.categoryLabel} → ${p.subcategoryLabel}`;
  btn.innerHTML =
    '<span class="prompt-row"><span class="prompt-id"></span><span class="prompt-sub"></span></span><span class="prompt-title"></span>';
  btn.querySelector(".prompt-id").textContent = p.id;
  btn.querySelector(".prompt-sub").textContent = p.subcategoryLabel ?? "";
  btn.querySelector(".prompt-title").textContent = p.title;
  li.appendChild(btn);
  return li;
};

const renderDock = async () => {
  try {
    const { map, count, categories } = await loadPrompts();
    dockCount.textContent = `(${count})`;
    dockList.innerHTML = "";

    if (!categories.length) {
      /* Server without a taxonomy — flat fallback. */
      Object.values(map).forEach((p) => dockList.appendChild(dockItem(p)));
      return;
    }

    /* Group by category (sticky headers), taxonomy order, subcategory per item. */
    const groups = categories
      .map((c) => ({ ...c, items: Object.values(map).filter((p) => p.category === c.id) }))
      .filter((c) => c.items.length);

    /* Safety net: an effect with no category must still be reachable. */
    const grouped = new Set(groups.flatMap((g) => g.items.map((p) => p.id)));
    const strays = Object.values(map).filter((p) => !grouped.has(p.id));

    groups.forEach((cat) => {
      const li = document.createElement("li");
      li.className = "prompt-dock__group";
      const h = document.createElement("div");
      h.className = "prompt-dock__cat";
      h.textContent = `${cat.name} (${cat.items.length})`;
      h.title = cat.blurb ?? "";
      const ul = document.createElement("ul");
      ul.className = "prompt-dock__sublist";
      cat.items.forEach((p) => ul.appendChild(dockItem(p)));
      li.append(h, ul);
      dockList.appendChild(li);
    });

    if (strays.length) {
      const li = document.createElement("li");
      li.className = "prompt-dock__group";
      li.innerHTML = '<div class="prompt-dock__cat">Uncategorised</div>';
      const ul = document.createElement("ul");
      ul.className = "prompt-dock__sublist";
      strays.forEach((p) => ul.appendChild(dockItem(p)));
      li.appendChild(ul);
      dockList.appendChild(li);
    }
  } catch (err) {
    console.warn(`prompt fetch failed: ${err.message}`);
    dockList.innerHTML =
      '<li class="prompt-dock__empty">Prompts unavailable — start the demo server (<code>npm run demo</code>) so <code>/api/prompts</code> responds.</li>';
  }
};

if (dock && dockToggle) {
  dockToggle.addEventListener("click", async () => {
    const opening = dock.hasAttribute("hidden");
    if (opening) {
      await renderDock();
      dock.removeAttribute("hidden");
    } else {
      dock.setAttribute("hidden", "");
    }
    dockToggle.setAttribute("aria-expanded", String(opening));
  });

  dock.querySelector("[data-close-prompts]").addEventListener("click", () => {
    dock.setAttribute("hidden", "");
    dockToggle.setAttribute("aria-expanded", "false");
    dockToggle.focus();
  });

  dock.querySelector("[data-copy-all]").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    try {
      const { map } = await loadPrompts();
      const all = Object.values(map)
        .map((p) => `<!-- ${p.id} — ${p.title} -->\n\n${p.text}`)
        .join(`\n\n${"=".repeat(64)}\n\n`);
      flash(btn, (await copyText(all)) ? `copied ${Object.keys(map).length} ✓` : "copy failed");
    } catch (err) {
      console.warn(`prompt fetch failed: ${err.message}`);
      flash(btn, "start server");
    }
  });

  /* Badge count, best-effort — failures surface in the dock when opened. */
  loadPrompts()
    .then(({ count }) => {
      dockCount.textContent = `(${count})`;
    })
    .catch(() => {});
}

/* ---------------------------------------------------------------- */
/* Effect window — the effect alone (this page as ?fx=<id> in an      */
/* iframe) beside a sidebar: copy prompt · JS · markup · options.    */
/* ---------------------------------------------------------------- */
const fxw = document.getElementById("fx-window");
const fxwPanel = fxw?.querySelector(".fx-window__panel");
const fxwScrim = fxw?.querySelector(".fx-window__scrim");
const fxwFrame = document.getElementById("fxw-frame");
const fxwSide = document.getElementById("fxw-side");
const fxwCrumb = document.getElementById("fxw-crumb");
const fxwTab = document.getElementById("fxw-tab");
let fxwCurrent = null;
let fxwReturnFocus = null;

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/* The catalogue's prose uses `code` and **bold** — render just those. */
const md = (s) =>
  esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

const soloUrl = (id) => {
  const u = new URL(window.location.pathname, window.location.href);
  u.searchParams.set("fx", id);
  u.searchParams.set("theme", document.documentElement.classList.contains("dark") ? "dark" : "light");
  return u.href;
};

const codeBlock = (label, code, copyAttr) => `
  <section class="fxw-block">
    <div class="fxw-h"><span>${label}</span><button class="copy-prompt" type="button" ${copyAttr}>copy</button></div>
    <pre><code>${esc(code)}</code></pre>
  </section>`;

const renderSide = async (id) => {
  let p;
  try {
    p = (await loadPrompts()).map[id];
  } catch (err) {
    console.warn(`prompt fetch failed: ${err.message}`);
  }
  if (fxwCurrent !== id) return; // switched again while loading
  if (!p) {
    fxwCrumb.textContent = id;
    fxwSide.innerHTML = `<h2 class="fxw-id" id="fxw-id">${esc(id)}</h2>
      <p class="fxw-empty">Prompt data unavailable — start the demo server (<code>npm run demo</code>) or serve <code>prompts.json</code> beside the page.</p>`;
    return;
  }
  fxwCrumb.textContent = `${p.categoryLabel} → ${p.subcategoryLabel}`;
  const options = (p.options ?? [])
    .map(([k, def, desc]) => `<tr><td>${md(k)}</td><td>${md(def)}</td><td>${md(desc)}</td></tr>`)
    .join("");
  const notes = (p.notes ?? []).map((n) => `<li>${md(n)}</li>`).join("");
  fxwSide.innerHTML = `
    <h2 class="fxw-id" id="fxw-id">${esc(p.id)}</h2>
    <p class="fxw-title">${esc(p.title)}</p>
    <p class="fxw-summary">${md(p.summary)}</p>
    <div class="fxw-actions">
      <button class="copy-prompt fxw-cta" type="button" data-copy-prompt="${esc(p.id)}">⧉ copy prompt</button>
      <button class="copy-prompt" type="button" data-fxw-copy="js">copy JS</button>
    </div>
    ${codeBlock("JavaScript", jsFor(p), 'data-fxw-copy="js"')}
    ${codeBlock("HTML markup", p.markup, 'data-fxw-copy="markup"')}
    ${options ? `<section class="fxw-block"><details open><summary class="fxw-h">Options (${p.options.length})</summary><table class="fxw-opts"><tbody>${options}</tbody></table></details></section>` : ""}
    ${notes ? `<section class="fxw-block"><details><summary class="fxw-h">Notes</summary><ul class="fxw-notes">${notes}</ul></details></section>` : ""}
    <p class="fxw-docs"><a class="ak-underline" href="./docs.html#fx-${esc(p.id)}">Full reference in the docs →</a></p>`;
  if (!prefersReducedMotion()) {
    gsap.fromTo(
      fxwSide.children,
      { y: 24, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.6, stagger: 0.04, ease: "power3.out", clearProps: "transform,opacity" },
    );
  }
};

const loadFrame = (id) => {
  fxwFrame.classList.remove("is-ready");
  fxwFrame.title = `${id} — live demo`;
  fxwFrame.src = soloUrl(id);
  fxwTab.href = soloUrl(id);
};

const setUrl = (id) => {
  const u = new URL(window.location.href);
  if (id) u.searchParams.set("open", id);
  else u.searchParams.delete("open");
  history.replaceState(history.state, "", u);
};

function openFxWindow(id) {
  if (!fxw || !fxIds.includes(id)) return;
  const opening = fxw.hidden;
  fxwCurrent = id;
  fxwSide.scrollTop = 0;
  loadFrame(id);
  renderSide(id);
  setUrl(id);
  if (!opening) return;

  fxwReturnFocus = document.activeElement;
  fxw.hidden = false;
  document.documentElement.classList.add("fxw-open");
  scroller.lenis?.stop();
  fxw.querySelector(".fx-window__bar [data-fxw-close]")?.focus({ preventScroll: true });
  if (prefersReducedMotion()) return;
  initGSAP(); // registers EASES.curtain
  gsap.fromTo(fxwScrim, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "power2.out" });
  gsap.fromTo(
    fxwPanel,
    { clipPath: "inset(100% 0% 0% 0% round 24px)" },
    { clipPath: "inset(0% 0% 0% 0% round 24px)", duration: 0.9, ease: EASES.curtain, clearProps: "clipPath" },
  );
}

function closeFxWindow() {
  if (!fxw || fxw.hidden) return;
  const done = () => {
    fxw.hidden = true;
    fxwFrame.src = "about:blank"; // stop the demo (and its WebGL context)
    fxwCurrent = null;
    document.documentElement.classList.remove("fxw-open");
    scroller.lenis?.start();
    setUrl(null);
    fxwReturnFocus?.focus?.({ preventScroll: true });
  };
  if (prefersReducedMotion()) return done();
  gsap.to(fxwScrim, { opacity: 0, duration: 0.5, ease: "power2.in" });
  gsap.fromTo(
    fxwPanel,
    { clipPath: "inset(0% 0% 0% 0% round 24px)" },
    { clipPath: "inset(0% 0% 100% 0% round 24px)", duration: 0.7, ease: EASES.curtain, onComplete: done },
  );
}

const stepFx = (dir) => {
  if (!fxwCurrent) return;
  const i = fxIds.indexOf(fxwCurrent);
  openFxWindow(fxIds[(i + dir + fxIds.length) % fxIds.length]);
};

if (fxw && !SOLO) {
  fxwFrame.addEventListener("load", () => {
    if (fxwFrame.src !== "about:blank") fxwFrame.classList.add("is-ready");
  });
  fxw.addEventListener("click", async (e) => {
    if (e.target.closest("[data-fxw-close]")) return closeFxWindow();
    if (e.target.closest("[data-fxw-prev]")) return stepFx(-1);
    if (e.target.closest("[data-fxw-next]")) return stepFx(1);
    if (e.target.closest("[data-fxw-replay]")) return fxwCurrent && loadFrame(fxwCurrent);
    const copy = e.target.closest("[data-fxw-copy]");
    if (copy && fxwCurrent) {
      try {
        const p = (await loadPrompts()).map[fxwCurrent];
        const text = copy.dataset.fxwCopy === "markup" ? p.markup : jsFor(p);
        flash(copy, (await copyText(text)) ? "copied ✓" : "copy failed");
      } catch {
        flash(copy, "unavailable");
      }
    }
  });
  window.addEventListener("keydown", (e) => {
    if (fxw.hidden) return;
    if (e.key === "Escape") closeFxWindow();
    else if (e.key === "ArrowLeft" && !e.target.closest?.("input, textarea")) stepFx(-1);
    else if (e.key === "ArrowRight" && !e.target.closest?.("input, textarea")) stepFx(1);
    else if (e.key === "Tab") {
      // keep focus inside the dialog
      const f = [...fxw.querySelectorAll("button, a[href], iframe, summary")].filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
  window.addEventListener("message", (e) => {
    if (e.source === fxwFrame.contentWindow && e.data?.akFxWindow === "close") closeFxWindow();
  });
  // Deep link: /demo/?open=<id> opens straight into that effect's window.
  const deep = params.get("open");
  if (deep) openFxWindow(deep);
}

/* ---------------------------------------------------------------- */
/* Teardown on navigation (matters in SPAs / HMR)                     */
/* ---------------------------------------------------------------- */
window.addEventListener("beforeunload", () => compose(...cleanups)());

// Expose for poking around in devtools.
window.__animKit = { scroller, menu, theme, eq, cleanups, openFxWindow, closeFxWindow };
