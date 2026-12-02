// BAS · face photo tool: finds the face, crops it to 4×6 (portrait), optional white background.
// Everything runs on this device (Google MediaPipe, Apache-2.0, files next to this one). The photo goes nowhere until it's saved.
// BASPhoto.open(file) → Promise<Blob | null>   (null = cancelled)
(function () {
  const OUT_W = 600, OUT_H = 900, RATIO = OUT_W / OUT_H;
  const RING_Y = 0.42;   // the app shows the photo in a circle as wide as the photo, its middle at 42% from the top (bas.css .pd-photo: object-position 50% 26%)
  const T = x => (window.BAS && BAS.tr ? BAS.tr(x) : x), esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const loaded = {};
  const script = src => loaded[src] || (loaded[src] = new Promise((ok, bad) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => bad(new Error("load")); document.head.appendChild(s); }));
  const fileToImg = file => new Promise((ok, bad) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("That file is not a photo.")); i.src = u; });
  // a working copy no bigger than 1600 px (fast, and enough for 600×900)
  function work(img) {
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); return c;
  }
  async function findFace(cv) {
    await script("/face_detection.js");
    const run = model => new Promise(async (ok) => {
      const fd = new window.FaceDetection({ locateFile: f => "/" + f });
      fd.setOptions({ model, minDetectionConfidence: 0.5 });
      fd.onResults(r => ok((r.detections || []).map(d => Object.assign({}, d.boundingBox, { lm: d.landmarks || [] }))));
      try { await fd.send({ image: cv }); } catch (e) { ok([]); }
      setTimeout(() => fd.close && fd.close(), 0);
    });
    const runOn = (model, img) => new Promise(async (ok) => {
      const fd = new window.FaceDetection({ locateFile: f => "/" + f });
      fd.setOptions({ model, minDetectionConfidence: 0.5 });
      fd.onResults(r => ok((r.detections || []).map(d => Object.assign({}, d.boundingBox, { lm: d.landmarks || [] }))));
      try { await fd.send({ image: img }); } catch (e) { ok([]); }
      setTimeout(() => fd.close && fd.close(), 0);
    });
    let b = await runOn("short", cv); if (!b.length) b = await runOn("full", cv);
    if (!b.length) return null;
    b.sort((x, y) => y.width * y.height - x.width * x.height);   // the biggest face
    let f = b[0];
    // look again, zoomed in on that face: on a wide photo the first look gets the size wrong
    const W = cv.width, H = cv.height, S = Math.min(Math.max(W, H), Math.max(f.width * W, f.height * H) * 2.6);
    const x0 = Math.max(0, Math.min(W - S, f.xCenter * W - S / 2)), y0 = Math.max(0, Math.min(H - S, f.yCenter * H - S / 2));
    if (S < Math.max(W, H) * 0.8) {
      const z = document.createElement("canvas"), side = Math.min(S, W, H); z.width = z.height = 512;
      z.getContext("2d").drawImage(cv, x0, y0, side, side, 0, 0, 512, 512);
      const b2 = await runOn("short", z);
      if (b2.length) {
        b2.sort((x, y) => y.width * y.height - x.width * x.height);
        const g = b2[0], mx = v => (x0 + v * side) / W, my = v => (y0 + v * side) / H;
        f = { xCenter: mx(g.xCenter), yCenter: my(g.yCenter), width: g.width * side / W, height: g.height * side / H, lm: (g.lm || []).map(p => ({ x: mx(p.x), y: my(p.y) })) };
      }
    }
    return f;
  }
  async function whiteBg(cv) {
    await script("/selfie_segmentation.js");
    const mask = await new Promise(async (ok, bad) => {
      const ss = new window.SelfieSegmentation({ locateFile: f => "/" + f });
      ss.setOptions({ modelSelection: 0 });
      ss.onResults(r => ok(r.segmentationMask));
      try { await ss.send({ image: cv }); } catch (e) { bad(e); }
    });
    const o = document.createElement("canvas"); o.width = cv.width; o.height = cv.height;
    const g = o.getContext("2d");
    // the mask is small (256 px): blow it up smoothly, cut it clean, pull the edge a little inside the person
    // (so none of the old background is left as an outline), then soften only the last pixel or two
    const W = o.width, H = o.height;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.filter = "blur(" + Math.max(2, Math.round(W / 150)) + "px)"; g.drawImage(mask, 0, 0, W, H); g.filter = "none";
    let id = g.getImageData(0, 0, W, H), d = id.data, A = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) A[i] = Math.max(d[i * 4], d[i * 4 + 3]) / 255 > 0.5 ? 1 : 0;
    const erode = (S, e) => {   // shrink a 0/1 mask by e px (min over a square)
      const B = new Float32Array(W * H), R = new Float32Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let m = 1; for (let k = -e; k <= e && m; k++) { const xx = x + k; if (xx >= 0 && xx < W) m = Math.min(m, S[y * W + xx]); } B[y * W + x] = m; }
      for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) { let m = 1; for (let k = -e; k <= e && m; k++) { const yy = y + k; if (yy >= 0 && yy < H) m = Math.min(m, B[yy * W + x]); } R[y * W + x] = m; }
      return R;
    };
    // the old background's colour: the average of what the model says is background
    const px = cv.getContext("2d").getImageData(0, 0, W, H).data; let br = 0, bgc = 0, bb = 0, bn = 0;
    for (let i = 0; i < W * H; i += 3) if (!A[i]) { br += px[i * 4]; bgc += px[i * 4 + 1]; bb += px[i * 4 + 2]; bn++; }
    const e = Math.max(3, Math.round(W / 110)), inner = erode(A, e * 4);
    A = erode(A, e);
    if (bn > 100) {   // near the edge, anything that is still the background's colour goes too (gaps in hair)
      br /= bn; bgc /= bn; bb /= bn;
      for (let i = 0; i < W * H; i++) if (A[i] && !inner[i] && Math.hypot(px[i * 4] - br, px[i * 4 + 1] - bgc, px[i * 4 + 2] - bb) < 70) A[i] = 0;
    }
    for (let i = 0; i < W * H; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = A[i] * 255; }
    g.putImageData(id, 0, 0);
    const soft = document.createElement("canvas"); soft.width = W; soft.height = H;
    const sg = soft.getContext("2d"); sg.filter = "blur(" + Math.max(1, Math.round(W / 400)) + "px)"; sg.drawImage(o, 0, 0);
    g.clearRect(0, 0, W, H); g.drawImage(soft, 0, 0);
    return o;   // the mask: opaque where the person is (the brush can change it later)
  }
  // the person from cv where the mask is, white everywhere else
  function compose(cv, mask) {
    const o = document.createElement("canvas"); o.width = cv.width; o.height = cv.height;
    const g = o.getContext("2d");
    g.drawImage(mask, 0, 0);
    g.globalCompositeOperation = "source-in"; g.drawImage(cv, 0, 0);
    g.globalCompositeOperation = "destination-over"; g.fillStyle = "#fff"; g.fillRect(0, 0, o.width, o.height);
    return o;
  }
  // the 4×6 frame around a face: face in the upper middle, room above the head, shoulders below
  function frameFor(cv, box) {
    if (!box) { const h = Math.min(cv.height, cv.width / RATIO); return { cx: cv.width / 2, cy: cv.height / 2, h }; }
    // ruler = the distance between the eyes (the same for close and far photos): the app's circle ≈ 5 × that,
    // centred a little below the eyes, so the head (with hair) fills the circle like a passport photo
    const L = box.lm, W = cv.width, H = cv.height;
    if (L && L.length >= 2) {
      const ex = (L[0].x + L[1].x) / 2 * W, ey = (L[0].y + L[1].y) / 2 * H, eye = Math.hypot((L[0].x - L[1].x) * W, (L[0].y - L[1].y) * H);
      if (eye > 4) { const D = eye * 5, h = D / RATIO; return { cx: ex, cy: ey + eye * 0.45 + (0.5 - RING_Y) * h, h }; }
    }
    const D = Math.max(box.width * W, box.height * H) * 1.15, h = Math.max(D / RATIO, 60);
    return { cx: box.xCenter * W, cy: box.yCenter * H + D * 0.06 + (0.5 - RING_Y) * h, h };
  }
  function draw(ctx, W, H, src, f) {
    const w = f.h * RATIO, k = W / w;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, (W / 2) - f.cx * k, (H / 2) - f.cy * k, src.width * k, src.height * k);
  }

  window.BASPhoto = {
    // no screen: find the face and frame it exactly like the tool would (for photos saved without opening it)
    async auto(file) {
      const img = await fileToImg(file), base = work(img);
      let box = null; try { box = await findFace(base); } catch (e) {}
      const o = document.createElement("canvas"); o.width = OUT_W; o.height = OUT_H;
      draw(o.getContext("2d"), OUT_W, OUT_H, base, frameFor(base, box));
      return new Promise(ok => o.toBlob(ok, "image/jpeg", 0.88));
    },
    async open(file) {
      const img = await fileToImg(file), base = work(img);
      const ov = document.createElement("div");
      ov.className = "overlay"; ov.style.zIndex = 300;
      ov.innerHTML = '<div class="sheet" style="max-width:420px;text-align:center"><h2>🙂 ' + esc(T("Face photo")) + '</h2><p class="meta" id="phM">' + esc(T("Finding the face…")) + "</p>" +
        '<div style="display:flex;gap:14px;align-items:center;justify-content:center"><canvas id="phC" width="300" height="450" style="width:240px;height:360px;border-radius:10px;border:1px solid var(--line, #ccc);touch-action:none;cursor:grab;background:#fff"></canvas>' +
        '<div style="text-align:center"><canvas id="phP" width="160" height="160" style="width:80px;height:80px;border-radius:50%;border:3px solid #e3b31c;background:#fff;display:block"></canvas><div class="meta" style="margin-top:4px">' + esc(T("In the app")) + "</div></div></div>" +
        '<p class="meta" style="margin:6px 0 0">' + esc(T("Put the face inside the gold circle.")) + "</p>" +
        '<div class="field" style="margin-top:8px"><label>🔍 ' + esc(T("Zoom")) + '</label><input type="range" id="phZ" min="0.25" max="3" step="0.01" value="1"></div>' +
        '<p class="meta">' + esc(T("Drag the photo to move it.")) + "</p>" +
        '<div class="actions" style="justify-content:center"><button class="btn line" id="phW">⚪ ' + esc(T("White background")) + '</button><button class="btn line" id="phO" hidden>↩ ' + esc(T("Original background")) + "</button></div>" +
        '<div id="phB" hidden style="margin-top:4px"><div class="actions" style="justify-content:center;gap:6px;flex-wrap:wrap">' +
          '<button class="btn line ph-t" data-m="move">✋ ' + esc(T("Move")) + '</button><button class="btn line ph-t" data-m="erase">🧽 ' + esc(T("Erase")) + '</button>' +
          '<button class="btn line ph-t" data-m="restore">🖌️ ' + esc(T("Restore")) + '</button><button class="btn line" id="phU" disabled>↶ ' + esc(T("Undo")) + "</button></div>" +
          '<div class="field" style="margin-top:6px"><label>⚪ ' + esc(T("Brush size")) + '</label><input type="range" id="phS" min="6" max="80" step="1" value="24"></div>' +
          '<p class="meta" id="phBH" style="margin:0"></p></div>' +
        '<div class="actions" style="justify-content:center"><button class="btn gold" id="phOk">' + esc(T("Use this photo")) + '</button><button class="btn line" id="phNo">' + esc(T("Cancel")) + "</button></div></div>";
      document.body.appendChild(ov); ov.hidden = false;
      const $ = id => ov.querySelector("#" + id), c = $("phC"), ctx = c.getContext("2d");
      let src = base, f = frameFor(base, null), h0 = f.h, saved = null;
      let drag = null, mode = "move", cut = null, mask = null, undo = [], stroke = null, ring = null;
      const pv = $("phP"), pctx = pv.getContext("2d");
      const paint = () => {
        draw(ctx, c.width, c.height, src, f);
        // the circle the app will show: dim outside it, gold ring on it
        const r = c.width / 2, cy = c.height * RING_Y;
        ctx.save(); ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.beginPath(); ctx.rect(0, 0, c.width, c.height); ctx.arc(r, cy, r - 1, 0, Math.PI * 2, true); ctx.fill("evenodd");
        ctx.setLineDash([8, 6]); ctx.lineWidth = 3; ctx.strokeStyle = "#e3b31c"; ctx.beginPath(); ctx.arc(r, cy, r - 2, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
        if (ring && mode !== "move") { ctx.save(); ctx.lineWidth = 1.5; ctx.strokeStyle = mode === "erase" ? "#c0392b" : "#1e8449"; ctx.beginPath(); ctx.arc(ring.px, ring.py, Number($("phS").value), 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
        // the round preview: the same circle, from a clean copy
        const full = document.createElement("canvas"); full.width = 300; full.height = 450; draw(full.getContext("2d"), 300, 450, src, f);
        pctx.fillStyle = "#fff"; pctx.fillRect(0, 0, pv.width, pv.height);
        pctx.drawImage(full, 0, 450 * RING_Y - 150, 300, 300, 0, 0, pv.width, pv.height);
      };
      paint();
      findFace(base).then(box => {
        f = frameFor(base, box); h0 = f.h; $("phZ").value = 1; paint();
        $("phM").textContent = box ? T("Check it, then press Use this photo.") : T("I couldn't find a face. Move and zoom it yourself.");
      }).catch(() => { $("phM").textContent = T("I couldn't find a face. Move and zoom it yourself."); });
      $("phZ").oninput = () => { f.h = h0 / Number($("phZ").value); paint(); };
      // brush: erase (make it white) or restore (bring the photo back) by hand, on the mask; undo keeps the last 15 strokes
      const setMode = m => {
        mode = m; ov.querySelectorAll(".ph-t").forEach(b => { b.classList.toggle("gold", b.dataset.m === m); b.classList.toggle("line", b.dataset.m !== m); });
        c.style.cursor = m === "move" ? "grab" : "crosshair";
        $("phBH").textContent = m === "erase" ? T("Paint over what should be white.") : m === "restore" ? T("Paint over what was cut by mistake (cheek, ear, hair).") : T("Drag the photo to move it.");
        ring = null; paint();
      };
      ov.querySelectorAll(".ph-t").forEach(b => b.onclick = () => setMode(b.dataset.m));
      const toSrc = e => {   // the pointer on the screen → a point on the 600×900 picture
        const r = c.getBoundingClientRect(), px = (e.clientX - r.left) * c.width / r.width, py = (e.clientY - r.top) * c.height / r.height;
        const k = c.width / (f.h * RATIO);
        return { x: (px - c.width / 2) / k + f.cx, y: (py - c.height / 2) / k + f.cy, px, py, k };
      };
      const dab = (p, q) => {   // one soft round dab, and a line of them between two points
        const g = mask.getContext("2d"), R = Number($("phS").value) / q.k, steps = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / (R / 3)));
        g.save(); g.globalCompositeOperation = mode === "erase" ? "destination-out" : "source-over";
        for (let i = 1; i <= steps; i++) {
          const x = p.x + (q.x - p.x) * i / steps, y = p.y + (q.y - p.y) * i / steps, gr = g.createRadialGradient(x, y, R * 0.55, x, y, R);
          gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
          g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.fill();
        }
        g.restore(); src = compose(cut, mask);
      };
      c.onpointerdown = e => {
        c.setPointerCapture(e.pointerId);
        if (mode === "move") { drag = { x: e.clientX, y: e.clientY, cx: f.cx, cy: f.cy }; c.style.cursor = "grabbing"; return; }
        undo.push(mask.getContext("2d").getImageData(0, 0, mask.width, mask.height)); if (undo.length > 15) undo.shift(); $("phU").disabled = false;
        const p = toSrc(e); stroke = p; dab(p, p); ring = p; paint();
      };
      c.onpointermove = e => {
        if (mode !== "move") { const q = toSrc(e); ring = q; if (stroke) { dab(stroke, q); stroke = q; } paint(); return; }
        if (!drag) return; const k = (f.h * RATIO) / c.clientWidth; f.cx = drag.cx - (e.clientX - drag.x) * k; f.cy = drag.cy - (e.clientY - drag.y) * k; paint();
      };
      c.onpointerup = c.onpointercancel = () => { drag = null; stroke = null; if (mode === "move") c.style.cursor = "grab"; };
      c.onpointerleave = () => { if (!stroke) { ring = null; paint(); } };
      $("phU").onclick = () => { const d = undo.pop(); if (d) { mask.getContext("2d").putImageData(d, 0, 0); src = compose(cut, mask); paint(); } $("phU").disabled = !undo.length; };
      $("phS").oninput = () => paint();
      $("phW").onclick = async () => {
        $("phW").disabled = true; $("phM").textContent = T("Making the background white…");
        try {
          // cut the current 4×6 first (the model works best when the person fills the picture), then whiten that
          cut = document.createElement("canvas"); cut.width = OUT_W; cut.height = OUT_H; draw(cut.getContext("2d"), OUT_W, OUT_H, base, f);
          mask = await whiteBg(cut); undo = []; $("phU").disabled = true;
          src = compose(cut, mask); saved = { cx: f.cx, cy: f.cy, h: f.h }; f = { cx: OUT_W / 2, cy: OUT_H / 2, h: OUT_H }; h0 = OUT_H; $("phZ").value = 1;
          $("phW").hidden = true; $("phO").hidden = false; $("phB").hidden = false; setMode("move");
          $("phM").textContent = T("Check the edges (cheeks, ears, hair). Fix them with Erase and Restore."); }
        catch (e) { $("phM").textContent = T("That didn't work on this photo. Keep the original."); }
        $("phW").disabled = false;
      };
      $("phO").onclick = () => { src = base; $("phB").hidden = true; setMode("move"); if (saved) { f = saved; h0 = saved.h; $("phZ").value = 1; } paint(); $("phO").hidden = true; $("phW").hidden = false; };
      return new Promise(ok => {
        const done = v => { ov.remove(); ok(v); };
        $("phNo").onclick = () => done(null);
        $("phOk").onclick = () => {
          const o = document.createElement("canvas"); o.width = OUT_W; o.height = OUT_H;
          draw(o.getContext("2d"), OUT_W, OUT_H, src, f);
          o.toBlob(b => done(b), "image/jpeg", 0.88);
        };
      });
    }
  };
})();
