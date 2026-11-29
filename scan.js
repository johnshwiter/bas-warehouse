// BAS · paper scanner: finds the 4 corners of a birth certificate / ID card, lets you drag them, flattens it.
// Runs on this device (OpenCV.js, Apache-2.0, opencv.js next to this file). BASScan.open(file) → Promise<Blob | null>
(function () {
  const T = x => (window.BAS && BAS.tr ? BAS.tr(x) : x), esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let cvReady = null;
  function loadCv() {
    if (cvReady) return cvReady;
    cvReady = new Promise((ok, bad) => {
      const s = document.createElement("script"); s.src = "opencv.js"; s.async = true;
      s.onload = async () => {
        try {
          let c = window.cv;
          if (c instanceof Promise) c = await c;
          else if (c && !c.Mat) await new Promise(r => { c.onRuntimeInitialized = r; });
          window.cv = c; ok(c);
        } catch (e) { bad(e); }
      };
      s.onerror = () => { cvReady = null; bad(new Error("load")); };
      document.head.appendChild(s);
    });
    return cvReady;
  }
  const fileToImg = file => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("That file is not a photo.")); i.src = URL.createObjectURL(file); });
  function work(img, max) {
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); return c;
  }
  // put 4 points in order: top-left, top-right, bottom-right, bottom-left
  function order(P) {
    const s = P.map(p => p.x + p.y), d = P.map(p => p.x - p.y);
    return [P[s.indexOf(Math.min(...s))], P[d.indexOf(Math.max(...d))], P[s.indexOf(Math.max(...s))], P[d.indexOf(Math.min(...d))]];
  }
  // the paper: try a few ways to find edges; take the biggest shape that simplifies to 4 corners
  function findCorners(cv, cnv) {
    const k = 640 / Math.max(cnv.width, cnv.height), small = document.createElement("canvas");
    small.width = Math.round(cnv.width * k); small.height = Math.round(cnv.height * k);
    small.getContext("2d").drawImage(cnv, 0, 0, small.width, small.height);
    const area = small.width * small.height, src = cv.imread(small), g = new cv.Mat();
    cv.cvtColor(src, g, cv.COLOR_RGBA2GRAY); cv.GaussianBlur(g, g, new cv.Size(5, 5), 0);
    let best = null, bestA = area * 0.12, bestC = null;
    const quad = c => {   // c: a contour → 4 points or null
      const hull = new cv.Mat(); cv.convexHull(c, hull, false, true);
      const peri = cv.arcLength(hull, true); let res = null;
      for (let eps = 0.015; eps <= 0.08 && !res; eps += 0.01) {
        const ap = new cv.Mat(); cv.approxPolyDP(hull, ap, eps * peri, true);
        if (ap.rows === 4) { res = []; for (let j = 0; j < 4; j++) res.push({ x: ap.data32S[j * 2], y: ap.data32S[j * 2 + 1] }); }
        ap.delete();
      }
      hull.delete(); return res;
    };
    const tryEdges = e => {
      const cs = new cv.MatVector(), h = new cv.Mat();
      cv.findContours(e, cs, h, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
      for (let i = 0; i < cs.size(); i++) {
        const c = cs.get(i), a0 = cv.contourArea(c);
        if (a0 > area * 0.08 && a0 < area * 0.98) {
          const q = quad(c);
          if (q) { const m = cv.matFromArray(4, 1, cv.CV_32SC2, q.flatMap(p => [p.x, p.y])), a = cv.contourArea(m); m.delete();
            if (a > bestA) { bestA = a; best = q; bestC = []; for (let j = 0; j < c.rows; j++) bestC.push({ x: c.data32S[j * 2], y: c.data32S[j * 2 + 1] }); } }
        }
        c.delete();
      }
      cs.delete(); h.delete();
    };
    try {
      const kk = cv.Mat.ones(5, 5, cv.CV_8U);
      for (const [lo, hi] of [[30, 90], [50, 150], [75, 200]]) { const e = new cv.Mat(); cv.Canny(g, e, lo, hi); cv.dilate(e, e, kk); cv.morphologyEx(e, e, cv.MORPH_CLOSE, kk); tryEdges(e); e.delete(); }
      for (const inv of [false, true]) { const t = new cv.Mat(); cv.threshold(g, t, 0, 255, (inv ? cv.THRESH_BINARY_INV : cv.THRESH_BINARY) + cv.THRESH_OTSU); cv.morphologyEx(t, t, cv.MORPH_OPEN, kk); tryEdges(t); t.delete(); }
      kk.delete();
    } finally { src.delete(); g.delete(); }
    if (!best) return null;
    const P = order(best.map(p => ({ x: p.x / k, y: p.y / k })));
    return { P, E: bentEdges(P, bestC.map(p => ({ x: p.x / k, y: p.y / k }))) };
  }
  // the paper's own outline between its corners → points along each edge, so a bent paper is followed automatically
  function bentEdges(P, C) {
    const E = { top: [], right: [], bottom: [], left: [] }; if (!C || C.length < 12) return E;
    const near = q => { let bi = 0, bd = Infinity; C.forEach((p, i) => { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < bd) { bd = d; bi = i; } }); return bi; };
    const I = P.map(near), n = C.length;
    const walk = (a, b, dir) => { const out = []; for (let i = a; i !== b; i = (i + dir + n) % n) out.push(C[i]); out.push(C[b]); return out; };
    const path = (a, b) => {   // the way round from corner a to corner b that doesn't pass the other corners
      const others = I.filter(x => x !== I[a] && x !== I[b]), f = walk(I[a], I[b], 1), r = walk(I[a], I[b], -1);
      return others.some(o => f.indexOf(C[o]) > 0 && f.indexOf(C[o]) < f.length - 1) ? r : f;
    };
    const sample = (pts, A, B) => {   // up to 5 points, evenly along the outline; skipped if it's basically straight or looks wrong
      if (pts.length < 3) return [];
      const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
      const len = Math.hypot(B.x - A.x, B.y - A.y), tot = L[L.length - 1]; if (!len || tot > len * 1.35) return [];
      const out = []; let maxDev = 0;
      for (let k = 1; k <= 5; k++) { const want = tot * k / 6; let j = 0; while (j < L.length - 2 && L[j + 1] < want) j++;
        const f = Math.min(1, Math.max(0, (want - L[j]) / ((L[j + 1] - L[j]) || 1))), p = { x: pts[j].x + (pts[j + 1].x - pts[j].x) * f, y: pts[j].y + (pts[j + 1].y - pts[j].y) * f }, dev = Math.abs((B.x - A.x) * (A.y - p.y) - (A.x - p.x) * (B.y - A.y)) / len; maxDev = Math.max(maxDev, dev); out.push({ x: p.x, y: p.y }); }
      return maxDev > len * 0.008 && maxDev < len * 0.2 ? out : [];
    };
    E.top = sample(path(0, 1), P[0], P[1]); E.bottom = sample(path(3, 2), P[3], P[2]);
    E.left = sample(path(0, 3), P[0], P[3]); E.right = sample(path(1, 2), P[1], P[2]);
    return E;
  }
  // the "scanned" look: stretch the light and dark so the paper is clean and the writing is clear
  function enhance(cnv) {
    const g = cnv.getContext("2d"), id = g.getImageData(0, 0, cnv.width, cnv.height), d = id.data, H = new Uint32Array(256);
    for (let i = 0; i < d.length; i += 4) H[(d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10 | 0]++;
    const tot = d.length / 4; let lo = 0, hi = 255, acc = 0;
    for (; lo < 255 && (acc += H[lo]) < tot * 0.01; lo++); acc = 0; for (; hi > 0 && (acc += H[hi]) < tot * 0.05; hi--);
    if (hi - lo < 40) return cnv;
    const k = 255 / (hi - lo);
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = Math.max(0, Math.min(255, (d[i + c] - lo) * k));
    g.putImageData(id, 0, 0); return cnv;
  }
  // a tilted rectangle's real shape (Zhang & He, "whiteboard scanning"); null if it can't tell
  function trueRatio(P, u0, v0) {
    const [tl, tr, br, bl] = P, m1 = [tl.x, tl.y, 1], m2 = [tr.x, tr.y, 1], m3 = [bl.x, bl.y, 1], m4 = [br.x, br.y, 1];
    const X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], D = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const k2 = D(X(m1, m4), m3) / D(X(m2, m4), m3), k3 = D(X(m1, m4), m2) / D(X(m3, m4), m2);
    const n2 = [k2 * m2[0] - m1[0], k2 * m2[1] - m1[1], k2 - 1], n3 = [k3 * m3[0] - m1[0], k3 * m3[1] - m1[1], k3 - 1];
    let r2;
    if (Math.abs(n2[2]) < 1e-6 || Math.abs(n3[2]) < 1e-6) r2 = (n2[0] ** 2 + n2[1] ** 2) / (n3[0] ** 2 + n3[1] ** 2);   // seen straight on
    else {
      const f2 = -((n2[0] * n3[0] - (n2[0] * n3[2] + n2[2] * n3[0]) * u0 + n2[2] * n3[2] * u0 * u0) + (n2[1] * n3[1] - (n2[1] * n3[2] + n2[2] * n3[1]) * v0 + n2[2] * n3[2] * v0 * v0)) / (n2[2] * n3[2]);
      if (!(f2 > 0)) return null;
      const q = n => { const a = n[0] - u0 * n[2], b = n[1] - v0 * n[2]; return (a * a + b * b) / f2 + n[2] * n[2]; };
      r2 = q(n2) / q(n3);
    }
    const r = Math.sqrt(r2);
    return r > 0.2 && r < 5 ? r : null;
  }
  function flatten(cv, cnv, P) {
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    let W = Math.round(Math.max(dist(P[0], P[1]), dist(P[3], P[2]))), H = Math.round(Math.max(dist(P[0], P[3]), dist(P[1], P[2])));
    const r = trueRatio(P, cnv.width / 2, cnv.height / 2);   // the paper's real width ÷ height, undoing the tilt
    if (r) H = Math.round(W / r);
    const k = Math.min(1, 1400 / Math.max(W, H)); W = Math.round(W * k); H = Math.round(H * k);
    const src = cv.imread(cnv), dst = new cv.Mat();
    const a = cv.matFromArray(4, 1, cv.CV_32FC2, P.flatMap(p => [p.x, p.y])), b = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, W, 0, W, H, 0, H]);
    const M = cv.getPerspectiveTransform(a, b);
    cv.warpPerspective(src, dst, M, new cv.Size(W, H), cv.INTER_LINEAR, cv.BORDER_REPLICATE);
    const out = document.createElement("canvas"); cv.imshow(out, dst);
    src.delete(); dst.delete(); a.delete(); b.delete(); M.delete();
    return out;
  }
  function rotate(cnv, deg) {
    const o = document.createElement("canvas"), r = deg % 180 !== 0; o.width = r ? cnv.height : cnv.width; o.height = r ? cnv.width : cnv.height;
    const g = o.getContext("2d"); g.translate(o.width / 2, o.height / 2); g.rotate(deg * Math.PI / 180); g.drawImage(cnv, -cnv.width / 2, -cnv.height / 2); return o;
  }

  // ---- curved papers: the edges can have extra points; the paper is pulled flat along those curves (Coons patch) ----
  // a smooth curve through points (Catmull-Rom), as n points evenly spaced along its length
  function curve(pts, n) {
    const dense = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < 24; k++) { const t = k / 24, t2 = t * t, t3 = t2 * t;
        dense.push({ x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
                     y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3) }); }
    }
    dense.push(pts[pts.length - 1]);
    const L = [0]; for (let i = 1; i < dense.length; i++) L.push(L[i - 1] + Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y));
    const tot = L[L.length - 1] || 1, out = []; let j = 0;
    for (let k = 0; k < n; k++) { const want = tot * k / (n - 1); while (j < L.length - 2 && L[j + 1] < want) j++;
      const f = (want - L[j]) / ((L[j + 1] - L[j]) || 1); out.push({ x: dense[j].x + (dense[j + 1].x - dense[j].x) * f, y: dense[j].y + (dense[j + 1].y - dense[j].y) * f }); }
    out.len = tot; return out;
  }
  function edges(P, E) {   // each edge's points in order: top L→R, bottom L→R, left T→B, right T→B
    return { top: [P[0]].concat(E.top, [P[1]]), bottom: [P[3]].concat(E.bottom, [P[2]]), left: [P[0]].concat(E.left, [P[3]]), right: [P[1]].concat(E.right, [P[2]]) };
  }
  function unwarp(cnv, P, E) {
    const e = edges(P, E), lt = curve(e.top, 400).len, lb = curve(e.bottom, 400).len, ll = curve(e.left, 400).len, lr = curve(e.right, 400).len;
    let W = Math.round((lt + lb) / 2), H = Math.round((ll + lr) / 2); const k = Math.min(1, 1400 / Math.max(W, H)); W = Math.max(2, Math.round(W * k)); H = Math.max(2, Math.round(H * k));
    const T = curve(e.top, W), B = curve(e.bottom, W), Lc = curve(e.left, H), R = curve(e.right, H);
    const sw = cnv.width, sh = cnv.height, src = cnv.getContext("2d").getImageData(0, 0, sw, sh).data;
    const out = document.createElement("canvas"); out.width = W; out.height = H;
    const og = out.getContext("2d"), od = og.createImageData(W, H), d = od.data;
    for (let y = 0; y < H; y++) { const v = y / (H - 1);
      for (let x = 0; x < W; x++) { const u = x / (W - 1);
        const px = (1 - v) * T[x].x + v * B[x].x + (1 - u) * Lc[y].x + u * R[y].x - ((1 - u) * (1 - v) * P[0].x + u * (1 - v) * P[1].x + u * v * P[2].x + (1 - u) * v * P[3].x);
        const py = (1 - v) * T[x].y + v * B[x].y + (1 - u) * Lc[y].y + u * R[y].y - ((1 - u) * (1 - v) * P[0].y + u * (1 - v) * P[1].y + u * v * P[2].y + (1 - u) * v * P[3].y);
        const x0 = Math.max(0, Math.min(sw - 2, Math.floor(px))), y0 = Math.max(0, Math.min(sh - 2, Math.floor(py))), fx = Math.min(1, Math.max(0, px - x0)), fy = Math.min(1, Math.max(0, py - y0));
        const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4, o = (y * W + x) * 4;
        for (let c = 0; c < 3; c++) d[o + c] = (src[i00 + c] * (1 - fx) + src[i10 + c] * fx) * (1 - fy) + (src[i01 + c] * (1 - fx) + src[i11 + c] * fx) * fy;
        d[o + 3] = 255;
      } }
    og.putImageData(od, 0, 0); return out;
  }

  window.BASScan = {
    async open(file, title) {
      const img = await fileToImg(file); let base = work(img, 2200);
      const ov = document.createElement("div"); ov.className = "overlay"; ov.style.zIndex = 300;
      ov.innerHTML = '<div class="sheet" style="max-width:520px;text-align:center"><h2>📄 ' + esc(title || T("Scan the paper")) + '</h2><p class="meta" id="scM">' + esc(T("Finding the corners…")) + "</p>" +
        '<div id="scV" hidden><img id="scI" alt="" style="max-width:100%;max-height:60vh;border-radius:8px;box-shadow:0 2px 10px rgba(0,0,0,.2)">' +
        '<div class="actions" style="justify-content:center"><button class="btn gold" id="scUse">✓ ' + esc(T("Use it")) + '</button><button class="btn line" id="scFix">✏️ ' + esc(T("Adjust")) + "</button></div></div>" +
        '<div id="scEd"><div id="scW" style="position:relative;display:inline-block;touch-action:none;max-width:100%"><canvas id="scC" style="max-width:100%;max-height:58vh;display:block;border-radius:8px"></canvas><svg id="scS" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible"></svg>' +
        '<canvas id="scL" width="240" height="240" hidden style="position:absolute;top:-10px;width:120px;height:120px;border-radius:50%;border:3px solid #e3b31c;box-shadow:0 4px 14px rgba(0,0,0,.4);pointer-events:none;background:#000"></canvas></div>' +
        '<p class="meta">' + esc(T("Drag the yellow dots onto the corners. Paper curved? Press Add points and put them on the bent edges.")) + "</p>" +
        '<div class="actions" style="justify-content:center;flex-wrap:wrap"><button class="btn line" id="scAdd">➕ ' + esc(T("Add points")) + '</button><button class="btn line" id="scClr" hidden>↺ ' + esc(T("Remove the points")) + '</button><button class="btn line" id="scR">↻ ' + esc(T("Turn")) + '</button><button class="btn line" id="scA">✨ ' + esc(T("Find again")) + "</button></div>" +
        '<div class="actions" style="justify-content:center"><button class="btn gold" id="scOk">' + esc(T("Done")) + '</button><button class="btn line" id="scRaw">' + esc(T("Keep it as it is")) + '</button><button class="btn line" id="scNo">' + esc(T("Cancel")) + "</button></div></div>" +
        '<div class="actions" style="justify-content:center" id="scV2" hidden><button class="btn line" id="scRaw2">' + esc(T("Keep it as it is")) + '</button><button class="btn line" id="scNo2">' + esc(T("Cancel")) + "</button></div></div>";
      document.body.appendChild(ov); ov.hidden = false;
      const $ = id => ov.querySelector("#" + id), c = $("scC"), svg = $("scS"), lp = $("scL"), lg = lp.getContext("2d");
      let P = null, E = { top: [], right: [], bottom: [], left: [] }, cv = null, found = false;
      const inset = () => { const m = 0.06; return [{ x: base.width * m, y: base.height * m }, { x: base.width * (1 - m), y: base.height * m }, { x: base.width * (1 - m), y: base.height * (1 - m) }, { x: base.width * m, y: base.height * (1 - m) }]; };
      const all = () => P.map((p, i) => ({ p, k: "c", i })).concat(...["top", "right", "bottom", "left"].map(s => E[s].map((p, i) => ({ p, k: s, i }))));
      const draw = () => {
        c.width = base.width; c.height = base.height; c.getContext("2d").drawImage(base, 0, 0);
        svg.setAttribute("viewBox", "0 0 " + base.width + " " + base.height);
        const r = Math.max(base.width, base.height) / 40, e = edges(P, E);
        const path = ["top", "right", "bottom", "left"].map(s => { const q = curve(e[s], 60); return '<polyline points="' + q.map(p => p.x + "," + p.y).join(" ") + '" fill="none" stroke="#e3b31c" stroke-width="' + r / 3 + '"/>'; }).join("");
        svg.innerHTML = path + all().map(a => '<circle cx="' + a.p.x + '" cy="' + a.p.y + '" r="' + (a.k === "c" ? r : r * 0.7) + '" fill="rgba(255,255,255,.3)" stroke="#e3b31c" stroke-width="' + r / 3 + '"/>').join("");
        $("scClr").hidden = !["top", "right", "bottom", "left"].some(s => E[s].length);
      };
      // the magnifier: what's under the finger, 3× bigger, with a cross on the exact spot
      const loupe = (q, cx) => {
        const z = 3, half = lp.width / 2 / z, b = svg.getBoundingClientRect(), wrap = $("scW").getBoundingClientRect();
        lp.hidden = false; lp.style.left = (cx - wrap.left < wrap.width / 2 ? wrap.width - 130 : 10) + "px";
        lg.fillStyle = "#000"; lg.fillRect(0, 0, lp.width, lp.height);
        lg.drawImage(base, q.x - half * base.width / b.width, q.y - half * base.height / b.height, 2 * half * base.width / b.width, 2 * half * base.height / b.height, 0, 0, lp.width, lp.height);
        lg.strokeStyle = "#e3b31c"; lg.lineWidth = 3; lg.beginPath(); lg.moveTo(lp.width / 2 - 18, lp.height / 2); lg.lineTo(lp.width / 2 + 18, lp.height / 2); lg.moveTo(lp.width / 2, lp.height / 2 - 18); lg.lineTo(lp.width / 2, lp.height / 2 + 18); lg.stroke();
      };
      const auto = async () => {
        $("scM").textContent = T("Finding the corners…"); E = { top: [], right: [], bottom: [], left: [] };
        try {
          cv = cv || await loadCv(); const f = findCorners(cv, base);
          found = !!f; if (f) { P = f.P; E = f.E; } else P = inset();
          const bent = f && ["top", "right", "bottom", "left"].some(s => E[s].length);
          $("scM").textContent = !f ? T("I couldn't find the paper. Drag the dots yourself.") : bent ? T("Found it, with its bends. Press Done (or fix a dot first).") : T("Found it. Check the corners, then press Done.");
        }
        catch (e) { P = P || inset(); $("scM").textContent = T("The scanner didn't load. Drag the dots, or keep it as it is."); }
        draw();
      };
      P = inset(); draw(); auto().then(() => { if (found) showResult(); });
      let drag = null;
      const pt = e => { const b = svg.getBoundingClientRect(); return { x: Math.min(base.width, Math.max(0, (e.clientX - b.left) / b.width * base.width)), y: Math.min(base.height, Math.max(0, (e.clientY - b.top) / b.height * base.height)) }; };
      svg.onpointerdown = e => {
        const q = pt(e); let best = null, bd = Infinity; all().forEach(a => { const d = Math.hypot(a.p.x - q.x, a.p.y - q.y); if (d < bd) { bd = d; best = a; } });
        if (best && bd < Math.max(base.width, base.height) / 8) { drag = best; svg.setPointerCapture(e.pointerId); e.preventDefault(); loupe(best.p, e.clientX); }
      };
      svg.onpointermove = e => { if (!drag) return; const q = pt(e); if (drag.k === "c") P[drag.i] = q; else E[drag.k][drag.i] = q; draw(); loupe(q, e.clientX); };
      svg.onpointerup = svg.onpointercancel = () => { drag = null; lp.hidden = true; };
      // add one more point in the biggest gap of each edge, on the current curve
      $("scAdd").onclick = () => {
        const e = edges(P, E);
        ["top", "right", "bottom", "left"].forEach(s => {
          const pts = e[s]; let gi = 0, gd = -1; for (let i = 0; i < pts.length - 1; i++) { const d = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y); if (d > gd) { gd = d; gi = i; } }
          E[s].splice(gi, 0, { x: (pts[gi].x + pts[gi + 1].x) / 2, y: (pts[gi].y + pts[gi + 1].y) / 2 });
        });
        draw(); $("scM").textContent = T("Drag the new dots onto the paper's bent edges.");
      };
      $("scClr").onclick = () => { E = { top: [], right: [], bottom: [], left: [] }; draw(); };
      $("scR").onclick = () => { const H = base.height; base = rotate(base, 90); P = order(P.map(p => ({ x: H - p.y, y: p.x }))); E = { top: [], right: [], bottom: [], left: [] }; draw(); };
      $("scA").onclick = auto;
      const toBlob = cnv => new Promise(ok => cnv.toBlob(ok, "image/jpeg", 0.85));
      const flat = async () => ["top", "right", "bottom", "left"].some(s => E[s].length) ? enhance(unwarp(base, P, E)) : enhance(flatten(cv = cv || await loadCv(), base, order(P)));
      let ready = null;   // the automatic result, shown before the dots
      const showResult = async () => {
        $("scM").textContent = T("Flattening…"); await new Promise(r => setTimeout(r, 30));
        try { ready = await toBlob(await flat()); } catch (e) { ready = null; return; }
        $("scI").src = URL.createObjectURL(ready); $("scV").hidden = false; $("scV2").hidden = false; $("scEd").hidden = true;
        $("scM").textContent = T("Scanned and flattened. Use it, or adjust if something's cut off.");
      };
      return new Promise(ok => {
        const done = v => { ov.remove(); ok(v); };
        $("scNo").onclick = $("scNo2").onclick = () => done(null);
        $("scUse").onclick = () => done(ready);
        $("scFix").onclick = () => { $("scV").hidden = true; $("scV2").hidden = true; $("scEd").hidden = false; $("scM").textContent = T("Drag the yellow dots onto the corners. Paper curved? Press Add points and put them on the bent edges."); draw(); };
        $("scRaw2").onclick = async () => done(await toBlob(work(base, 1400)));
        $("scRaw").onclick = async () => done(await toBlob(work(base, 1400)));
        $("scOk").onclick = async () => {
          $("scOk").disabled = true; $("scM").textContent = T("Flattening…");
          await new Promise(r => setTimeout(r, 30));
          try {
            done(await toBlob(await flat()));
          } catch (e) { done(await toBlob(work(base, 1400))); }
        };
      });
    }
  };
})();
