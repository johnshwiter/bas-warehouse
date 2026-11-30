// رغبات الخدمة: draws the questions and reads the answers (used by service.html and svc-form.html)
// question: { id, label, type: short | long | one | many, required, options: [...], other (many only) }
"use strict";
window.SVCQ = (function () {
  const esc = s => BAS.esc(s);
  const must = q => (q.required ? ' <b class="must">*</b>' : "");
  function html(Q, A, dis) {
    A = A || {}; const d = dis ? " disabled" : "";
    return Q.map(q => {
      const v = A[q.id], id = "sq_" + q.id;
      if (q.type === "one") return '<div class="field"><label>' + esc(q.label) + must(q) + '</label><select id="' + id + '"' + d + '><option value="">—</option>' +
        (q.options || []).map(o => "<option" + (o === v ? " selected" : "") + ">" + esc(o) + "</option>").join("") + "</select></div>";
      if (q.type === "many") { const L = Array.isArray(v) ? v : [], ot = A[q.id + "_other"] || "";
        return '<div class="field" data-many="' + esc(q.id) + '"><label>' + esc(q.label) + must(q) + '</label><div class="acc-ticks">' +
          (q.options || []).map(o => '<label class="pick' + (L.indexOf(o) >= 0 ? " on" : "") + '"><input type="checkbox" value="' + esc(o) + '"' + (L.indexOf(o) >= 0 ? " checked" : "") + d + "> " + esc(o) + "</label>").join("") +
          (q.other ? '<label class="pick' + (ot ? " on" : "") + '"><input type="checkbox" data-oth' + (ot ? " checked" : "") + d + "> حاجة تانية</label>" : "") + "</div>" +
          (q.other ? '<input id="' + id + '_other" dir="auto" placeholder="اكتب الحاجة التانية" value="' + esc(ot) + '"' + (ot ? "" : " hidden") + d + ">" : "") + "</div>"; }
      if (q.type === "long") return '<div class="field"><label>' + esc(q.label) + must(q) + '</label><textarea id="' + id + '" rows="3" dir="auto"' + d + ">" + esc(v || "") + "</textarea></div>";
      return '<div class="field"><label>' + esc(q.label) + must(q) + '</label><input id="' + id + '" dir="auto" value="' + esc(v || "") + '"' + d + "></div>";
    }).join("");
  }
  function bind(root) {
    root.querySelectorAll("[data-many] input[type=checkbox]").forEach(c => c.onchange = () => {
      c.closest(".pick").classList.toggle("on", c.checked);
      if (c.hasAttribute("data-oth")) { const t = document.getElementById("sq_" + c.closest("[data-many]").dataset.many + "_other"); t.hidden = !c.checked; if (!c.checked) t.value = ""; }
    });
  }
  // returns { answers } or { error: "the question that's missing" }
  function read(Q) {
    const a = {};
    for (const q of Q) {
      if (q.type === "many") {
        const box = document.querySelector('[data-many="' + q.id + '"]'), L = [...box.querySelectorAll("input[type=checkbox]:checked:not([data-oth])")].map(c => c.value);
        const ot = q.other ? document.getElementById("sq_" + q.id + "_other").value.trim() : "";
        if (L.length) a[q.id] = L; if (ot) a[q.id + "_other"] = ot;
        if (q.required && !L.length && !ot) return { error: q.label };
      } else {
        const v = document.getElementById("sq_" + q.id).value.trim();
        if (v) a[q.id] = v; else if (q.required) return { error: q.label };
      }
    }
    return { answers: a };
  }
  // one answer as text (for the answers page and Excel)
  const text = (q, A) => { const v = A[q.id], ot = A[q.id + "_other"]; if (q.type === "many") return (Array.isArray(v) ? v : []).concat(ot ? [ot] : []).join("، "); return v || ""; };
  return { html, bind, read, text };
})();
