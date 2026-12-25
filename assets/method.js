/* Interactive versions of the paper's two method figures (data: export_method_figs.py -> assets/method/).
 *
 *   #dataFig     the synthetic data pipeline (the paper figure's flower example), stepped through: video frames,
 *                depth, HDR, ray-traced PSF, convolution, edge correction, imperfections, focal stack. Each step animates: the
 *                frames shuffle onto their deck, or a pop-up sweeps from the stage's input to its output.
 *   #cascadeFig  the cascaded model, stepped through: input, downscale, low-res branch, high-res latents,
 *                one tile, all tiles (dropping onto the canvas in random batches), result. Back / Next, or
 *                click a step. Going forward, each step's parts enter in data-flow order; parts of later
 *                steps are drawn as unlabeled gray outlines.
 */
(() => {
  "use strict";
  const META = window.SHAKESTACK_METHOD || {};
  const BASE = "assets/method/";
  const SVGNS = "http://www.w3.org/2000/svg";
  const el = (tag, cls, parent, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  };
  const svgEl = (tag, attrs, parent) => {
    const e = document.createElementNS(SVGNS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const arrowMarker = (svg, id, color) => {
    const defs = svg.querySelector("defs") || svgEl("defs", {}, svg);
    const m = svgEl("marker", { id, viewBox: "0 0 10 10", refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse", markerUnits: "userSpaceOnUse" }, defs);
    svgEl("path", { d: "M1,1.5 L8.5,5 L1,8.5", fill: "none", stroke: color, "stroke-width": 1.6, "stroke-linecap": "round", "stroke-linejoin": "round" }, m);
  };
  // a path from p to q: straight, or a cubic leaving / entering along the given directions ("h" / "v")
  const curve = (p, q, d0 = "h", d1 = "h") => {
    if (p[0] === q[0] || p[1] === q[1]) return `M${p[0]},${p[1]} L${q[0]},${q[1]}`;
    const k = 0.55;
    const c0 = d0 === "h" ? [p[0] + (q[0] - p[0]) * k, p[1]] : [p[0], p[1] + (q[1] - p[1]) * k];
    const c1 = d1 === "h" ? [q[0] - (q[0] - p[0]) * k, q[1]] : [q[0], q[1] - (q[1] - p[1]) * k];
    return `M${p[0]},${p[1]} C${c0[0]},${c0[1]} ${c1[0]},${c1[1]} ${q[0]},${q[1]}`;
  };

  // ======================================================================== data figure
  // The paper's data figure, stepped through like the model figure. Each step brings in its part of the pipeline
  // (later parts are gray outlines) and plays a small animation: the frames being shuffled, or a pop-up that
  // sweeps from a stage's input to its output (over the whole image or a close-up; hover to swipe yourself).
  function dataFigure(root) {
    const D = META.data;
    if (!root || !D) return;
    const img = (name) => `${BASE}data/${name}.jpg`;
    const N = D.n, V = D.view;
    const [ex, ey, ew, ea] = D.edge, [ix, iy, is] = D.imp;
    // the edge close-up: the paper figure's crop (centre and height), widened to aspect a (w / h)
    const edgeCrop = (a) => [ex, ey, (ew / ea) * a, a];
    const S = { frames: 0, depth: 1, hdr: 2, psf: 3, conv: 4, edge: 5, imp: 6, stack: 7 };
    const STEPS = [
      ["Video frames", "We sample evenly spaced frames from a DL3DV-10K video, check that they do not span a cut, and shuffle their order. This gives us a stack of sharp, naturally misaligned images."],
      ["Depth", "For each frame, we compute a depth map using InfiniDepth and Depth Anything 3."],
      ["HDR", "Since defocus blur physically occurs on a camera's sensor, before tonemapping, we infer each frame's luminance (linear HDR) map, recovering the brightness of clipped highlights."],
      ["Ray-traced PSF", "We ray-trace real lens designs with the DeepLens simulator: light from a point source passes through the lens and lands on the sensor as a point spread function (PSF), whose size grows with the point's distance from the focus plane. These PSFs are more realistic than idealized disc or gaussian blur kernels."],
      ["Convolution", "We convolve the linear HDR image with depth-dependent PSFs and tonemap back to ordinary pixels. The image looks realistically blurred is almost ready."],
      ["Edge correction", "A pass with BokehMe's neural renderer resolves the convolution's artifacts at depth boundaries (close-up shown here)."],
      ["Imperfections", "We add ISO noise, vignetting, chromatic aberration, and exposure and white-balance flicker between frames (close-up shown here)."],
      ["Focal stack", "Repeating this for every frame, each at its own focus distance, gives pairs of blurry inputs with matching sharp ground truths."],
    ];
    // what each pop-up compares: [before, after] images, their labels, and an optional close-up (cx, cy, width, aspect)
    const POP = {
      [S.depth]: { b: "01_clean", a: "02_depth", lb: "Frame", la: "Depth" },
      [S.hdr]: { b: "01_clean", a: "hdr", lb: "Frame", la: "Luminance (HDR)" },
      [S.conv]: { b: "01_clean", a: "04_blur_no_edge_fix", lb: "Sharp", la: "Convolved" },
      [S.edge]: { b: "04_blur_no_edge_fix", a: "06_blur_edge_fix", lb: "Before", la: "After", crop: edgeCrop(4 / 3) },
      [S.imp]: { b: "07_highlights", a: "08_imperfections", lb: "Clean render", la: "With imperfections", crop: [ix, iy, is, 4 / 3] },
    };
    // frames: the shown view in front of both decks, the rest in the dataset's order
    const order = [V, ...[...Array(N).keys()].filter((k) => k !== V)];

    const fig = el("div", "dg-fig", root);
    const svg = svgEl("svg", { class: "dg-arrows" }, fig);
    arrowMarker(svg, "dgHead", "#222222");
    const parts = [];
    const part = (step, e) => { e.dataset.step = step; parts.push(e); return e; };
    const photo = (parent, src) => { const i = el("img", null, parent); i.src = src; i.alt = ""; return i; };
    const node = (parent, step, cls) => {
      const n = part(step, el("button", "dg-node " + (cls || ""), parent));
      n.type = "button";
      n.setAttribute("aria-label", STEPS[step][0]);
      n.addEventListener("click", () => go(step));
      el("span", "dg-num", n, String(step + 1));                // its step's number, shown on the next step's placeholders
      return n;
    };
    const deck = (parent, srcs) => {
      const w = el("div", "dg-deck-wrap", parent);
      const d = el("div", "dg-deck", w);
      d.style.setProperty("--n", srcs.length);
      return srcs.map((s, i) => {                               // i = 0: front
        const c = el("div", "dg-card", d);
        c.style.setProperty("--i", i);
        photo(c, s);
        return c;
      });
    };
    // a close-up of a 16:9 image as a CSS background: centre (cx, cy), width s (fractions of the frame)
    const crop = (parent, name, cx, cy, s, aspect) => {
      const c = el("div", "dg-crop", parent);
      const sh = (s * 16) / 9 / aspect;
      c.style.backgroundImage = `url(${img(name)})`;
      c.style.backgroundSize = `${100 / s}% auto`;
      c.style.backgroundPosition = `${((cx - s / 2) / (1 - s)) * 100}% ${((cy - sh / 2) / (1 - sh)) * 100}%`;
      c.style.aspectRatio = String(aspect);
      return c;
    };
    const title = (parent, step, text, cls) => part(step, el("div", cls, parent, text));

    // left column: Video (film strip) over Shuffled frames (deck)
    const left = el("div", "dg-side", fig);
    title(left, S.frames, "Video", "dg-title");
    const film = node(left, S.frames, "dg-film");
    [0, 3, 6].forEach((k) => photo(el("div", "dg-film-frame", film), img(`sharp_${k}`)));
    const shuffled = node(left, S.frames, "dg-plain");
    const shuffledCards = deck(shuffled, order.map((k) => img(`sharp_${k}`)));
    title(left, S.frames, "Shuffled frames", "dg-title bottom");

    // Per-Image Processing
    const panel = el("div", "dg-panel", fig);   // (its frame: the arrows to the decks start at it)
    el("div", "dg-panel-title", panel, "Per-Image Processing");
    const grid = el("div", "dg-grid", panel);
    const cell = (label, step, src, below) => {
      const c = el("div", "dg-cell", grid);
      if (!below) title(c, step, label, "dg-label");
      const n = node(c, step);
      if (src) photo(n, src);
      if (below) title(c, step, label, "dg-label bottom");
      return n;
    };
    const hdr = cell("HDR Estimation", S.hdr, img("hdr"));
    const conv = cell("Convolution", S.conv, img("04_blur_no_edge_fix"));
    const edge = cell("Edge Correction", S.edge, img("06_blur_edge_fix"));
    const imp = cell("Imperfections", S.imp, img("08_imperfections"));
    const depth = cell("Depth Estimation", S.depth, img("02_depth"), true);
    const psf = cell("Ray-traced PSF", S.psf, null, true);
    psf.classList.add("dg-box");
    photo(psf, `${BASE}data/psf.png`).classList.add("dg-psf");
    const edgeBox = cell("Boundary fix", S.edge, null, true);
    edgeBox.classList.add("dg-box", "dg-pair");
    crop(edgeBox, "04_blur_no_edge_fix", ...edgeCrop(0.8));     // the paper figure's crops, a little wider
    el("span", "dg-pair-arrow", edgeBox, "→");
    crop(edgeBox, "06_blur_edge_fix", ...edgeCrop(0.8));
    const impBox = cell("Noise, vignetting, …", S.imp, null, true);
    impBox.classList.add("dg-box", "dg-imp");
    crop(impBox, "08_imperfections", ix, iy, is, 16 / 9);

    // right column: Focal Stack over Sharp Images
    const right = el("div", "dg-side", fig);
    title(right, S.stack, "Focal Stack", "dg-title");
    const stackDeck = node(right, S.stack, "dg-plain");
    const stackCards = deck(stackDeck, order.map((k) => img(`bracket_${k}`)));
    const sharpDeck = node(right, S.stack, "dg-plain");
    const sharpCards = deck(sharpDeck, order.map((k) => img(`sharp_${k}`)));
    title(right, S.stack, "Sharp Images", "dg-title bottom");

    // arrows, each in the step of the part it leads to (recomputed on resize). Routes as in the paper figure:
    // straight where the two ends line up; the deck's arrows to Depth and HDR leave one point (the deck's right
    // edge at the depth image's middle), straight across to Depth and curving up to HDR; the panel's arrows to
    // the two decks run straight across at each front card's middle.
    let arrowPaths = [];
    const drawArrows = () => {
      const fr = fig.getBoundingClientRect();
      svg.setAttribute("viewBox", `0 0 ${fr.width} ${fr.height}`);
      arrowPaths.forEach((p) => p.remove());
      const R = (e) => {
        const r = e.getBoundingClientRect();
        const x0 = r.left - fr.left, y0 = r.top - fr.top;
        return { x0, y0, x1: x0 + r.width, y1: y0 + r.height, cx: x0 + r.width / 2, cy: y0 + r.height / 2, h: r.height };
      };
      const g = 5;
      const fl = R(film), sh = R(shuffled), dp = R(depth), hd = R(hdr), cv = R(conv), ps = R(psf), ed = R(edge), im = R(imp);
      const pn = R(panel), sk = R(stackCards[0]), sp = R(sharpCards[0]);
      const y0 = Math.min(sh.y1 - 8, Math.max(sh.y0 + 8, dp.cy));      // the deck's exit point
      const ROUTES = [
        [S.frames, [fl.cx, fl.y1 + g], [fl.cx, sh.y0 - g]],
        [S.depth, [sh.x1 + g, y0], [dp.x0 - g, dp.cy]],
        [S.hdr, [sh.x1 + g, y0], [hd.x0 - g, hd.cy], "s"],
        [S.conv, [hd.x1 + g, hd.cy], [cv.x0 - g, cv.cy]],
        [S.conv, [dp.x1 + g, dp.y0 + 0.4 * dp.h], [cv.x0 - g, cv.y0 + 0.69 * cv.h], "s"],   // as in the paper
        [S.conv, [ps.cx, ps.y0 - g], [cv.cx, cv.y1 + g]],
        [S.edge, [cv.x1 + g, cv.cy], [ed.x0 - g, ed.cy]],
        [S.imp, [ed.x1 + g, ed.cy], [im.x0 - g, im.cy]],
        [S.stack, [pn.x1 + g, sk.cy], [sk.x0 - g, sk.cy]],
        [S.stack, [pn.x1 + g, sp.cy], [sp.x0 - g, sp.cy]],
      ];
      // the paper figure's S-curve: a cubic with horizontal tangents up to a short straight run into the head
      const run = (hd.x1 - hd.x0) * 0.05;
      const scurve = (p, q) => {
        const qr = q[0] - run, b = qr - p[0];
        return `M${p[0]},${p[1]} C${p[0] + b},${p[1]} ${qr - b},${q[1]} ${qr},${q[1]} L${q[0]},${q[1]}`;
      };
      arrowPaths = ROUTES.map(([st, p, q, kind]) => {
        const d = kind === "s" ? scurve(p, q) : `M${p[0]},${p[1]} L${q[0]},${q[1]}`;
        const path = svgEl("path", { class: "a", d }, svg);
        path.dataset.step = st;
        return path;
      });
      paint();
    };
    new ResizeObserver(drawArrows).observe(fig);
    fig.querySelectorAll("img").forEach((i) => i.addEventListener("load", drawArrows, { once: true }));

    // the pop-up: grows out of the stage's main image (fading in), then plays: a sweep from the stage's input to
    // its output, or (PSF) rays traced from a point source through a lens onto the sensor
    const MAIN = { [S.depth]: depth, [S.hdr]: hdr, [S.psf]: psf, [S.conv]: conv, [S.edge]: edgeBox, [S.imp]: impBox };
    const pop = el("div", "dg-pop", fig);
    const popClose = el("button", "dg-pop-close", pop, "×");
    popClose.type = "button";
    popClose.setAttribute("aria-label", "Close");
    popClose.addEventListener("click", () => closePop());
    const cmp = compare(pop);
    const rays = rayTrace(pop, D.psf);
    let popHome = "none", closeWhenLeft = false, leaveTimer = null;
    // shrink back into the stage's image and fade out (then the next step's number shows)
    const closePop = () => {
      closeWhenLeft = false;
      if (!pop.classList.contains("shown")) return;
      pop.classList.remove("shown");
      pop.style.transform = popHome;
      later(() => pop.classList.remove("open"), 600);
      armNext(500);
    };
    // once its animation is done: close now, or, while the pointer is over it, once the pointer leaves
    const donePop = () => { if (pop.matches(":hover")) closeWhenLeft = true; else closePop(); };
    pop.addEventListener("pointerleave", () => { if (closeWhenLeft) leaveTimer = setTimeout(() => { if (closeWhenLeft) closePop(); }, 400); });
    pop.addEventListener("pointerenter", () => clearTimeout(leaveTimer));
    const openPop = (k) => {
      const P = POP[k], anchor = MAIN[k];
      const fr = fig.getBoundingClientRect(), ar = anchor.getBoundingClientRect();
      const aspect = P ? (P.crop ? P.crop[3] : 16 / 9) : D.psf.w / D.psf.h;
      const h = Math.min(fr.height * 0.92, Math.max(200, ar.height * 2.4));
      const w = Math.min(fr.width * 0.9, h * aspect);
      const cx = Math.min(fr.width - w / 2 - 4, Math.max(w / 2 + 4, ar.left - fr.left + ar.width / 2));
      const cy = Math.min(fr.height - h / 2, Math.max(h / 2, ar.top - fr.top + ar.height / 2));
      Object.assign(pop.style, { left: cx - w / 2 + "px", top: cy - h / 2 + "px", width: w + "px", height: h + "px" });
      pop.classList.toggle("psf", !P);
      // start over the anchor (scaled down to it, transparent), then grow and fade in
      pop.classList.add("open", "instant");
      pop.classList.remove("shown");
      popHome = `translate(${ar.left - fr.left + ar.width / 2 - cx}px, ${ar.top - fr.top + ar.height / 2 - cy}px) scale(${Math.min(ar.width / w, ar.height / h)})`;
      pop.style.transform = popHome;
      if (P) { cmp.set(img(P.b), img(P.a), P.lb, P.la, P.crop); cmp.place(1); } else rays.reset();
      void pop.offsetWidth;
      pop.classList.remove("instant");
      pop.classList.add("shown");
      pop.style.transform = "none";
      const t0 = P ? 380 : 650;
      later(() => (P ? cmp.sweep([[1, 0, 900]]) : rays.play(later)), t0);   // the wipe crosses from the right to the left edge and stays
      return t0 + (P ? 900 : rays.duration) + 100;                 // ms until its animation has finished
    };

    // ---- steps
    let step = 0, timers = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    const ui = el("div", "cf-ui", root);
    const prev = el("button", "btn", ui, "‹ Back");
    const dots = el("div", "cf-steps", ui);
    const next = el("button", "btn", ui, "Next ›");
    [prev, next].forEach((b) => (b.type = "button"));
    const stepBtns = STEPS.map(([name], k) => {
      const b = el("button", null, dots);
      b.type = "button";
      el("i", null, b, String(k + 1));
      el("span", null, b, name);
      b.title = name;                                  // the name, also when the bar shows numbers only
      b.addEventListener("click", () => go(k));
      return b;
    });
    const caption = el("p", "cf-caption", root);
    function paint() {
      [...parts, ...arrowPaths].forEach((p) => {
        const s = +p.dataset.step;
        p.classList.toggle("future", s > step);
        p.classList.toggle("now", s === step);
        p.classList.remove("next");
      });
    }
    // cards dealt onto a deck one by one, in a random order (the shuffle) or front to back
    const deal = (cards, shuffle, gap) => {
      const idx = [...cards.keys()];
      if (shuffle) for (let i = idx.length - 1; i > 0; i--) { const r = Math.floor(Math.random() * (i + 1)); [idx[i], idx[r]] = [idx[r], idx[i]]; }
      cards.forEach((c) => c.classList.add("away", "instant"));
      void fig.offsetWidth;
      cards.forEach((c) => c.classList.remove("instant"));
      idx.reverse().forEach((i, n) => later(() => cards[i].classList.remove("away"), 150 + n * gap));
      return 150 + (cards.length - 1) * gap + 800;              // ms until the last card has landed (.dg-card: .8s)
    };
    // the next step's placeholders show its number only once this step's animation has finished
    // ... and the Next button and the next step's button light up (orange, with a few pulses: .cue)
    const cue = (on) => {
      next.classList.toggle("cue", on && step < STEPS.length - 1);
      stepBtns.forEach((b, i) => b.classList.toggle("cue", on && i === step + 1));
    };
    const armNext = (ms) => later(() => { parts.forEach((p) => p.classList.toggle("next", +p.dataset.step === step + 1)); cue(true); }, ms);
    function go(k, onLoad = false) {
      step = Math.max(0, Math.min(STEPS.length - 1, k));
      timers.forEach(clearTimeout);
      timers = [];
      cmp.stop();
      closeWhenLeft = false;
      clearTimeout(leaveTimer);
      pop.classList.remove("open", "shown");
      [...shuffledCards, ...stackCards, ...sharpCards].forEach((c) => c.classList.remove("away"));
      paint();
      cue(false);
      stepBtns.forEach((b, i) => { b.classList.toggle("on", i === step); b.classList.toggle("done", i < step); });
      caption.textContent = STEPS[step][1];
      prev.disabled = step === 0;
      next.disabled = step === STEPS.length - 1;
      if (step === S.frames && onLoad) {
        // on load: the shuffled deck waits, empty, and is dealt ~1 s after the figure scrolls into view
        shuffledCards.forEach((c) => c.classList.add("away", "instant"));
        const io = new IntersectionObserver((es) => {
          if (!es.some((e) => e.isIntersecting)) return;
          io.disconnect();
          if (step === S.frames) later(() => armNext(deal(shuffledCards, true, 140)), 1000);
        }, { threshold: 0.4 });
        io.observe(fig);
      } else if (step === S.frames) armNext(deal(shuffledCards, true, 140));
      else if (step === S.stack) { /* the stacks simply fade in; the last step */ }
      else later(() => {                                        // after the new part has faded in
        later(donePop, openPop(step) + 700);                    // its animation, then a moment to look
      }, 450);
    }
    prev.addEventListener("click", () => go(step - 1));
    next.addEventListener("click", () => go(step + 1));
    go(0, true);
  }

  // Ray tracing one PSF, as the paper figure draws it (data_figure/deeplens_viz/deeplens3d.py, exported as layers by
  // export_method_figs.py): the scene (floor, shadows, blank sensor card), the rays behind the lens, the glass lens,
  // the rays in front of it, the point source. The rays are traced one by one, in a random order, source -> lens ->
  // through the glass -> sensor; the PSF on the card fades in as they land, once enough of them have.
  function rayTrace(parent, M) {
    const box = el("div", "dg-rays", parent);
    const layer = (name) => { const i = el("img", "dg-layer", box); i.src = `${BASE}data/psf_${name}.png`; i.alt = ""; return i; };
    const svgLayer = () => svgEl("svg", { class: "dg-layer", viewBox: `0 0 ${M.w} ${M.h}`, preserveAspectRatio: "none" }, box);
    layer("back");
    const card = layer("card");
    const behind = svgLayer();
    layer("lens");
    const front = svgLayer();
    layer("front");
    const seg = (g, [[x0, y0], [x1, y1]], a) => {
      const l = svgEl("line", { x1: x0, y1: y0, x2: x1, y2: y1, stroke: M.color, "stroke-width": M.lw, "stroke-opacity": a, "stroke-linecap": "round" }, g);
      const len = Math.hypot(x1 - x0, y1 - y0);
      l.style.strokeDasharray = `${len} ${len}`;
      return [l, len];
    };
    // per ray: source -> lens (in front of the glass), inside the glass and lens -> sensor (behind it)
    const rays = M.rays.map((r, i) => [seg(front, r[0], M.alpha[i]), seg(behind, r[1], M.alpha[i] * 0.5), seg(behind, r[2], M.alpha[i])]);
    const T = [380, 90, 330];                                  // ms per segment
    const GAP = 42;                                            // ms between rays
    const hide = ([l, len]) => { l.style.transition = "none"; l.style.strokeDashoffset = len; };
    return {
      duration: (M.rays.length - 1) * GAP + T[0] + T[1] + T[2] + 500,   // the last ray lands, the PSF fades in
      reset() {
        rays.forEach((r) => r.forEach(hide));
        card.style.transition = "none";
        card.style.opacity = 0;
      },
      play(later) {
        const order = [...rays.keys()];
        for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
        let landed = 0;
        order.forEach((i, n) => {
          let t = n * GAP;
          rays[i].forEach(([l], k) => {
            later(() => { l.style.transition = `stroke-dashoffset ${T[k]}ms linear`; l.style.strokeDashoffset = 0; }, t);
            t += T[k];
          });
          later(() => {                                         // this ray has reached the sensor
            landed += 1;
            const f = landed / rays.length;
            card.style.transition = "opacity 0.5s ease";
            card.style.opacity = Math.min(1, Math.max(0, (f - 0.3) / 0.6));
          }, t);
        });
      },
    };
  }

  // a before / after wipe: the "before" image covers the part left of the handle (follows the mouse; drag on touch).
  // crop = [cx, cy, width, aspect]: show that close-up of the (16:9) images instead of the whole frame.
  function compare(parent) {
    const box = el("div", "cmp", parent);
    const after = el("img", "cmp-after", box);
    const clip = el("div", "cmp-before", box);
    const before = el("img", null, clip);
    el("div", "cmp-handle", box);
    const lb = el("span", "cmp-label l", box), la = el("span", "cmp-label r", box);
    after.alt = before.alt = "";
    let x = 0.5, timer = 0;
    const place = (f) => { x = Math.min(1, Math.max(0, f)); box.style.setProperty("--x", x * 100 + "%"); };
    const fromEvent = (e) => { const r = box.getBoundingClientRect(); place((e.clientX - r.left) / r.width); };
    let drag = false;
    const stop = () => clearTimeout(timer);
    box.addEventListener("pointerdown", (e) => { stop(); drag = true; box.setPointerCapture(e.pointerId); fromEvent(e); });
    box.addEventListener("pointermove", (e) => { if (drag || e.pointerType === "mouse") { stop(); fromEvent(e); } });
    box.addEventListener("pointerup", () => { drag = false; });
    box.addEventListener("pointercancel", () => { drag = false; });
    place(0.5);
    return {
      place,
      stop,
      // segments [from, to, ms], eased, one after another (timers, not rAF: rAF stalls in some iframes)
      sweep(segs) {
        stop();
        const run = (i) => {
          if (i >= segs.length) return;
          const [a, b, ms] = segs[i], t0 = performance.now();
          const tick = () => {
            const t = Math.min(1, (performance.now() - t0) / ms);
            place(a + (b - a) * (1 - (1 - t) ** 3));            // ease-out
            timer = setTimeout(t < 1 ? tick : () => run(i + 1), 16);
          };
          tick();
        };
        run(0);
      },
      set(b, a, bl, al, crop) {
        before.src = b;
        after.src = a || b;
        box.classList.toggle("single", !a);
        lb.textContent = bl || "";
        la.textContent = al || "";
        [before, after].forEach((i) => {
          if (!crop) { i.removeAttribute("style"); return; }
          const [cx, cy, s, aspect] = crop, sh = (s * 16) / 9 / aspect;
          Object.assign(i.style, { width: 100 / s + "%", height: 100 / sh + "%", left: (-(cx - s / 2) / s) * 100 + "%", top: (-(cy - sh / 2) / sh) * 100 + "%", objectFit: "fill", right: "auto", bottom: "auto" });
        });
        if (!a) place(1);
      },
    };
  }

  // ======================================================================== cascade figure
  function cascadeFigure(root) {
    const C = META.cascade;
    if (!root || !C) return;
    const W = 1200, H = 314;
    const [LH, LW] = C.latent_hw;                  // 135 x 240 latent cells at 4K
    const T = C.tile, rows = C.rows, cols = C.cols;
    const NT = rows.length * cols.length;
    const HL = C.highlight[0] * cols.length + C.highlight[1];   // the tile shown in "one tile"
    const tileRC = (j) => [rows[Math.floor(j / cols.length)], cols[j % cols.length]];
    // step indices, so parts and render() can name them
    const S = { input: 0, down: 1, low: 2, lat: 3, tile: 4, tiles: 5 };
    // "all tiles": batches of tiles drop onto the canvas, the blend fades in, then the result is decoded (its parts
    // enter RESULT_T0 ms into the step)
    const BATCH = 6, EVERY = 280, FALL = 480;
    const TILES_END = (Math.ceil(NT / BATCH) - 1) * EVERY + BATCH * 35 + FALL + 120;
    const RESULT_T0 = TILES_END + 800;
    const STEPS = [
      ["Input", "ShakeStack receives a potentially misaligned focal stack of nine photos."],
      ["Downscale", "We downsample the stack to 960 x 540 for the low-resolution pass."],
      ["Low-res branch", "The downscaled stack is encoded with the frozen Wan 2.2 video autoencoder. The low-resolution model focus-stacks the whole image at once, so it can align the frames globally, and generates a low-resolution all-in-focus latent."],
      ["High-res latents", "The full-resolution stack is encoded the same way. This latent stack is too large to process in one pass, so the high-resolution model works on tiles."],
      ["One tile", "For one tile, the high-resolution model sees a hint from the low-resolution all-in-focus latent, and references a corresponding tile of all three latent frames to generate a tile of the high-resolution all-in-focus latent."],
      ["All tiles → result", "Every tile is generated in this way, so they can run in any order or in parallel. The outer eighth of each tile is discarded, since content can move in or out of a tile between frames. We blend all the tiles linearly with their neighbors at each denoising step. Decoding the final latent gives the high-resolution all-in-focus image."],
    ];

    // ---- geometry (design px; the stage is scaled to the column width)
    const G = {
      focal: { x: 14, y: 60, w: 176, h: 99, n: C.n_frames, dx: 4, dy: -3.5 },
      encHi: { x: 236, y: 64, w: 24, h: 80 },
      lat: { x: 276, y: 54, w: 240, h: 135, n: C.n_latents, dx: 12, dy: -11 },
      tiles: { x: 562, y: 90, w: 58, h: 58, n: C.n_latents, dx: 8, dy: -8 },
      hires: { x: 648, y: 52, w: 46, h: 132 },
      canvas: { x: 720, y: 54, w: 240, h: 135 },
      dec: { x: 979, y: 82, w: 24, h: 80 },
      result: { x: 1024, y: 75.9, w: 164, h: 92.25 },     // centred on the decoder, with room for both arrows
      lowDeck: { x: 62, y: 228, w: 96, h: 54, n: C.n_frames, dx: 3, dy: -2.5 },
      encLo: { x: 196, y: 215, w: 22, h: 58 },
      lrModel: { x: 236, y: 222, w: 92, h: 44 },
      low: { x: 350, y: 201, w: 150, h: 85 },
      lowTile: { x: 562, y: 214, w: 58, h: 58 },
    };
    const LABEL_Y = 4;
    const back = (g) => ({ x: g.x + (g.n - 1) * g.dx, y: g.y + (g.n - 1) * g.dy });
    const mid = (g, side) => {
      const b = g.n ? back(g) : g;
      const x0 = Math.min(g.x, b.x), y0 = Math.min(g.y, b.y), x1 = Math.max(g.x, b.x) + g.w, y1 = Math.max(g.y, b.y) + g.h;
      return { l: [x0, (y0 + y1) / 2], r: [x1, (y0 + y1) / 2], t: [(x0 + x1) / 2, y0], b: [(x0 + x1) / 2, y1] }[side];
    };

    const wrap = el("div", "cf-wrap", root);
    const stage = el("div", "cf-stage", wrap);
    stage.style.width = W + "px";
    stage.style.height = H + "px";
    const parts = [];
    // every part belongs to a step and enters, when that step is reached going forward, t ms in
    // data-n: the step's number, shown (CSS) on a card or model box while it is a placeholder
    const part = (step, e, t = 0) => { e.dataset.step = step; e.dataset.t = t; e.dataset.n = step + 1; parts.push(e); return e; };
    const at = (e, g) => { Object.assign(e.style, { left: g.x + "px", top: g.y + "px", width: g.w + "px", height: g.h + "px" }); return e; };
    const label = (step, text, x, y, cls, t) => { const l = part(step, el("div", "cf-label " + (cls || ""), stage, text), t); l.style.left = x + "px"; l.style.top = y + "px"; return l; };
    const img = (src) => { const i = new Image(); i.src = src; return i; };

    const svg = svgEl("svg", { class: "cf-arrows", viewBox: `0 0 ${W} ${H}`, width: W, height: H }, stage);
    const INK = getComputedStyle(document.documentElement).getPropertyValue("--c-ink").trim() || "#222";
    arrowMarker(svg, "cfHead", INK);
    arrowMarker(svg, "cfHeadGhost", "#d2d2d2");
    // each arrow: a gray ghost (always there) under the black arrow, which draws itself in (dash offset)
    // and gets its head once drawn
    const arrow = (step, d, t) => {
      svgEl("path", { d, class: "cf-arrow-ghost", "marker-end": "url(#cfHeadGhost)" }, svg);
      const a = part(step, svgEl("path", { d, class: "cf-arrow" }, svg), t);
      a.style.setProperty("--len", (a.getTotalLength() + 2).toFixed(1));
      return a;
    };
    const hArrow = (step, x0, x1, y, t) => arrow(step, `M${x0},${y} L${x1},${y}`, t);

    // a deck of cards; they enter back to front, `stagger` ms apart, from t0
    const deckOf = (step, g, srcs, cls, t0 = 0, stagger = 0) => {
      const cards = [];
      for (let i = g.n - 1; i >= 0; i--) {   // back to front
        const c = part(step, at(el("div", "cf-card " + (cls || ""), stage), { x: g.x + i * g.dx, y: g.y + i * g.dy, w: g.w, h: g.h }), t0 + (g.n - 1 - i) * stagger);
        cards[i] = c;
        if (i > 0) c.classList.add("deck-back");             // only the front card carries the step number
        if (srcs) { const im = el("img", null, c); im.src = srcs[i]; im.alt = ""; }
      }
      return cards;
    };
    const trapezoid = (step, g, narrowRight, t) => {
      const s = part(step, svgEl("g", { class: "cf-vae" }, svg), t);
      const k = g.h * 0.22;
      const pts = narrowRight
        ? [[g.x, g.y], [g.x + g.w, g.y + k], [g.x + g.w, g.y + g.h - k], [g.x, g.y + g.h]]
        : [[g.x, g.y + k], [g.x + g.w, g.y], [g.x + g.w, g.y + g.h], [g.x, g.y + g.h - k]];
      svgEl("polygon", { points: pts.map((p) => p.join(",")).join(" ") }, s);
      const txt = svgEl("text", { class: "lbl", x: g.x + g.w / 2, y: g.y + g.h / 2, transform: `rotate(-90 ${g.x + g.w / 2} ${g.y + g.h / 2})` }, s);
      txt.textContent = "VAE";
      const n = svgEl("g", { class: "n" }, s);                  // the step number, shown while a placeholder
      svgEl("circle", { cx: g.x + g.w / 2, cy: g.y + g.h / 2, r: 8 }, n);
      svgEl("text", { x: g.x + g.w / 2, y: g.y + g.h / 2 }, n).textContent = step + 1;
      return s;
    };
    const box = (step, g, text, vertical, t) => {
      const b = part(step, at(el("div", "cf-model" + (vertical ? " vertical" : ""), stage), g), t);
      el("span", null, b, text);
      return b;
    };

    // frames: the front card is the stack's most blurry-looking frame, as in the paper
    const order = [...Array(C.n_frames).keys()];
    order.splice(order.indexOf(C.stack_front), 1);
    order.unshift(C.stack_front);
    const frames = order.map((k) => `${BASE}cascade/frame_${k}.jpg`);

    // ---- top row (entrance times in ms: within a step, things appear in the order data flows)
    label(S.input, "Focal Stack", mid(G.focal, "t")[0], LABEL_Y, "c", 300);
    deckOf(S.input, G.focal, frames, null, 0, 60);
    trapezoid(S.lat, G.encHi, true, 300);
    label(S.lat, "Latent Stack", mid(G.lat, "t")[0], LABEL_Y, "c", 900);
    const latCards = deckOf(S.lat, G.lat, null, "lat", 800, 120);
    const latCanvases = latCards.map((c) => { const k = el("canvas", "cf-pix", c); k.width = LW; k.height = LH; return k; });
    const tileCards = deckOf(S.tile, G.tiles, null, "lat", 350, 80);
    const tileCanvases = tileCards.map((c) => { const k = el("canvas", "cf-pix", c); k.width = T; k.height = T; return k; });
    box(S.tile, G.hires, "Hi-Res Model", true, 1000);
    label(S.tile, "Hi-Res AiF Latent", mid(G.canvas, "t")[0], LABEL_Y, "c", 1600);
    const canvasBox = part(S.tile, at(el("div", "cf-card lat cf-canvas", stage), G.canvas), 1600);
    const canvas = el("canvas", "cf-pix", canvasBox);
    canvas.width = LW; canvas.height = LH;
    const blendCanvas = el("canvas", "cf-pix cf-blend", canvasBox);
    blendCanvas.width = LW; blendCanvas.height = LH;
    const over = el("canvas", "cf-over", canvasBox);              // tile outlines, drawn at 4x for crisp lines
    over.width = LW * 4; over.height = LH * 4;
    trapezoid(S.tiles, G.dec, false, RESULT_T0 + 300);
    label(S.tiles, "Result", mid(G.result, "t")[0], LABEL_Y, "c", RESULT_T0 + 800);
    const resultCard = part(S.tiles, at(el("div", "cf-card", stage), G.result), RESULT_T0 + 800);
    const resultImg = el("img", null, resultCard);
    resultImg.src = `${BASE}cascade/result.jpg`;
    resultImg.alt = "";

    // ---- bottom row
    deckOf(S.down, G.lowDeck, frames, "small", 450, 50);
    label(S.down, "Low-Res Stack", mid(G.lowDeck, "b")[0], G.lowDeck.y + G.lowDeck.h + 8, "c", 700);
    trapezoid(S.low, G.encLo, true, 300);
    box(S.low, G.lrModel, "Low-Res Model", false, 800);
    const lowBox = part(S.low, at(el("div", "cf-card lat", stage), G.low), 1400);
    const low = el("canvas", "cf-pix", lowBox);
    low.width = C.lowres_hw[1]; low.height = C.lowres_hw[0];
    const lowOver = el("canvas", "cf-over", lowBox);
    lowOver.width = G.low.w * 4; lowOver.height = G.low.h * 4;
    label(S.low, "Low-Res AiF Latent", mid(G.low, "b")[0], G.low.y + G.low.h + 8, "c", 1400);
    const lowTileBox = part(S.tile, at(el("div", "cf-card lat", stage), G.lowTile), 350);
    const lowTile = el("canvas", "cf-pix", lowTileBox);
    lowTile.width = T; lowTile.height = T;
    label(S.tile, "Upscaled tile", mid(G.lowTile, "b")[0], G.lowTile.y + G.lowTile.h + 8, "c", 350);

    // ---- arrows
    const midY = (g) => g.y + g.h / 2;
    arrow(S.down, curve([G.focal.x + 22, G.focal.y + G.focal.h + 4], [mid(G.lowDeck, "l")[0] - 6, midY(G.lowDeck)], "v", "h"), 0);
    label(S.down, "down-sample", G.focal.x + 30, 180, "small", 150);   // right of the arrow
    hArrow(S.low, mid(G.lowDeck, "r")[0] + 3, G.encLo.x - 4, midY(G.encLo), 0);
    hArrow(S.low, G.encLo.x + G.encLo.w + 3, G.lrModel.x - 4, midY(G.lrModel), 550);
    hArrow(S.low, G.lrModel.x + G.lrModel.w + 3, G.low.x - 5, midY(G.lrModel), 1100);
    hArrow(S.lat, mid(G.focal, "r")[0] + 3, G.encHi.x - 4, midY(G.encHi), 0);
    hArrow(S.lat, G.encHi.x + G.encHi.w + 3, G.lat.x - 5, midY(G.encHi), 550);
    hArrow(S.tile, mid(G.lat, "r")[0] + 4, G.tiles.x - 5, mid(G.tiles, "l")[1], 0);
    hArrow(S.tile, G.low.x + G.low.w + 4, G.lowTile.x - 5, midY(G.lowTile), 0);
    hArrow(S.tile, mid(G.tiles, "r")[0] + 3, G.hires.x - 5, mid(G.tiles, "r")[1], 700);
    arrow(S.tile, curve([G.lowTile.x + G.lowTile.w + 4, midY(G.lowTile)], [G.hires.x + G.hires.w / 2, G.hires.y + G.hires.h + 5], "h", "v"), 700);
    hArrow(S.tile, G.hires.x + G.hires.w + 3, G.canvas.x - 5, midY(G.hires), 1300);
    hArrow(S.tiles, G.canvas.x + G.canvas.w + 3, G.dec.x - 4, midY(G.dec), RESULT_T0);
    hArrow(S.tiles, G.dec.x + G.dec.w + 3, G.result.x - 5, midY(G.dec), RESULT_T0 + 550);

    // ---- latent images
    const src = {
      lat: [...Array(C.n_latents).keys()].map((k) => img(`${BASE}cascade/lat_${k}.png`)),
      low: img(`${BASE}cascade/lowres_lat.png`),
      hint: img(`${BASE}cascade/lowres_hint.png`),
      hires: img(`${BASE}cascade/hires_lat.png`),
      tiles: img(`${BASE}cascade/hires_tiles.png`),
    };
    const ready = Promise.all([...src.lat, src.low, src.hint, src.hires, src.tiles].map((i) => (i.complete ? Promise.resolve() : new Promise((r) => { i.onload = r; i.onerror = r; }))));
    const ctx = (c) => { const x = c.getContext("2d"); x.imageSmoothingEnabled = false; return x; };
    const DISCARD = T / 8;                                       // outer eighth of each tile, discarded
    const KEEP = T - 2 * DISCARD;
    // the front latent frame carries the outline canvas
    const latOver = el("canvas", "cf-over", latCards[0]);
    latOver.width = LW * 4; latOver.height = LH * 4;
    function outline(g, x, y, s, color, lw, dash) {
      g.save();
      g.strokeStyle = color;
      g.lineWidth = lw;
      g.setLineDash(dash || []);
      g.strokeRect(x + lw / 2, y + lw / 2, s - lw, s - lw);
      g.restore();
    }
    const clearOutlines = () => [latOver, lowOver, over].forEach((k) => k.getContext("2d").clearRect(0, 0, k.width, k.height));
    // the tile decks show the first tile of js; the latent stack and the low-res latent outline every tile
    // of js; with onCanvas, the canvas shows the first tile (dashed) and the part that is kept (solid)
    const drawTileInputs = (js, onCanvas) => {
      const [r0, c0] = tileRC(js[0]);
      tileCanvases.forEach((k, i) => { ctx(k).drawImage(src.lat[i], c0, r0, T, T, 0, 0, T, T); });
      ctx(lowTile).drawImage(src.hint, c0, r0, T, T, 0, 0, T, T);
      clearOutlines();
      const o = latOver.getContext("2d"), lo = lowOver.getContext("2d"), s = (G.low.w * 4) / LW;
      js.forEach((j) => {
        const [r, c] = tileRC(j);
        outline(o, c * 4, r * 4, T * 4, "#fff", 2.2 * 2);
        outline(lo, c * s, r * s, T * s, "#fff", 2.2 * 2);
      });
      if (onCanvas) {
        const cv = over.getContext("2d");
        outline(cv, c0 * 4, r0 * 4, T * 4, "#D55E00", 2 * 2, [7, 5]);
        outline(cv, (c0 + DISCARD) * 4, (r0 + DISCARD) * 4, KEEP * 4, "#D55E00", 2.4 * 2);
      }
    };
    const paintTile = (j) => {
      const [r, c] = tileRC(j);
      ctx(canvas).drawImage(src.tiles, j * T + DISCARD, DISCARD, KEEP, KEEP, c + DISCARD, r + DISCARD, KEEP, KEEP);
    };
    // the kept part of tile j drops onto the canvas (from above the page, settling into place), then is painted
    const dropTile = (j, ms) => {
      const [r, c] = tileRC(j);
      const k = el("canvas", "cf-pix cf-fall", canvasBox);
      k.width = KEEP; k.height = KEEP;
      ctx(k).drawImage(src.tiles, j * T + DISCARD, DISCARD, KEEP, KEEP, 0, 0, KEEP, KEEP);
      const sx = G.canvas.w / LW, sy = G.canvas.h / LH;
      Object.assign(k.style, { left: (c + DISCARD) * sx + "px", top: (r + DISCARD) * sy + "px", width: KEEP * sx + "px", height: KEEP * sy + "px", transitionDuration: ms + "ms" });
      later(() => k.classList.add("down"), 30);
      later(() => { paintTile(j); k.remove(); }, ms + 40);
    };

    // ---- steps
    let step = 0, timers = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    const ui = el("div", "cf-ui", root);
    const prev = el("button", "btn", ui, "‹ Back");
    const dots = el("div", "cf-steps", ui);
    const next = el("button", "btn", ui, "Next ›");
    [prev, next].forEach((b) => (b.type = "button"));
    const stepBtns = STEPS.map(([name], k) => {
      const b = el("button", null, dots);
      b.type = "button";
      el("i", null, b, String(k + 1));
      el("span", null, b, name);
      b.title = name;                                  // the name, also when the bar shows numbers only
      b.addEventListener("click", () => go(k));
      return b;
    });
    const caption = el("p", "cf-caption", root);
    // a click on a placeholder of the next step (they show its number) goes there
    stage.addEventListener("click", (e) => {
      const t = e.target.closest(".next.future");
      if (t && stage.contains(t)) go(+t.dataset.step);
    });

    // ... and the Next button and the next step's button light up (orange, with a few pulses: .cue)
    const cue = (on) => {
      next.classList.toggle("cue", on && step < STEPS.length - 1);
      stepBtns.forEach((b, i) => b.classList.toggle("cue", on && i === step + 1));
    };
    const armNext = (ms) => later(() => { parts.forEach((p) => p.classList.toggle("next", +p.dataset.step === step + 1)); cue(true); }, ms);
    const ARROW_MS = 380;                                        // matches .cf-arrow's dash-offset transition
    const show = (p, on) => {
      p.classList.toggle("future", !on);
      if (p.classList.contains("cf-arrow")) {
        if (!on) p.classList.remove("tip");
        else if (stage.classList.contains("instant")) p.classList.add("tip");
        else later(() => p.classList.add("tip"), ARROW_MS - 40);
      }
    };
    // going forward, the new step's parts enter one after another (data-t); going back, or on load,
    // everything changes at once
    function go(k, animate = true) {
      const from = step;
      step = Math.max(0, Math.min(STEPS.length - 1, k));
      timers.forEach(clearTimeout);
      timers = [];
      const enter = animate && step >= from;
      stage.classList.add("instant");
      parts.forEach((p) => {
        const s = +p.dataset.step;
        show(p, s < step || (s === step && !enter));
        p.classList.toggle("now", s === step || (step === S.tiles && s === S.tile));   // "all tiles" repeats "one tile"
        p.classList.remove("next");                              // the next step's number: once this step has played
      });
      cue(false);
      void stage.offsetWidth;                                    // apply the instant state before transitions return
      stage.classList.remove("instant");
      if (enter) parts.forEach((p) => { if (+p.dataset.step === step) later(() => show(p, true), +p.dataset.t); });
      // the next step's placeholders show its number once this step's parts have entered (all tiles: once they
      // have dropped and blended, see render)
      const entered = enter ? Math.max(0, ...parts.filter((p) => +p.dataset.step === step).map((p) => +p.dataset.t)) + 500 : 0;
      if (step !== S.tiles || !enter) armNext(entered);
      stepBtns.forEach((b, i) => { b.classList.toggle("on", i === step); b.classList.toggle("done", i < step); });
      caption.textContent = STEPS[step][1];
      prev.disabled = step === 0;
      next.disabled = step === STEPS.length - 1;
      ready.then(render);
    }
    function render() {
      canvasBox.querySelectorAll(".cf-fall").forEach((k) => k.remove());
      canvasBox.classList.remove("blend");
      src.lat.forEach((im, i) => ctx(latCanvases[i]).drawImage(im, 0, 0));
      ctx(low).drawImage(src.low, 0, 0);
      const g = ctx(canvas);
      g.clearRect(0, 0, LW, LH);
      if (step < S.tile) { clearOutlines(); tileCanvases.forEach((k) => ctx(k).clearRect(0, 0, T, T)); ctx(lowTile).clearRect(0, 0, T, T); return; }
      if (step === S.tile) { drawTileInputs([HL], true); paintTile(HL); return; }
      if (step === S.tiles) {
        // the tiles are independent: batches of them, in random order, drop onto the canvas at once;
        // then the blended latent fades in over the hard-cropped tiles
        const js = [...Array(NT).keys()];
        for (let i = js.length - 1; i > 0; i--) { const r = Math.floor(Math.random() * (i + 1)); [js[i], js[r]] = [js[r], js[i]]; }
        const nb = Math.ceil(NT / BATCH);
        for (let b = 0; b < nb; b++) {
          const batch = js.slice(b * BATCH, (b + 1) * BATCH);
          later(() => { drawTileInputs(batch, false); batch.forEach((j, i) => later(() => dropTile(j, FALL), i * 35)); }, b * EVERY);
        }
        const end = TILES_END;
        later(() => {
          clearOutlines();
          ctx(blendCanvas).drawImage(src.hires, 0, 0);
          canvasBox.classList.add("blend");
          later(() => { canvasBox.classList.remove("blend"); g.drawImage(src.hires, 0, 0); }, 700);
          armNext(800);
        }, end);
        return;
      }
      g.drawImage(src.hires, 0, 0);
      drawTileInputs([HL], false);                              // the tile decks stay filled (no outlines)
      clearOutlines();
    }

    prev.addEventListener("click", () => go(step - 1));
    next.addEventListener("click", () => go(step + 1));

    // scale the stage to the column
    const fit = () => {
      const k = Math.min(1.25, wrap.clientWidth / W);
      stage.style.transform = `scale(${k})`;
      wrap.style.height = H * k + "px";
    };
    new ResizeObserver(fit).observe(wrap);
    fit();
    go(0, false);
  }

  dataFigure(document.getElementById("dataFig"));
  cascadeFigure(document.getElementById("cascadeFig"));
})();
