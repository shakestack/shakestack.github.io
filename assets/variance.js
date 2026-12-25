// "Does the model hallucinate details?": the paper's variance examples (export_variance.py -> window.SHAKESTACK_VARIANCE),
// laid out like the gallery's input focal stack: the variance map (per-pixel std over the 8 samples) | the whole
// prediction, flipping through the 8 samples | a square zoom tile of the current sample where the pointer is.
// The tile's position is shared by the map and the prediction (hover either); a click pins it, another releases it.
(function () {
  const V = window.SHAKESTACK_VARIANCE, root = document.getElementById("varianceFig");
  if (!V || !root) return;
  const BASE = "assets/variance/", N = V.n_samples, ZOOM = 2.5, FLIP_MS = 650;
  const el = (tag, cls, parent, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ICON = {
    play: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1l7 4-7 4z"/></svg>',
    pause: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1h2v8H2zM6 1h2v8H6z"/></svg>',
  };

  // ---- example chooser: the gallery's (site.js), scenes without variance runs greyed out
  const X = window.SHAKESTACK_EXAMPLES;
  if (!X || !X.list.length) return;
  const has = (n) => String(n) in V.scenes;
  const picker = X.bar(root, (i, e) => show(e), has, "no variance samples for this scene yet");

  // ---- variance map | prediction | zoom tile
  const lay = el("div", "bracket-layout var-layout", root);
  const mapCol = el("figure", "var-map", lay);
  const mapFrame = el("div", "frame", mapCol);
  const mapImg = el("img", null, mapFrame);
  mapImg.alt = "Per-pixel standard deviation over the 8 samples";
  const scale = el("figcaption", "var-scale", mapCol);
  const ramp = el("span", "var-ramp", scale);
  ramp.style.background = `linear-gradient(90deg, ${V.cmap.join(", ")})`;
  el("span", "var-tick lo", scale, "0");
  el("span", "var-tick mid", scale, "Std. over 8 samples");
  const hi = el("span", "var-tick hi", scale);

  const frame = el("div", "frame", lay);
  frame.classList.add("var-pred");
  const smp = [...Array(N).keys()].map(() => { const i = el("img", "var-s", frame); i.alt = ""; return i; });
  const side = el("div", "zoom-side", lay);
  const zoom = el("div", "zoom-panel square", side);

  const ctl = el("div", "controls", lay);
  const prev = el("button", "btn icon", ctl, "‹");
  prev.setAttribute("aria-label", "Previous sample");
  const dots = el("div", "dots", ctl);
  const dotBtns = [...Array(N).keys()].map((k) => {
    const b = el("button", null, dots);
    b.type = "button";
    b.setAttribute("aria-label", `Sample ${k + 1}`);
    b.addEventListener("click", () => { stop(); setSample(k); });
    return b;
  });
  const next = el("button", "btn icon", ctl, "›");
  next.setAttribute("aria-label", "Next sample");
  const counter = el("span", "counter", ctl);
  el("span", "spacer", ctl);
  const play = el("button", "btn var-play", ctl);
  [prev, next, play].forEach((b) => (b.type = "button"));
  prev.addEventListener("click", () => { stop(); setSample((cur + N - 1) % N); });
  next.addEventListener("click", () => { stop(); setSample((cur + 1) % N); });
  play.addEventListener("click", () => (timer ? stop() : start()));

  // ---- state
  let ex = null, cur = 0, timer = null, pos = [0.5, 0.5], pinned = false, loaded = false;
  const lenses = [mapFrame, frame].map((f) => el("div", "lens", f));
  function setSample(k) {
    cur = k;
    smp.forEach((im, i) => im.classList.toggle("on", i === k));
    dotBtns.forEach((b, i) => b.classList.toggle("on", i === k));
    counter.textContent = `Sample ${k + 1} / ${N}`;
    render();
  }
  function start() {
    stop();
    timer = setInterval(() => setSample((cur + 1) % N), FLIP_MS);
    play.innerHTML = ICON.pause + "Pause";
  }
  function stop() { clearInterval(timer); timer = null; play.innerHTML = ICON.play + "Play"; }
  function render() {
    const fw = frame.clientWidth, fh = frame.clientHeight, pw = zoom.clientWidth, ph = zoom.clientHeight;
    if (!fw || !pw || !ex) return;
    const ww = Math.min(fw, pw / ZOOM), wh = Math.min(fh, ph / ZOOM);
    const cx = clamp(pos[0] * fw, ww / 2, fw - ww / 2), cy = clamp(pos[1] * fh, wh / 2, fh - wh / 2);
    // the same box on the map (scaled to its size)
    [[frame, lenses[1]], [mapFrame, lenses[0]]].forEach(([f, l]) => {
      const k = f.clientWidth / fw;
      Object.assign(l.style, { left: (cx - ww / 2) * k + "px", top: (cy - wh / 2) * k + "px", width: ww * k + "px", height: wh * k + "px" });
    });
    Object.assign(zoom.style, {
      backgroundImage: `url("${smp[cur].getAttribute("src")}")`,
      backgroundSize: `${fw * ZOOM}px ${fh * ZOOM}px`,
      backgroundPosition: `${-(cx * ZOOM - pw / 2)}px ${-(cy * ZOOM - ph / 2)}px`,
    });
  }
  const pin = (on) => { pinned = on; lenses.forEach((l) => l.classList.toggle("pinned", on)); };
  [mapFrame, frame].forEach((f) => {
    const move = (e) => {
      const r = f.getBoundingClientRect();
      pos = [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)];
      render();
    };
    f.addEventListener("pointermove", (e) => { if (!pinned && (e.pointerType === "mouse" || e.buttons & 1)) move(e); });
    f.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse") { if (!pinned) move(e); return; }
      if (e.button !== 0) return;
      move(e);
      pin(!pinned);
    });
  });
  [frame, zoom, mapFrame].forEach((x) => new ResizeObserver(render).observe(x));

  function show(e) {
    ex = e;
    const d = `${BASE}${e.n}/`;
    mapImg.src = d + "std.jpg";
    smp.forEach((im, k) => (im.src = `${d}s${k}.jpg`));
    hi.textContent = String(Math.round(V.scenes[e.n].vmax));
    pin(false);
    pos = e.focus.slice();                                       // the gallery's zoom point
    setSample(cur);
  }
  // load (and start flipping) only once the fold is opened
  function load() {
    if (loaded) return;
    loaded = true;
    picker.select(picker.first());
    start();
  }
  const fold = root.closest("details");
  if (!fold) load();
  else {
    if (fold.open) load();
    fold.addEventListener("toggle", () => { if (fold.open) { load(); render(); } else stop(); });
  }
})();
