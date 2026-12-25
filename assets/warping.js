// "What does the warping look like?" (export_warping.py -> assets/warp/, window.SHAKESTACK_WARP):
//   the baseline's focus-stacking result (whole) | its tile | the result warped onto the pseudo-GT (whole) | its tile |
//   the tile of the optical flow behind the warp; all as tall as a frame, the tiles golden-ratio portrait. The mode
//   toggle (Dense | Smooth) and play/pause sit in the warped columns' heading.
// The warp toggles slowly between the full-resolution (dense) flow and the eval's band-limited one, or by hand. The
// tile's position is shared by both frames (hover either); a click pins it, another releases it (as in the gallery).
(function () {
  const M = window.SHAKESTACK_WARP, root = document.getElementById("warpFig");
  if (!M || !root) return;
  const BASE = "assets/warp/", ZOOM = 2.5, TOGGLE_MS = 2200;   // ZOOM: tile height / region height (tiles: golden-ratio portrait)
  const MODES = [["dense", "Dense"], ["smooth", "Smooth"]];   // the toggle in the heading names the mode for every warped image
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
  const NAMES = { helicon_A: "Helicon A", helicon_B: "Helicon B", helicon_C: "Helicon C", zerene_DMap: "Zerene DMap", zerene_PMax: "Zerene PMax" };

  const X = window.SHAKESTACK_EXAMPLES;
  if (!X || !X.list.length) return;
  const picker = X.bar(root, (i, e) => show(e), (n) => String(n) in M.scenes, "not exported (export_warping.py)");
  const lay = el("div", "warp-layout", root);
  const head = (text, cls) => el("div", "warp-head " + cls, lay, text);
  head(`Focus-stacking result (${NAMES[M.baseline] || M.baseline})`, "c1");
  // the warped columns' heading carries the controls: Dense | Smooth and an icon play/pause (no tags on the images)
  const ctl = head("", "warp-ctl c3");
  el("span", "", ctl, "Warped onto the pseudo-GT");
  const seg = el("div", "warp-seg", ctl);
  const play = el("button", "btn warp-play", ctl);
  play.type = "button";
  play.addEventListener("click", () => (timer ? stop() : start()));
  head("Optical flow", "c5");

  // a layer per image (src), cross-faded; the frames show them whole, the tiles zoomed
  const layer = (parent, file) => { const l = el("div", "warp-layer", parent); l.dataset.file = file; return l; };

  const origFrame = el("div", "frame warp-frame c1", lay);
  const origLayer = layer(origFrame, "original.jpg");
  origLayer.classList.add("on");
  const origTile = el("div", "zoom-panel warp-tile c2", lay);
  const origTileLayer = layer(origTile, "original.jpg");
  origTileLayer.classList.add("on");

  const warpFrame = el("div", "frame warp-frame c3", lay);
  const warpLayers = MODES.map(([m]) => layer(warpFrame, `${m}_warp.jpg`));
  const warpTile = el("div", "zoom-panel warp-tile c4", lay);
  const warpTileLayers = MODES.map(([m]) => layer(warpTile, `${m}_warp.jpg`));
  const flowTile = el("div", "zoom-panel warp-tile c5", lay);
  const flowTileLayers = MODES.map(([m]) => layer(flowTile, `${m}_flow.jpg`));
  const frames = [origFrame, warpFrame];
  const lenses = frames.map((f) => el("div", "lens", f));

  const modeBtns = MODES.map(([, label], k) => {
    const b = el("button", "btn", seg, label);
    b.type = "button";
    b.addEventListener("click", () => { stop(); setMode(k); });
    return b;
  });

  let mode = 0, timer = null, pos = [0.5, 0.5], pinned = false, loaded = false;
  // an example: its images into every layer, the tile at the gallery's zoom point
  function show(e) {
    root.querySelectorAll(".warp-layer").forEach((l) => (l.style.backgroundImage = `url("${BASE}${e.n}/${l.dataset.file}")`));
    pos = (M.scenes[e.n].tile || e.focus).slice();          // a tile showing the double-edge collapse
    pin(false);
    render();
  }
  function setMode(k) {
    mode = k;
    modeBtns.forEach((b, i) => b.classList.toggle("on", i === k));
    [warpLayers, warpTileLayers, flowTileLayers].forEach((ls) => ls.forEach((l, i) => l.classList.toggle("on", i === k)));
  }
  const playIcon = (on) => { play.innerHTML = on ? ICON.pause : ICON.play; play.title = play.ariaLabel = on ? "Pause" : "Play"; };
  function start() { stop(); timer = setInterval(() => setMode(1 - mode), TOGGLE_MS); playIcon(true); }
  function stop() { clearInterval(timer); timer = null; playIcon(false); }
  function render() {
    const fw = origFrame.clientWidth, fh = origFrame.clientHeight, tw = origTile.clientWidth, th = origTile.clientHeight;
    if (!fw || !tw) return;
    const wh = Math.min(fh, th / ZOOM), ww = wh * tw / th;            // the region (the tiles' shape), in frame px
    const cx = clamp(pos[0] * fw, ww / 2, fw - ww / 2), cy = clamp(pos[1] * fh, wh / 2, fh - wh / 2);
    lenses.forEach((l) => Object.assign(l.style, { left: cx - ww / 2 + "px", top: cy - wh / 2 + "px", width: ww + "px", height: wh + "px" }));
    // every tile shows that region, scaled to its own size
    [[origTile, [origTileLayer]], [warpTile, warpTileLayers], [flowTile, flowTileLayers]].forEach(([t, ls]) => {
      const pw = t.clientWidth, ph = t.clientHeight, z = ph / wh;
      ls.forEach((l) => Object.assign(l.style, {
        backgroundSize: `${fw * z}px ${fh * z}px`,
        backgroundPosition: `${-(cx * z - pw / 2)}px ${-(cy * z - ph / 2)}px`,
      }));
    });
  }
  const pin = (on) => { pinned = on; lenses.forEach((l) => l.classList.toggle("pinned", on)); };
  frames.forEach((f) => {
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
  [origFrame, origTile, warpTile].forEach((x) => new ResizeObserver(render).observe(x));

  // load (and start toggling) only once the fold is opened
  function load() {
    if (loaded) return;
    loaded = true;
    picker.select(0);
    setMode(0);
    render();
    start();
  }
  const fold = root.closest("details");
  if (!fold) load();
  else {
    if (fold.open) load();
    fold.addEventListener("toggle", () => { if (fold.open) { load(); render(); } else stop(); });
  }
})();
