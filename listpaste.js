// B A S · 📋 paste a list into the attendance (attendance.html › Take attendance)
// The list comes from WhatsApp, Excel, anywhere: one name per line, a date line (27/11) and a "Kada" line are understood,
// and notes in brackets like "(no zey)", "(mo3tazara 3an el zey)", "(late)" set the uniform / late marks.
// Names are matched to the stage's people even when written differently (Micheal / Michael, Jacklien / Jacqueline),
// nicknames that were picked by hand once are remembered (roster.nicknames), and anything unsure is shown to choose.
"use strict";
window.BASList = (function () {
  const T = x => (BAS.tr ? BAS.tr(x) : x), esc = s => BAS.esc(s);

  // ---------- reading the text ----------
  const AR_DIGITS = s => String(s).replace(/[٠-٩]/g, c => "٠١٢٣٤٥٦٧٨٩".indexOf(c));
  const clean = s => BAS.norm(AR_DIGITS(s)).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[ً-ْـ]/g, "");
  const words = s => clean(s).replace(/[^a-z0-9؀-ۿ\s'-]/g, " ").split(/[\s'-]+/).filter(w => w.length > 0);
  // the sound of a Latin name, so spellings meet: micheal/michael → mkl, jacklien/jacqueline → jkln
  const skel = w => /[a-z]/.test(w) ? w.replace(/ph/g, "f").replace(/th/g, "t").replace(/[cqk]+/g, "k").replace(/j/g, "g").replace(/p/g, "b").replace(/v/g, "f").replace(/[aeiouyhw]/g, "").replace(/(.)\1+/g, "$1") || w : w.replace(/[اويى]/g, "");
  // Arabic letters → the same Latin sound, so "Shady labib" finds شادي لبيب and "John" finds جون
  const AR = { "ب": "b", "ت": "t", "ث": "t", "ج": "g", "خ": "k", "د": "d", "ذ": "z", "ر": "r", "ز": "z", "س": "s", "ش": "s", "ص": "s", "ض": "d", "ط": "t", "ظ": "z", "غ": "g", "ف": "f", "ق": "k", "ك": "k", "ل": "l", "م": "m", "ن": "n" };
  const arSkel = w => w.split("").map(c => AR[c] || "").join("").replace(/(.)\1+/g, "$1");
  const isAr = w => /[\u0600-\u06ff]/.test(w);
  function lev(a, b) {
    if (a === b) return 0; if (!a.length) return b.length; if (!b.length) return a.length;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
    return prev[b.length];
  }
  function wordSim(a, b) {
    if (a === b) return 1;
    if (isAr(a) !== isAr(b)) {   // one in Arabic letters, one in English: compare how they sound
      const x = isAr(a) ? arSkel(a) : skel(a), y = isAr(b) ? arSkel(b) : skel(b);
      if (x && x === y) return x.length >= 2 ? 0.8 : 0.7;
      if (x.length < 2 || y.length < 2) return 0;
      return 1 - lev(x, y) / Math.max(x.length, y.length) >= 0.7 && Math.min(x.length, y.length) >= 3 ? 0.7 : 0;
    }
    if (a.length >= 3 && b.length >= 3 && skel(a) === skel(b) && skel(a).length >= 2) return 0.8;
    const r = 1 - lev(a, b) / Math.max(a.length, b.length);
    if (r >= 0.75) return Math.min(r, 0.8);
    // a short form: Kiro → Kirollos, Raphy → Raphael
    let k = 0; while (k < a.length && k < b.length && a[k] === b[k]) k++;
    if (k >= 3 && (k === Math.min(a.length, b.length) || k >= 4) && k >= 0.6 * Math.min(a.length, b.length)) return 0.72;
    return r * 0.6;
  }
  const NOTE = [
    [/(no|mesh|msh|mafish|ma3ahash|without|من غير|مش لابس|ماكانش|ناسي).{0,12}(zey|zay|ziy|uniform|t-?shirt|tshirt|qamees|2amees|زي|قميص|يونيفورم)|(zey|uniform|زي).{0,6}(no|la|لا)/i, "nouni"],
    [/mo3tazar|mo3tazer|ma3zoo?r|excused|معتذر|معذور|بعذر/i, "uex"],
    [/(no|mesh|msh|من غير|مش).{0,10}(foulard|fular|foular|فولار)/i, "nofoul"],
    [/late|met2a5(a)?r|mt2a5r|mit2a5ar|متأخر|متاخر|اتأخر|جه متأخر/i, "late"],
    [/\bhalf\b|\bnos\b|نص/i, "half"],
    [/absent|ghayeb|ghayba|gheyab|غايب|غايبه|مجاش|ماجاش/i, "absent"],
  ];
  function parse(text) {
    const lines = String(text || "").split(/\r?\n/), out = { date: null, rows: [] };
    let kada = null;
    lines.forEach(raw => {
      let s = AR_DIGITS(raw).replace(/[‎‏‪-‮]/g, "").trim();
      if (!s) return;
      const dm = s.match(/^(?:[^\w؀-ۿ]*)(\d{1,2})\s*[\/.\-]\s*(\d{1,2})(?:\s*[\/.\-]\s*(\d{2,4}))?\s*$/);
      if (dm) { if (!out.date) out.date = { d: +dm[1], m: +dm[2], y: dm[3] ? +dm[3] : null }; return; }
      const head = clean(s).replace(/[^a-z؀-ۿ ]/g, "").trim();
      if (/^(kada|qada|leaders?|القاده|قاده|القادة|الخدام|خدام|الجواله|جواله)$/.test(head)) { kada = true; return; }
      if (/^(scouts?|kids|el wlad|الولاد|الكشافه|الاطفال|المخدومين)$/.test(head)) { kada = false; return; }
      s = s.replace(/^\s*(\d+\s*[-.)]|[-•*·▪️✅☑️✔️]+)\s*/u, "");
      let note = "";
      s = s.replace(/[(\[{（]([^)\]}）]*)[)\]}）]?/g, (_, n) => { note += " " + n; return " "; });
      const dash = s.match(/^(.*?)\s+[-–:]\s+(.+)$/); if (dash) { s = dash[1]; note += " " + dash[2]; }
      s = s.replace(/[✅☑️✔️❌✖️🕐⏰]/gu, " ").trim();
      if (!s || !/[a-z؀-ۿ]/i.test(s)) return;
      const flags = {}; NOTE.forEach(([re, k]) => { if (re.test(note)) flags[k] = true; });
      if (flags.uex && /zey|zay|ziy|uniform|t-?shirt|زي|قميص/i.test(note)) flags.nouni = true;   // "mo3tazara 3an el zey": no uniform, with an excuse
      if (flags.uex && !flags.nouni) { delete flags.uex; flags.excused = true; }                // "mo3tazer" alone: excused from the meeting
      out.rows.push({ raw: raw.trim(), name: s.replace(/\s+/g, " "), note: note.trim(), flags, kada });
    });
    return out;
  }

  // ---------- finding the person ----------
  function score(row, p) {
    const L = words(row.name); if (!L.length) return 0;
    let best = 0;
    // a nickname picked before: exact
    (p.nicknames || []).forEach(n => { if (clean(n) === clean(row.name)) best = 1; });
    if (best) return best;
    [p.name, p.name_ar].filter(Boolean).forEach(full => {
      const P = words(full); if (!P.length) return;
      if (clean(full) === clean(row.name)) { best = 1; return; }
      // the first word must be the first name; every other word must match some later word
      const first = wordSim(L[0], P[0]);
      if (first < 0.7) return;
      let sum = first, used = new Set([0]);
      for (let i = 1; i < L.length; i++) {
        let b = 0, bj = -1;
        P.forEach((w, j) => { if (used.has(j)) return; const v = wordSim(L[i], w); if (v > b) { b = v; bj = j; } });
        if (bj >= 0) used.add(bj); sum += b;
      }
      let sc = sum / L.length;
      if (L.length === 1) sc = Math.min(sc, 0.92);   // one word: fine if nobody else shares it (checked below)
      best = Math.max(best, sc);
    });
    return best;
  }
  function match(rows, people) {
    return rows.map(r => {
      const pool = people.filter(p => r.kada == null ? true : r.kada ? p.role === "kada" : p.role !== "kada");
      const C = pool.map(p => ({ p, s: score(r, p) })).filter(x => x.s >= 0.55).sort((a, b) => b.s - a.s);
      const top = C[0], second = C[1];
      const sure = top && top.s >= 0.8 && (!second || top.s - second.s >= 0.12 || top.s === 1 && second.s < 1);
      // unsure: the closest one is chosen already, in yellow, to check
      const guess = top && top.s >= 0.7 ? top.p.id : null;
      return Object.assign({}, r, { cands: C.slice(0, 5).map(x => x.p), pick: guess, sure: !!sure, auto: guess });
    });
  }

  // ---------- the sheet ----------
  // o: { sheet, roster, meeting: {id, meet_date}, meetings: [..], state, isHere, onApply(rows, absentIds), onSwitch(meetingId), onNewMeeting(dateISO) }
  function open(o) {
    const ov = o.sheet;
    ov.innerHTML = '<div class="sheet" style="max-width:620px"><h2>📋 ' + esc(T("Paste a list")) + '</h2><p class="meta">' + esc(T("Paste the names from WhatsApp or anywhere, one name per line. Notes in brackets like (no zey), (late) or (mo3tazar 3an el zey) are understood, and so are a date line like 27/11 and a Kada line.")) + "</p>" +
      '<textarea id="lpT" rows="12" dir="auto" placeholder="27/11&#10;Angelina micheal&#10;Koka&#10;Susu ( no zey )&#10;&#10;Kada&#10;John Ramy"></textarea>' +
      '<div class="actions"><button class="btn gold" id="lpGo">' + esc(T("Read the list")) + '</button><button class="btn line" id="lpBack">' + esc(T("Back")) + "</button></div></div>";
    ov.hidden = false;
    document.getElementById("lpBack").onclick = () => { ov.hidden = true; };
    document.getElementById("lpGo").onclick = () => review(o, document.getElementById("lpT").value);
    document.getElementById("lpT").focus();
  }
  const iso = (y, m, d) => y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  function listDate(D, cur) {
    if (!D) return null;
    if (D.y) return iso(D.y < 100 ? 2000 + D.y : D.y, D.m, D.d);
    // no year: the closest such day that isn't far in the future
    const base = cur ? new Date(cur + "T00:00:00") : new Date(), y = base.getFullYear();
    const c = [y - 1, y, y + 1].map(yy => iso(yy, D.m, D.d)).filter(x => !isNaN(new Date(x + "T00:00:00")));
    return c.sort((a, b) => Math.abs(new Date(a) - base) - Math.abs(new Date(b) - base))[0];
  }
  function review(o, text) {
    const P = parse(text);
    if (!P.rows.length) return BAS.toast(T("I couldn't find any names in it."), "err");
    const R = match(P.rows, o.roster), ov = o.sheet;
    const hasKada = P.rows.some(r => r.kada === true);
    const dISO = listDate(P.date, o.meeting.meet_date);
    const other = dISO && dISO !== o.meeting.meet_date ? (o.meetings || []).find(m => m.meet_date === dISO) : null;
    const nm = p => p.name + (p.name_ar && p.name_ar !== p.name ? " · " + p.name_ar : "");
    const flagTxt = f => [f.absent ? "✗ " + T("Absent") : "", f.excused ? "📝 " + T("Excused") : "", f.late ? "⏰ " + T("Late") : "", f.half ? "½" : "", f.nouni ? "👕✗" + (f.uex ? " 📝 " + T("Excused") : "") : "", f.nofoul ? "🧣✗" : ""].filter(Boolean).join(" · ");
    const sorted = o.roster.slice().sort((a, b) => (a.role === "kada") - (b.role === "kada") || a.name.localeCompare(b.name));
    const sel = (r, i) => {
      const seen = new Set(r.cands.map(p => p.id));
      return '<select data-lp="' + i + '"><option value="">' + esc(T(r.cands.length ? "— skip —" : "— not found: choose —")) + "</option>" +
        (r.cands.length ? '<optgroup label="' + esc(T("Closest")) + '">' + r.cands.map(p => '<option value="' + p.id + '"' + (r.pick === p.id ? " selected" : "") + ">" + esc(nm(p)) + "</option>").join("") + "</optgroup>" : "") +
        '<optgroup label="' + esc(T("Everyone")) + '">' + sorted.filter(p => !seen.has(p.id)).map(p => '<option value="' + p.id + '">' + esc(nm(p)) + (p.role === "kada" ? " · " + esc(T("A kad")) : "") + "</option>").join("") + "</optgroup></select>";
    };
    const nSure = R.filter(r => r.sure).length, nCheck = R.filter(r => !r.sure && r.cands.length).length, nNone = R.filter(r => !r.cands.length).length;
    ov.innerHTML = '<div class="sheet" style="max-width:680px"><h2>📋 ' + esc(T("Check the list")) + "</h2>" +
      '<p class="meta">✓ ' + nSure + " " + esc(T("found")) + (nCheck ? " · ⚠️ " + nCheck + " " + esc(T("to check")) : "") + (nNone ? " · ❓ " + nNone + " " + esc(T("not found")) : "") + "</p>" +
      (dISO && dISO !== o.meeting.meet_date ? '<div class="msg warn">📅 ' + esc(T("The list is for")) + " <b>" + esc(BAS.fmtDate(dISO, true)) + "</b>, " + esc(T("but the open meeting is")) + " <b>" + esc(BAS.fmtDate(o.meeting.meet_date, true)) + "</b>. " +
        (other ? '<button class="btn gold sm" id="lpSw">' + esc(T("Open the meeting of")) + " " + esc(BAS.fmtDate(dISO, true)) + "</button>"
          : o.onNewMeeting ? '<button class="btn gold sm" id="lpNew">＋ ' + esc(T("Make a meeting on")) + " " + esc(BAS.fmtDate(dISO, true)) + "</button>" : "") + "</div>" : "") +
      '<div class="lp-rows">' + R.map((r, i) => '<div class="lp-row ' + (r.sure ? "ok" : r.cands.length ? "chk" : "no") + '"><div class="lp-l"><b dir="auto">' + esc(r.name) + "</b>" + (r.note ? '<small dir="auto">(' + esc(r.note) + ")</small>" : "") +
        (flagTxt(r.flags) ? '<small class="lp-f">' + esc(flagTxt(r.flags)) + "</small>" : "") + "</div>" + sel(r, i) + "</div>").join("") + "</div>" +
      '<label class="pick on" style="margin-top:10px"><input type="checkbox" id="lpAbs" checked> ' + esc(T(hasKada ? "Mark everyone who isn't on the list as Absent (scouts and kada)" : "Mark the scouts who aren't on the list as Absent")) + "</label>" +
      '<p class="meta">💡 ' + esc(T("When you choose someone by hand, B A S remembers that name for next time.")) + "</p>" +
      '<div class="actions"><button class="btn gold" id="lpOk">✓ ' + esc(T("Put it in the attendance")) + '</button><button class="btn line" id="lpEd">' + esc(T("Back")) + "</button></div></div>";
    ov.hidden = false;
    const g = id => document.getElementById(id);
    g("lpEd").onclick = () => { open(o); g("lpT").value = text; };
    if (g("lpSw")) g("lpSw").onclick = () => { ov.hidden = true; o.onSwitch(other.id, text); };
    if (g("lpNew")) g("lpNew").onclick = () => { ov.hidden = true; o.onNewMeeting(dISO, text); };
    ov.querySelectorAll("[data-lp]").forEach(s => s.onchange = () => { const r = R[Number(s.dataset.lp)]; r.pick = s.value ? Number(s.value) : null; s.closest(".lp-row").className = "lp-row " + (r.pick ? (r.pick === r.auto && !r.sure ? "chk" : "ok") : r.cands.length ? "chk" : "no"); });
    g("lpOk").onclick = async () => {
      const picked = R.filter(r => r.pick), ids = new Set(picked.map(r => r.pick));
      const dup = picked.filter((r, i) => picked.findIndex(x => x.pick === r.pick) !== i);
      if (dup.length && !await BAS.ask(T("Some people are chosen twice:") + " " + dup.map(r => r.name).join("، ") + ". " + T("Go on anyway?"), { yes: "Go on", danger: false })) return;
      const absent = g("lpAbs").checked ? o.roster.filter(p => !ids.has(p.id) && (hasKada || p.role !== "kada")).map(p => p.id) : [];
      ov.hidden = true;
      o.onApply(picked, absent);
      // names chosen by hand are remembered (Koka → Karoline…)
      picked.filter(r => r.pick !== r.auto).forEach(r => {
        const p = o.roster.find(x => x.id === r.pick); if (!p || clean(r.name) === clean(p.name) || clean(r.name) === clean(p.name_ar || "")) return;
        supabaseClient.rpc("add_nickname", { p_roster: p.id, p_nick: r.name }).then(x => { if (!x.error) p.nicknames = (p.nicknames || []).concat([r.name]); });
      });
    };
  }
  return { open, review, parse, match, score };
})();
