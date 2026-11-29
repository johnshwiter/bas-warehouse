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
    let best = null, bestA = area * 0.12;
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
          if (q) { const m = cv.matFromArray(4, 1, cv.CV_32SC2, q.flatMap(p => [p.x, p.y])), a = cv.contourArea(m); m.delete(); if (a > bestA) { bestA = a; best = q; } }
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
    return best ? order(best.map(p => ({ x: p.x / k, y: p.y / k }))) : null;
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

  window.BASScan = {
    async open(file, title) {
      const img = await fileToImg(file); let base = work(img, 2200);
      const ov = document.createElement("div"); ov.className = "overlay"; ov.style.zIndex = 300;
      ov.innerHTML = '<div class="sheet" style="max-width:520px;text-align:center"><h2>📄 ' + esc(title || T("Scan the paper")) + '</h2><p class="meta" id="scM">' + esc(T("Finding the corners…")) + "</p>" +
        '<div id="scW" style="position:relative;display:inline-block;touch-action:none;max-width:100%"><canvas id="scC" style="max-width:100%;max-height:60vh;display:block;border-radius:8px"></canvas><svg id="scS" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible"></svg></div>' +
        '<p class="meta">' + esc(T("Drag the yellow dots onto the 4 corners of the paper.")) + "</p>" +
        '<div class="actions" style="justify-content:center"><button class="btn line" id="scR">↻ ' + esc(T("Turn")) + '</button><button class="btn line" id="scA">✨ ' + esc(T("Find again")) + "</button></div>" +
        '<div class="actions" style="justify-content:center"><button class="btn gold" id="scOk">' + esc(T("Done")) + '</button><button class="btn line" id="scRaw">' + esc(T("Keep it as it is")) + '</button><button class="btn line" id="scNo">' + esc(T("Cancel")) + "</button></div></div>";
      document.body.appendChild(ov); ov.hidden = false;
      const $ = id => ov.querySelector("#" + id), c = $("scC"), svg = $("scS");
      let P = null, cv = null;
      const inset = () => { const m = 0.06; return [{ x: base.width * m, y: base.height * m }, { x: base.width * (1 - m), y: base.height * m }, { x: base.width * (1 - m), y: base.height * (1 - m) }, { x: base.width * m, y: base.height * (1 - m) }]; };
      const draw = () => {
        c.width = base.width; c.height = base.height; c.getContext("2d").drawImage(base, 0, 0);
        svg.setAttribute("viewBox", "0 0 " + base.width + " " + base.height);
        const r = Math.max(base.width, base.height) / 40;
        svg.innerHTML = '<polygon points="' + P.map(p => p.x + "," + p.y).join(" ") + '" fill="rgba(227,179,28,.15)" stroke="#e3b31c" stroke-width="' + r / 3 + '"/>' +
          P.map((p, i) => '<circle data-i="' + i + '" cx="' + p.x + '" cy="' + p.y + '" r="' + r + '" fill="rgba(255,255,255,.25)" stroke="#e3b31c" stroke-width="' + r / 3 + '" style="cursor:grab"/>').join("");
      };
      const auto = async () => {
        $("scM").textContent = T("Finding the corners…");
        try { cv = cv || await loadCv(); const f = findCorners(cv, base); P = f || inset(); $("scM").textContent = f ? T("Found it. Check the corners, then press Done.") : T("I couldn't find the paper. Drag the dots yourself."); }
        catch (e) { P = P || inset(); $("scM").textContent = T("The scanner didn't load. Drag the dots, or keep it as it is."); }
        draw();
      };
      P = inset(); draw(); auto();
      let drag = -1;
      const pt = e => { const b = svg.getBoundingClientRect(); return { x: Math.min(base.width, Math.max(0, (e.clientX - b.left) / b.width * base.width)), y: Math.min(base.height, Math.max(0, (e.clientY - b.top) / b.height * base.height)) }; };
      svg.onpointerdown = e => {
        const q = pt(e); let bi = -1, bd = Infinity; P.forEach((p, i) => { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < bd) { bd = d; bi = i; } });
        if (bd < Math.max(base.width, base.height) / 8) { drag = bi; svg.setPointerCapture(e.pointerId); e.preventDefault(); }
      };
      svg.onpointermove = e => { if (drag < 0) return; P[drag] = pt(e); draw(); };
      svg.onpointerup = svg.onpointercancel = () => { drag = -1; };
      $("scR").onclick = () => { const W = base.width, H = base.height; base = rotate(base, 90); P = P.map(p => ({ x: H - p.y, y: p.x })); P = order(P); draw(); };
      $("scA").onclick = auto;
      const toBlob = cnv => new Promise(ok => cnv.toBlob(ok, "image/jpeg", 0.85));
      return new Promise(ok => {
        const done = v => { ov.remove(); ok(v); };
        $("scNo").onclick = () => done(null);
        $("scRaw").onclick = async () => done(await toBlob(work(base, 1400)));
        $("scOk").onclick = async () => {
          try { cv = cv || await loadCv(); done(await toBlob(flatten(cv, base, order(P)))); }
          catch (e) { done(await toBlob(work(base, 1400))); }
        };
      });
    }
  };
})();
