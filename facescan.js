// Attendance from a photo. Everything runs on this phone: the photos never leave it and no AI service sees them.
// BASFace.open({ roster, sheet, onDone(ids) }): roster = the stage's people (with photo_path); onDone gets the ids to mark present.
// Needs at the site's root: face-api.js and the model files (ssd_mobilenetv1, face_landmark_68, face_recognition).
"use strict";
window.BASFace = (function () {
  const T = x => (BAS.tr ? BAS.tr(x) : x), esc = s => BAS.esc(s);
  const SURE = 0.45, MAYBE = 0.58;          // face distance: under SURE = same person; up to MAYBE = ask
  let ready = null;
  const loadJs = src => new Promise((ok, bad) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => bad(new Error("Couldn't load " + src)); document.head.appendChild(s); });
  function load(say) {
    if (!ready) ready = (async () => {
      say(T("Getting the face tool ready (the first time takes a minute)…"));
      if (!window.faceapi) await loadJs("/face-api.js");
      try { await faceapi.tf.setBackend("webgl"); } catch (e) { await faceapi.tf.setBackend("cpu"); }
      await faceapi.tf.ready();
      await Promise.all([faceapi.nets.ssdMobilenetv1.loadFromUri("/"), faceapi.nets.faceLandmark68Net.loadFromUri("/"), faceapi.nets.faceRecognitionNet.loadFromUri("/")]);
    })().catch(e => { ready = null; throw e; });
    return ready;
  }
  const opts = conf => new faceapi.SsdMobilenetv1Options({ minConfidence: conf, maxResults: 120 });
  const img = src => new Promise((ok, bad) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => bad(new Error("image")); i.src = src; });
  // big photos are shrunk first so the phone can cope
  async function canvasOf(file, max) {
    const u = URL.createObjectURL(file); try { const i = await img(u); const k = Math.min(1, max / Math.max(i.width, i.height)); const c = document.createElement("canvas");
      c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); return c; } finally { URL.revokeObjectURL(u); }
  }
  // each person's face, worked out once from their saved photo and kept on this phone
  const KEY = p => "basFD:" + p.photo_path;
  async function refs(roster, say) {
    const withPh = roster.filter(p => p.photo_path), out = [], need = [];
    withPh.forEach(p => { let v = null; try { v = localStorage.getItem(KEY(p)); } catch (e) {} if (v === "none") return; if (v) out.push({ p, d: new Float32Array(JSON.parse(v)) }); else need.push(p); });
    for (let i = 0; i < need.length; i += 50) {
      const r = await supabaseClient.storage.from("people").createSignedUrls(need.slice(i, i + 50).map(p => p.photo_path), 600);
      const urls = {}; (r.data || []).forEach(x => { if (x.signedUrl) urls[x.path] = x.signedUrl; });
      for (const p of need.slice(i, i + 50)) {
        say(T("Learning the faces") + " " + (out.length + 1) + " / " + withPh.length);
        try {
          const im = await img(urls[p.photo_path]);
          const f = await faceapi.detectSingleFace(im, opts(0.3)).withFaceLandmarks().withFaceDescriptor();
          if (!f) { try { localStorage.setItem(KEY(p), "none"); } catch (e) {} continue; }
          try { localStorage.setItem(KEY(p), JSON.stringify(Array.from(f.descriptor, x => Math.round(x * 1e4) / 1e4))); } catch (e) {}
          out.push({ p, d: f.descriptor });
        } catch (e) { /* a photo that won't load: skip it this time */ }
      }
    }
    return out;
  }
  // one photo: every face, matched to at most one person (and each person to at most one face)
  function match(faces, R) {
    const pairs = [];
    faces.forEach((f, i) => R.forEach((r, j) => { const d = faceapi.euclideanDistance(f.descriptor, r.d); if (d < MAYBE) pairs.push([d, i, j]); }));
    pairs.sort((a, b) => a[0] - b[0]);
    const usedF = new Set(), usedP = new Set(), res = faces.map(() => null);
    pairs.forEach(([d, i, j]) => { if (usedF.has(i) || usedP.has(j)) return; usedF.add(i); usedP.add(j); res[i] = { p: R[j].p, d }; });
    return res;
  }
  function crop(c, box) {
    const pad = box.width * 0.35, x = Math.max(0, box.x - pad), y = Math.max(0, box.y - pad), w = Math.min(c.width - x, box.width + 2 * pad), h = Math.min(c.height - y, box.height + 2 * pad);
    const o = document.createElement("canvas"); o.width = 120; o.height = 120; o.getContext("2d").drawImage(c, x, y, w, h, 0, 0, 120, 120); return o.toDataURL("image/jpeg", 0.8);
  }
  async function open(o) {
    const sh = o.sheet, roster = o.roster;
    sh.innerHTML = '<div class="sheet" style="max-width:620px"><h2>📷 ' + esc(T("Attendance from a photo")) + '</h2><p class="meta">' + esc(T("Take or choose photos of the group. The faces are matched with the photos saved in BAS, here on this phone. Nothing is sent anywhere.")) + "</p>" +
      '<label class="btn gold">📷 ' + esc(T("Choose photos")) + '<input type="file" id="fsF" accept="image/*" multiple hidden></label> <button class="btn line" id="fsBk">' + esc(T("Back")) + '</button><p class="meta" id="fsSay"></p><div id="fsOut"></div></div>';
    sh.hidden = false;
    const say = t => { const e = document.getElementById("fsSay"); if (e) e.textContent = t; };
    document.getElementById("fsBk").onclick = () => { sh.hidden = true; };
    const noPh = roster.filter(p => !p.photo_path);
    document.getElementById("fsF").onchange = async e => {
      const files = [...e.target.files]; if (!files.length) return;
      const out = document.getElementById("fsOut"); out.innerHTML = "";
      try {
        await load(say);
        const R = await refs(roster, say);
        if (!R.length) { say(""); out.innerHTML = '<div class="msg warn">' + esc(T("Nobody in this stage has a face photo yet, so there's nothing to match with.")) + "</div>"; return; }
        const found = [];
        for (let k = 0; k < files.length; k++) {
          say(T("Looking for faces") + " · " + (k + 1) + " / " + files.length);
          const c = await canvasOf(files[k], 1600);
          const faces = await faceapi.detectAllFaces(c, opts(0.35)).withFaceLandmarks().withFaceDescriptors();
          match(faces, R).forEach((m, i) => found.push({ img: crop(c, faces[i].detection.box), m }));
        }
        say("");
        review(out, found, roster, R.length, noPh, o.onDone, sh);
      } catch (err) { say(""); out.innerHTML = '<div class="msg err">' + esc(T("The face tool didn't work on this phone.")) + " " + esc(err.message || "") + "</div>"; }
    };
  }
  function review(out, found, roster, nRef, noPh, done, sh) {
    // the same person in two photos: keep the closer match
    const best = {}; found.forEach((f, i) => { if (f.m) { const b = best[f.m.p.id]; if (b == null || found[b].m.d > f.m.d) best[f.m.p.id] = i; } });
    found.forEach((f, i) => { if (f.m && best[f.m.p.id] !== i) f.dup = true; });
    const opt = sel => '<option value="">' + esc(T("Not one of ours / skip")) + "</option>" + roster.slice().sort((a, b) => a.name.localeCompare(b.name)).map(p => '<option value="' + p.id + '"' + (sel === p.id ? " selected" : "") + ">" + esc(p.name) + (p.role === "kada" ? " · " + esc(T("Kada")) : "") + "</option>").join("");
    const L = found.filter(f => !f.dup);
    const sure = L.filter(f => f.m && f.m.d < SURE).length, ask = L.filter(f => f.m && f.m.d >= SURE).length, unk = L.filter(f => !f.m).length;
    out.innerHTML = '<div class="meta">' + esc(T("Faces found")) + ": <b>" + L.length + "</b> · ✅ " + sure + " · ❓ " + ask + " · 👤 " + unk + "</div>" +
      (noPh.length ? '<div class="meta">📷 ' + esc(T("No face photo yet, so they can't be found")) + " (" + noPh.length + "): " + noPh.map(p => "<bdi>" + esc(p.name) + "</bdi>").join("، ") + "</div>" : "") +
      '<div class="fs-grid">' + L.map((f, i) => {
        const m = f.m, cls = !m ? "unk" : m.d < SURE ? "ok" : "ask";
        return '<div class="fs-c ' + cls + '" data-i="' + i + '"><img src="' + f.img + '" alt="">' +
          (m && m.d < SURE ? '<label class="fs-n"><input type="checkbox" data-ok checked> <b dir="auto">' + esc(m.p.name) + "</b></label>"
            : m ? '<div class="fs-n">' + esc(T("Is this")) + ' <b dir="auto">' + esc(m.p.name) + '</b>?</div><div class="seg"><button type="button" data-y class="on">' + esc(T("Yes")) + '</button><button type="button" data-n>' + esc(T("No")) + "</button></div>" +
              '<select data-who hidden>' + opt(null) + "</select>"
            : '<div class="fs-n">' + esc(T("Who is this?")) + '</div><select data-who>' + opt(null) + "</select>") + "</div>";
      }).join("") + "</div>" +
      '<div class="actions"><button class="btn gold" id="fsGo">✓ ' + esc(T("Mark present")) + ' <span id="fsN"></span></button></div>' +
      '<p class="meta">' + esc(T("Anyone not found stays as they are: mark them by hand. Nothing is saved until you press Finish.")) + "</p>";
    const pick = () => {
      const ids = new Set();
      out.querySelectorAll(".fs-c").forEach(c => {
        const f = L[Number(c.dataset.i)], ok = c.querySelector("[data-ok]"), y = c.querySelector("[data-y]"), who = c.querySelector("[data-who]");
        if (ok) { if (ok.checked) ids.add(f.m.p.id); return; }
        if (y && y.classList.contains("on")) { ids.add(f.m.p.id); return; }
        if (who && who.value) ids.add(Number(who.value));
      });
      return [...ids];
    };
    const cnt = () => { document.getElementById("fsN").textContent = "(" + pick().length + ")"; };
    out.querySelectorAll(".fs-c").forEach(c => {
      const y = c.querySelector("[data-y]"), n = c.querySelector("[data-n]"), who = c.querySelector("[data-who]");
      if (y) y.onclick = () => { y.classList.add("on"); n.classList.remove("on"); who.hidden = true; who.value = ""; cnt(); };
      if (n) n.onclick = () => { n.classList.add("on"); y.classList.remove("on"); who.hidden = false; cnt(); };
      c.querySelectorAll("input, select").forEach(x => x.onchange = cnt);
    });
    cnt();
    document.getElementById("fsGo").onclick = () => { const ids = pick(); sh.hidden = true; done(ids); };
  }
  return { open };
})();
