/* Interactive version of the paper's appendix figure "Robustness to misalignment: real handheld
 * stacks": PSNR / SSIM / LPIPS vs non-rigid misalignment, per-scene points, log fits and 95%
 * bootstrap bands. Data: assets/misalignment.js (export_misalignment.py).
 * Hover in a panel: a vertical line at that misalignment with every method's fitted value.
 * Hover a legend entry: that method alone stays at full strength. */
(function () {
  "use strict";
  const D = window.SHAKESTACK_MISALIGNMENT, root = document.getElementById("misPlot");
  if (!D || !root) return;
  const NS = "http://www.w3.org/2000/svg";
  const W = 300, H = 236, M = { l: 44, r: 10, t: 34, b: 44 };   // ~ a panel's width in the text column: text at ~its CSS size
  const PW = W - M.l - M.r, PH = H - M.t - M.b;
  const order = D.series, drawOrder = [...order].reverse();       // ours drawn last (on top)
  const name = (m) => D.methods[m].name, color = (m) => D.methods[m].color;
  const xMax = Math.max(...D.x) * 1.04;
  const fmt = (k, v) => (k === "psnr" ? v.toFixed(2) : v.toFixed(3));

  const svgEl = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
    if (parent) parent.appendChild(e);
    return e;
  };
  const html = (tag, cls, parent) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  };
  function ticks(lo, hi, n) {
    const step0 = (hi - lo) / n, p = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map((s) => s * p).find((s) => s >= step0);
    const out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  }
  // matplotlib marker -> SVG shape centred on (0, 0), size s
  function marker(g, mk, s) {
    const tri = (a) => {
      const pts = [0, 1, 2].map((i) => {
        const t = (a + i * 120) * Math.PI / 180;
        return `${(s * 1.25 * Math.cos(t)).toFixed(2)},${(s * 1.25 * Math.sin(t)).toFixed(2)}`;
      });
      return svgEl("polygon", { points: pts.join(" ") }, g);
    };
    switch (mk) {
      case "v": return tri(90);
      case "^": return tri(-90);
      case "<": return tri(180);
      case ">": return tri(0);
      case "s": return svgEl("rect", { x: -s * 0.9, y: -s * 0.9, width: s * 1.8, height: s * 1.8 }, g);
      case "D": return svgEl("polygon", { points: `0,${-s * 1.2} ${s * 1.2},0 0,${s * 1.2} ${-s * 1.2},0` }, g);
      case "+": return svgEl("path", { d: `M${-s * 1.2} 0H${s * 1.2}M0 ${-s * 1.2}V${s * 1.2}`, class: "plus" }, g);
      default: return svgEl("circle", { r: s }, g);
    }
  }

  // ---- legend
  const legend = html("div", "mis-legend", root);
  const legendItems = order.map((m) => {
    const it = html("span", "mis-key" + (m === "ours" ? " ours" : ""), legend);
    it.style.setProperty("--m", color(m));
    const sw = svgEl("svg", { viewBox: "-12 -6 24 12", width: 24, height: 12, "aria-hidden": "true" }, it);
    svgEl("line", { x1: -11, x2: 11, y1: 0, y2: 0, stroke: color(m), "stroke-width": m === "ours" ? 2.6 : 1.8 }, sw);
    const mk = marker(svgEl("g", { fill: color(m), stroke: color(m) }, sw), D.methods[m].marker, 2.6);
    mk.setAttribute("stroke-width", D.methods[m].marker === "+" ? 1.4 : 0);
    it.append(name(m));
    it.dataset.m = m;
    return it;
  });

  const grid = html("div", "mis-panels", root);
  const tip = html("div", "mis-tip", root);
  tip.hidden = true;
  const panels = [];

  D.metrics.forEach((met) => {
    const k = met.key;
    const ys = order.flatMap((m) => D.values[m][k]);
    let lo = Math.min(...ys), hi = Math.max(...ys);
    const pad = 0.06 * (hi - lo);
    lo -= pad; hi += pad;
    const X = (v) => M.l + (v / xMax) * PW, Y = (v) => M.t + (1 - (v - lo) / (hi - lo)) * PH;
    const invX = (px) => ((px - M.l) / PW) * xMax;

    const wrap = html("div", "mis-panel", grid);
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img",
      "aria-label": `${met.label} against non-rigid misalignment` }, wrap);
    const t = svgEl("text", { x: 2, y: 18, class: "mis-title" }, svg);
    t.textContent = met.label;
    const t2 = svgEl("tspan", { class: "mis-sub", dx: 6 }, t);
    t2.textContent = met.higher_better ? "(↑ better)" : "(↓ better)";

    // axes and grid
    const ax = svgEl("g", { class: "mis-axis" }, svg);
    ticks(lo, hi, 5).forEach((v) => {
      svgEl("line", { x1: M.l, x2: M.l + PW, y1: Y(v), y2: Y(v), class: "grid" }, ax);
      const tt = svgEl("text", { x: M.l - 7, y: Y(v) + 3.5, "text-anchor": "end" }, ax);
      tt.textContent = String(Number(v.toPrecision(6)));
    });
    ticks(0, xMax, 4).forEach((v) => {
      svgEl("line", { x1: X(v), x2: X(v), y1: M.t, y2: M.t + PH, class: "grid" }, ax);
      const tt = svgEl("text", { x: X(v), y: M.t + PH + 16, "text-anchor": "middle" }, ax);
      tt.textContent = v;
    });
    svgEl("line", { x1: M.l, x2: M.l, y1: M.t, y2: M.t + PH, class: "spine" }, ax);
    svgEl("line", { x1: M.l, x2: M.l + PW, y1: M.t + PH, y2: M.t + PH, class: "spine" }, ax);
    const xl = svgEl("text", { x: M.l + PW / 2, y: H - 8, "text-anchor": "middle", class: "mis-xlabel" }, ax);
    xl.textContent = D.x_label;

    // series: band, points, fit
    const groups = {}, pts = {};
    const path = (xs, vs) => xs.map((x, i) => `${i ? "L" : "M"}${X(x).toFixed(1)} ${Y(vs[i]).toFixed(1)}`).join("");
    drawOrder.forEach((m) => {
      const c = D.curves[k][m], ours = m === "ours";
      const g = svgEl("g", { class: "mis-series" }, svg);
      g.dataset.m = m;
      const band = path(D.grid, c.hi) + [...D.grid].reverse().map((x, i, a) =>
        `L${X(x).toFixed(1)} ${Y(c.lo[a.length - 1 - i]).toFixed(1)}`).join("") + "Z";
      svgEl("path", { d: band, fill: color(m), "fill-opacity": ours ? 0.16 : 0.06, stroke: "none" }, g);
      const pg = svgEl("g", { fill: color(m), stroke: color(m), "fill-opacity": ours ? 0.62 : 0.4,
        "stroke-opacity": ours ? 0.62 : 0.45 }, g);
      pts[m] = D.x.map((x, i) => {
        const mg = svgEl("g", { transform: `translate(${X(x).toFixed(1)} ${Y(D.values[m][k][i]).toFixed(1)})` }, pg);
        const e = marker(mg, D.methods[m].marker, ours ? 3.3 : 2.5);
        e.setAttribute("stroke-width", D.methods[m].marker === "+" ? 1.3 : 0);
        return mg;
      });
      svgEl("path", { d: path(D.grid, c.fit), fill: "none", stroke: color(m), "stroke-width": ours ? 2.8 : 1.6,
        "stroke-linejoin": "round" }, g);
      groups[m] = g;
    });

    // hover layer
    const hl = svgEl("g", { class: "mis-hl" }, svg);
    const guide = svgEl("line", { y1: M.t, y2: M.t + PH, class: "mis-guide" }, hl);
    guide.style.display = "none";
    const hit = svgEl("rect", { x: M.l, y: M.t, width: PW, height: PH, fill: "transparent" }, svg);
    panels.push({ k, met, svg, X, Y, invX, groups, pts, hl, guide, hit });
  });

  // ---- interaction
  let focus = null;                                               // legend-focused method
  const visible = (m) => !focus || focus === m;
  function setFocus(m) {
    focus = m;
    legendItems.forEach((it) => it.classList.toggle("dim", !!m && it.dataset.m !== m));
    panels.forEach((p) => Object.entries(p.groups).forEach(([s, g]) => g.classList.toggle("dim", !!m && s !== m)));
  }
  legendItems.forEach((it) => {
    it.addEventListener("pointerenter", () => setFocus(it.dataset.m));
    it.addEventListener("pointerleave", () => setFocus(null));
  });

  // Hover anywhere in a panel: a vertical line at the cursor's misalignment, a dot where it crosses
  // each (visible) fitted curve, and a small label listing those fitted values, best first.
  function clearHover() {
    tip.hidden = true;
    panels.forEach((p) => { p.dots.forEach((d) => (d.style.display = "none")); p.guide.style.display = "none"; });
  }
  panels.forEach((p) => {
    p.dots = order.map((m) => {
      const d = svgEl("circle", { r: m === "ours" ? 4.2 : 3.4, class: "mis-dot-on", fill: color(m) }, p.hl);
      d.style.display = "none";
      return d;
    });
    const toSvg = (evt) => {
      const pt = p.svg.createSVGPoint();
      pt.x = evt.clientX; pt.y = evt.clientY;
      return pt.matrixTransform(p.svg.getScreenCTM().inverse());
    };
    p.hit.addEventListener("pointermove", (evt) => {
      const q = toSvg(evt), xv = p.invX(q.x);
      if (xv < D.grid[0] || xv > D.grid[D.grid.length - 1]) { clearHover(); return; }
      const j = Math.max(1, D.grid.findIndex((g) => g >= xv));
      const f = (xv - D.grid[j - 1]) / (D.grid[j] - D.grid[j - 1]);
      const at = (arr) => arr[j - 1] + f * (arr[j] - arr[j - 1]);
      const cx = p.X(xv);
      p.guide.setAttribute("x1", cx); p.guide.setAttribute("x2", cx);
      p.guide.style.display = "";
      const rows = [];
      order.forEach((m, i) => {
        const d = p.dots[i];
        if (!visible(m)) { d.style.display = "none"; return; }
        const y = at(D.curves[p.k][m].fit);
        d.setAttribute("cx", cx); d.setAttribute("cy", p.Y(y)); d.style.display = "";
        rows.push({ m, y });
      });
      rows.sort((a, b) => (p.k === "lpips" ? a.y - b.y : b.y - a.y));
      tip.replaceChildren();
      const tb = html("table", null, tip);
      rows.forEach((r, i) => {
        const tr = html("tr", i === 0 ? "best" : "", tb);              // rows are sorted best first
        const td = html("td", null, tr);
        html("i", "mis-dot", td).style.background = color(r.m);
        td.append(name(r.m));
        html("td", "num", tr).textContent = fmt(p.k, r.y);
      });
      tip.hidden = false;
      // beside the line, level with the cursor; flips left near the right edge
      const R = root.getBoundingClientRect(), S = p.svg.getBoundingClientRect(), k = S.width / W;
      const px = S.left - R.left + cx * k, py = evt.clientY - R.top;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let x = px + 10;
      if (x + tw > R.width) x = px - tw - 10;
      tip.style.left = x + "px";
      tip.style.top = Math.max(0, Math.min(R.height - th, py - th / 2)) + "px";
    });
    p.hit.addEventListener("pointerleave", clearHover);
  });
})();
