/* ShakeStack project page: input-stack viewer, linked result comparison, font picker.
 * Reads the site-config block in index.html and assets/manifest.js (written by build_site.py). */
(function () {
  "use strict";

  // Every link that leaves the page opens in a new tab; in-page anchors ("#...", e.g. the
  // contents) and "#" placeholders stay put. Runs once, on the links written in index.html.
  document.querySelectorAll("a[href]").forEach((a) => {
    if (a.getAttribute("href").startsWith("#")) return;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  });

  // Sans-serif candidates for the font picker (Google Fonts family specs).
  const FONTS = {
    "Instrument Sans": "Instrument+Sans:wght@400;500;600;700",
    "Schibsted Grotesk": "Schibsted+Grotesk:wght@400;500;600;700",
    "Hanken Grotesk": "Hanken+Grotesk:wght@400;500;600;700",
    "Bricolage Grotesque": "Bricolage+Grotesque:opsz,wght@12..96,400;12..96,500;12..96,600;12..96,700",
    "Familjen Grotesk": "Familjen+Grotesk:wght@400;500;600;700",
    "Geist": "Geist:wght@400;500;600;700",
    "Onest": "Onest:wght@400;500;600;700",
  };

  const CFG = JSON.parse(document.getElementById("site-config").textContent);
  // "figure_width": "full" (figures span the wide sections) or "column" (figures as wide as the text column);
  // ?figures=column / =full in the URL overrides it
  // Figures are as wide as the text column (html.figs-column; site.css); the results tables sit side by side, compact.
  document.documentElement.classList.add("figs-column");

  // Authors: on one line when they fit; when they would wrap (phones), one per line instead of a ragged wrap.
  {
    const au = document.querySelector(".authors");
    if (au) {
      const fit = () => {
        au.classList.remove("stacked");
        const tops = [...au.children].map((c) => c.offsetTop);
        au.classList.toggle("stacked", tops.some((t) => t !== tops[0]));
      };
      new ResizeObserver(fit).observe(au.parentElement);
      document.fonts && document.fonts.ready.then(fit);
      fit();
    }
  }
  // "gallery_heading": false hides the Gallery heading visually (it stays for the contents and
  // screen readers) and closes the gap, so the examples follow the title block directly
  // (?gallery_heading=0 / =1 in the URL overrides it; the corner controls set that)
  const galleryHeading = (() => {
    const q = new URLSearchParams(location.search).get("gallery_heading");
    return q === null ? CFG.gallery_heading !== false : q !== "0";
  })();
  document.getElementById("gallery")?.classList.toggle("no-heading", !galleryHeading);
  const MAN = window.SITE_MANIFEST || { methods: {}, examples: {} };
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const el = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; };

  // ---------------------------------------------------------------- fonts
  function setupFonts() {
    const url = new URL(location.href);
    let font = url.searchParams.get("font") || CFG.font;
    if (!(font in FONTS)) font = Object.keys(FONTS)[0];
    const families = CFG.font_picker ? Object.values(FONTS) : [FONTS[font]];
    const link = el("link", null, document.head);
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?" + families.map((f) => "family=" + f).join("&") + "&display=swap";
    const apply = (f) => document.documentElement.style.setProperty("--font", `"${f}", system-ui, sans-serif`);
    apply(font);
    // accent colors of three header pieces: config "colors" (palette names), overridden by the URL
    const COLORS = {
      ink: "var(--c-ink)", orange: "var(--c-orange)", blue: "var(--c-blue)", sky: "var(--c-sky)",
      green: "var(--c-green)", yellow: "var(--c-yellow)", pink: "var(--m-zerene-DMap)",
      purple: "var(--c-purple)", gray: "var(--c-gray)",
    };
    const PARTS = { authors: ["Authors", "--author-c", "orange"], tldr: ["TL;DR", "--tldr-c", "orange"], buttons: ["Buttons", "--btn-c", "ink"] };
    const colorOf = (part) => {
      const v = url.searchParams.get(part) || (CFG.colors || {})[part] || PARTS[part][2];
      return v in COLORS ? v : PARTS[part][2];
    };
    const setColor = (part, v) => document.documentElement.style.setProperty(PARTS[part][1], COLORS[v]);
    Object.keys(PARTS).forEach((p) => setColor(p, colorOf(p)));
    if (!CFG.font_picker) return;
    // design controls in the corner (font_picker: false removes them): font, part colors, Gallery heading
    const box = el("div", "font-picker", document.body);
    const fl = el("label", null, box);
    fl.append("Font");
    const sel = el("select", null, fl);
    Object.keys(FONTS).forEach((f) => sel.add(new Option(f, f, false, f === font)));
    sel.addEventListener("change", () => {
      apply(sel.value);
      url.searchParams.set("font", sel.value);
      history.replaceState(null, "", url);
    });
    Object.entries(PARTS).forEach(([part, [label]]) => {
      const l = el("label", null, box);
      const sw = el("i", "swatch", l);
      l.append(label);
      const cs = el("select", null, l);
      Object.keys(COLORS).forEach((c) => cs.add(new Option(c, c, false, c === colorOf(part))));
      const show = () => { sw.style.background = COLORS[cs.value]; };
      show();
      cs.addEventListener("change", () => {
        setColor(part, cs.value);
        show();
        url.searchParams.set(part, cs.value);
        history.replaceState(null, "", url);
      });
    });
    const hl = el("label", "check", box);
    const cb = el("input", null, hl);
    cb.type = "checkbox";
    cb.checked = galleryHeading;
    hl.append("Gallery heading");
    cb.addEventListener("change", () => {
      document.getElementById("gallery")?.classList.toggle("no-heading", !cb.checked);
      url.searchParams.set("gallery_heading", cb.checked ? "1" : "0");
      history.replaceState(null, "", url);
    });
  }

  // ---------------------------------------------------------------- linked zoom
  // Every member shows the same normalized point; hovering any of them moves all. A click pins the tile
  // where it is (the pointer can leave it); another click releases it (and moves it to the pointer).
  function zoomGroup(members, zoom, after) {
    let pos = [0.5, 0.5], pinned = false;
    const pin = (on) => { pinned = on; members.forEach((m) => m.lens.classList.toggle("pinned", on)); };
    const render = () => { renderAll(); if (after) after(); };
    const renderAll = () => members.forEach((m) => {
      const src = m.img.getAttribute("src");
      if (!src) return;
      const fw = m.frame.clientWidth, fh = m.frame.clientHeight;
      const pw = m.panel.clientWidth, ph = m.panel.clientHeight;
      if (!fw || !pw) return;
      const ww = Math.min(fw, pw / zoom), wh = Math.min(fh, ph / zoom);
      const cx = clamp(pos[0] * fw, ww / 2, fw - ww / 2), cy = clamp(pos[1] * fh, wh / 2, fh - wh / 2);
      Object.assign(m.lens.style, { left: cx - ww / 2 + "px", top: cy - wh / 2 + "px", width: ww + "px", height: wh + "px" });
      Object.assign(m.panel.style, {
        backgroundImage: `url("${src}")`,
        backgroundSize: `${fw * zoom}px ${fh * zoom}px`,
        backgroundPosition: `${-(cx * zoom - pw / 2)}px ${-(cy * zoom - ph / 2)}px`,
      });
    });
    members.forEach((m) => {
      m.frame = m.img.parentElement;
      m.lens = el("div", "lens", m.frame);
      const move = (e) => {
        const r = m.frame.getBoundingClientRect();
        pos = [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)];
        render();
      };
      m.frame.addEventListener("pointermove", (e) => { if (!pinned && (e.pointerType === "mouse" || e.buttons & 1)) move(e); });
      m.frame.addEventListener("pointerdown", (e) => {
        if (e.pointerType !== "mouse") { if (!pinned) move(e); return; }   // touch / pen: drag as before
        if (e.button !== 0) return;
        move(e);
        pin(!pinned);
      });
      new ResizeObserver(render).observe(m.panel);
      new ResizeObserver(render).observe(m.frame);
    });
    return { render, setPos: (p) => { pin(false); pos = p.slice(); render(); } };
  }

  // ---------------------------------------------------------------- table of contents
  // Built from the page's own h2/h3 headings, so it always matches the text.
  function setupToc() {
    // one entry per section heading (h2); data-toc="" leaves a heading out, data-toc="X" relabels it
    const heads = [...document.querySelectorAll(".wrap section h2")].filter((h) => h.offsetParent && h.dataset.toc !== "");
    if (heads.length < 2) return;
    const slug = (t) => t.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const nav = el("nav", "toc", document.body);
    nav.setAttribute("aria-label", "Contents");
    const ol = el("ol", null, nav);
    const links = heads.map((h) => {
      // a section's h2 links to the section's own id; other headings get one from their text
      const sec = h.tagName === "H2" && h.closest("section");
      let id = h.id || (sec && sec.id);
      if (!id) { id = slug(h.textContent); for (let k = 2; document.getElementById(id); k++) id = slug(h.textContent) + "-" + k; h.id = id; }
      const li = el("li", "lvl-" + h.tagName[1], ol);
      const a = el("a", null, li);
      a.href = "#" + id;
      el("span", "dash", a);
      el("span", "label", a).textContent = h.dataset.toc || h.textContent;
      return a;
    });
    const spy = () => {
      const y = innerHeight * 0.3;
      let cur = -1;                                     // nothing marked above the first entry
      heads.forEach((h, i) => { if (h.getBoundingClientRect().top < y) cur = i; });
      links.forEach((a, i) => a.classList.toggle("on", i === cur));
    };
    addEventListener("scroll", spy, { passive: true });     // a few rect reads: cheap enough to run per event
    addEventListener("resize", spy);
    spy();
    // ids are assigned here, after the browser's own #hash jump, so honour a #hash link now
    const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) requestAnimationFrame(() => target.scrollIntoView());
  }

  // ---------------------------------------------------------------- scroll hint
  // A faint white fade along the bottom of the window while there is more page below.
  function setupScrollFade() {
    const fade = el("div", "scroll-fade", document.body);
    fade.setAttribute("aria-hidden", "true");
    const update = () => {
      const left = document.documentElement.scrollHeight - (scrollY + innerHeight);
      fade.classList.toggle("on", left > 8);
    };
    addEventListener("scroll", update, { passive: true });
    addEventListener("resize", update);
    new ResizeObserver(update).observe(document.body);        // images loading change the height
    update();
  }

  // ---------------------------------------------------------------- example bar
  // An example row that is wider than its bar scrolls; each side with more thumbnails beyond it fades out and shows
  // its arrow (both arrows keep their space, so the row does not shift when one appears).
  function barArrows(bar, row, prev, next) {
    const overflow = () => {
      const more = row.scrollWidth - row.clientWidth;
      bar.classList.toggle("overflow", more > 1);
      bar.classList.toggle("more-left", more > 1 && row.scrollLeft > 2);
      bar.classList.toggle("more-right", more > 1 && row.scrollLeft < more - 2);
    };
    new ResizeObserver(overflow).observe(row);
    new ResizeObserver(overflow).observe(bar);
    row.addEventListener("scroll", overflow, { passive: true });
    const page = (d) => row.scrollBy({ left: d * row.clientWidth * 0.8 });
    prev.addEventListener("click", () => page(-1));
    next.addEventListener("click", () => page(1));
  }

  // The gallery's example picker, for the page's other viewers (variance.js, warping.js): the same examples,
  // thumbnails and labels. available(n): false greys an example out (its title says why: `why`); onPick(i, ex).
  function exampleBar(parent, onPick, available = () => true, why = "") {
    const bar = el("div", "example-bar inline", parent);
    el("span", "bar-label", bar).textContent = "Example";
    const prev = el("button", "bar-scroll prev", bar);
    const row = el("div", "examples", bar);
    const next = el("button", "bar-scroll next", bar);
    [prev, next].forEach((b, k) => { b.type = "button"; b.innerHTML = k ? "&rsaquo;" : "&lsaquo;"; b.setAttribute("aria-label", `Scroll examples ${k ? "right" : "left"}`); });
    const thumbs = examples.map((ex, i) => {
      const t = el("button", "thumb", row);
      t.type = "button";
      const ok = available(ex.n);
      t.title = ok ? `${ex.label} (scene ${ex.n})` : `${ex.label}: ${why}`;
      t.disabled = !ok;
      const img = el("img", null, t);
      img.loading = "lazy";
      img.src = ex.thumb; img.alt = ex.label;
      el("span", "tlabel", t).textContent = ex.label;
      t.addEventListener("click", () => select(i));
      return t;
    });
    barArrows(bar, row, prev, next);
    function select(i) {
      thumbs.forEach((t, k) => { t.classList.toggle("on", k === i); t.setAttribute("aria-pressed", k === i); });
      onPick(i, examples[i]);
    }
    return { select, first: () => examples.findIndex((ex) => available(ex.n)) };
  }

  function setupBar() {
    const bar = $("exampleBar"), row = $("thumbs");
    // "stuck": the bar has reached the top of the window (its sentinel scrolled out above)
    new IntersectionObserver(([e]) => bar.classList.toggle("stuck", !e.isIntersecting && e.boundingClientRect.top < 0))
      .observe($("barSentinel"));
    // The thumbnails sit centered; if they are wider than the bar, the row scrolls (barArrows)
    barArrows(bar, row, $("barPrev"), $("barNext"));
    // The table of contents sits in the top-right corner, and moves below the bar only while the
    // bar is at the top of the window: stuck there, or sliding up out of it at the gallery's end
    // (the contents then follow its lower edge back up). Sticking and unsticking slide it briefly.
    const toc = document.querySelector(".toc");
    if (toc) {
      const TOP = 18;
      let wasUnder = null, glideTimer = 0;
      const place = () => {
        const r = bar.getBoundingClientRect();
        const under = r.top <= 1 && r.bottom > 0;
        if (wasUnder !== null && under !== wasUnder && r.top > -2) {   // stuck / unstuck, not leaving
          toc.classList.add("glide");
          clearTimeout(glideTimer);
          glideTimer = setTimeout(() => toc.classList.remove("glide"), 260);
        }
        wasUnder = under;
        toc.style.top = (under ? Math.max(TOP, r.bottom + 14) : TOP) + "px";
      };
      addEventListener("scroll", place, { passive: true });
      addEventListener("resize", place);
      place();
    }
  }

  // ---------------------------------------------------------------- focal-plane diagram (3D)
  // The nine input photos as cards in a CSS 3D scene, one per focal plane, near (front) -> far
  // (back) by focus_rank. Each card sits where the camera pointed for that shot: shifted and
  // tilted in proportion to its measured shake, in a fixed pseudo-random direction per photo.
  // The current photo's card is opaque and outlined; the rest are faint. Clicking a card shows
  // that photo (onPick(k), k = the frame's index, near -> far).
  function planesDiagram(fig, onPick) {
    const D = 240, SHAKE_REF = 400;                     // stack depth (px); shake drawn at full size
    let ex = null, cards = [], cap = null, world = null;
    const rnd = (k, a, b) => { const t = Math.sin(k * a + b) * 43758.5453; return t - Math.floor(t); };
    const pose = (k) => {
      if (!ex.shake[k]) return { dx: 0, dy: 0, rot: 0 };
      const s = Math.min(1, ex.shake[k] / SHAKE_REF), m = 5 + 14 * s;
      const sgn = (v) => (v < 0.5 ? -1 : 1);
      const u = rnd(k, 12.99, 4.1), v = rnd(k, 78.23, 1.7), w = rnd(k, 39.34, 2.3);
      return { dx: sgn(u) * m * (0.4 + 0.6 * v), dy: sgn(v) * m * (0.4 + 0.6 * w), rot: sgn(w) * (1.5 + 5 * s) * (0.5 + 0.5 * u) };
    };
    const div = (cls, parent) => el("div", cls, parent);
    function build(example) {
      ex = example;
      const n = ex.frames.length;
      const scene = div("pl-scene");
      world = div("pl-world", scene);
      const poses = ex.frames.map((_, k) => pose(k));
      cards = ex.frames.map((src, k) => {
        const c = div("pl-card", world);
        const z = -D * (ex.focusRank[k] / Math.max(1, n - 1));
        const { dx, dy, rot } = poses[k];
        c.style.transform = `translate3d(${dx}px, ${dy}px, ${z}px) rotate(${rot}deg)`;
        const img = el("img", null, c);
        img.src = src; img.alt = ""; img.draggable = false;
        c.setAttribute("role", "button");
        c.tabIndex = 0;
        c.title = `Focal plane ${ex.focusRank[k] + 1}`;
        c.setAttribute("aria-label", `Show focal plane ${ex.focusRank[k] + 1}`);
        const pick = () => onPick && onPick(k);
        c.addEventListener("click", pick);
        c.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
        return c;
      });
      // one arrow along the depth axis, drawn in a vertical plane so it recedes with the cards in
      // perspective. The plane sits just outside the cards' volume (beside them on the viewer's
      // side, level with their lower edges), so no card can cut through it.
      const L = D, ns = "http://www.w3.org/2000/svg";             // nearest card (z = 0) to farthest (z = -D)
      const reach = (axisHalf, other) => Math.max(...poses.map((p) => Math.abs(p[axisHalf[0]]) + axisHalf[1] + other * Math.sin(Math.abs(p.rot) * Math.PI / 180)));
      const xOut = reach(["dx", 64], 36) + 8, yLow = reach(["dy", 36], 64);
      const axis = div("pl-depth", world);
      Object.assign(axis.style, { width: L + "px", left: -L / 2 + "px",
        transform: `translate3d(${xOut}px, ${yLow - 4}px, ${-D / 2}px) rotateY(90deg)` });
      const svg = document.createElementNS(ns, "svg");
      svg.setAttribute("viewBox", `0 0 ${L} 22`);
      svg.innerHTML = `<line x1="0" y1="15" x2="${L - 9}" y2="15"/><path d="M${L - 10} 10.5 L${L} 15 L${L - 10} 19.5 Z"/>`;
      axis.appendChild(svg);
      const tips = [0, L].map((x) => { const m = div("pl-tip", axis); m.style.left = x + "px"; return m; });   // arrow ends, for the label
      // its label is flat text (rotated in 2D to run along the arrow), just below its midpoint
      const label = el("span", "pl-depth-label");
      label.textContent = "depth";
      cap = el("figcaption");
      fig.replaceChildren(scene, label, cap);
      // Fit: scale and shift the projected drawing (cards + arrow) so it fills the panel above the
      // caption: top edge level with the panel's (and so the zoom tile's) top, centred across.
      const fit = () => {
        scene.style.transform = "none";
        const S = scene.getBoundingClientRect();
        if (!S.width || !S.height) return;
        const bs = [...cards, axis].map((e) => e.getBoundingClientRect());
        const l = Math.min(...bs.map((b) => b.left)) - S.left, r = Math.max(...bs.map((b) => b.right)) - S.left;
        const t = Math.min(...bs.map((b) => b.top)) - S.top, b = Math.max(...bs.map((b) => b.bottom)) - S.top;
        const k = Math.min(S.width / (r - l), S.height / (b - t));
        scene.style.transform = `translate(${(S.width - k * (r - l)) / 2 - k * l}px, ${-k * t}px) scale(${k})`;
        const F = fig.getBoundingClientRect();
        const [p, q] = tips.map((m) => { const b = m.getBoundingClientRect(); return [b.left + b.width / 2 - F.left, b.top + b.height / 2 - F.top]; });
        const ang = Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI;
        Object.assign(label.style, { left: (p[0] + q[0]) / 2 + "px", top: (p[1] + q[1]) / 2 + "px",
          transform: `rotate(${ang}deg) translate(-50%, 3px)` });
      };
      new ResizeObserver(fit).observe(fig);
      requestAnimationFrame(fit);
    }
    function show(k) {
      if (!ex) return;
      cards.forEach((c, i) => c.classList.toggle("on", i === k));
      cap.textContent = `Focal plane ${ex.focusRank[k] + 1} of ${ex.frames.length}`;
    }
    return { build, show };
  }

  // ---------------------------------------------------------------- result -> zoom connectors
  // A band filled with the method's faint color, flush with both outlines: it rises from the
  // tile's top edge (as wide as the tile's outline) and flares out in concave elliptical fillets to meet
  // the bottom of the result image. Its ends tuck under the two outlines, so there is no seam.
  function connectors(compare, sides) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "connectors");
    svg.setAttribute("aria-hidden", "true");
    compare.prepend(svg);
    const paths = sides.map(() => svg.appendChild(document.createElementNS(NS, "path")));
    // outline width = spread of the element's box-shadow ring
    const ring = (e) => { const m = getComputedStyle(e).boxShadow.match(/([\d.]+)px(?!.*px)/); return m ? parseFloat(m[1]) : 0; };
    return () => {
      const box = compare.getBoundingClientRect();
      svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
      sides.forEach((sd, i) => {
        const F = sd.frame.getBoundingClientRect(), T = sd.tile.getBoundingClientRect();
        if (!F.width || !T.width) return;
        const of = ring(sd.frame), ot = ring(sd.tile);
        const fr = parseFloat(getComputedStyle(sd.frame).borderBottomLeftRadius) || 0;
        const yE = F.bottom - box.top + of;                    // visible bottom of the result's outline
        const yT = T.top - box.top - ot;                       // visible top of the tile's outline
        const xl = T.left - box.left - ot, xr = T.right - box.left + ot;
        const h = Math.max(0, yT - yE);
        // elliptical fillets: span the whole gap vertically and flare FLARE x as far sideways,
        // but stay on the straight part of the image's bottom edge
        const FLARE = 3;
        const rl = clamp(xl - (F.left - box.left + fr + of), 0, FLARE * h);
        const rr = clamp((F.right - box.left - fr - of) - xr, 0, FLARE * h);
        const top = yE - of - 1, bot = yT + ot + 1;           // hidden under the outlines
        paths[i].setAttribute("d", [
          `M ${xl - rl} ${top}`, `L ${xr + rr} ${top}`, `L ${xr + rr} ${yE}`,
          `A ${rr} ${h} 0 0 0 ${xr} ${yT}`, `L ${xr} ${bot}`, `L ${xl} ${bot}`,
          `L ${xl} ${yT}`, `A ${rl} ${h} 0 0 0 ${xl - rl} ${yE}`, "Z",
        ].join(" "));
        paths[i].style.fill = `color-mix(in srgb, ${sd.color()} 16%, #fff)`;
      });
    };
  }

  // ---------------------------------------------------------------- examples
  const examples = [], missing = [];
  CFG.examples.forEach((e, i) => {
    const ex = typeof e === "number" ? { n: e } : { ...e };
    const m = MAN.examples[String(ex.n)];
    if (!m) { missing.push(ex.n); return; }
    const dir = `assets/examples/${ex.n}/`;
    // Frames are shown near -> far (focus_rank 0 = nearest); the manifest lists the anchor first.
    const rank = m.focus_rank || m.frames.map((_, k) => k);
    const order = m.frames.map((_, k) => k).sort((a, b) => rank[a] - rank[b]);
    examples.push({
      ...ex,
      label: ex.label || `Example ${i + 1}`,
      focus: ex.focus || [0.5, 0.5],
      thumb: dir + "thumb.jpg",
      frames: order.map((k) => dir + m.frames[k]),
      focusRank: order.map((_, i) => i),
      shake: order.map((k) => (m.shake ? m.shake[k] : 0)),
      ours: dir + "ours.jpg",
      baselines: CFG.baselines.filter((b) => m.methods.includes(b)).map((b) => ({ key: b, src: `${dir}${b}.jpg`, ...MAN.methods[b] })),
    });
  });
  if (missing.length) {
    $("missing").hidden = false;
    $("missing").textContent = `Not exported yet: example${missing.length > 1 ? "s" : ""} ${missing.join(", ")}. Run build_site.py.`;
  }
  // the examples, for the other pickers (one list: the site-config's)
  window.SHAKESTACK_EXAMPLES = { list: examples, bar: exampleBar };
  setupToc();
  setupScrollFade();
  if (!examples.length) { setupFonts(); return; }

  let cur = 0, frame = 0, baseline = CFG.default_baseline, timer = null;
  const diagram = planesDiagram($("planes"), (k) => { stopFlip(); frame = k; renderFrame(); });
  const bracketZoom = zoomGroup([{ img: $("bracketImg"), panel: $("bracketZoom") }], CFG.input_zoom || 3);
  let drawConnectors = null;
  const resultZoom = zoomGroup([
    { img: $("oursImg"), panel: $("oursZoom") },
    { img: $("baselineImg"), panel: $("baselineZoom") },
  ], CFG.result_zoom || 4, () => drawConnectors && drawConnectors());
  const oursColor = getComputedStyle(document.documentElement).getPropertyValue("--c-orange").trim();
  drawConnectors = connectors(document.querySelector(".compare"), [
    { frame: $("oursFrame"), tile: $("oursZoom"), color: () => oursColor },
    { frame: $("baselineFrame"), tile: $("baselineZoom"),
      color: () => $("baselineFrame").style.getPropertyValue("--m") || "#999" },
  ]);

  function renderFrame() {
    const ex = examples[cur];
    $("bracketImg").src = ex.frames[frame];
    $("counter").textContent = `${frame + 1} / ${ex.frames.length}`;
    [...$("dots").children].forEach((d, k) => d.classList.toggle("on", k === frame));
    diagram.show(frame);
    bracketZoom.render();
  }

  function renderResults() {
    const ex = examples[cur];
    const b = ex.baselines.find((x) => x.key === baseline) || ex.baselines[0];
    $("oursImg").src = ex.ours;
    // the baseline: a dropdown button in its color (the "Baseline" label beside it) and a menu of every method
    const picker = $("baselinePicker");
    if (!picker.firstChild) {
      const btn = el("button", "bl-btn", picker);
      btn.type = "button";
      btn.setAttribute("aria-haspopup", "listbox");
      const menu = el("div", "bl-menu", picker);
      menu.setAttribute("role", "listbox");
      menu.hidden = true;
      const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); };
      btn.addEventListener("click", (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute("aria-expanded", String(!menu.hidden)); });
      document.addEventListener("click", (e) => { if (!picker.contains(e.target)) close(); });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
      picker.close = close;
    }
    const [btn, menu] = picker.children;
    btn.style.setProperty("--m", b ? b.color : "var(--ink)");
    btn.innerHTML = "";
    el("span", "bl-name", btn).textContent = b ? b.label : "";
    el("span", "bl-caret", btn).textContent = "▾";
    menu.replaceChildren(...ex.baselines.map((x) => {
      const it = el("button", "bl-item");
      it.type = "button";
      it.setAttribute("role", "option");
      it.setAttribute("aria-selected", String(!!b && x.key === b.key));
      it.style.setProperty("--m", x.color);
      it.classList.toggle("on", !!b && x.key === b.key);
      el("i", null, it);
      el("span", null, it).textContent = x.label;
      it.addEventListener("click", () => { baseline = x.key; picker.close(); renderResults(); });
      return it;
    }));
    if (b) {
      $("baselineImg").src = b.src;
      $("baselineFrame").style.setProperty("--m", b.color);
      $("baselineZoom").style.setProperty("--m", b.color);
      $("baselineImg").alt = `${b.label} result`;
    }
    resultZoom.render();
  }

  function selectExample(i) {
    cur = i;
    const ex = examples[i];
    frame = 0;                                   // nearest focus first
    [...$("thumbs").children].forEach((t, k) => {
      t.classList.toggle("on", k === i);
      t.setAttribute("aria-pressed", k === i);
    });
    const tr = $("thumbs").children[i].getBoundingClientRect(), rr = $("thumbs").getBoundingClientRect();
    if (tr.left < rr.left || tr.right > rr.right) $("thumbs").scrollBy({ left: tr.left - rr.left - 12 });
    $("dots").replaceChildren(...ex.frames.map((_, k) => {
      const d = el("button");
      d.type = "button";
      d.setAttribute("aria-label", `Frame ${k + 1}`);
      d.addEventListener("click", () => { stopFlip(); frame = k; renderFrame(); });
      return d;
    }));
    ex.frames.forEach((src) => { new Image().src = src; });  // preload, so flipping does not flicker
    diagram.build(ex);
    bracketZoom.setPos(ex.focus);
    resultZoom.setPos(ex.focus);
    renderFrame();
    renderResults();
  }

  // thumbnails
  examples.forEach((ex, i) => {
    const t = el("button", "thumb", $("thumbs"));
    t.type = "button";
    t.title = `${ex.label} (scene ${ex.n})`;
    const img = el("img", null, t);
    img.src = ex.thumb; img.alt = ex.label;
    el("span", "tlabel", t).textContent = ex.label;
    t.addEventListener("click", () => selectExample(i));
  });

  // flipping
  const play = $("bracketPlay");
  function step(d) { const n = examples[cur].frames.length; frame = (frame + d + n) % n; renderFrame(); }
  // the button shows the action it performs: "Pause" while the stack plays, "Play" while paused
  const ICON = {
    play: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.8v8.4L10 6z"/></svg>',
    pause: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 1.8h2.6v8.4H2.5zM6.9 1.8h2.6v8.4H6.9z"/></svg>',
  };
  const setPlay = (playing) => { play.innerHTML = playing ? ICON.pause + "Pause" : ICON.play + "Play"; };
  function stopFlip() { clearInterval(timer); timer = null; setPlay(false); }
  function startFlip() { stopFlip(); timer = setInterval(() => step(1), CFG.autoflip_ms || 650); setPlay(true); }
  play.addEventListener("click", () => (timer ? stopFlip() : startFlip()));
  $("bracketPrev").addEventListener("click", () => { stopFlip(); step(-1); });
  $("bracketNext").addEventListener("click", () => { stopFlip(); step(1); });

  setupFonts();
  setupBar();
  selectExample(0);
  if (CFG.autoflip !== false) startFlip(); else stopFlip();
})();
