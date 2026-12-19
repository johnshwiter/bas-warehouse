// =========================================================
// BAS WAREHOUSE SYSTEM: shared code for every page
// =========================================================
"use strict";

const BAS = {
  user: null,       // Supabase auth user
  profile: null,    // row from public.profiles
  sections: [],
  services: [],
  settings: { min_days: 2, low_pct: 20, return_days: 7, times: ["1:30 PM", "1:45 PM", "2:00 PM", "2:30 PM"] },
  lang: (function () { try { return localStorage.getItem("basLang") || "en"; } catch (e) { return "en"; } })(),

  CAT_ICONS: { Kashfy: "🪵", Crafts: "🎨", Games: "⚽", Kitchen: "🍳", Flags: "🚩", Camping: "⛺", Uniform: "👕", Tools: "🔧", Other: "📦" },
  icon(cat) { return this.CAT_ICONS[cat] || "📦"; },

  // ---------- language (menus and the login page now; every screen in the next phase) ----------
  WORDS: {
    "My stage": { ar: "مرحلتي", fr: "Mon unité" },
    "Overview": { ar: "نظرة عامة", fr: "Vue d'ensemble" },
    "Requests": { ar: "الطلبات", fr: "Demandes" },
    "Book items": { ar: "حجز أدوات", fr: "Réserver" },
    "Calendar": { ar: "التقويم", fr: "Calendrier" },
    "Stock": { ar: "المخزون", fr: "Stock" },
    "Profile": { ar: "حسابي", fr: "Profil" },
    "Logout": { ar: "خروج", fr: "Déconnexion" },
    "Warehouse team": { ar: "فريق المخزن", fr: "Équipe entrepôt" },
    "Leader": { ar: "قائد", fr: "Chef" }
  },
  t(s) { const w = this.WORDS[s]; return (w && w[this.lang]) || s; },
  setLang(l) {
    this.lang = l; try { localStorage.setItem("basLang", l); } catch (e) {}
    if (this.user && typeof supabaseClient !== "undefined") supabaseClient.rpc("set_my_lang", { p_lang: l }).then(() => {});
  },

  esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  },

  isAdmin() { return !!(this.profile && this.profile.role === "admin" && this.profile.approval_status === "approved"); },
  isApproved() { return !!(this.profile && this.profile.approval_status === "approved"); },
  // access the warehouse team gives an account: all_stages, records_edit, group_money, announce, book_any
  can(k) { return this.isAdmin() || !!(this.isApproved() && this.profile.access && this.profile.access[k]); },
  allStages() { return this.can("all_stages"); },
  // Group records: the warehouse team and accounts it ticks ("Open Group records" or "Change the details")
  canRecords() { return this.can("records") || this.can("records_edit"); },
  groupRole() { return (this.profile && this.profile.group_role) || ""; },

  allSections: [],
  sectionName(id, lang) {
    const s = (this.allSections.length ? this.allSections : this.sections).find(x => x.id === id);
    if (!s) return "—";
    return lang === "en" ? s.name_en : s.name_ar;
  },
  allServices: [],
  serviceName(id) {
    const s = (this.allServices.length ? this.allServices : this.services).find(x => x.id === id);
    return s ? s.name_ar : "Church service";
  },
  // keep every service for names, but list only the ones not in Deleted
  setServices(list) { this.allServices = list || []; this.services = this.allServices.filter(x => !x.trashed); },
  // a stage or a church service, safe for HTML, kept in its own direction
  secHTML(id) { return '<bdi dir="auto">' + this.esc(this.sectionName(id)) + "</bdi>"; },
  // 👥 the leaders responsible for event requests (in cards that show [data-rpeople])
  async fillPeople(root) {
    const els = [...(root || document).querySelectorAll("[data-rpeople]:not([data-rpdone])")]; els.forEach(el => el.setAttribute("data-rpdone", "1"));
    for (const el of els) { const r = await supabaseClient.rpc("res_people", { p_res: Number(el.dataset.rpeople) }); if (!r.error && r.data && r.data.length) el.textContent = r.data.map(x => x.name).join("، "); }
  },
  borrowerName(secId, svcId, fb) { if (!secId && !svcId && fb) return fb; return svcId ? this.serviceName(svcId) : this.sectionName(secId); },
  borrowerHTML(r) {
    if (r.personal && r.event_name) return '<span class="pill pers">🎉 ' + this.esc(this.tr ? this.tr("Event") : "Event") + '</span> <bdi dir="auto">' + this.esc(r.event_name) + "</bdi>";
    if (r.personal) return '<span class="pill pers">🙋 ' + this.esc(this.tr ? this.tr("Personal reasons") : "Personal reasons") + '</span> <bdi dir="auto">' + this.esc(String(r.who_name || "").split(" · ").slice(1).join(" · ") || r.requester || "") + "</bdi>";
    if (!r.section_id && !r.service_id) return '<bdi dir="auto">' + this.esc(r.who_name || "—") + "</bdi>";
    if (r.service_id) return '<bdi dir="auto">' + this.esc(this.serviceName(r.service_id)) + '</bdi> <span class="pill svc">SERVICE</span>';
    return this.secHTML(r.section_id);
  },
  // link to the page of a stage or service
  borrowerURL(secId, svcId) { return "section.html?" + (svcId ? "service=" + svcId : "id=" + secId); },

  // where each person lands after logging in
  // a warehouse team member who also leads a stage can switch the whole app to "My stage" (from the bottom of the ☰ menu)
  canStageView() { return this.isAdmin() && !!(this.profile && this.profile.section_id); },
  stageView() { if (!this.canStageView()) return false; try { return localStorage.getItem("bas-view-" + this.user.id) === "stage"; } catch (e) { return false; } },
  setView(v) { try { if (v === "stage") localStorage.setItem("bas-view-" + this.user.id, "stage"); else localStorage.removeItem("bas-view-" + this.user.id); } catch (e) {} location.href = this.homeURL(); },
  homeURL() {
    if (!this.user) return "auth.html";
    if (!this.isApproved()) return "auth.html?pending=1";
    if (this.stageView()) return "home.html";
    if (this.isAdmin()) return "team.html";
    if (!this.profile.section_id) return this.groupRole() ? "home.html" : this.allStages() ? "attendance.html" : this.canRecords() ? "records.html" : "profile.html";
    return "home.html";
  },

  async init(active) {
    const { data: { session } } = await supabaseClient.auth.getSession();
    this.user = session ? session.user : null;
    // no internet (or a signal too weak to answer within 10 seconds): don't wait for the database
    const slow = ms => new Promise(r => setTimeout(() => r({ error: { message: "network timeout" } }), ms));
    let sec = navigator.onLine === false ? { error: { message: "network offline" } } : await Promise.race([supabaseClient.from("sections").select("*").order("id"), slow(10000)]);
    // no internet: start from what this phone saved last time
    if (sec.error && this.isNetErr(sec.error)) {
      let B = null; try { B = JSON.parse(localStorage.getItem("bas-boot") || "null"); } catch (e) {}
      if (B && (!this.user || this.user.id === B.uid)) {
        this.offline = true; this.user = this.user || { id: B.uid };
        this.allSections = B.sections || []; this.sections = this.allSections.filter(x => x.is_active !== false);
        this.profile = B.profile; this.settings = B.settings || {}; if (B.services) this.setServices(B.services);
        if (this.applyUI) this.applyUI(); if (this.lang === "ar") document.querySelectorAll("h1[data-ar]").forEach(h => { h.innerHTML = h.dataset.ar; h.setAttribute("data-noi18n", ""); });
        this._active = active; this.header(active);
        const m = document.querySelector("main"); if (m) { const n = document.createElement("div"); n.className = "msg warn"; n.textContent = "📴 " + this.tr("No internet. You're seeing what was saved on this phone. Attendance still works and sends by itself later."); m.prepend(n); }
        return;
      }
    }
    if (sec.error) sec = await supabaseClient.from("sections").select("id, name_en, name_ar, has_3eyal, is_active, att_late_min, att_late_absent, att_half_min, att_alert_pct, arif_every, arif_unit").order("id");
    if (sec.error) sec = await supabaseClient.from("sections").select("id, name_en, name_ar, has_3eyal, is_active, att_late_min, att_late_absent, att_half_min").order("id");
    if (sec.error) sec = await supabaseClient.from("sections").select("id, name_en, name_ar, has_3eyal, is_active, att_late_min, att_late_absent").order("id");
    if (sec.error) sec = await supabaseClient.from("sections").select("id, name_en, name_ar").order("id");
    if (!sec.error) { this.allSections = (sec.data || []).slice().sort((a, b) => this.stageRank(a) - this.stageRank(b) || a.id - b.id); this.sections = this.allSections.filter(x => x.is_active !== false); }
    if (this.user) {
      let p = await supabaseClient.from("profiles").select("id, full_name, role, approval_status, section_id, lang, stage_role, group_role, access, notif_off").eq("id", this.user.id).single();
      if (p.error) p = await supabaseClient.from("profiles").select("id, full_name, role, approval_status, section_id, lang, stage_role").eq("id", this.user.id).single();
      this.profile = p.error ? null : p.data;
      if (this.isApproved()) {
        const st = await supabaseClient.from("settings").select("*").eq("id", 1).single();
        if (!st.error && st.data) this.settings = st.data;
        let sv = await supabaseClient.from("services").select("id, name_ar, name_en, is_active, trashed").order("id");
        if (sv.error) sv = await supabaseClient.from("services").select("id, name_ar, name_en, is_active").order("id");
        if (!sv.error) this.setServices(sv.data);
        try { localStorage.setItem("bas-boot", JSON.stringify({ uid: this.user.id, sections: this.allSections, profile: this.profile, settings: this.settings, services: sv.error ? null : sv.data })); } catch (e) {}
      }
    }
    await this.loadUI();
    // page titles written as one phrase in Arabic (the English one is split in two parts)
    if (this.lang === "ar") document.querySelectorAll("h1[data-ar]").forEach(h => { h.innerHTML = h.dataset.ar; h.setAttribute("data-noi18n", ""); });
    this._active = active;
    if (document.body.hasAttribute("data-team") && this.isAdmin()) document.body.classList.add("team-ok");
    this.header(active);
    if (this.isApproved()) {
      this.askName(); this.greet(); this.checkRecent();
      if (active !== "profile") this.detailsNudge();
      if (this.profile.access && this.profile.access.view_only) this.viewOnlyNote();
      this.autoPrep();
      this.installBanner();
      supabaseClient.rpc("check_alerts").then(() => this.loadBell());
      supabaseClient.rpc("mark_delivered").then(() => {}); this._bd = setInterval(() => supabaseClient.rpc("mark_delivered").then(() => {}), 120000);
      if (this.profile.lang !== this.lang) supabaseClient.rpc("set_my_lang", { p_lang: this.lang }).then(() => {});
      clearInterval(this._bt); this._bt = setInterval(() => this.loadBell(), 60000);
      this.pushKeep();
    }
    this.registerSW();
    return this;
  },

  // ---------- top bar ----------
  // =================== top bar + side menu ===================
  PLACES: ["الدور السابع", "الدور الخامس", "الروف", "الفيلا", "ملعب الفيلا"],   // the usual places (Meeting plans, New meeting)
  // the stages from the youngest up: براعم، أشبال، كشاف، متقدم، مرشح جوالة، جوالة, then anything else
  stageRank(s) {
    if (s == null) return 99; if (typeof s !== "object") s = (this.allSections || []).find(x => x.id === Number(s)) || {};
    const t = ((s.name_ar || "") + " " + (s.name_en || "")).toLowerCase();
    const R = [[/براعم|bara3em|baraem/, 1], [/أشبال|اشبال|ashbal/, 2], [/مرشح|morasha/, 5], [/كشاف|kashaf|scout/, 3], [/متقدم|motakadem|ra2edat|رائدات/, 4], [/جوال|gawala|rover/, 6]];
    for (const [re, n] of R) if (re.test(t)) return n;
    return 50;
  },
  hubOn() { return !!(this.settings && this.settings.meeting_hub); },
  menuGroups() { const G0 = this.menuGroups0();
    // 📋 "Meetings" (the New meeting flow) above Meeting plans, while the warehouse team has it on
    if (this.hubOn() && this.profile && this.profile.section_id) { const g = G0.find(g => g.items.some(x => x[0] === "plan")) || G0.find(g => g.t === "My stage");
      if (g) { const i = g.items.findIndex(x => x[0] === "plan"); g.items.splice(i < 0 ? 0 : i, 0, ["meeting", "meeting.html", "Meetings"]); } }
    // 🏚️ the warehouse tour, right after booking (or Stock for the warehouse team)
    if (!this.isStandalone()) { const g = G0[G0.length - 1]; if (g && !g.items.some(x => x[0] === "install")) g.items.push(["install", "help.html#install", "Install the app"]); }
    return G0;
  },
  menuGroups0() {
    const mine = this.profile && this.profile.section_id, G = [];
    // 👥 "My stage" view (warehouse team member who is also a stage leader): the plain leader menu
    const sv = this.stageView(), allS = () => !sv && this.allStages(), can = k => !sv && this.can(k), canR = () => !sv && this.canRecords();
    if (this.isAdmin() && !sv) {
      G.push({ t: "", items: [["overview", "team.html#overview", "Overview"], ["requests", "team.html#requests", "Requests"], ["book", "book.html", "Book items"], ["calendar", "calendar.html", "Calendar"], ["plan", "plan.html", "Meeting plans"],
        ["stock", "team.html#stock", "Stock"], ["ohda", "ohda.html", "Camps & 3ohda"], ["attendance", "attendance.html", "Attendance"], ["history", "history.html", "History"]] });
      G.push({ t: "Money", items: [["mizania", "mizania.html", "Mizania"], ["group", "mizania.html?fund=group", "Group money"], ["money", "team.html#money", "Compensation"]] });
      G.push({ t: "Warehouse", items: [["maint", "team.html#maint", "Maintenance"], ["wait", "team.html#wait", "Waitlist"], ["s-personal", "section.html#personal", "Personal borrowing"]] });
      G.push({ t: "Messages", items: [["chat", "team.html#chat", "Messages"], ["news", "team.html#news", "Announcements"]] });
      G.push({ t: "People", items: [["records", "records.html", "Group records"], ["kada", "kada.html", "Kada attendance"], ["service", "service.html", "رغبات الخدمة"], ["report", "report.html", "Monthly report"]] });
      G.push({ t: "Team", items: [["people", "team.html#people", "Accounts"], ["trash", "team.html#trash", "Deleted"], ["log", "team.html#log", "Activity"], ["settings", "team.html#settings", "Settings"], ["help", "help.html", "Help"]] });
      if (mine) G.push({ t: "My stage", items: [["s-dash", "section.html?id=" + mine + "#dash", "My stage"], ["s-requests", "section.html?id=" + mine + "#requests", "Our requests"], ["s-chat", "section.html?id=" + mine + "#chat", "Stage chat"]] });
    } else if (this.isApproved()) {
      const grp = [];
      if (allS()) grp.push(["attendance", "attendance.html", "Attendance"]);
      if (allS() || this.groupRole()) grp.push(["kada", "kada.html", "Kada attendance"]);
      if (this.groupRole()) grp.push(["report", "report.html", "Monthly report"]);
      if (allS() || can("plans_all")) grp.push(["plan", "plan.html", "Meeting plans"]);
      if (canR()) grp.push(["records", "records.html", "Group records"]);
      if (can("group_money")) grp.push(["group", "mizania.html?fund=group", "Group money"]);
      if (can("announce")) grp.push(["news", "news.html", "Announcements"]);
      if (can("plans_all") && !this.groupRole() && !allS()) grp.push(["plan", "plan.html", "Meeting plans"]);
      if (this.groupRole() || allS() || can("plans_all")) G.push({ t: this.groupRole() === "kada_3am" ? "القائد العام" : this.groupRole() === "mosa3ed_3am" ? "مساعد القائد العام" : "Group", items: grp });
      if (!mine) { G.push({ t: "More", items: [["s-personal", "section.html#personal", "Personal borrowing"], ["profile", "profile.html", "Profile"], ["help", "help.html", "Help"]].concat(this.groupRole() || allS() || !canR() ? [] : [["records", "records.html", "Group records"]]) }); return G; }
      G.push({ t: "My stage", items: [["s-dash", "section.html#dash", "Dashboard"], ["s-requests", "section.html#requests", "Requests"], ["s-personal", "section.html#personal", "Personal borrowing"], ["s-history", "section.html#history", "History & search"],
        ["s-equipment", "section.html#equipment", "Equipment out / back"], ["s-money", "section.html#money", "Missing & compensation"], ["s-chat", "section.html#chat", "Messages"], ["s-wait", "section.html#wait", "Waitlist"]] });
      G.push({ t: "", items: [["plan", "plan.html", "Meeting plans"], ["ohda", "ohda.html", "Camps & 3ohda"]].concat(allS() ? [] : [["attendance", "attendance.html", "Attendance"]]).concat(this.groupRole() || allS() || !canR() ? [] : [["records", "records.html", "Group records"]]) });
      G.push({ t: "More", items: [["s-news", "section.html#news", "Announcements"], ["service", "service.html", "رغبات الخدمة"], ["profile", "profile.html", "Profile"], ["help", "help.html", "Help"]] });
    }
    if (this.isApproved() && (mine || this.groupRole() || this.isAdmin())) G.unshift({ t: "", items: [["home", "home.html", "Home"]] });
    if (sv) G.forEach(g => g.items.forEach(x => { if (/^section\.html(#|$)/.test(x[1])) x[1] = x[1].replace("section.html", "section.html?id=" + mine); }));
    return G;
  },
  _badges: {},
  menuBadges(o) {
    Object.assign(this._badges, o || {});
    document.querySelectorAll(".drawer [data-mk]").forEach(a => { const n = this._badges[a.dataset.mk] || 0; const b = a.querySelector(".mb"); if (b) { b.textContent = n; b.hidden = !n; } });
    const dot = document.getElementById("menuDot"); if (dot) dot.hidden = !Object.keys(this._badges).some(k => this._badges[k] > 0);
  },
  dropRecent(h) {
    try { const L = JSON.parse(localStorage.getItem("basRecent") || "[]").filter(x => x.h !== h && !(h instanceof RegExp && h.test(x.h))); localStorage.setItem("basRecent", JSON.stringify(L)); } catch (e) {}
  },
  // remove recent requests/camps that no longer exist
  async checkRecent() {
    let L = []; try { L = JSON.parse(localStorage.getItem("basRecent") || "[]"); } catch (e) { return; }
    const ids = L.map(x => (x.h.match(/^camp\.html\?id=(\d+)/) || [])[1]).filter(Boolean).map(Number);
    if (!ids.length || !this.isApproved()) return;
    const r = await supabaseClient.from("reservations").select("id").in("id", ids);
    if (r.error) return;
    const have = new Set((r.data || []).map(x => x.id));
    const keep = L.filter(x => { const m = x.h.match(/^camp\.html\?id=(\d+)/) || x.h.match(/^book\.html\?edit=(\d+)/); return !m || have.has(Number(m[1])); });
    if (keep.length !== L.length) { localStorage.setItem("basRecent", JSON.stringify(keep)); this.header(this._active); }
  },
  addRecent(t, h) {
    try { let L = JSON.parse(localStorage.getItem("basRecent") || "[]").filter(x => x.h !== h); L.unshift({ t, h }); localStorage.setItem("basRecent", JSON.stringify(L.slice(0, 6))); } catch (e) {}
  },
  ICON_MORE: {
    tour: '<path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-6h6v6"/><circle cx="12" cy="10.5" r="1.6"/>',
    install: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M12 7v7M9 11l3 3 3-3"/>',
    personal: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
    home: '<path d="M3 11 12 3l9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    report: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    service: '<path d="M9 3h6v3H9z"/><rect x="4" y="5" width="16" height="16" rx="2"/><path d="m8 13 2 2 5-5"/>',
    plan: '<path d="M8 3h8v3H8z"/><rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 11h8M8 15h5"/>',
    kada: '<circle cx="9" cy="7" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6 1.5 0 2.8.5 3.9 1.4"/><path d="m14 18 2 2 4-4"/>',
    records: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11M13 13h5M13 16.5h5"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>', money: '<path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    maint: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>', wait: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z"/>', news: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>',
    people: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    log: '<path d="M4 6h16M4 12h16M4 18h10"/>', settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.8 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.8H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.8-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.8 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.8H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    equipment: '<path d="M7 7h10v10H7z"/><path d="M3 12h4M17 12h4"/>',
    group: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2 20c0-3.3 2.7-6 6-6s6 2.7 6 6M14 14.3c.6-.2 1.3-.3 2-.3 3.3 0 6 2.7 6 6"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01"/>'
  },
  menuIcon(k) {
    const b = k.replace(/^s-/, ""), I = this.ICONS[b === "dash" ? "stage" : b === "requests" ? "requests" : b] || this.ICONS[b];
    if (I) return I;
    const d = this.ICON_MORE[b]; return d ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>" : "";
  },
  header(active) {
    document.documentElement.dataset.theme = this.theme(); this.colorMeta(this.theme());
    this._active = active;
    let h = document.getElementById("top");
    if (!h) { h = document.createElement("header"); h.id = "top"; document.body.prepend(h); }
    const T = x => this.esc(this.tr ? this.tr(x) : this.t(x));
    const name = this.profile ? this.profile.full_name : (this.user ? this.user.email : "");
    const tag = this.stageView() ? this.sectionName(this.profile.section_id) : this.isAdmin() ? this.t("Warehouse team") : this.groupRole() ? (this.groupRole() === "kada_3am" ? "القائد العام" : "مساعد القائد العام") : (this.profile && this.profile.section_id ? this.sectionName(this.profile.section_id) : "");
    const ok = this.isApproved();
    h.className = "topbar";
    h.innerHTML = '<div class="topbar-in">' + (this.user ? '<button class="menubtn" id="menuBtn" aria-label="' + T("Menu") + '"><span></span><span></span><span></span><i class="mdot" id="menuDot" hidden></i></button>' : "") +
      '<a class="brand" href="' + this.homeURL() + '"><img src="logo-gold.png" alt="BAS"><div><b>BI ARCHI ANGELOUS</b><span>BAS</span></div></a>' +
      (ok ? '<div class="gsearch"><input id="gq" type="search" placeholder="Search everything…" aria-label="Search everything" autocomplete="off"><div id="gres" class="gres" hidden></div></div>' : "") +
      (ok ? '<button class="bell" id="bellBtn" aria-label="Notifications">🔔<span class="bdg" id="bellN" hidden></span></button>' : "") + "</div>";
    // side menu
    let dr = document.getElementById("drawer");
    if (dr) dr.remove(); const old = document.getElementById("drawerBg"); if (old) old.remove();
    if (this.user) {
      // Cloudflare serves team.html as /team and #stock/12 is still Stock, so compare without ".html" and without "/12"
      const bare = x => (x || "index").replace(/\.html$/, "") || "index";
      const here = bare(location.pathname.split("/").pop()), hash = (location.hash || "").split("/")[0];
      const isOn = href => { const [p, hs] = href.split("#"); const pp = bare(p.split("?")[0]), qs = p.split("?")[1] || ""; return pp === here && (qs === location.search.slice(1) || (!qs && !/fund=/.test(location.search))) && (!hs || ("#" + hs) === hash || (!hash && /#(overview|dash)$/.test(href))); };
      let recent = []; try { recent = JSON.parse(localStorage.getItem("basRecent") || "[]"); } catch (e) {}
      const item = x => '<a href="' + x[1] + '" data-mk="' + x[0] + '" data-k="' + this.esc(this.norm((this.tr ? this.tr(x[2]) : x[2]) + " " + x[2])) + '"' + (isOn(x[1]) ? ' class="on"' : "") + ">" + this.menuIcon(x[0]) + "<span>" + T(x[2]) + '</span><b class="mb" hidden></b></a>';
      const bg = document.createElement("div"); bg.id = "drawerBg"; bg.className = "drawer-bg"; document.body.appendChild(bg);
      dr = document.createElement("aside"); dr.id = "drawer"; dr.className = "drawer"; dr.setAttribute("aria-label", "Menu");
      dr.innerHTML = '<div class="dr-top"><a class="dr-me" href="profile.html"><strong>' + this.esc(name) + "</strong><small>" + this.esc(tag) + '</small></a><button class="dr-x" id="drX" aria-label="Close">✕</button></div>' +
        (ok ? '<div class="dr-find"><input id="drQ" type="search" placeholder="' + T("Find in the menu…") + '" autocomplete="off"></div>' +
          '<div class="dr-new"><a class="btn gold" href="book.html">+ ' + T("New booking") + '</a><a class="btn line" href="camp.html?new=Camp">⛺ ' + T("New camp / trip") + "</a></div>" : "") +
        '<nav class="dr-list">' + this.menuGroups().map(g => '<div class="dr-g">' + (g.t ? "<h5>" + T(g.t) + "</h5>" : "") + g.items.map(item).join("") + "</div>").join("") +
        (recent.length ? '<div class="dr-g dr-recent"><h5>' + T("Recent") + "</h5>" + recent.map(r => '<a href="' + this.esc(r.h) + '" data-k="' + this.esc(this.norm(r.t)) + '"><span dir="auto">' + this.esc(r.t) + "</span></a>").join("") + "</div>" : "") + "</nav>" +
        (ok && this.canStageView() ? '<div class="dr-view"><button type="button" data-view="team"' + (this.stageView() ? "" : ' class="on"') + '>📦 ' + T("Warehouse") + '</button><button type="button" data-view="stage"' + (this.stageView() ? ' class="on"' : "") + '>👥 ' + T("My stage") + "</button></div>" : "") +
        '<div class="dr-foot">' + (this.isAdmin() ? '<button id="editBtn" class="dr-btn">✏️ ' + T(this.editMode() ? "Leave edit mode" : "Edit mode") + "</button>" : "") + '<button id="themeBtn" class="dr-btn">' + (this.theme() === "dark" ? "☀️ " + T("Light mode") : "🌙 " + T("Dark mode")) + '</button><button id="logoutBtn" class="dr-btn">↪ ' + T("Logout") + "</button></div>";
      document.body.appendChild(dr);
      const open = v => { document.body.classList.toggle("menu-open", v); if (v) { const q = document.getElementById("drQ"); if (q && window.innerWidth > 860) q.focus(); } };
      document.getElementById("menuBtn").onclick = () => open(!document.body.classList.contains("menu-open"));
      dr.querySelectorAll("[data-view]").forEach(b => b.onclick = () => { if (!b.classList.contains("on")) this.setView(b.dataset.view); else open(false); });
      const eb = document.getElementById("editBtn");
      if (eb) eb.onclick = () => { try { if (this.editMode()) sessionStorage.removeItem("basEdit"); else sessionStorage.setItem("basEdit", "1"); } catch (e) {} location.reload(); };
      bg.onclick = () => open(false); document.getElementById("drX").onclick = () => open(false);
      document.addEventListener("keydown", e => { if (e.key === "Escape") open(false); });
      dr.querySelectorAll("a").forEach(a => a.addEventListener("click", () => open(false)));
      const q = document.getElementById("drQ");
      if (q) q.oninput = () => { const v = this.norm(q.value); dr.querySelectorAll(".dr-g").forEach(g => { let any = false; g.querySelectorAll("a[data-k]").forEach(a => { const hit = !v || a.dataset.k.includes(v); a.hidden = !hit; any = any || hit; }); g.hidden = !any; }); };
      window.addEventListener("hashchange", () => { const hh = location.hash.split("/")[0]; dr.querySelectorAll("a[data-mk]").forEach(a => { const [p, hs] = a.getAttribute("href").split("#"); a.classList.toggle("on", bare(p.split("?")[0]) === here && hs && "#" + hs === hh); }); });
      this.menuBadges();
    }
    const lo = document.getElementById("logoutBtn");
    if (lo) lo.onclick = async () => { await supabaseClient.auth.signOut(); location.href = "auth.html"; };
    const bb = document.getElementById("bellBtn");
    if (bb) bb.onclick = e => { e.stopPropagation(); this.toggleBell(); };
    const tb = document.getElementById("themeBtn");
    if (tb) tb.onclick = () => { this.setTheme(this.theme() === "dark" ? "light" : "dark"); tb.textContent = this.theme() === "dark" ? "☀️ " + (this.tr ? this.tr("Light mode") : "Light mode") : "🌙 " + (this.tr ? this.tr("Dark mode") : "Dark mode"); };
    const gq = document.getElementById("gq");
    if (gq) this.bindSearch(gq);
    this.samsungTip();
  },
  // Samsung Internet paints sites dark by itself and a site can't switch that off; show how to turn it off once
  samsungTip() {
    try {
      if (!/SamsungBrowser/i.test(navigator.userAgent) || this.theme() === "dark" || localStorage.getItem("basSamsungTip") === "1") return;
      if (!(window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches)) return;
      if (document.getElementById("ssTip")) return;
      const T = x => this.esc(this.tr ? this.tr(x) : x);
      const d = document.createElement("div"); d.id = "ssTip"; d.className = "sstip";
      d.innerHTML = "<b>" + T("Colours look dark or wrong?") + "</b> " + T("Samsung Internet is painting the site dark. In Samsung Internet: ☰ menu → Settings → Labs → turn on “Use website dark theme”. Or turn off Dark mode in the ☰ menu.") +
        ' <button class="linkbtn" id="ssOk">' + T("Got it") + "</button>";
      const top = document.getElementById("top"); top.after(d);
      document.getElementById("ssOk").onclick = () => { localStorage.setItem("basSamsungTip", "1"); d.remove(); };
    } catch (e) {}
  },

  // =================== icons, theme, welcome ===================
  ICONS: (function () {
    const i = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>";
    return {
      meeting: i('<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/><path d="m9 15 2 2 4-4"/>'),
      overview: i('<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
      requests: i('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M8.5 10h7M8.5 14h7M8.5 18h4"/>'),
      book: i('<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>'),
      calendar: i('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
      stock: i('<path d="M12 3 3 7.5v9L12 21l9-4.5v-9z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>'),
      ohda: i('<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 4.5a3 3 0 0 1 0 6M18 14c2 .7 3 2.8 3 6"/>'),
      mizania: i('<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v.01M18 14.5v.01"/>'),
      stage: i('<path d="M3 20 12 5l9 15z"/><path d="M12 5v15M9 20l3-5 3 5"/>'),
      attendance: i('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="m8.5 12.5 2.2 2.2 4.8-4.8"/>'),
      profile: i('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>')
    };
  })(),
  theme() { try { return localStorage.getItem("basTheme") === "dark" ? "dark" : "light"; } catch (e) { return "light"; } },
  setTheme(t) { try { localStorage.setItem("basTheme", t); } catch (e) {} document.documentElement.dataset.theme = t; this.colorMeta(t); },
  // tell the browser (Samsung Internet, Chrome "auto dark") not to repaint the page in its own dark mode
  colorMeta(t) {
    let m = document.querySelector('meta[name="color-scheme"]');
    if (!m) { m = document.createElement("meta"); m.name = "color-scheme"; document.head.appendChild(m); }
    m.content = t === "dark" ? "only dark" : "only light";
    const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.content = t === "dark" ? "#090A28" : "#17196A";
  },
  firstName() { const n = (this.profile && this.profile.full_name) || ""; return /@/.test(n) ? "" : n.trim().split(/\s+/)[0]; },
  welcomeText() { const n = this.firstName(); return (this.tr ? this.tr("Welcome") : "Welcome") + (n ? (this.lang === "ar" ? "، " : ", ") + n : "") + " 👋"; },
  // a person whose name is still their email is asked for their real name once
  askName() {
    if (!this.profile || (this.profile.full_name && !/@/.test(this.profile.full_name))) return;
    const o = document.createElement("div"); o.className = "overlay";
    const T = x => this.tr ? this.tr(x) : x;
    o.innerHTML = '<div class="sheet" style="max-width:440px"><h2>' + this.esc(T("Welcome")) + ' 👋</h2><p class="sub">' + this.esc(T("What's your name? Everyone will see it on requests and in the chat.")) + '</p>' +
      '<div class="field"><label>' + this.esc(T("Full name")) + '</label><input id="nmIn" autocomplete="name"></div><div id="nmErr" class="msg err" hidden></div><div class="actions"><button class="btn gold" id="nmGo">' + this.esc(T("Save")) + "</button></div></div>";
    document.body.appendChild(o);
    document.getElementById("nmGo").onclick = async () => {
      const v = document.getElementById("nmIn").value.trim();
      if (v.length < 2) { const e = document.getElementById("nmErr"); e.textContent = T("Write your name."); e.hidden = false; return; }
      const { error } = await supabaseClient.rpc("update_my_name", { p_full_name: v });
      if (error) { const e = document.getElementById("nmErr"); e.textContent = this.errText(error); e.hidden = false; return; }
      this.profile.full_name = v; o.remove(); this.header(this._active); this.toast(this.welcomeText());
    };
  },
  greet() {
    const k = (this.user && this.user.id) + ":" + ((this.user && this.user.last_sign_in_at) || "");
    let seen = false; try { seen = localStorage.getItem("basHi") === k; localStorage.setItem("basHi", k); } catch (e) {}
    if (!seen && this.firstName()) setTimeout(() => this.toast(this.welcomeText()), 400);
  },

  // =================== search everything ===================
  norm(s) { return String(s || "").toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").trim(); },
  async searchIndex() {
    if (this._idx) return this._idx;
    const idx = [];
    try {
      const st = await supabaseClient.rpc("item_stock");
      (st.data || []).forEach(i => idx.push({ g: "Items", t: i.name_en + (i.name_ar ? " · " + i.name_ar : ""), s: (i.category || "") + (i.counted ? " · " + i.available + " available" : ""), h: "item.html?id=" + i.id, k: this.norm(i.name_en + " " + (i.name_ar || "") + " " + (i.category || "")) }));
    } catch (e) {}
    this.sections.filter(x => this.isAdmin() || x.id === this.profile.section_id).forEach(x => idx.push({ g: "Stages", t: x.name_ar + " · " + x.name_en, h: this.isAdmin() ? "section.html?id=" + x.id : "section.html", k: this.norm(x.name_ar + " " + x.name_en) }));
    if (this.isAdmin()) {
      this.services.forEach(x => idx.push({ g: "Services", t: x.name_ar + (x.name_en && x.name_en !== x.name_ar ? " · " + x.name_en : ""), h: "section.html?service=" + x.id, k: this.norm(x.name_ar + " " + x.name_en) }));
      const p = await supabaseClient.from("profiles").select("id, full_name, email, section_id, role, approval_status");
      (p.data || []).filter(x => x.approval_status !== "removed").forEach(x => idx.push({ g: "People", t: x.full_name, s: (x.role === "admin" ? "Warehouse team" : "") + (x.section_id ? " " + this.sectionName(x.section_id) : "") + (x.email ? " · " + x.email : ""), h: "team.html#people", k: this.norm(x.full_name + " " + (x.email || "")) }));
    }
    const ro = await supabaseClient.from("roster").select("id, name, name_ar, role, section_id").eq("is_active", true);
    (ro.data || []).forEach(x => idx.push({ g: "People", t: x.name, s: (this.tr ? this.tr(x.role === "kada" ? "Kada" : "Scout") : x.role) + " · " + this.sectionName(x.section_id),
      h: this.canRecords && this.canRecords() ? "records.html?p=" + x.id : x.section_id === this.profile.section_id || this.allStages() ? "attendance.html?" + (x.section_id !== this.profile.section_id ? "s=" + x.section_id + "&" : "") + "p=" + x.id : "ohda.html?q=" + encodeURIComponent(x.name),
      k: this.norm(x.name + " " + (x.name_ar || "")) }));
    // the site's pages (whatever is in this person's menu)
    try { this.menuGroups().forEach(g => g.items.forEach(it => { const t = this.tr ? this.tr(it[2]) : it[2]; idx.push({ g: "Pages", t: t, h: it[1], k: this.norm(t + " " + it[2]) }); })); } catch (e) {}
    this._idx = idx;
    return idx;
  },
  bindSearch(inp) {
    const box = document.getElementById("gres");
    let timer;
    const close = () => { box.hidden = true; };
    inp.onfocus = () => { this.searchIndex(); if (inp.value.trim()) run(); };
    inp.oninput = () => { clearTimeout(timer); timer = setTimeout(run, 150); };
    inp.onkeydown = e => {
      if (e.key === "Escape") { inp.value = ""; close(); inp.blur(); }
      if (e.key === "Enter") { const a = box.querySelector("a"); if (a) location.href = a.getAttribute("href"); }
    };
    document.addEventListener("click", e => { if (!e.target.closest(".gsearch")) close(); });
    const run = async () => {
      const q = this.norm(inp.value);
      if (!q) { close(); return; }
      const idx = await this.searchIndex();
      let res = [];
      const num = q.replace(/^#/, "");
      if (/^\d+$/.test(num)) {
        const r = await supabaseClient.from("reservations").select("id, section_id, service_id, meeting_date, status, place").eq("id", Number(num));
        (r.data || []).forEach(x => res.push({ g: "Requests", t: "#" + x.id + " · " + this.borrowerName(x.section_id, x.service_id, x.who_name), s: this.fmtDate(x.meeting_date) + " · " + (this.STATUS_LABEL[x.status] || x.status) + " · " + (x.place || ""),
          h: (this.isAdmin() ? this.borrowerURL(x.section_id, x.service_id) + "&" : "section.html?") + "q=" + x.id + "#history" }));
      }
      res = res.concat(idx.filter(x => x.k.includes(q)).slice(0, 30));
      // تحضيرات, bookings and announcements (each person finds only what they can already see)
      if (q.length >= 2) {
        const raw = inp.value.trim();
        const [m, an] = await Promise.all([supabaseClient.rpc("search_more", { p_q: raw }),
          supabaseClient.from("announcements").select("id, title, body, created_at").or("title.ilike.%" + raw.replace(/[,()%]/g, " ") + "%,body.ilike.%" + raw.replace(/[,()%]/g, " ") + "%").order("created_at", { ascending: false }).limit(5)]);
        if (this.norm(inp.value) !== q) return;   // they kept typing
        const M = (m && m.data) || {};
        (M.plans || []).forEach(x => res.push({ g: "Meeting plans", t: this.fmtDate(x.date, true) + " · " + x.stage, s: x.hit || "", h: "plan.html?id=" + x.id }));
        (M.bookings || []).forEach(x => res.push({ g: "Bookings", t: "#" + x.id + " · " + (x.place || "") , s: this.fmtDate(x.date) + " · " + (this.tr ? this.tr(this.STATUS_LABEL[x.status] || x.status) : x.status),
          h: x.kind === "Trip" || x.kind === "Camp" ? "camp.html?id=" + x.id : (this.isAdmin() ? this.borrowerURL(x.section_id, x.service_id) + "&" : "section.html?") + "q=" + x.id + "#history" }));
        ((an && an.data) || []).forEach(x => res.push({ g: "Announcements", t: x.title || "", s: String(x.body || "").slice(0, 90), h: "section.html#news" }));
      }
      const groups = {};
      res.forEach(x => { (groups[x.g] = groups[x.g] || []).push(x); });
      box.innerHTML = res.length ? Object.keys(groups).map(g => '<div class="gres-g">' + this.esc(this.tr ? this.tr(g) : g) + "</div>" + groups[g].slice(0, 8).map(x =>
        '<a href="' + this.esc(x.h) + '"><b dir="auto">' + this.esc(x.t) + "</b>" + (x.s ? '<small dir="auto">' + this.esc(x.s) + "</small>" : "") + "</a>").join("")).join("")
        : '<div class="gres-none">' + this.esc(this.tr ? this.tr("Nothing found.") : "Nothing found.") + "</div>";
      box.hidden = false;
    };
  },

  requireApproved() {
    if (!this.user) { location.href = "auth.html?next=" + encodeURIComponent(location.pathname.split("/").pop() + location.search); return false; }
    if (!this.isApproved()) { location.href = "auth.html?pending=1"; return false; }
    return true;
  },
  requireAdmin() {
    if (!this.requireApproved()) return false;
    if (!this.isAdmin()) { location.href = this.homeURL(); return false; }
    return true;
  },

  toast(msg, kind) {
    let t = document.getElementById("toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
    t.textContent = msg;
    t.className = "toast show " + (kind || "");
    clearTimeout(this._tt);
    this._tt = setTimeout(() => { t.className = "toast " + (kind || ""); }, 5000);
  },
  errText(e) {
    if (!e) return "Something went wrong.";
    const m = (e.message || String(e)).replace(/^.*?ERROR:\s*/, "");
    return /^PLACE_TAKEN:/.test(m) ? "⚠️ " + (this.tr ? this.tr("This place is taken") : "This place is taken") + ": " + m.replace(/^PLACE_TAKEN:\s*/, "") : m;
  },

  // ---------- dates ----------
  d(s) { return typeof s === "string" && s.length === 10 ? new Date(s + "T00:00:00") : new Date(s); },
  loc() { return { ar: "ar-EG-u-nu-latn", fr: "fr-FR" }[this.lang] || "en-GB"; },
  fmtDate(d, withDay) {
    if (!d) return "";
    return this.d(d).toLocaleDateString(this.loc(), withDay ? { weekday: "short", day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
  },
  fmtDateTime(d) {
    if (!d) return "";
    return new Date(d).toLocaleString(this.loc(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  },
  todayISO() { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); },
  isoOf(d) { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); },
  daysFromToday(iso) { return Math.round((this.d(iso) - this.d(this.todayISO())) / 86400000); },
  isLate(r) {
    if (!r.meeting_date || !r.created_at) return false;
    const made = new Date(r.created_at); made.setHours(0, 0, 0, 0);
    return (this.d(r.meeting_date) - made) / 86400000 < (this.settings.min_days || 0);
  },
  isOverdue(r) { return (r.status === "Issued" || r.status === "Partially Returned") && r.return_by && r.return_by < this.todayISO(); },

  // ---------- statuses ----------
  OPEN: ["Pending", "Preparing", "Ready", "Issued", "Partially Returned"],
  PRE: ["Pending", "Preparing", "Ready"],
  OUT: ["Issued", "Partially Returned"],
  STATUS_LABEL: {
    Pending: "Waiting", Preparing: "Preparing", Ready: "Ready to collect", Issued: "With the stage",
    "Partially Returned": "Partly returned", Returned: "Returned", Completed: "Returned", Cancelled: "Cancelled", Rejected: "Rejected"
  },
  statusSlug(s) { return String(s || "").toLowerCase().replace(/\s+/g, "-"); },
  statusBadge(s, pers) { return '<span class="status status-' + this.statusSlug(s) + '">' + this.esc(pers && s === "Issued" ? (this.tr ? this.tr("Borrowed") : "Borrowed") : this.STATUS_LABEL[s] || s) + "</span>"; },

  lineName(l) { return l.name + (l.variant ? " (" + l.variant + ")" : ""); },
  linkify(t) { return this.esc(t).replace(/https?:\/\/[^\s<]+/g, u => '<a class="lnk" href="' + u + '" target="_blank" rel="noopener">' + u + "</a>"); },
  itemLabel(stockBy, itemId, varId) {
    const it = stockBy[itemId]; if (!it) return "Item #" + itemId;
    const v = varId ? (it.variants || []).find(x => x.id === varId) : null;
    return this.itemName(it) + (v ? " (" + v.name + ")" : "");
  },
  itemName(it) { return it ? (this.lang === "ar" && it.name_ar ? it.name_ar : it.name_en) : ""; },
  // "2:30 PM" in the reader's language
  time(t) { if (!t) return ""; return this.lang === "ar" ? String(t).replace(/\bPM\b/i, "م").replace(/\bAM\b/i, "ص") : t; },
  money(n) { return Number(n || 0).toLocaleString("en-GB", { maximumFractionDigits: 2 }) + (this.lang === "ar" ? " ج.م" : " EGP"); },

  async q(p) { const r = await p; if (r.error) throw r.error; return r.data; },

  // ---------- loaders ----------
  async loadStock() {
    const s = await supabaseClient.rpc("item_stock");
    if (s.error) throw s.error;
    const byId = {};
    s.data.forEach(i => { byId[i.id] = i; });
    return { list: s.data, byId };
  },

  // reservations the user may see (RLS decides), with their lines and any pending change
  async loadReservations(stockBy, filter) {
    let qr = supabaseClient.from("reservations")
      .select("id, section_id, service_id, requested_by, status, notes, meeting_date, meeting_time, place, created_at, prepared_at, ready_at, issued_at, received_by_name, return_by, returned_at, completed_at, closed_reason, kind, end_date, phase2_at, kids_count, who_name, personal, personal_reason, event_name")
      .order("meeting_date", { ascending: false }).limit(1000);
    if (filter && filter.section_id) qr = qr.eq("section_id", filter.section_id);
    if (filter && filter.service_id) qr = qr.eq("service_id", filter.service_id);
    if (filter && filter.personal) { qr = qr.eq("personal", true);
      if (filter.mine) {   // mine: the ones I sent, and the event requests I was added to
        const rp = await supabaseClient.from("reservation_people").select("reservation_id").eq("profile_id", this.user.id);
        const ids = rp.error ? [] : rp.data.map(x => x.reservation_id);
        qr = ids.length ? qr.or("requested_by.eq." + this.user.id + ",id.in.(" + ids.join(",") + ")") : qr.eq("requested_by", this.user.id);
      } }
    const res = await this.q(qr);
    const ids = res.map(x => x.id);
    let lines = [], changes = [];
    for (let i = 0; i < ids.length; i += 150) {
      const part = ids.slice(i, i + 150);
      lines = lines.concat(await this.q(supabaseClient.from("reservation_items")
        .select("id, reservation_id, item_id, variant_id, quantity, prepared_qty, prep_note, issued_qty, returned_qty, missing_qty, damaged_qty").in("reservation_id", part)));
      changes = changes.concat(await this.q(supabaseClient.from("reservation_changes").select("*").in("reservation_id", part).eq("status", "Pending")));
    }
    let names = {};
    if (this.isAdmin()) {
      const pr = await supabaseClient.from("profiles").select("id, full_name");
      if (!pr.error) pr.data.forEach(p => { names[p.id] = p.full_name; });
    } else if (this.profile) names[this.profile.id] = this.profile.full_name;
    this.NAMES = names;
    return res.map(r => Object.assign(r, {
      requester: names[r.requested_by] || "",
      change: changes.find(c => c.reservation_id === r.id) || null,
      items: lines.filter(l => l.reservation_id === r.id).map(l => {
        const it = stockBy && stockBy[l.item_id];
        const v = it && l.variant_id ? (it.variants || []).find(x => x.id === l.variant_id) : null;
        return Object.assign(l, {
          name: it ? this.itemName(it) : "Item #" + l.item_id,
          variant: v ? v.name : (l.variant_id ? "colour #" + l.variant_id : ""),
          kind: it ? it.kind : "Returnable",
          out: Math.max(0, (l.issued_qty || 0) - l.returned_qty - l.missing_qty - l.damaged_qty)
        });
      })
    }));
  },

  // calendar event → its camp page, or a button to book items for it
  eventLinks(e) {
    const t = x => this.tr ? this.tr(x) : x;
    if (e.reservation_id) return ' <a class="btn sm" href="camp.html?id=' + e.reservation_id + '">' + this.esc(t("Open camp page")) + " (#" + e.reservation_id + ")</a>";
    const can = this.isAdmin() || (e.section_id && e.section_id === (this.profile || {}).section_id);
    if ((e.kind === "Camp" || e.kind === "Trip") && can) return ' <a class="btn gold sm" href="book.html?event=' + e.id + '">' + this.esc(t("📦 Book items for this")) + "</a>";
    return "";
  },

  // camps and trips: dates + phase 2 status + link
  tripLine(r) {
    if (!r.kind || r.kind === "Meeting") return "";
    const open = ["Cancelled", "Rejected"].indexOf(r.status) < 0;
    return '<div class="trip"><span class="pill ' + (r.kind === "Camp" ? "ok" : "fix") + '">' + this.esc(r.kind === "Camp" ? "⛺ CAMP" : "🚌 TRIP") + "</span> " +
      (r.end_date ? '<span class="mut">' + this.esc(this.fmtDate(r.meeting_date, true)) + " → " + this.esc(this.fmtDate(r.end_date, true)) + "</span> " : "") +
      (r.phase2_at ? '<span class="pill ok">PHASE 2 ✓</span>' : open ? '<span class="pill late">PHASE 2 MISSING</span>' : "") +
      ' <a class="lnk" href="camp.html?id=' + r.id + '">' + this.esc(this.tr ? this.tr("Who is going & 3ohda") : "Who is going & 3ohda") + " ›</a></div>";
  },

  // text that describes a change request ("Shoum 2 → 4, date 27 Nov → 28 Nov")
  changeSummary(r, c, stockBy) {
    const parts = [];
    if (c.meeting_date !== r.meeting_date) parts.push("date " + this.fmtDate(r.meeting_date, true) + " → <b>" + this.esc(this.fmtDate(c.meeting_date, true)) + "</b>");
    if ((c.meeting_time || "") !== (r.meeting_time || "")) parts.push("time → <b>" + this.esc(c.meeting_time || "—") + "</b>");
    if ((c.place || "") !== (r.place || "")) parts.push("place → <b>" + this.esc(c.place) + "</b>");
    const now = {}, want = {};
    r.items.forEach(l => { now[l.item_id + ":" + (l.variant_id || "")] = l.quantity; });
    (c.items || []).forEach(x => { const k = x.item_id + ":" + (x.variant_id || ""); want[k] = (want[k] || 0) + Number(x.qty); });
    Object.keys(Object.assign({}, now, want)).forEach(k => {
      const a = now[k] || 0, b = want[k] || 0;
      if (a === b) return;
      const p = k.split(":");
      parts.push(this.esc(this.itemLabel(stockBy, Number(p[0]), p[1] ? Number(p[1]) : null)) + " " + a + " → <b>" + b + "</b>");
    });
    return parts.length ? parts.join(" · ") : "no differences";
  },

  // read-only card for a request (used on stage pages)
  reqCard(r, opts) {
    opts = opts || {};
    const issued = ["Issued", "Partially Returned", "Returned", "Completed"].indexOf(r.status) >= 0; const anyM = r.items.some(i => i.missing_qty), anyD = r.items.some(i => i.damaged_qty);
    const pre = this.PRE.indexOf(r.status) >= 0;
    const h = '<div class="req ' + this.statusSlug(r.status) + '" id="req' + r.id + '">' +
      '<div class="req-top"><h3>' + (opts.showBorrower ? this.borrowerHTML(r) + " · " : "") + "#" + r.id + " · " + this.esc(this.fmtDate(r.meeting_date, true)) +
      "<small><bdi>" + this.esc(this.time(r.meeting_time)) + "</bdi>" + (r.personal ? (r.end_date ? " → " + this.esc(this.fmtDate(r.end_date, true)) : "") : " · <bdi>" + this.esc(r.place || "") + "</bdi>") + "</small></h3>" +
      "<div>" + (this.isOverdue(r) ? '<span class="pill late">OVERDUE</span> ' : "") + (pre && this.isLate(r) ? '<span class="pill late">LATE</span> ' : "") + this.statusBadge(r.status, r.personal) + "</div></div>" +
      this.tripLine(r) + (r.event_name ? '<div class="meta">🎉 ' + this.esc(this.tr ? this.tr("Event") : "Event") + ': <b dir="auto">' + this.esc(r.event_name) + '</b> · 👥 <span data-rpeople="' + r.id + '">' + this.esc(r.requester || "") + "</span></div>" : "") + (r.personal && r.personal_reason && !r.event_name ? '<div class="meta">🙋 ' + this.esc(this.tr ? this.tr("Reason") : "Reason") + ': <span dir="auto">' + this.esc(r.personal_reason) + "</span></div>" : "") +
      '<div class="meta">Sent ' + this.esc(this.fmtDateTime(r.created_at)) + (r.requester ? " by " + this.esc(r.requester) : "") +
      (r.issued_at ? " · taken " + this.esc(this.fmtDate(r.issued_at)) + (r.received_by_name ? " by " + this.esc(r.received_by_name) : "") : "") +
      (r.status === "Ready" ? " · " + this.esc(this.tr ? this.tr("counts as taken on") : "counts as taken on") + " <b>" + this.esc(this.fmtDate(r.meeting_date, true)) + "</b>" : "") +
      (r.return_by && this.OUT.indexOf(r.status) >= 0 ? " · return by <b>" + this.esc(this.fmtDate(r.return_by)) + "</b>" : "") +
      (r.returned_at ? " · back " + this.esc(this.fmtDateTime(r.returned_at)) : "") + "</div>" +
      '<div class="tscroll"><table class="ltable"><tr><th>Item</th><th class="num">Asked</th>' + (issued ? '<th class="num">Taken</th><th class="num">Back</th>' + (anyM ? '<th class="num">Missing</th>' : "") + (anyD ? '<th class="num">Damaged</th>' : "") + '<th class="num">Still out</th>' : "") + "</tr>" +
      r.items.map(i => '<tr><td><a class="lnk" href="item.html?id=' + i.item_id + '">' + this.esc(this.lineName(i)) + "</a>" + (i.kind === "Consumable" ? ' <small class="mut">(used up)</small>' : i.kind === "Supply" ? ' <small class="mut">(over time)</small>' : "") + '</td><td class="num">' + i.quantity + "</td>" +
        (issued ? '<td class="num">' + (i.issued_qty == null ? "—" : i.issued_qty) + '</td><td class="num">' + i.returned_qty + "</td>" + (anyM ? '<td class="num' + (i.missing_qty ? ' bad"><b>' + i.missing_qty + "</b>" : '">0') + "</td>" : "") + (anyD ? '<td class="num' + (i.damaged_qty ? ' bad"><b>' + i.damaged_qty + "</b>" : '">0') + "</td>" : "") +
          '<td class="num">' + (i.kind === "Consumable" && r.status !== "Issued" ? "used" : i.out) + "</td>" : "") + "</tr>").join("") + "</table></div>" +
      (r.notes ? '<div class="msg warn" data-noi18n dir="auto">' + this.esc(r.notes) + "</div>" : "") +
      (r.closed_reason ? '<div class="meta">Reason: ' + this.esc(r.closed_reason) + "</div>" : "") +
      (r.change ? '<div class="change-box">✏️ Change waiting for the warehouse team: ' + this.changeSummary(r, r.change, opts.stockBy || {}) + (r.change.reason ? " · <i>" + this.esc(r.change.reason) + "</i>" : "") + (opts.extraChange || "") + "</div>" : "") +
      (opts.actions ? '<div class="actions">' + opts.actions + "</div>" : "") +
      (opts.msgs ? this.commentsHTML(r.id, opts.msgs) : "") +
      "</div>";
    return h;
  },

  // camps: who had the missing piece (their 3ohda didn't all come back)
  LOSSWHO: {},
  async loadLossWho(losses) {
    const ids = [...new Set(losses.filter(l => l.reservation_id).map(l => l.reservation_id))];
    if (!ids.length) return;
    try {
      const cu = await this.q(supabaseClient.from("custody").select("reservation_id, item_id, variant_id, qty, returned_qty, person_id").in("reservation_id", ids));
      const short = cu.filter(c => c.returned_qty < c.qty);
      if (!short.length) return;
      const tp = await this.q(supabaseClient.from("trip_people").select("id, name").in("id", [...new Set(short.map(c => c.person_id))]));
      const nm = {}; tp.forEach(p => { nm[p.id] = p.name; });
      losses.forEach(l => {
        const L = short.filter(c => c.reservation_id === l.reservation_id && c.item_id === l.item_id && (c.variant_id || null) === (l.variant_id || null));
        if (L.length) this.LOSSWHO[l.id] = L.map(c => (nm[c.person_id] || "?") + (c.qty - c.returned_qty > 1 ? " ×" + (c.qty - c.returned_qty) : "")).join("، ");
      });
    } catch (e) {}
  },
  // missing/damaged lines with what is paid; works for one stage, one service, or everyone
  lossTable(losses, stockBy, opts) {
    opts = opts || {};
    if (!losses.length) return '<div class="empty">Nothing missing or damaged. 👌</div>';
    return '<div class="panel tscroll"><table class="ltable"><tr><th>Date</th>' + (opts.who ? "<th>Stage / service</th>" : "") + '<th>Item</th><th>Kind</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Total</th><th class="num">Paid</th><th>Status</th><th>Request</th>' + (opts.admin ? "<th></th>" : "") + "</tr>" +
      losses.map(l => "<tr><td class=\"nowrap\">" + this.esc(this.fmtDate(l.occurred_on)) + "</td>" +
        (opts.who ? '<td><a class="lnk" href="' + this.borrowerURL(l.section_id, l.service_id) + '"><bdi>' + this.esc(this.borrowerName(l.section_id, l.service_id, l.who_name)) + "</bdi></a></td>" : "") +
        '<td><a class="lnk" href="item.html?id=' + l.item_id + '">' + this.esc(this.itemLabel(stockBy, l.item_id, l.variant_id)) + "</a>" + (l.note ? '<br><small class="mut">' + this.esc(l.note) + "</small>" : "") + (this.LOSSWHO[l.id] ? '<br><small class="who-had">👤 ' + this.esc(this.LOSSWHO[l.id]) + "</small>" : "") + "</td>" +
        "<td>" + (l.kind === "missing" ? '<span class="pill bad">MISSING</span>' : '<span class="pill warn">DAMAGED</span>') + '</td><td class="num">' + l.qty + "</td>" +
        '<td class="num">' + (opts.admin ? '<input type="number" min="0" value="' + Number(l.unit_price) + '" data-lp="' + l.id + '">' : Number(l.unit_price)) + '</td><td class="num"><b>' + Number(l.amount) + '</b></td><td class="num">' + Number(l.paid) + "</td>" +
        "<td>" + (Number(l.amount) <= 0 ? '<span class="pill mut">NO PRICE</span>' : l.settled ? '<span class="pill ok">PAID</span>' : '<span class="pill late">' + Number(l.remaining) + " LEFT</span>") + "</td>" +
        "<td>" + (l.reservation_id ? "#" + l.reservation_id : "—") + "</td>" +
        (opts.admin ? '<td class="nowrap"><button class="btn line sm" data-lsave="' + l.id + '">Save price</button> ' + (opts.edit ? '<button class="btn line sm" data-ledit="' + l.id + '">Edit</button> <button class="btn danger sm" data-ldel="' + l.id + '">Delete</button> ' : "") + (!l.settled && Number(l.amount) > 0 ? '<button class="btn ok sm" data-lpaid="' + l.id + '">Paid ✓</button>' : "") + "</td>" : "") +
        "</tr>").join("") + "</table></div>";
  },

  // things to show on a calendar: pickups, return dates, events
  calItems(res, events, withBorrower) {
    const out = [];
    const who = r => withBorrower ? " \u2068" + this.borrowerName(r.section_id, r.service_id, r.who_name) + "\u2069" : "";
    res.forEach(r => {
      if (r.status === "Cancelled" || r.status === "Rejected") return;
      out.push({ date: r.meeting_date, cls: "pick", ref: { res: r.id }, text: "📦 #" + r.id + who(r),
        title: "Pickup #" + r.id + " · " + this.borrowerName(r.section_id, r.service_id, r.who_name) + " · " + (r.meeting_time || "") + " · " + r.items.map(i => this.lineName(i) + " ×" + i.quantity).join(", ") });
      if (r.end_date && r.end_date > r.meeting_date && !(events || []).some(e => e.reservation_id === r.id)) {
        const d = this.d(r.meeting_date); d.setDate(d.getDate() + 1);
        for (; this.isoOf(d) <= r.end_date; d.setDate(d.getDate() + 1)) out.push({ date: this.isoOf(d), cls: r.kind === "Camp" ? "camp" : "trip", ref: { res: r.id }, text: (r.kind === "Camp" ? "⛺ #" : "🚌 #") + r.id + who(r), title: r.kind + " #" + r.id });
      }
      if (this.OUT.indexOf(r.status) >= 0 && r.return_by)
        out.push({ date: r.return_by, cls: this.isOverdue(r) ? "late" : "ret", ref: { res: r.id }, text: "↩ #" + r.id + who(r), title: "Return due #" + r.id });
    });
    (events || []).forEach(e => {
      const cls = { Meeting: "meet", Trip: "trip", Camp: "camp" }[e.kind] || "meet";
      const end = e.end_date || e.start_date;
      for (let d = this.d(e.start_date); this.isoOf(d) <= end; d.setDate(d.getDate() + 1))
        out.push({ date: this.isoOf(d), cls, ref: { ev: e.id }, text: ({ Meeting: "👥 ", Trip: "🚌 ", Camp: "⛺ " }[e.kind] || "📌 ") + e.title, title: e.kind + ": " + e.title + (e.place ? " · " + e.place : "") });
    });
    return out;
  },

  // month calendar; items: [{date:'YYYY-MM-DD', cls, text, title}]
  calendarHTML(year, month, items, selected, conflicts) {
    const first = new Date(year, month, 1);
    const start = new Date(first); start.setDate(1 - ((first.getDay() + 1) % 7)); // weeks start on Saturday
    const today = this.todayISO();
    let h = '<div class="cal">' + ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"].map(d => '<div class="dow">' + d + "</div>").join("");
    for (let k = 0; k < 42; k++) {
      const d = new Date(start); d.setDate(start.getDate() + k);
      const iso = this.isoOf(d);
      if (k === 35 && d.getMonth() !== month) break;
      const list = items.filter(x => x.date === iso);
      const cf = conflicts && conflicts[iso];
      h += '<div class="day' + (d.getMonth() !== month ? " other" : "") + (iso === today ? " today" : "") + (iso === selected ? " sel" : "") + '" data-day="' + iso + '">' +
        '<div class="dn"><span>' + d.getDate() + "</span>" + (cf ? '<span class="cf" title="Clash">!</span>' : "") + "</div>" +
        list.slice(0, 3).map(x => '<div class="ev ' + x.cls + '" title="' + this.esc(x.title || x.text) + '">' + this.esc(x.text) + "</div>").join("") +
        (list.length > 3 ? '<div class="ev more">+' + (list.length - 3) + " more</div>" : "") + "</div>";
    }
    return h + "</div>";
  },
  // =================== notifications (the bell) ===================
  NOTES: [],
  async loadBell() {
    if (!this.user) return;
    const r = await supabaseClient.from("notifications").select("*").eq("profile_id", this.user.id).order("created_at", { ascending: false }).limit(40);
    if (r.error) return;
    this.NOTES = r.data;
    const n = r.data.filter(x => !x.read_at).length, b = document.getElementById("bellN");
    if (b) { b.hidden = !n; b.textContent = n > 9 ? "9+" : n; }
    if (document.getElementById("bellPanel")) this.drawBell();
  },
  toggleBell() {
    let p = document.getElementById("bellPanel");
    if (p) { p.remove(); return; }
    p = document.createElement("div"); p.id = "bellPanel"; p.className = "bellpanel";
    document.body.appendChild(p);
    p.onclick = e => e.stopPropagation();
    document.addEventListener("click", function off() { const x = document.getElementById("bellPanel"); if (x) x.remove(); document.removeEventListener("click", off); });
    this.drawBell();
  },
  ago(t) {
    const m = Math.round((Date.now() - new Date(t)) / 60000);
    if (m < 1) return "now";
    if (m < 60) return m + " min";
    if (m < 1440) return Math.round(m / 60) + " h";
    return this.fmtDate(t);
  },
  drawBell() {
    const p = document.getElementById("bellPanel"); if (!p) return;
    const unread = this.NOTES.filter(x => !x.read_at).length;
    p.innerHTML = '<div class="bp-head"><b>Notifications</b>' + (unread ? '<button class="linkbtn" id="bpAll">Mark all read</button>' : "") + "</div>" +
      '<div id="bpPush"></div>' +
      '<div class="bp-list">' + (this.NOTES.length ? this.NOTES.map(x => '<a class="bp-row' + (x.read_at ? "" : " new") + '" href="' + this.esc(x.link || "#") + '" data-nid="' + x.id + '">' +
        '<div><b dir="auto">' + this.esc(x.title) + "</b>" + (x.body ? '<span dir="auto">' + this.esc(x.body) + "</span>" : "") + "</div><small>" + this.esc(this.ago(x.created_at)) + "</small></a>").join("")
        : '<div class="empty" style="border:0">Nothing yet.</div>') + "</div>";
    const all = document.getElementById("bpAll");
    if (all) all.onclick = async () => { await supabaseClient.rpc("mark_notifications_read", { p_ids: null }); this.loadBell(); };
    p.querySelectorAll("[data-nid]").forEach(a => a.onclick = async e => {
      e.preventDefault();
      await supabaseClient.rpc("mark_notifications_read", { p_ids: [Number(a.dataset.nid)] });
      const href = a.getAttribute("href");
      const here = location.pathname.split("/").pop() + location.search;
      if (href && href !== "#") { if (href.split("#")[0] === here.split("#")[0] || href.split("#")[0] === location.pathname.split("/").pop()) { location.hash = href.split("#")[1] || ""; this.loadBell(); document.getElementById("bellPanel").remove(); } else location.href = href; }
      else this.loadBell();
    });
    this.pushUI(document.getElementById("bpPush"));
  },

  // =================== phone notifications ===================
  VAPID: "BBD5qQkay4G_ZfaQDOxwndVlUrqrCtxA2UcceeC4-T9PNHEwVtSkVibxhMmuRT5RV-CMMH5JMim7F7u3Ht9xIow",
  pushSupported() { return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window; },
  isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent); },
  isStandalone() { return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; },
  registerSW() {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("sw.js").catch(() => {});
  },
  async pushSub() {
    if (!this.pushSupported()) return null;
    const reg = await navigator.serviceWorker.getRegistration();
    return reg ? reg.pushManager.getSubscription() : null;
  },
  async pushUI(box) {
    if (!box || !this.user) return;
    let h;
    if (!this.pushSupported()) {
      h = this.isIOS() && !this.isStandalone()
        ? '<div class="msg info">📲 For phone notifications on iPhone: tap Share → <b>Add to Home Screen</b>, open the site from the new icon, then turn them on here.</div>'
        : '<div class="msg info">This browser can\'t show phone notifications. Try Chrome.</div>';
    } else if (Notification.permission === "denied") {
      h = '<div class="msg warn">Notifications are blocked for this site. Allow them in the browser\'s site settings, then come back.</div>';
    } else {
      const sub = await this.pushSub().catch(() => null);
      h = sub && Notification.permission === "granted"
        ? '<div class="push-on">📲 Phone notifications are on <button class="linkbtn" data-push="off">Turn off</button></div>'
        : '<button class="btn gold sm block" data-push="on">📲 Turn on phone notifications</button>';
    }
    box.innerHTML = h;
    const b = box.querySelector("[data-push]");
    if (b) b.onclick = async () => {
      b.disabled = true;
      try { if (b.dataset.push === "on") await this.enablePush(); else await this.disablePush(); this.toast(b.dataset.push === "on" ? "Phone notifications on" : "Phone notifications off"); }
      catch (e) { this.toast(this.errText(e), "err"); }
      this.pushUI(box);
    };
  },
  // every time the app opens: if phone notifications were turned on, keep them on.
  // The phone can drop or swap its subscription on its own (after a quiet stretch, an update, a battery saver);
  // then we quietly make a new one and save it again, so the bell doesn't go silent.
  async pushKeep() {
    try {
      if (!this.pushSupported() || this.offline) return;
      const K = "bas-push-want-" + this.user.id;
      const want = localStorage.getItem(K) === "1";
      if (Notification.permission !== "granted") {
        // the phone or Chrome took the permission away: say it once a day, so the person can turn it back on
        if (want && Notification.permission === "denied" && localStorage.getItem("bas-push-warn") !== this.todayISO()) {
          localStorage.setItem("bas-push-warn", this.todayISO());
          this.toast(this.tr("Phone notifications got blocked on this phone. Allow them in the browser's site settings."), "err");
        }
        return;
      }
      const reg = await navigator.serviceWorker.register("sw.js");
      await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub && !want) return;   // never turned on here, or turned off on purpose
      if (!sub) {
        const key = Uint8Array.from(atob((this.VAPID + "=".repeat((4 - this.VAPID.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      }
      localStorage.setItem(K, "1");
      const j = sub.toJSON(), mark = j.endpoint.slice(-24) + "|" + this.todayISO();
      if (localStorage.getItem("bas-push-saved") === mark) return;   // already saved today
      const { error } = await supabaseClient.rpc("save_push", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_agent: navigator.userAgent });
      if (!error) localStorage.setItem("bas-push-saved", mark);
    } catch (e) {}
  },
  async enablePush() {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") throw new Error("Notifications were not allowed.");
    const reg = await navigator.serviceWorker.register("sw.js");
    await navigator.serviceWorker.ready;
    const key = Uint8Array.from(atob((this.VAPID + "=".repeat((4 - this.VAPID.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const j = sub.toJSON();
    const { error } = await supabaseClient.rpc("save_push", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_agent: navigator.userAgent });
    if (error) throw error;
    try { localStorage.setItem("bas-push-want-" + this.user.id, "1"); localStorage.setItem("bas-push-saved", j.endpoint.slice(-24) + "|" + this.todayISO()); } catch (e) {}
  },
  async disablePush() {
    try { localStorage.removeItem("bas-push-want-" + this.user.id); localStorage.removeItem("bas-push-saved"); } catch (e) {}
    const sub = await this.pushSub();
    if (!sub) return;
    await supabaseClient.rpc("remove_push", { p_endpoint: sub.endpoint });
    await sub.unsubscribe();
  },

  // =================== messages ===================
  async loadMessages(filter) {
    let q = supabaseClient.from("messages").select("*").order("created_at").limit(2000);
    if (filter && filter.section_id) q = q.eq("section_id", filter.section_id);
    if (filter && filter.service_id) q = q.eq("service_id", filter.service_id);
    const r = await q;
    if (r.error) return [];
    this.NAMES = this.NAMES || {};
    r.data.forEach(m => { if (m.sender_name && !this.NAMES[m.sender]) this.NAMES[m.sender] = m.sender_name; m.reacts = []; m.reads = []; });
    // reactions and delivered / seen
    if (r.data.length) {
      const x = await supabaseClient.rpc("msg_extras", { p_ids: r.data.map(m => m.id) });
      if (!x.error && x.data) {
        const by = {}; r.data.forEach(m => { by[m.id] = m; });
        (x.data.reactions || []).forEach(e => { if (by[e.m]) by[e.m].reacts.push(e); });
        (x.data.reads || []).forEach(e => { if (by[e.m] && e.p !== by[e.m].sender) by[e.m].reads.push(e); });
      }
    }
    this._msgx = this._msgx || {}; r.data.forEach(m => { this._msgx[m.id] = m; });
    return r.data;
  },
  bubbles(msgs) {
    if (!msgs.length) return '<div class="chat-empty">No messages yet. Say hi 👋</div>';
    let last = "";
    const t = x => this.tr ? this.tr(x) : x;
    return msgs.map(m => {
      const day = this.fmtDate(m.created_at, true), mine = m.sender === this.user.id, team = !!m.sender_team;
      const sep = day !== last ? '<div class="chat-day">' + this.esc(day) + "</div>" : ""; last = day;
      const time = this.esc(new Date(m.created_at).toLocaleTimeString(this.loc(), { hour: "2-digit", minute: "2-digit" }));
      if (m.deleted_at) return sep + '<div class="bub deleted' + (mine ? " mine" : "") + '"><div class="bub-txt">🗑 ' + this.esc((m.deleted_by_name || "") + " " + t("deleted a message")) + '</div><div class="bub-time">' + time + "</div></div>";
      const imgs = (m.images || []);
      const p = m.reply_to ? msgs.find(x => x.id === m.reply_to) : null;
      const quote = p ? '<div class="bub-quote" data-jump="' + p.id + '"><b>' + this.esc(p.sender === this.user.id ? t("You") : (p.sender_name || "")) + "</b><span dir=\"auto\">" +
        this.esc(p.deleted_at ? t("deleted a message") : (p.body || (p.images && p.images.length ? "📷" : ""))).slice(0, 120) + "</span></div>" : "";
      const can = mine || this.isAdmin(), pin = !!m.pinned_at;
      return sep + '<div class="bub' + (mine ? " mine" : "") + (team && !mine ? " team" : "") + (pin ? " pinned" : "") + '" id="msg' + m.id + '"><div class="bub-who">' + (pin ? "📌 " : "") + this.esc(mine ? t("You") : (m.sender_name || (this.NAMES || {})[m.sender] || "")) + (team ? ' <span class="pill svc">WAREHOUSE</span>' : "") + "</div>" + quote +
        (imgs.length ? '<div class="bub-imgs n' + imgs.length + '">' + imgs.map(p => '<img alt="photo" data-img="' + this.esc(p) + '">').join("") + "</div>" : "") +
        (m.body ? '<div class="bub-txt" dir="auto">' + this.esc(m.body) + "</div>" : "") + this.reactsHTML(m) + '<div class="bub-time">' + time + (m.edited_at ? " · " + this.esc(t("edited")) : "") +
        " " + this.ticksHTML(m) + ' · <button class="linkbtn sm" data-mreact="' + m.id + '" aria-label="React">☺+</button>' +
        ' · <button class="linkbtn sm" data-mrep="' + m.id + '">' + this.esc(t("reply")) + "</button>" +
        (!pin ? ' · <button class="linkbtn sm" data-mpin="' + m.id + '" data-on="1">' + this.esc(t("pin")) + "</button>" : (this.isAdmin() || m.pinned_by === this.user.id) ? ' · <button class="linkbtn sm" data-mpin="' + m.id + '" data-on="0">' + this.esc(t("unpin")) + "</button>" : "") +
        (can && m.body ? ' · <button class="linkbtn sm" data-medit="' + m.id + '">' + this.esc(t("edit")) + "</button>" : "") +
        (can ? ' · <button class="linkbtn sm" data-mdel="' + m.id + '">' + this.esc(t("delete")) + "</button>" : "") + "</div></div>";
    }).join("");
  },
  // photos are private: get short-lived links for the ones on screen
  _img: {},
  async fillImages(root) {
    const els = [...root.querySelectorAll("img[data-img]:not([src])")];
    if (!els.length) return;
    const need = [...new Set(els.map(e => e.dataset.img).filter(p => !this._img[p]))];
    if (need.length) {
      const r = await supabaseClient.storage.from("chat").createSignedUrls(need, 3600);
      (r.data || []).forEach(x => { if (x.signedUrl) this._img[x.path] = x.signedUrl; });
    }
    els.forEach(e => { if (this._img[e.dataset.img]) { e.src = this._img[e.dataset.img]; e.onclick = () => this.lightbox(e.src); } });
  },
  // the site's own "are you sure?" box, instead of the phone's grey one. Resolves true (yes), false (no) or null (closed).
  ask(msg, o) {
    o = o || {};
    return new Promise(res => {
      const T = x => (this.tr ? this.tr(x) : x), danger = o.danger != null ? o.danger : /delete|remove|forever|throw|write .* off|reset|حذف|امسح|شيل/i.test(String(msg));
      const d = document.createElement("div"); d.className = "overlay bas-ask";
      d.innerHTML = '<div class="sheet" role="alertdialog" aria-modal="true" style="max-width:420px"><p class="ask-msg" dir="auto"></p><div class="actions">' +
        '<button type="button" class="btn ' + (danger ? "danger" : "gold") + '" data-a="1"></button><button type="button" class="btn line" data-a="0"></button></div></div>';
      d.querySelector(".ask-msg").textContent = msg;
      d.querySelector('[data-a="1"]').textContent = T(o.yes || "Yes");
      d.querySelector('[data-a="0"]').textContent = T(o.no || "Cancel");
      const done = v => { document.removeEventListener("keydown", key, true); d.remove(); res(v); };
      const key = e => { if (e.key === "Escape") { e.preventDefault(); done(null); } else if (e.key === "Enter") { e.preventDefault(); done(true); } };
      d.onclick = e => { const b = e.target.closest("[data-a]"); if (b) done(b.dataset.a === "1"); else if (e.target === d) done(null); };
      document.addEventListener("keydown", key, true);
      document.body.appendChild(d); d.hidden = false;
      setTimeout(() => { const b = d.querySelector('[data-a="1"]'); if (b) b.focus(); }, 30);
    });
  },
  lightbox(src) {
    const o = document.createElement("div");
    o.className = "lightbox"; o.innerHTML = '<img alt="photo" src="' + this.esc(src) + '"><button class="navbtn" aria-label="Close">✕</button>';
    o.onclick = () => o.remove();
    document.body.appendChild(o);
  },
  // a photo → a smaller jpeg. The phone's turn/mirror tag (EXIF) is applied, then the sender's own ↔ / ⟳ choice (t = { flip, rot }).
  async shrink(file, max, t) {
    t = t || {};
    if (window.createImageBitmap) {
      try {
        const bm = await createImageBitmap(file, { imageOrientation: "from-image" });
        const k = Math.min(1, (max || 1280) / Math.max(bm.width, bm.height)), w = Math.round(bm.width * k), h = Math.round(bm.height * k);
        const side = (t.rot || 0) % 180 !== 0, c = document.createElement("canvas"); c.width = side ? h : w; c.height = side ? w : h;
        const g = c.getContext("2d"); g.translate(c.width / 2, c.height / 2); g.rotate((t.rot || 0) * Math.PI / 180); if (t.flip) g.scale(-1, 1);
        g.drawImage(bm, -w / 2, -h / 2, w, h); if (bm.close) bm.close();
        return await new Promise((ok, bad) => c.toBlob(b => b ? ok(b) : bad(new Error("That file is not a photo.")), "image/jpeg", 0.8));
      } catch (e) { /* older phones: the plain way below */ }
    }
    return new Promise((ok, bad) => {
      const rd = new FileReader(), img = new Image();
      rd.onload = () => {
        img.onload = () => {
          const k = Math.min(1, (max || 1280) / Math.max(img.width, img.height)), c = document.createElement("canvas");
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          c.toBlob(b => b ? ok(b) : bad(new Error("That file is not a photo.")), "image/jpeg", 0.78);
        };
        img.onerror = () => bad(new Error("That file is not a photo."));
        img.src = rd.result;
      };
      rd.readAsDataURL(file);
    });
  },
  // a whole chat box; target = {section, service, reservation}
  EMOJI: ["👍", "❤️", "😂", "✅", "🙏"],
  // my quick five: the ones I used last come first
  myEmoji() {
    let L = []; try { L = JSON.parse(localStorage.getItem("basEmoji") || "[]"); } catch (e) {}
    return [...new Set(L.concat(this.EMOJI))].slice(0, 5);
  },
  usedEmoji(e) { try { const L = [e].concat(JSON.parse(localStorage.getItem("basEmoji") || "[]").filter(x => x !== e)).slice(0, 5); localStorage.setItem("basEmoji", JSON.stringify(L)); } catch (x) {} },
  reactsHTML(m) {
    const R = m.reacts || []; if (!R.length) return "";
    return '<div class="reacts">' + [...new Set(R.map(x => x.e))].map(e => { const L = R.filter(x => x.e === e), on = L.some(x => x.p === this.user.id);
      return '<button type="button" class="rc' + (on ? " on" : "") + '" data-react="' + m.id + "|" + e + '" title="' + this.esc(L.map(x => x.n || "").join("، ")) + '">' + e + " " + L.length + "</button>"; }).join("") + "</div>";
  },
  // ✓ sent · ✓✓ delivered · ✓✓ (gold) seen; tap to see who
  ticksHTML(m) {
    const R = m.reads || [], seen = R.filter(x => x.s).length;
    const cls = seen ? "seen" : R.length ? "dlv" : "";
    return '<button type="button" class="ticks ' + cls + '" data-rcpt="' + m.id + '" title="' + this.esc(seen ? (this.tr ? this.tr("Seen") : "Seen") + " " + seen : R.length ? (this.tr ? this.tr("Delivered") : "Delivered") + " " + R.length : (this.tr ? this.tr("Sent") : "Sent")) + '">' + (R.length ? "✓✓" : "✓") + (seen ? "<small>" + seen + "</small>" : "") + "</button>";
  },
  rcptHTML(m) {
    const t = x => this.esc(this.tr ? this.tr(x) : x), f = d => this.esc(new Date(d).toLocaleString(this.loc(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }));
    const R = m.reads || [], S = R.filter(x => x.s), D = R.filter(x => !x.s);
    return '<div class="rcpt">' + (S.length ? "<b>✓✓ " + t("Seen by") + "</b>" + S.map(x => "<div><span>" + this.esc(x.n || "") + "</span><small>" + f(x.s) + "</small></div>").join("") : "") +
      (D.length ? "<b>✓✓ " + t("Delivered to") + "</b>" + D.map(x => "<div><span>" + this.esc(x.n || "") + "</span><small>" + f(x.d) + "</small></div>").join("") : "") +
      (!R.length ? "<b>✓ " + t("Sent. Nobody has opened the site since.") + "</b>" : "") + "</div>";
  },
  pinsHTML(msgs) {
    const P = msgs.filter(m => m.pinned_at && !m.deleted_at).sort((a, b) => a.pinned_at < b.pinned_at ? 1 : -1);
    if (!P.length) return "";
    const t = x => this.tr ? this.tr(x) : x;
    return '<div class="chat-pins"><b>📌 ' + this.esc(t("Pinned")) + " (" + P.length + ")</b>" + P.map(m => '<button type="button" class="pinrow" data-jump="' + m.id + '"><span dir="auto">' +
      this.esc((m.body || "📷").slice(0, 110)) + "</span><small>" + this.esc((m.sender_name || "") + " · " + this.fmtDate(m.created_at)) + "</small></button>").join("") + "</div>";
  },
  chatHTML(id, msgs, small) {
    return '<div class="chat' + (small ? " small" : "") + '" id="' + id + '">' + this.pinsHTML(msgs) + '<div class="chat-list">' + this.bubbles(msgs) + '</div><div class="chat-prev" hidden></div><div class="chat-reply" hidden></div>' +
      '<form class="chat-form"><label class="btn line chat-cam" title="Add photos">📷<input type="file" accept="image/*" multiple hidden></label><textarea rows="1" placeholder="Write a message…" dir="auto"></textarea><button class="btn gold" type="submit">Send</button></form></div>';
  },
  bindChat(id, target, reload, msgs) {
    const box = document.getElementById(id); if (!box) return;
    let replyTo = null;
    const rbar = box.querySelector(".chat-reply");
    const all = msgs || this._lastMsgs || [];
    const list = box.querySelector(".chat-list"), ta = box.querySelector("textarea"), fileIn = box.querySelector('input[type="file"]'), prev = box.querySelector(".chat-prev");
    let files = [], tf = [];
    const showPrev = () => {
      prev.hidden = !files.length;
      // each photo shows the way it will be sent; ↔ mirrors it, ⟳ turns it (for selfies that come out flipped)
      prev.innerHTML = files.map((f, i) => { const t = tf[i] || {}; return '<span><img alt="" src="' + (f._u || (f._u = URL.createObjectURL(f))) + '" style="transform:rotate(' + (t.rot || 0) + "deg)" + (t.flip ? " scaleX(-1)" : "") + '">' +
        '<button type="button" data-rmf="' + i + '" aria-label="Remove">✕</button><button type="button" class="pv-fl" data-flf="' + i + '" title="Mirror">↔</button><button type="button" class="pv-rt" data-rtf="' + i + '" title="Turn">⟳</button></span>'; }).join("");
      prev.querySelectorAll("[data-rmf]").forEach(b => b.onclick = () => { const i = Number(b.dataset.rmf); files.splice(i, 1); tf.splice(i, 1); showPrev(); });
      prev.querySelectorAll("[data-flf]").forEach(b => b.onclick = () => { const i = Number(b.dataset.flf); tf[i] = Object.assign({}, tf[i], { flip: !(tf[i] || {}).flip }); showPrev(); });
      prev.querySelectorAll("[data-rtf]").forEach(b => b.onclick = () => { const i = Number(b.dataset.rtf); tf[i] = Object.assign({}, tf[i], { rot: (((tf[i] || {}).rot || 0) + 90) % 360 }); showPrev(); });
    };
    fileIn.onchange = () => {
      const add = [...fileIn.files].filter(f => /^image\//.test(f.type));
      if (files.length + add.length > 4) this.toast(this.tr ? this.tr("Up to 4 photos per message.") : "Up to 4 photos per message.", "err");
      files = files.concat(add).slice(0, 4); tf = tf.concat(add.map(() => ({}))).slice(0, 4); fileIn.value = ""; showPrev();
    };
    list.scrollTop = list.scrollHeight;
    this.fillImages(list).then(() => { list.scrollTop = list.scrollHeight; });
    list.querySelectorAll("img[data-img]").forEach(im => im.addEventListener("load", () => { if (list.scrollHeight - list.scrollTop - list.clientHeight < 400) list.scrollTop = list.scrollHeight; }));
    ta.oninput = () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 140) + "px"; };
    ta.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey && !/Mobi/i.test(navigator.userAgent)) { e.preventDefault(); box.querySelector("form").requestSubmit(); } };
    box.querySelector("form").onsubmit = async e => {
      e.preventDefault();
      const body = ta.value.trim(); if (!body && !files.length) return;
      const btn = box.querySelector("button[type=submit]"); btn.disabled = true;
      const folder = target.reservation ? "r" + target.reservation : target.section ? "s" + target.section : "v" + target.service;
      const paths = [];
      try {
        for (const [i, f] of files.entries()) {
          const blob = await this.shrink(f, 1280, tf[i]);
          const path = folder + "/" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + ".jpg";
          const up = await supabaseClient.storage.from("chat").upload(path, blob, { contentType: "image/jpeg" });
          if (up.error) throw up.error;
          paths.push(path);
        }
      } catch (err) { btn.disabled = false; return this.toast(this.errText(err), "err"); }
      const { error } = await supabaseClient.rpc("send_message", { p_section: target.section || null, p_service: target.service || null, p_reservation: target.reservation || null, p_body: body, p_images: paths, p_reply_to: replyTo });
      btn.disabled = false;
      if (error) { if (paths.length) supabaseClient.storage.from("chat").remove(paths); return this.toast(this.errText(error), "err"); }
      ta.value = ""; ta.style.height = "auto"; files = []; tf = []; showPrev(); replyTo = null; rbar.hidden = true;
      reload();
    };
    box.querySelectorAll("[data-mrep]").forEach(b => b.onclick = () => {
      const el = document.getElementById("msg" + b.dataset.mrep);
      replyTo = Number(b.dataset.mrep);
      const who = el.querySelector(".bub-who").textContent.replace(/WAREHOUSE|المخزن|ENTREPÔT/, "").trim();
      const txt = (el.querySelector(".bub-txt") || {}).textContent || "📷";
      rbar.innerHTML = '<span>↩ <b>' + this.esc(who) + "</b>: " + this.esc(txt.slice(0, 90)) + '</span><button type="button" class="linkbtn" aria-label="Cancel">✕</button>';
      rbar.hidden = false; rbar.querySelector("button").onclick = () => { replyTo = null; rbar.hidden = true; };
      ta.focus();
    });
    box.querySelectorAll("[data-jump]").forEach(q => q.onclick = () => { const el = document.getElementById("msg" + q.dataset.jump); if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 1200); } });
    // reactions
    const react = async (id, e) => {
      const m = (this._msgx || {})[id], mine = m && (m.reacts || []).some(x => x.p === this.user.id && x.e === e);
      const r = mine ? await supabaseClient.from("message_reactions").delete().eq("message_id", id).eq("profile_id", this.user.id).eq("emoji", e)
                     : await supabaseClient.from("message_reactions").insert({ message_id: id, emoji: e });
      if (r.error) return this.toast(this.errText(r.error), "err");
      if (!mine) this.usedEmoji(e);
      reload();
    };
    box.querySelectorAll("[data-react]").forEach(b => b.onclick = () => { const [id, e] = b.dataset.react.split("|"); react(Number(id), e); });
    box.querySelectorAll("[data-mreact]").forEach(b => b.onclick = () => {
      const bub = b.closest(".bub"), old = bub.querySelector(".rpick"); if (old) { old.remove(); return; }
      box.querySelectorAll(".rpick").forEach(x => x.remove());
      const d = document.createElement("div"); d.className = "rpick";
      d.innerHTML = this.myEmoji().map(e => '<button type="button" data-e="' + e + '">' + e + "</button>").join("") +
        '<button type="button" data-more title="Any emoji">➕</button><input class="rmore" hidden inputmode="text" enterkeyhint="done" placeholder="🙂" style="width:64px;font-size:20px;text-align:center">';
      bub.appendChild(d); d.querySelectorAll("[data-e]").forEach(x => x.onclick = () => react(Number(b.dataset.mreact), x.dataset.e));
      // ➕ opens the phone's keyboard: switch to emoji and pick any one
      const more = d.querySelector(".rmore");
      d.querySelector("[data-more]").onclick = () => { more.hidden = false; more.value = ""; more.focus(); };
      more.oninput = () => {
        const g = (more.value.match(/\p{Extended_Pictographic}(\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*/u) || [])[0];
        if (g) { more.blur(); react(Number(b.dataset.mreact), g); }
      };
    });
    box.querySelectorAll("[data-rcpt]").forEach(b => b.onclick = () => {
      const bub = b.closest(".bub"), old = bub.querySelector(".rcpt"); if (old) { old.remove(); return; }
      const m = (this._msgx || {})[Number(b.dataset.rcpt)]; if (!m) return;
      bub.insertAdjacentHTML("beforeend", this.rcptHTML(m));
    });
    // seen: the messages on this screen that others sent
    this._seen = this._seen || {};
    const unseen = [...box.querySelectorAll(".bub[id^=msg]:not(.mine):not(.deleted)")].map(x => Number(x.id.slice(3))).filter(id => {
      const m = (this._msgx || {})[id]; return !this._seen[id] && !(m && (m.reads || []).some(r => r.p === this.user.id && r.s)); });
    if (unseen.length && document.visibilityState === "visible") { unseen.forEach(id => { this._seen[id] = 1; }); supabaseClient.rpc("mark_seen", { p_ids: unseen }).then(() => {}); }
    box.querySelectorAll("[data-mpin]").forEach(b => b.onclick = async () => {
      const on = b.dataset.on === "1";
      if (!on && !await BAS.ask(this.tr ? this.tr("Remove this pin?") : "Remove this pin?")) return;
      const { error } = await supabaseClient.rpc("pin_message", { p_id: Number(b.dataset.mpin), p_pin: on });
      if (error) return this.toast(this.errText(error), "err");
      this.toast(on ? "Pinned 📌" : "Pin removed");
      reload();
    });
    box.querySelectorAll("[data-medit]").forEach(b => b.onclick = async () => {
      const el = document.getElementById("msg" + b.dataset.medit), cur = (el.querySelector(".bub-txt") || {}).textContent || "";
      const v = prompt(this.tr ? this.tr("Edit your message:") : "Edit your message:", cur);
      if (v === null || !v.trim() || v.trim() === cur) return;
      const { error } = await supabaseClient.rpc("edit_message", { p_id: Number(b.dataset.medit), p_body: v });
      if (error) return this.toast(this.errText(error), "err");
      reload();
    });
    box.querySelectorAll("[data-mdel]").forEach(b => b.onclick = async () => {
      if (!await BAS.ask("Delete this message?")) return;
      const { data, error } = await supabaseClient.rpc("delete_message", { p_id: Number(b.dataset.mdel) });
      if (error) return this.toast(this.errText(error), "err");
      if (data && data.length) supabaseClient.storage.from("chat").remove(data);
      reload();
    });
  },
  // =================== edit mode (warehouse team): texts, hidden things, order ===================
  ui: (function () { try { return JSON.parse(localStorage.getItem("basUI") || "{}"); } catch (e) { return {}; } })(),
  page() { return (location.pathname.split("/").pop() || "index.html").replace(/\.html$/, "") || "index"; },
  editMode() { try { return this.isAdmin() && sessionStorage.getItem("basEdit") === "1"; } catch (e) { return false; } },
  async loadUI() {
    const r = await supabaseClient.from("site_ui").select("key, value");
    if (r.error) return;
    const u = {}; (r.data || []).forEach(x => { u[x.key] = x.value; });
    const js = JSON.stringify(u);
    if (js !== JSON.stringify(this.ui)) { this.ui = u; try { localStorage.setItem("basUI", js); } catch (e) {} if (this.retr) this.retr(); }
    this.applyUI();
  },
  async saveUI(key, val) {
    this.ui[key] = val;
    try { localStorage.setItem("basUI", JSON.stringify(this.ui)); } catch (e) {}
    const { error } = await supabaseClient.rpc("save_ui", { p_key: key, p_value: val });
    if (error) { this.toast(this.errText(error), "err"); return false; }
    return true;
  },
  // the English text a node was written with (before translation)
  srcText(el) {
    let out = "";
    el.childNodes.forEach(n => { if (n.nodeType === 3) out += (n.__o != null && n.nodeValue === n.__t ? n.__o : n.nodeValue); else if (n.nodeType === 1 && !/^(svg|img|input|select|textarea|button)$/i.test(n.tagName)) out += this.srcText(n); });
    return out.replace(/\s+/g, " ").trim();
  },
  hideKey(el) {
    if (el.dataset && el.dataset.mk) return { p: "*", k: "mk:" + el.dataset.mk };
    if (el.id && !/^(view|sheet|main|top|drawer)$/.test(el.id)) return { p: this.page(), k: "id:" + el.id };
    const t = this.srcText(el);
    return t ? { p: this.page(), k: "tx:" + el.tagName.toLowerCase() + ":" + t } : null;
  },
  HIDE_SEL: "a, button, label, .kpi, .tab, h3, .panel, .person, .group-title, details",
  applyUI() {
    const H = (this.ui.hide || []).filter(h => h.p === "*" || h.p === this.page());
    const sel = [];
    H.forEach(h => {
      if (h.k.startsWith("mk:")) sel.push('[data-mk="' + h.k.slice(3).replace(/"/g, "") + '"]');
      else if (h.k.startsWith("id:")) sel.push("#" + CSS.escape(h.k.slice(3)));
    });
    const css = sel.map(x => "body:not(.ui-edit) " + x + "{display:none!important} body.ui-edit " + x + "{opacity:.35;outline:2px dashed var(--bad)}").join("\n");
    let st = document.getElementById("uiCss");
    if (!st) { st = document.createElement("style"); st.id = "uiCss"; document.head.appendChild(st); }
    st.textContent = css;
    const TX = H.filter(h => h.k.startsWith("tx:"));
    document.querySelectorAll(".ui-hid").forEach(e => e.classList.remove("ui-hid"));
    if (TX.length) document.querySelectorAll(this.HIDE_SEL).forEach(e => { const k = this.hideKey(e); if (k && TX.some(h => h.k === k.k)) e.classList.add("ui-hid"); });
    document.body.classList.toggle("ui-edit", this.editMode());
    this.applyOrder(document.body);
  },
  contKey(c) {
    if (c.classList.contains("dr-g")) { const h = c.querySelector("h5"); return "*|menu:" + (h ? this.srcText(h) : "top"); }
    const ch = c.firstElementChild, a = ch && [...ch.attributes].find(x => /^data-/.test(x.name));
    return this.page() + "|" + (c.id || "tabs:" + (a ? a.name : "x"));
  },
  childKey(e) { const a = [...e.attributes].find(x => /^data-/.test(x.name) && !/^data-(k|mk-n)$/.test(x.name)); return a ? a.name + "=" + a.value : "t:" + this.srcText(e); },
  applyOrder(root) {
    const O = this.ui.order || {};
    if (!Object.keys(O).length || !root.querySelectorAll) return;
    root.querySelectorAll(".tabs, .dr-g").forEach(c => {
      const want = O[this.contKey(c)]; if (!want) return;
      const kids = [...c.children].filter(e => e.tagName !== "H5");
      const pos = e => { const i = want.indexOf(this.childKey(e)); return i < 0 ? 999 : i; };
      const sorted = kids.slice().sort((a, b) => pos(a) - pos(b));
      if (sorted.some((e, i) => e !== kids[i])) sorted.forEach(e => c.appendChild(e));
    });
  },
  // the bar at the bottom while editing
  TOOL: "rename",
  editBar() {
    let b = document.getElementById("uiBar");
    if (!this.editMode()) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement("div"); b.id = "uiBar"; b.className = "ui-bar"; document.body.appendChild(b); }
    const t = x => this.esc(this.tr ? this.tr(x) : x);
    b.innerHTML = "<b>✏️ " + t("Edit mode") + "</b>" + [["use", "👆 Use the page"], ["rename", "✏️ Rename"], ["hide", "👁 Hide / show"], ["order", "↕ Move"]].map(x => '<button class="tab' + (this.TOOL === x[0] ? " on" : "") + '" data-tool="' + x[0] + '">' + t(x[1]) + "</button>").join("") +
      '<button class="btn line sm" id="uiReset">' + t("Reset this page") + '</button><button class="btn gold sm" id="uiDone">' + t("Done") + "</button>";
    b.querySelectorAll("[data-tool]").forEach(x => x.onclick = () => { this.TOOL = x.dataset.tool; this.editBar(); });
    b.querySelector("#uiDone").onclick = () => { try { sessionStorage.removeItem("basEdit"); } catch (e) {} location.reload(); };
    b.querySelector("#uiReset").onclick = () => this.resetPage();
  },
  async resetPage() {
    if (!await BAS.ask("Reset this page? Renamed texts on it go back to normal, hidden things come back and the order returns to normal.")) return;
    const pg = this.page();
    const onPage = new Set(); document.querySelectorAll("body *").forEach(e => { if (!e.closest("#uiBar")) e.childNodes.forEach(n => { if (n.nodeType === 3 && n.__o) onPage.add(n.__o.trim()); else if (n.nodeType === 3) onPage.add(n.nodeValue.trim()); }); });
    const text = Object.assign({}, this.ui.text || {}); Object.keys(text).forEach(k => { if (onPage.has(k)) delete text[k]; });
    const hide = (this.ui.hide || []).filter(h => h.p !== pg);
    const order = Object.assign({}, this.ui.order || {}); Object.keys(order).forEach(k => { if (k.split("|")[0] === pg) delete order[k]; });
    await this.saveUI("text", text); await this.saveUI("hide", hide); await this.saveUI("order", order);
    location.reload();
  },
  editClick(e) {
    if (!this.editMode() || e.target.closest("#uiBar, .ui-dlg, .ui-ord")) return;
    if (e.target.closest("[data-uiok]") || this.TOOL === "use") return;   // the page's own editors, or just using the page
    e.preventDefault(); e.stopPropagation();
    if (this.TOOL === "hide") {
      const el = e.target.closest("[data-mk]") || e.target.closest(this.HIDE_SEL); if (!el) return;
      const k = this.hideKey(el); if (!k) return;
      const L = (this.ui.hide || []).slice(), i = L.findIndex(h => h.k === k.k && h.p === k.p);
      if (i >= 0) L.splice(i, 1); else L.push(k);
      this.saveUI("hide", L).then(() => this.applyUI());
      return;
    }
    if (this.TOOL === "order") {
      const c = e.target.closest(".tabs, .dr-g"); if (!c) { this.toast("Only tabs and menu items can be moved.", "err"); return; }
      const el = [...c.children].find(x => x.contains(e.target) && x.tagName !== "H5"); if (!el) return;
      this.orderPop(c, el);
      return;
    }
    // rename: the smallest element with its own text
    let el = e.target;
    while (el && el !== document.body && ![...el.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim())) el = el.parentElement;
    if (!el || el === document.body) return;
    const n = [...el.childNodes].find(x => x.nodeType === 3 && x.nodeValue.trim());
    const key = (n.__o != null && n.nodeValue === n.__t ? n.__o : n.nodeValue).trim();
    if (!/[A-Za-z]/.test(key)) { this.toast("This text comes from the data, not the website. Change it where it's saved.", "err"); return; }
    this.renameDlg(key);
  },
  renameDlg(key) {
    const cur = (this.ui.text || {})[key] || {}, t = x => this.esc(this.tr ? this.tr(x) : x);
    const d = document.createElement("div"); d.className = "overlay ui-dlg";
    d.innerHTML = '<div class="sheet" style="max-width:460px"><h2>✏️ ' + t("Rename") + '</h2><p class="meta" dir="ltr">' + this.esc(key) + "</p>" +
      '<div class="field"><label>English</label><input id="uiEn" dir="ltr" value="' + this.esc(cur.en || "") + '" placeholder="' + this.esc(key) + '"></div>' +
      '<div class="field"><label>العربي</label><input id="uiAr" dir="rtl" value="' + this.esc(cur.ar || "") + '"></div>' +
      '<div class="field"><label>Français</label><input id="uiFr" dir="ltr" value="' + this.esc(cur.fr || "") + '"></div>' +
      '<p class="meta">' + t("Leave a box empty to keep the normal text in that language. This changes the text everywhere it appears.") + "</p>" +
      '<div class="actions"><button class="btn gold" id="uiGo">' + t("Save") + '</button><button class="btn line" id="uiBk">' + t("Back") + "</button></div></div>";
    document.body.appendChild(d);
    d.querySelector("#uiBk").onclick = () => d.remove();
    d.querySelector("#uiGo").onclick = async () => {
      const v = { en: d.querySelector("#uiEn").value.trim(), ar: d.querySelector("#uiAr").value.trim(), fr: d.querySelector("#uiFr").value.trim() };
      Object.keys(v).forEach(k => { if (!v[k]) delete v[k]; });
      const text = Object.assign({}, this.ui.text || {});
      if (Object.keys(v).length) text[key] = v; else delete text[key];
      if (await this.saveUI("text", text)) { d.remove(); if (this.retr) this.retr(); this.toast("Saved"); }
    };
  },
  orderPop(c, el) {
    document.querySelectorAll(".ui-ord").forEach(x => x.remove());
    const pop = document.createElement("div"); pop.className = "ui-ord";
    pop.innerHTML = '<button data-mv="-1">↑ ←</button><button data-mv="1">↓ →</button><button data-mv="0">✕</button>';
    const r = el.getBoundingClientRect(); pop.style.top = (window.scrollY + r.bottom + 4) + "px"; pop.style.left = (window.scrollX + r.left) + "px";
    document.body.appendChild(pop);
    pop.querySelectorAll("[data-mv]").forEach(b => b.onclick = async () => {
      const mv = Number(b.dataset.mv); if (!mv) { pop.remove(); return; }
      const kids = [...c.children].filter(e => e.tagName !== "H5"), i = kids.indexOf(el), j = i + mv;
      if (j < 0 || j >= kids.length) return;
      if (mv < 0) c.insertBefore(el, kids[j]); else c.insertBefore(el, kids[j].nextSibling);
      const order = Object.assign({}, this.ui.order || {}); order[this.contKey(c)] = [...c.children].filter(e => e.tagName !== "H5").map(e => this.childKey(e));
      await this.saveUI("order", order);
      const r2 = el.getBoundingClientRect(); pop.style.top = (window.scrollY + r2.bottom + 4) + "px"; pop.style.left = (window.scrollX + r2.left) + "px";
    });
  },

  // comments under a request card: a toggle + thread
  OPENC: {},
  // #requests/29 (from a comment notification): open that request's comments, then scroll to it
  reqFocus() { const m = (location.hash || "").match(/^#requests\/(\d+)/); if (!m) return null; const id = Number(m[1]); this.OPENC[id] = true; return id; },
  reqScroll(id) {
    const el = id && document.getElementById("req" + id); if (!el) return false;
    setTimeout(() => { el.scrollIntoView({ block: "start", behavior: "smooth" }); el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 2600); }, 60);
    return true;
  },
  commentsHTML(resId, msgs) {
    const L = msgs.filter(m => m.reservation_id === resId), open = this.OPENC[resId];
    return '<div class="cmts"><button class="linkbtn" data-ctog="' + resId + '">💬 ' + (L.length ? "Comments (" + L.length + ")" : "Add a comment") + (open ? " ▲" : " ▼") + "</button>" +
      (open ? this.chatHTML("cm" + resId, L, true) : "") + "</div>";
  },
  bindComments(root, reload) {
    root.querySelectorAll("[data-ctog]").forEach(b => b.onclick = () => { const id = Number(b.dataset.ctog); this.OPENC[id] = !this.OPENC[id]; reload(false); });
    Object.keys(this.OPENC).filter(k => this.OPENC[k]).forEach(k => this.bindChat("cm" + k, { reservation: Number(k) }, () => reload(true)));
  },
};

// edit mode: watch the page for new content (hidden things, order) and catch taps while editing
(function () {
  if (typeof document === "undefined") return;
  document.addEventListener("click", e => BAS.editClick(e), true);
  let q = false;
  new MutationObserver(() => {
    if (q) return; q = true;
    requestAnimationFrame(() => { q = false; const H = (BAS.ui.hide || []).some(h => h.k.startsWith("tx:")); if (H) BAS.applyUI(); else BAS.applyOrder(document.body); if (BAS.editMode() && !document.getElementById("uiBar")) BAS.editBar(); });
  }).observe(document.body, { childList: true, subtree: true });
})();

// ---------- attendance that doesn't get lost ----------
// draft: marks kept on this phone as they're tapped (survives a reload). offq: saves that waited for internet.
BAS.draft = {
  get(k) { try { const v = localStorage.getItem("bas-d-" + k); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem("bas-d-" + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem("bas-d-" + k); } catch (e) {} },
};
BAS.isNetErr = e => (typeof navigator !== "undefined" && navigator.onLine === false) || /Failed to fetch|NetworkError|Load failed|network|fetch/i.test(String((e && (e.message || e.details)) || e || ""));
BAS.offq = {
  list() { try { return JSON.parse(localStorage.getItem("bas-offq") || "[]"); } catch (e) { return []; } },
  put(L) { try { localStorage.setItem("bas-offq", JSON.stringify(L)); } catch (e) {} BAS.offqBadge(); },
  // key: one entry per meeting (a newer save replaces an older one)
  push(key, rpc, args, label) { const L = this.list().filter(x => x.key !== key); L.push({ key, rpc, args, label, at: Date.now() }); this.put(L); },
  async flush() {
    const L = this.list(); if (!L.length || this.busy || (typeof navigator !== "undefined" && navigator.onLine === false)) return;
    this.busy = true; let sent = 0; const keep = [];
    for (const x of L) {
      const { error } = await supabaseClient.rpc(x.rpc, x.args);
      if (!error) { sent++; if (x.draft) BAS.draft.del(x.draft); }
      else if (BAS.isNetErr(error)) keep.push(x);
      else { keep.push(Object.assign(x, { err: BAS.errText(error) })); }
    }
    this.busy = false; this.put(keep);
    if (sent) { BAS.toast("✅ " + sent + " " + BAS.tr("saved now that there's internet")); if (BAS.onOffqSent) BAS.onOffqSent(); }
  },
};
BAS.offqBadge = () => {
  if (typeof document === "undefined") return;
  const L = BAS.offq.list(); let b = document.getElementById("offqB");
  if (!L.length) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement("div"); b.id = "offqB"; b.className = "offq"; document.body.appendChild(b); b.onclick = () => BAS.offq.flush(); }
  const bad = L.filter(x => x.err);
  b.textContent = bad.length ? "⚠️ " + BAS.tr("Couldn't save") + ": " + bad.map(x => x.label + " (" + x.err + ")").join(" · ")
    : "⏳ " + L.length + " " + BAS.tr("waiting for internet. It sends by itself.");
};
if (typeof window !== "undefined") {
  window.addEventListener("online", () => BAS.offq.flush());
  window.addEventListener("load", () => { BAS.offqBadge(); setTimeout(() => BAS.offq.flush(), 1500); });
  setInterval(() => BAS.offq.flush(), 30000);
}

// a kad with missing details sees a small card at the top of the page (not a pop-up); "Later" hides it for 3 days
BAS.detailsNudge = async function () {
  try {
    if (!this.profile || !this.profile.section_id || this.isAdmin()) return;
    const until = Number(localStorage.getItem("bas-dn-later") || 0); if (until > Date.now()) return;
    const { data, error } = await supabaseClient.rpc("my_details");
    if (error || !data || !data.missing || !data.missing.length) return;
    const main = document.querySelector("main"); if (!main || document.getElementById("dnCard")) return;
    const head = main.querySelector(".head");
    const c = document.createElement("div"); c.id = "dnCard"; c.className = "msg info";
    c.innerHTML = "📝 <b>" + BAS.esc(BAS.tr("Complete your details")) + "</b> (" + data.missing.length + " " + BAS.esc(BAS.tr("missing")) + ") " +
      '<a class="btn gold sm" href="profile.html#details">' + BAS.esc(BAS.tr("Fill them now")) + '</a> <button class="linkbtn" id="dnLater">' + BAS.esc(BAS.tr("Later")) + "</button>";
    if (head) head.after(c); else main.prepend(c);
    document.getElementById("dnLater").onclick = () => { try { localStorage.setItem("bas-dn-later", String(Date.now() + 3 * 864e5)); } catch (e) {} c.remove(); };
  } catch (e) {}
};

// ---------- 🩹 medical kada (students or graduates): for the first-aid box ----------
// the Yes/No set in Group records wins; empty = a guess from "College / School"
(function () {
  const n = t => String(t || "").toLowerCase().replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[\u064B-\u0652ـ]/g, "").replace(/[^a-z0-9\u0621-\u064A ]+/g, " ").replace(/\s+/g, " ").trim();
  // whole words or parts of words that mean a medical field or a doctor's specialty
  const WORDS = ["طب", "طبيب", "طبيبه", "دكتور", "صيدله", "صيدلي", "اسنان", "تمريض", "ممرض", "ممرضه", "علاج طبيعي", "مخ واعصاب", "اعصاب", "باطنه", "جراحه", "عظام", "نسا وتوليد", "جلديه", "انف واذن", "تخدير", "اشعه", "تحاليل", "بيطري",
    "med", "medicine", "medical", "mbbch", "mbbs", "doctor", "pharmacy", "pharma", "pharmacist", "pharmaceutical", "saydla", "saydala", "sydla", "saidala", "dentistry", "dental", "dentist", "asnan", "nursing", "nurse", "tamrid", "tamreed", "physio", "physiotherapy", "physical therapy",
    "neurology", "mo5 w a3sab", "a3sab", "surgery", "pediatrics", "cardiology", "orthopedics", "radiology", "anesthesia", "veterinary", "vet", "tebb", "teb", "tib", "kasr el aini", "pediatric"];
  const W = WORDS.map(n);
  const lev = (a, b) => { const m = a.length, k = b.length; if (Math.abs(m - k) > 1) return 9; const d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= k; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= k; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][k]; };
  BAS.medGuess = function (school) {
    const s = n(school); if (!s) return false;
    const words = s.split(" "), padded = " " + s + " ";
    for (const w of W) {
      if (w.indexOf(" ") > 0) { if (padded.indexOf(" " + w + " ") >= 0) return true; continue; }
      for (const x of words) {
        const y = x.replace(/^(ال|بال|وال|كليه)/, "");
        if (x === w || y === w) return true;
        if (w.length >= 5 && (lev(x, w) <= 1 || lev(y, w) <= 1)) return true;   // one letter wrong or missing, long words only
      }
    }
    return false;
  };
  BAS.isMedical = p => p.medical === true ? true : p.medical === false ? false : BAS.medGuess(p.school);
})();

// ---------- siblings: found on their own (same father's/mother's phone or national ID) or linked by hand ----------
// BAS.siblingsBox(el, scoutId, { edit: can link/unlink, open: id => open that person here (return false if not possible) })
BAS.siblingsBox = async function (el, id, o) {
  if (!el) return; o = o || {}; const T = x => BAS.tr(x), esc = BAS.esc;
  const { data, error } = await supabaseClient.rpc("siblings", { p_id: id }); if (error) { el.hidden = true; return; }
  const L = data || [], isAr = n => /[\u0600-\u06ff]/.test(n || "");
  const age = d => { if (!d) return ""; const b = new Date(d), n = new Date(); let y = n.getFullYear() - b.getFullYear(); if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) y--; return y >= 0 && y < 40 ? BAS.plural(y, "year", "years") : ""; };
  const WHY = { phone: "📞 " + T("same parent's phone"), father_id: "🪪 " + T("same father's ID"), mother_id: "🪪 " + T("same mother's ID"), hand: "🔗 " + T("linked by hand") };
  // the same child entered twice in two stages (often once in Arabic, once in English): same birthday, different stage
  L.forEach(s => { const t = s.birthday && L.find(x => x !== s && x.birthday === s.birthday && x.section_id !== s.section_id); if (t) s.twin = t.name_ar || t.name; });
  const card = s => {
    const ar = s.name_ar || (isAr(s.name) ? s.name : ""), en = s.name && !isAr(s.name) && s.name !== ar ? s.name : "";
    return '<div class="sib-k' + (s.same || s.twin ? " same" : "") + '">' + BAS.avatar({ name: ar || en, photo_path: s.photo_path }) +
      '<div class="sib-i"><button type="button" class="linkbtn sib-n" data-sopen="' + s.id + '"><b dir="auto">' + esc(ar || en) + "</b></button>" + (ar && en ? '<small dir="ltr">' + esc(en) + "</small>" : "") +
      '<div class="sib-m"><span class="chip">' + esc(s.stage) + "</span>" + (s.role === "kada" ? '<span class="chip">' + esc(T("A kad")) + "</span>" : "") + (age(s.birthday) ? '<span class="chip">🎂 ' + esc(age(s.birthday)) + "</span>" : "") + '<span class="mut">' + esc(WHY[s.why] || "") + "</span></div>" +
      (s.same ? '<div class="sib-w">⚠️ ' + esc(T("Same birthday in another stage: is this the same child entered twice?")) + "</div>" :
        s.twin ? '<div class="sib-w">⚠️ ' + esc(T("Same birthday as")) + ' <bdi dir="auto">' + esc(s.twin) + "</bdi> " + esc(T("in another stage: the same child entered twice?")) + "</div>" : "") + "</div>" +
      (o.edit ? '<button type="button" class="linkbtn sib-x" data-sun="' + s.id + '" title="' + esc(T("Not a sibling")) + '">✕</button>' : "") + "</div>";
  };
  el.innerHTML = '<div class="sib-h"><b>👨‍👩‍👧 ' + esc(T("Siblings")) + "</b>" + (L.length ? ' <small class="mut">(' + L.length + ")</small>" : ' <small class="mut">' + esc(T("none found")) + "</small>") +
      (o.edit ? ' <button type="button" class="btn line sm" data-sadd>+ ' + esc(T("Link a sibling")) + "</button>" : "") + "</div>" +
    (L.length ? '<div class="sib-g">' + L.map(card).join("") + "</div>" : "") +
    (o.edit ? '<div class="sib-find" hidden><input type="search" placeholder="' + esc(T("Type a name…")) + '"><div class="sib-res"></div></div>' : "");
  BAS.fillAvatars(el);
  el.hidden = false;
  el.querySelectorAll("[data-sopen]").forEach(b => b.onclick = () => { const s = L.find(x => x.id === Number(b.dataset.sopen)); if (!(o.open && s.open && o.open(s.id) !== false)) BAS.toast(s.name + " · " + s.stage); });
  const set = async (b, link) => { const r = await supabaseClient.rpc("set_sibling", { p_a: id, p_b: b, p_link: link }); if (r.error) return BAS.toast(BAS.errText(r.error), "err"); BAS.toast(T("Saved ✓")); BAS.siblingsBox(el, id, o); };
  el.querySelectorAll("[data-sun]").forEach(b => b.onclick = async () => { if (await BAS.ask("Not brother or sister? They won't show here any more.")) set(Number(b.dataset.sun), false); });
  const add = el.querySelector("[data-sadd]"); if (!add) return;
  const box = el.querySelector(".sib-find"), inp = box.querySelector("input"), res = box.querySelector(".sib-res");
  add.onclick = () => { box.hidden = !box.hidden; if (!box.hidden) inp.focus(); };
  let t; inp.oninput = () => { clearTimeout(t); t = setTimeout(async () => {
    const r = await supabaseClient.rpc("find_scout", { p_q: inp.value }); const F = (r.data || []).filter(x => x.id !== id && !L.some(s => s.id === x.id));
    res.innerHTML = F.map(x => '<button type="button" class="btn line sm" data-spick="' + x.id + '">' + esc(x.name_ar || x.name) + ' <small class="mut">' + esc(x.stage) + (x.role === "kada" ? " · " + esc(T("A kad")) : "") + "</small></button>").join("") || (inp.value.trim().length > 1 ? '<span class="mut">' + esc(T("No one found")) + "</span>" : "");
    res.querySelectorAll("[data-spick]").forEach(b => b.onclick = () => set(Number(b.dataset.spick), true));
  }, 300); };
};

// "1 scout" / "3 scouts" (Arabic: the singular after 1 and from 11 up, the plural from 2 to 10)
BAS.plural = function (n, one, many) {
  const ar = BAS.lang === "ar", useOne = ar ? (n === 1 || n === 0 || n >= 11) : n === 1;
  return n + " " + (BAS.tr ? BAS.tr(useOne ? one : many) : useOne ? one : many);
};

// 📥 save my stage for use without internet: opens Home, Attendance and the افتقاد quietly so each one saves its data on this phone
BAS.prepOffline = async function (btn, quiet) {
  if (navigator.onLine === false) return quiet ? null : BAS.toast(BAS.tr("You need internet to save it."), "err");
  if (this._prepping) return; this._prepping = true;
  const old = btn ? btn.textContent : ""; if (btn) { btn.disabled = true; btn.textContent = "⏳ " + BAS.tr("Saving…"); }
  const sec = this.profile && this.profile.section_id, t0 = Date.now();
  const open = (url, ready) => new Promise(ok => {
    const f = document.createElement("iframe"); f.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;bottom:0"; f.src = url; document.body.appendChild(f);
    let n = 0; const iv = setInterval(() => { n++; if (ready() || n > 40) { clearInterval(iv); setTimeout(() => { f.remove(); ok(ready()); }, 300); } }, 500);
  });
  const fresh = k => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return !!v && (v.at || 0) >= t0; } catch (e) { return false; } };
  const ok1 = await open("home.html", () => fresh("bas-home"));
  const ok2 = sec ? await open("attendance.html#take", () => fresh("bas-att-" + sec)) : true;
  if (sec) await open("attendance.html#eft", () => Object.keys(localStorage).some(k => k.startsWith("bas-eft-") && fresh(k)));
  try { localStorage.setItem("bas-prep", String(Date.now())); } catch (e) {}
  this._prepping = false;
  if (btn) { btn.disabled = false; btn.textContent = old; }
  if (quiet) return;
  BAS.toast(ok1 && ok2 ? "📥 " + BAS.tr("Saved on this phone. BAS will work with no internet.") : BAS.tr("Saved, but part of it didn't finish. Try again."), ok1 && ok2 ? "" : "err");
};

// BAS keeps itself ready for no internet: a few seconds after it opens (with internet), it quietly saves
// Home, the stage's list and the افتقاد on this device. At most once every 3 hours, never inside the hidden copies it opens.
// ---------- 📲 put BAS on the home screen ----------
// Android/Chrome/Edge/Samsung give us a ready "install" prompt; iPhone needs Share → Add to Home Screen by hand.
BAS._bip = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); BAS._bip = e; });
window.addEventListener("appinstalled", () => { BAS._bip = null; const b = document.getElementById("instBar"); if (b) b.remove(); try { localStorage.setItem("basInstalled", "1"); } catch (e) {} });
BAS.installKind = function () {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return /CriOS|FxiOS|EdgiOS/.test(ua) ? "ios-other" : "ios";
  if (/Android/i.test(ua)) return /SamsungBrowser/.test(ua) ? "samsung" : "android";
  return "desktop";
};
BAS.installNow = async function () {
  if (this._bip) {
    const e = this._bip; this._bip = null; e.prompt();
    const r = await e.userChoice.catch(() => null);
    if (r && r.outcome === "accepted") { const b = document.getElementById("instBar"); if (b) b.remove(); }
    return;
  }
  this.installSteps();
};
BAS.installSteps = function () {
  const T = x => this.esc(this.tr ? this.tr(x) : x), k = this.installKind();
  const S = {
    ios: ["Open this page in Safari.", "Tap the Share button (the square with an arrow ⬆️) at the bottom.", "Scroll and tap “Add to Home Screen”, then “Add”.", "Open BAS from the new icon on your home screen."],
    "ios-other": ["On iPhone this only works from Safari: copy the link and open it in Safari.", "Tap the Share button (⬆️), then “Add to Home Screen”, then “Add”."],
    android: ["Tap the ⋮ menu at the top of Chrome.", "Tap “Install app” (or “Add to Home screen” → “Install”).", "Wait a moment: the BAS icon appears on your home screen."],
    samsung: ["Tap the ☰ menu at the bottom.", "Tap “Add page to” → “Home screen”."],
    desktop: ["In Chrome or Edge, click the install icon at the right of the address bar (a screen with an arrow).", "Or open the ⋮ menu → “Install BAS”."]
  }[k];
  const o = document.createElement("div"); o.className = "overlay bas-ask";
  o.innerHTML = '<div class="sheet" style="max-width:440px"><h2>📲 ' + T("Put BAS on your home screen") + '</h2><p class="meta">' + T("It opens like an app, works without internet and can send notifications.") + "</p><ol class=\"inst-ol\">" +
    S.map(x => "<li>" + T(x) + "</li>").join("") + '</ol><div class="actions"><button class="btn gold" id="instOk">' + T("OK") + "</button></div></div>";
  document.body.appendChild(o); o.hidden = false;
  o.onclick = e => { if (e.target === o || e.target.id === "instOk") o.remove(); };
};
// a small card at the bottom for people still using the link in the browser (once every 2 weeks if they say "Later")
BAS.installBanner = function () {
  if (this.isStandalone() || document.getElementById("instBar") || /auth|register|reset-password|svc-form/.test(location.pathname)) return;
  let later = 0; try { later = Number(localStorage.getItem("basInstLater") || 0); } catch (e) {}
  if (Date.now() - later < 14 * 864e5) return;
  setTimeout(() => {
    if (this.isStandalone() || document.getElementById("instBar")) return;
    const k = this.installKind();
    if (k === "desktop" && !this._bip) return;   // on a computer only when the browser can install it in one tap
    const T = x => this.esc(this.tr ? this.tr(x) : x), b = document.createElement("div"); b.id = "instBar"; b.className = "inst-bar";
    b.innerHTML = '<img src="logo-gold.png" alt=""><div><b>' + T("Get the BAS app") + "</b><small>" + T("Faster, works offline, with notifications.") + '</small></div><button class="btn gold sm" id="instGo">' +
      T(this._bip ? "Install" : "How?") + '</button><button class="linkbtn" id="instLater" aria-label="Later">✕</button>';
    document.body.appendChild(b);
    b.querySelector("#instGo").onclick = () => this.installNow();
    b.querySelector("#instLater").onclick = () => { try { localStorage.setItem("basInstLater", String(Date.now())); } catch (e) {} b.remove(); };
  }, 5000);
};
// the "Install the app" menu entry opens the install, not the help page
document.addEventListener("click", e => {
  const a = e.target.closest && e.target.closest('a[data-mk="install"]');
  if (!a) return; e.preventDefault(); const bg = document.getElementById("drawerBg"); if (bg) bg.click(); BAS.installNow();
}, true);
BAS.autoPrep = function () {
  try {
    if (window.top !== window || !this.profile || !this.profile.section_id || this.offline || navigator.onLine === false) return;
    if (navigator.connection && navigator.connection.saveData) return;   // the phone is saving data: don't
    if (Date.now() - Number(localStorage.getItem("bas-prep") || 0) < 3 * 3600e3) return;
    const go = () => this.prepOffline(null, true);
    setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 10000 }) : go()), 8000);
  } catch (e) {}
};

// the small "📥 save for offline" line used on Home and in Attendance
BAS.prepLine = function () {
  const at = Number(localStorage.getItem("bas-prep") || 0);
  return '<div class="prep"><button type="button" class="btn line sm" data-prep>📥 ' + this.esc(this.tr("Save for use without internet")) + "</button><small>" +
    this.esc(at ? this.tr("Last saved") + " " + this.fmtDateTime(new Date(at).toISOString()) : this.tr("Before a trip or anywhere with weak signal")) + "</small></div>";
};
BAS.bindPrep = function (root) { (root || document).querySelectorAll("[data-prep]").forEach(b => b.onclick = async () => { await BAS.prepOffline(b); const l = b.closest(".prep"); if (l) l.outerHTML = BAS.prepLine(); BAS.bindPrep(root); }); };

// ---------- notes about a scout, each with who can see it ----------
BAS.NOTE_LEVELS = [[1, "👥", "Everyone in the stage"], [2, "⭐", "Their tali3a's leaders + the stage's 4 leaders"], [3, "🔒", "The stage's 4 leaders only"], [4, "🔐", "قائد المرحلة only"], [5, "🧭", "القائد العام and المساعدين only"]];
BAS.noteLevelSel = function (id, v) {
  return '<select id="' + id + '" class="note-lv">' + this.NOTE_LEVELS.map(l => '<option value="' + l[0] + '"' + (l[0] === Number(v) ? " selected" : "") + ">" + l[1] + " " + this.esc(this.tr(l[2])) + "</option>").join("") + "</select>";
};
// an item's variants: colours (glitter, ribbons) or kinds (شومة: normal, burnt, small). The word follows the names.
BAS.COLOUR_RE = /^(light |dark |فاتح |غامق )?(red|blue|green|yellow|black|white|brown|pink|purple|orange|grey|gray|gold|golden|silver|navy|beige|violet|turquoise|mixed|أحمر|احمر|حمرا|أزرق|ازرق|زرقا|أخضر|اخضر|خضرا|أصفر|اصفر|صفرا|أسود|اسود|سودا|أبيض|ابيض|بيضا|بني|بمبي|وردي|بنفسجي|موف|برتقالي|رمادي|رصاصي|دهبي|ذهبي|فضي|كحلي|بيج|ملون)( فاتح| غامق| light| dark)?$/i;
BAS.varWord = function (x, form) {
  const vars = Array.isArray(x) ? x : (x && x.variants) || [];
  const col = vars.length > 0 && vars.every(v => this.COLOUR_RE.test(String(v.name || "").trim()));
  const W = { one: ["Colour", "Kind"], many: ["colours", "kinds"], Many: ["Colours", "Kinds"], all: ["All colours", "All kinds"] }[form || "one"];
  return W[col ? 0 : 1];
};
// ---------- 📍 is the place free? (meeting plans + warehouse requests) ----------
// o = { date, from, until, place, section, service, plan, res, mixed, end }. The database decides with its own rules;
// names it can't compare are sent (only the names) to the AI once, and the answer is kept for everyone.
BAS.placeCheck = async function (o) {
  const args = { p_date: o.date, p_from: o.from || "", p_until: o.until || null, p_place: o.place || "", p_section: o.section || null, p_service: o.service || null,
    p_plan: o.plan || null, p_res: o.res || null, p_mixed: o.mixed || [], p_end_date: o.end || null };
  if (!o.date || !String(o.place || "").trim() || !navigator.onLine) return { clash: [], unsure: false };
  let { data, error } = await supabaseClient.rpc("place_check", args);
  if (error || !data) return { clash: [], unsure: false };
  if (!data.clash.length && data.ask.length) {
    try {
      const { data: ss } = await supabaseClient.auth.getSession();
      const r = await fetch("/api/place", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + (ss.session && ss.session.access_token) }, body: JSON.stringify({ place: o.place, others: data.ask }) });
      if (r.ok) { const again = await supabaseClient.rpc("place_check", args); if (!again.error && again.data) data = again.data; }
      else return { clash: data.clash, unsure: true };
    } catch (e) { return { clash: data.clash, unsure: true }; }
  }
  return { clash: data.clash || [], unsure: false };
};
BAS.placeMsg = function (c) {
  const T = x => (this.tr ? this.tr(x) : x), hm = m => { m = Math.min(Number(m), 1439); return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
  return "⚠️ " + T("This place is taken") + ": «" + c.place + "» · " + c.who + " · " + this.fmtDate(c.date, true) + " " + this.time(hm(c.from)) + " – " + this.time(hm(c.to)) + ". " + T("Choose another place or another time.");
};
// live check while typing: el = the message box, get() returns the o above; returns a function that re-checks
BAS.placeWatch = function (el, get) {
  let tm = null, seq = 0;
  const run = async () => {
    const my = ++seq, o = get(); if (!o) { el.hidden = true; el._clash = null; return null; }
    el.hidden = false; el.className = "msg"; el.textContent = "⏳ " + (this.tr ? this.tr("Checking the place…") : "Checking the place…");
    const r = await this.placeCheck(o); if (my !== seq) return r;
    el._clash = r.clash.length ? r.clash[0] : null;
    if (r.clash.length) { el.className = "msg err"; el.textContent = this.placeMsg(r.clash[0]); }
    else if (r.unsure) { el.className = "msg warn"; el.textContent = "ℹ️ " + this.tr("Couldn't compare the place with the other bookings right now. It will be checked again when you save."); }
    else el.hidden = true;
    return r;
  };
  const later = () => { clearTimeout(tm); tm = setTimeout(run, 700); };
  later.now = run;
  return later;
};
// the warehouse categories in the order the warehouse team chose (new ones go at the end)
BAS.catSort = function (list) {
  const ord = (this.settings && this.settings.cat_order) || [];
  return list.slice().sort((a, b) => { const x = ord.indexOf(a), y = ord.indexOf(b); return (x < 0 ? 1e6 : x) - (y < 0 ? 1e6 : y) || list.indexOf(a) - list.indexOf(b); });
};
// note categories (their names are in Settings, and القائد العام / المساعدين / the warehouse team can change them)
BAS.NOTE_CATS0 = [{ k: "med", icon: "🩺", name: "صحي" }, { k: "fam", icon: "👪", name: "ظروف عائلية / اجتماعية" }, { k: "beh", icon: "🧠", name: "سلوك وطريقة التعامل" }, { k: "sch", icon: "📚", name: "دراسة" }, { k: "oth", icon: "📝", name: "تاني" }];
BAS.noteCats = function () { const c = this.settings && this.settings.note_cats; return Array.isArray(c) && c.length ? c : this.NOTE_CATS0; };
BAS.noteCat = function (k) { const L = this.noteCats(); return L.find(c => c.k === k) || L.find(c => c.k === "oth") || L[L.length - 1]; };
BAS.noteCatSel = function (id, v) {
  return '<select id="' + id + '" class="note-cat">' + this.noteCats().map(c => '<option value="' + this.esc(c.k) + '"' + (c.k === (v || "oth") ? " selected" : "") + ">" + this.esc(c.icon + " " + c.name) + "</option>").join("") + "</select>";
};
BAS.canNoteCats = function () { return this.isAdmin() || !!this.groupRole(); };
// the sheet to rename the categories, change their icons, add or remove one (📝 "other" stays)
BAS.noteCatsEditor = function (done) {
  const T = x => this.tr(x), esc = this.esc, o = document.createElement("div"); o.className = "overlay"; o.style.zIndex = 300;
  let L = this.noteCats().map(c => Object.assign({}, c));
  const row = (c, i) => '<div class="nc-row" data-i="' + i + '"><input class="nc-ic" maxlength="4" value="' + esc(c.icon) + '" aria-label="Icon"><input class="nc-nm" maxlength="60" dir="auto" value="' + esc(c.name) + '">' +
    (c.k === "oth" ? '<span class="nc-x"></span>' : '<button type="button" class="linkbtn nc-x" data-rm="' + i + '" title="' + esc(T("Remove")) + '">✕</button>') + "</div>";
  const paint = () => {
    o.innerHTML = '<div class="sheet" style="max-width:460px"><h2>🏷 ' + esc(T("Note categories")) + '</h2><p class="meta">' + esc(T("Change the names and icons. Notes in a removed category go to the last one (other).")) + "</p>" +
      L.map(row).join("") + '<button type="button" class="btn line sm" id="ncAdd">+ ' + esc(T("Add a category")) + "</button>" +
      '<div class="actions"><button class="btn gold" id="ncOk">' + esc(T("Save")) + '</button><button class="btn line" id="ncNo">' + esc(T("Cancel")) + "</button></div></div>";
    const read = () => o.querySelectorAll(".nc-row").forEach(r => { const c = L[Number(r.dataset.i)]; c.icon = r.querySelector(".nc-ic").value.trim(); c.name = r.querySelector(".nc-nm").value.trim(); });
    o.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { read(); L.splice(Number(b.dataset.rm), 1); paint(); });
    o.querySelector("#ncAdd").onclick = () => { read(); let k; do { k = "c" + Math.random().toString(36).slice(2, 7); } while (L.some(c => c.k === k)); const oth = L.findIndex(c => c.k === "oth"); L.splice(oth < 0 ? L.length : oth, 0, { k, icon: "🏷", name: "" }); paint(); const n = o.querySelectorAll(".nc-nm"); n[Math.max(0, oth)] && n[Math.max(0, oth)].focus(); };
    o.querySelector("#ncNo").onclick = () => o.remove();
    o.querySelector("#ncOk").onclick = async () => {
      read(); if (L.some(c => !c.name)) return this.toast(T("Every category needs a name."), "err");
      const { error } = await supabaseClient.rpc("set_note_cats", { p: L }); if (error) return this.toast(this.errText(error), "err");
      if (this.settings) this.settings.note_cats = L; this.toast(T("Saved ✓")); o.remove(); if (done) done();
    };
  };
  paint(); document.body.appendChild(o); o.hidden = false;
};
// BAS.notesBox(el, rosterId): the notes this person may see, and a box to add one
BAS.notesBox = async function (el, id) {
  if (!el) return; const T = x => this.tr(x), esc = this.esc;
  const { data, error } = await supabaseClient.rpc("person_notes_get", { p_roster: id });
  if (error) { el.hidden = true; return; }
  const L = data || [], lv = n => this.NOTE_LEVELS.find(l => l[0] === n) || this.NOTE_LEVELS[0], ct = n => this.noteCat(n.cat);
  const used = [...new Set(L.map(n => ct(n).k))], F = el._f && used.indexOf(el._f) >= 0 ? el._f : "";
  el.hidden = false;
  el.innerHTML = '<div class="nb-h"><b>📝 ' + esc(T("Notes")) + "</b>" + (L.length ? " <small class=\"mut\">(" + L.length + ")</small>" : "") +
      (used.length > 1 ? '<span class="nb-fl"><button type="button" class="nb-f' + (!F ? " on" : "") + '" data-nf="">' + esc(T("All")) + "</button>" + used.map(k => { const c = this.noteCat(k); return '<button type="button" class="nb-f' + (F === k ? " on" : "") + '" data-nf="' + esc(k) + '">' + esc(c.icon + " " + c.name) + " (" + L.filter(n => ct(n).k === k).length + ")</button>"; }).join("") + "</span>" : "") + "</div>" +
    L.filter(n => !F || ct(n).k === F).map(n => '<div class="nb-n" data-nid="' + n.id + '"><div class="nb-top"><span class="nb-cat">' + esc(ct(n).icon + " " + ct(n).name) + '</span><span class="nb-lv" title="' + esc(T("Who can see it")) + '">' + lv(n.level)[1] + " " + esc(T(lv(n.level)[2])) + "</span>" +
      (n.source === "parents" ? '<span class="pill low">' + esc(T("From the parents")) + "</span>" : "") + "</div>" +
      '<div class="nb-b" dir="auto">' + esc(n.body) + '</div><small class="mut">' + esc(n.by_name || "") + " · " + esc(this.fmtDateTime(n.at)) + "</small>" +
      (n.can_edit ? '<div class="nb-ed"><button type="button" class="linkbtn" data-ned>✏️ ' + esc(T("Edit")) + '</button><button type="button" class="linkbtn" data-nsp>✂️ ' + esc(T("Split")) + '</button><button type="button" class="linkbtn" data-ndel>🗑 ' + esc(T("Delete")) + "</button></div>" : "") + "</div>").join("") +
    '<details class="nb-add"><summary>+ ' + esc(T("Add a note")) + '</summary><textarea id="nbT" rows="3" dir="auto" placeholder="' + esc(T("What should the kada know about them?")) + '"></textarea>' +
      '<div class="grid2"><div class="field"><label>' + esc(T("Kind of note")) + "</label>" + this.noteCatSel("nbC", F || "oth") + '</div><div class="field"><label>' + esc(T("Who can see it")) + "</label>" + this.noteLevelSel("nbL", 1) + "</div></div>" +
      (this.canNoteCats() ? '<button type="button" class="linkbtn" id="nbCats">🏷 ' + esc(T("Change the categories")) + "</button> " : "") + '<button type="button" class="btn gold sm" id="nbGo">' + esc(T("Save")) + "</button></details>";
  const again = () => this.notesBox(el, id);
  el.querySelectorAll("[data-nf]").forEach(b => b.onclick = () => { el._f = b.dataset.nf; again(); });
  if (el.querySelector("#nbCats")) el.querySelector("#nbCats").onclick = () => this.noteCatsEditor(again);
  el.querySelector("#nbGo").onclick = async () => {
    const t = el.querySelector("#nbT").value.trim(); if (!t) return;
    const r = await supabaseClient.rpc("person_note_save", { p_id: null, p_roster: id, p_body: t, p_level: Number(el.querySelector("#nbL").value), p_cat: el.querySelector("#nbC").value });
    if (r.error) return this.toast(this.errText(r.error), "err"); this.toast(T("Saved ✓")); again();
  };
  el.querySelectorAll("[data-nid]").forEach(box => {
    const n = L.find(x => x.id === Number(box.dataset.nid)), ed = box.querySelector("[data-ned]"), del = box.querySelector("[data-ndel]");
    if (ed) ed.onclick = () => {
      box.querySelector(".nb-b").outerHTML = '<textarea class="nb-et" rows="3" dir="auto">' + esc(n.body) + "</textarea>" + this.noteCatSel("nbK" + n.id, ct(n).k).replace("<select", '<select style="margin-top:6px"') + this.noteLevelSel("nbE" + n.id, n.level).replace("<select", '<select style="margin-top:6px"');
      ed.outerHTML = '<button type="button" class="btn ok sm" data-nsv>' + esc(T("Save")) + "</button>";
      box.querySelector("[data-nsv]").onclick = async () => {
        const r = await supabaseClient.rpc("person_note_save", { p_id: n.id, p_roster: id, p_body: box.querySelector(".nb-et").value, p_level: Number(box.querySelector("#nbE" + n.id).value), p_cat: box.querySelector("#nbK" + n.id).value });
        if (r.error) return this.toast(this.errText(r.error), "err"); this.toast(T("Saved ✓")); again();
      };
    };
    // ✂️ one note → two, each with its own "who can see it" (e.g. part for every leader, part for قائد المرحلة only)
    const sp = box.querySelector("[data-nsp]");
    if (sp) sp.onclick = () => {
      box.querySelector(".nb-ed").remove();
      box.querySelector(".nb-b").outerHTML = '<div class="nb-split"><label>' + esc(T("Part 1 (stays as it is now:")) + " " + lv(n.level)[1] + ")</label>" +
        '<textarea class="nb-p1" rows="3" dir="auto">' + esc(n.body) + "</textarea>" +
        "<label>" + esc(T("Part 2: cut the private part from above and paste it here")) + '</label><textarea class="nb-p2" rows="3" dir="auto"></textarea>' +
        '<div class="grid2"><div class="field"><label>' + esc(T("Who can see part 2")) + "</label>" + this.noteLevelSel("nbS" + n.id, Math.min(5, (n.level || 1) + 2)) + '</div><div class="field"><label>' + esc(T("Kind of note")) + "</label>" + this.noteCatSel("nbSC" + n.id, ct(n).k) + "</div></div>" +
        '<div class="actions" style="margin:6px 0 0"><button type="button" class="btn ok sm" data-nsgo>' + esc(T("Save the two notes")) + '</button><button type="button" class="btn line sm" data-nsx>' + esc(T("Back")) + "</button></div></div>";
      box.querySelector("[data-nsx]").onclick = again;
      box.querySelector("[data-nsgo]").onclick = async () => {
        const a1 = box.querySelector(".nb-p1").value.trim(), a2 = box.querySelector(".nb-p2").value.trim();
        if (!a1 || !a2) return this.toast(T("Write something in both parts."), "err");
        const r = await supabaseClient.rpc("person_note_split", { p_id: n.id, p_keep: a1, p_new: a2, p_new_level: Number(box.querySelector("#nbS" + n.id).value), p_new_cat: box.querySelector("#nbSC" + n.id).value });
        if (r.error) return this.toast(this.errText(r.error), "err"); this.toast(T("Saved ✓")); again();
      };
    };
    if (del) del.onclick = async () => { if (!await BAS.ask(T("Delete this note?"))) return; const r = await supabaseClient.rpc("person_note_delete", { p_id: n.id }); if (r.error) return this.toast(this.errText(r.error), "err"); again(); };
  });
};

// a view-only account sees one line at the top of every page
BAS.viewOnlyNote = function () {
  const main = document.querySelector("main"); if (!main || document.getElementById("voCard")) return;
  const c = document.createElement("div"); c.id = "voCard"; c.className = "msg info";
  c.textContent = "👁 " + BAS.tr("Your account is view only. You can look and chat, but not change anything.");
  const head = main.querySelector(".head"); if (head) head.after(c); else main.prepend(c);
};

// ---------- phones: 11 numbers ----------
// every phone box: Arabic numbers become English, anything that isn't a number goes, at most 11
BAS.normPhone = v => { let d = String(v || "").replace(/[٠-٩]/g, c => "٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/[۰-۹]/g, c => "۰۱۲۳۴۵۶۷۸۹".indexOf(c)).replace(/[^0-9]/g, "");
  if (/^0020/.test(d)) d = "0" + d.slice(4); else if (/^20\d{10}$/.test(d)) d = "0" + d.slice(2); return d; };
if (typeof document !== "undefined") {
  document.addEventListener("input", e => {
    const el = e.target; if (!el || el.tagName !== "INPUT" || el.type !== "tel") return;
    // +20 / 0020 at the start: let them finish typing, then it becomes 0…
    const raw = String(el.value).replace(/[٠-٩]/g, c => "٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/[^0-9]/g, ""), d = BAS.normPhone(el.value).slice(0, /^(00|2)/.test(raw) && raw.length < 12 ? 14 : 11);
    if (d !== el.value) el.value = d;
    el.classList.toggle("bad", d.length > 0 && d.length < 11);
  }, true);
  document.addEventListener("focusin", e => { const el = e.target; if (el && el.tagName === "INPUT" && el.type === "tel") { el.removeAttribute("maxlength"); el.inputMode = "numeric"; } }, true);
}

// ---------- أب الاعتراف: the church's list, or write it ----------
BAS.fathers = () => (BAS.settings && BAS.settings.confession_fathers) || ["Fr. Athanasious", "Fr. Elia Naguib", "Fr. Augustinos", "Fr. Michael Youssef", "Fr. Mina Zaher", "Fr. Raphael"];
BAS.fatherField = (id, v) => {
  const L = BAS.fathers(), other = !!v && L.indexOf(v) < 0;
  return '<select id="' + id + 'S" data-father="' + id + '"><option value="">—</option>' + L.map(n => '<option' + (n === v ? " selected" : "") + ">" + BAS.esc(n) + "</option>").join("") +
    '<option value="__o"' + (other ? " selected" : "") + ">" + BAS.esc(BAS.tr("Someone else (write it)")) + "</option></select>" +
    '<input id="' + id + '" dir="auto" placeholder="' + BAS.esc(BAS.tr("Write the name")) + '" value="' + BAS.esc(v || "") + '"' + (other ? "" : " hidden") + ' style="margin-top:6px">';
};
if (typeof document !== "undefined") document.addEventListener("change", e => {
  const sel = e.target; if (!sel || !sel.dataset || !sel.dataset.father) return;
  const inp = document.getElementById(sel.dataset.father); if (!inp) return;
  if (sel.value === "__o") { inp.hidden = false; inp.value = ""; inp.focus(); } else { inp.hidden = true; inp.value = sel.value; }
}, true);

// ---------- notifications: each person chooses ----------
BAS.NOTIF = [["requests", "📦 Their stage's requests (ready, return date, late)"], ["meetings", "📅 Kada meetings, تحضير and meeting plans"], ["scouts", "🧒 Scouts (birthdays, absences, 3arif)"],
  ["news", "📣 Announcements"], ["messages", "💬 Messages"], ["team", "🧰 Warehouse work (new requests, accounts, stock)", true], ["activity", "📝 Everything people do on the site (it's all in Team › Log)", true]];
// p: the profile; off: its notif_off; admin: show the warehouse kinds
BAS.notifBoxes = (off, admin) => BAS.NOTIF.filter(n => !n[2] || admin).map(n => '<label class="pick" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-nf="' + n[0] + '"' + ((off || ["activity"]).indexOf(n[0]) < 0 ? " checked" : "") + "> " + BAS.esc(BAS.tr(n[1])) + "</label>").join("");
BAS.notifRead = el => BAS.NOTIF.map(n => n[0]).filter(k => { const c = el.querySelector('[data-nf="' + k + '"]'); return c ? !c.checked : k === "activity"; });

// ---------- delete forever: fingerprint / Face ID on this phone, or the code ----------
// The code stops mistakes. After the code works once on a phone, it can be kept behind the phone's fingerprint.
BAS.askCode = async function (msg) {
  const saved = (() => { try { return JSON.parse(localStorage.getItem("bas-fp") || "null"); } catch (e) { return null; } })();
  if (saved && window.PublicKeyCredential && navigator.credentials) {
    try {
      const ch = crypto.getRandomValues(new Uint8Array(32)), id = Uint8Array.from(atob(saved.cred), c => c.charCodeAt(0));
      await navigator.credentials.get({ publicKey: { challenge: ch, allowCredentials: [{ type: "public-key", id }], userVerification: "required", timeout: 60000 } });
      return saved.code;
    } catch (e) { /* cancelled or not available: fall back to the code */ }
  }
  const code = prompt(msg + "\n\n" + BAS.tr("Type the code to confirm."));
  if (code) BAS._lastCode = code.trim();
  return code;
};
// call after the server accepted the code: offer the fingerprint for next time
BAS.codeWorked = async function () {
  const code = BAS._lastCode; BAS._lastCode = null;
  if (!code || !window.PublicKeyCredential || !navigator.credentials) return;
  try { if (localStorage.getItem("bas-fp")) return; } catch (e) { return; }
  try { if (!(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())) return; } catch (e) { return; }
  if (!await BAS.ask(BAS.tr("Use your fingerprint / Face ID on this phone next time instead of typing the code?"))) return;
  try {
    const c = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: "BAS" },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: (this.profile && this.profile.full_name) || "BAS", displayName: (this.profile && this.profile.full_name) || "BAS" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" }, timeout: 60000 } });
    localStorage.setItem("bas-fp", JSON.stringify({ cred: btoa(String.fromCharCode(...new Uint8Array(c.rawId))), code }));
    this.toast("👆 " + this.tr("Done. Next time it asks for your fingerprint."));
  } catch (e) {}
};

// ---------- Registration details: the form sent to the parents' groups (filled in Group records by the warehouse team) ----------
(function () {
const REG = [
  ["h", "The scout"], ["name_ar", "Arabic name"], ["phone", "Scout's phone (if they have one)", "tel"], ["school", "School"], ["address", "Address", "area"], ["school_year", "School year", "year"], ["birthday", "Birthday", "date"], ["national_id", "National ID", "nid"], ["works", "Do they work?", "yn"], ["job", "Their work"],
  ["h", "Father"], ["father_name", "Father's full name"], ["father_name_en", "Father's name in English"], ["father_job", "Father's job"], ["father_phone", "Father's phone", "tel"], ["father_call_ok", "OK to call the father? (busy most of the time → No)", "yn"], ["call_first", "Who to call first?", "cf"], ["father_national_id", "Father's national ID", "nid"],
  ["h", "Mother"], ["mother_name", "Mother's full name"], ["mother_name_en", "Mother's name in English"], ["mother_works", "Does the mother work?", "yn"], ["mother_job", "Mother's job"], ["mother_phone", "Mother's phone", "tel"], ["mother_national_id", "Mother's national ID", "nid"],
  ["h", "Other"], ["joined_on", "Joined the scouts on (if known)", "date"], ["notes", "Notes on dealing with the scout", "area"], ["confession_father", "Confession father", "father"],
  ["h", "Papers"], ["photo_path", "A recent face photo (4×6, white background is fine)", "file"], ["birth_cert_path", "Birth certificate", "file"], ["id_front_path", "ID card: front", "file"], ["id_back_path", "ID card: back", "file"]];
function shrinkTo(file, max, q) {
  return new Promise((ok, bad) => {
    const rd = new FileReader(), img = new Image();
    rd.onload = () => { img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(b => b ? ok(b) : bad(new Error("That file is not a photo.")), "image/jpeg", q || 0.85);
    }; img.onerror = () => bad(new Error("That file is not a photo.")); img.src = rd.result; };
    rd.readAsDataURL(file);
  });
}
const AR_D = t => String(t || "").replace(/[٠-٩]/g, c => "٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/[۰-۹]/g, c => "۰۱۲۳۴۵۶۷۸۹".indexOf(c));
const AR_N = t => AR_D(t).replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
const PP_LABELS = [   // checked in this order, so "الرقم القومي للأب" wins over "الرقم القومي"
  ["father_national_id", /^الرقم القومي للاب/], ["mother_national_id", /^الرقم القومي للام/], ["national_id", /^الرقم القومي/],
  ["father_name", /^اسم الاب/], ["mother_name", /^اسم الام/], ["names", /^اسم الكشاف/],
  ["father_job", /^مهنه الاب/], ["mother_job", /^مهنه الام/], ["father_phone", /^رقم الاب/], ["mother_phone", /^رقم الام/], ["phone", /^رقم الكشاف/],
  ["father_call_ok", /^\(?يحبذ الاتصال/], ["school", /^المدرسه/], ["address", /^العنوان/], ["school_year", /^السنه الدراسيه/], ["birthday", /^تاريخ الميلاد/],
  ["joined_on", /^تاريخ الالتحاق/], ["notes", /^ملاحظات/], ["confession_father", /^اب الاعتراف/], ["_end", /^برجاء ارسال|^صوره حديثه/]];
const AR_MON = ["يناير", "فبراير", "مارس", "ابريل", "مايو", "يونيو", "يوليو", "اغسطس", "سبتمبر", "اكتوبر", "نوفمبر", "ديسمبر"];
function ppDate(v) {
  const t = AR_N(v).toLowerCase(); let m;
  if ((m = t.match(/(\d{4})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})/))) return m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");
  if ((m = t.match(/(\d{1,2})\s*[\/\-.\\]\s*(\d{1,2})\s*[\/\-.\\]\s*(\d{2,4})/))) { let y = m[3]; if (y.length === 2) y = (Number(y) > 40 ? "19" : "20") + y; return y + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0"); }
  const mi = AR_MON.findIndex(x => t.includes(x));
  if (mi >= 0 && (m = t.match(/(\d{1,2})\D+(\d{4})/))) return m[2] + "-" + String(mi + 1).padStart(2, "0") + "-" + m[1].padStart(2, "0");
  if ((m = t.match(/^\s*(\d{4})\s*$/))) return "";
  return "";
}
function ppYear(v) {
  const t = AR_N(v).toLowerCase().replace(/\s+/g, " ");
  if (/kg ?1|كي جي ?1|حضانه ?1/.test(t)) return "KG1"; if (/kg ?2|كي جي ?2|حضانه ?2/.test(t)) return "KG2";
  if (/خريج|بيشتغل|يعمل/.test(t)) return "خريج";
  const W = [[1, /\b1\b|اول|الاولي/], [2, /\b2\b|ثاني|تاني|الثانيه|تانيه/], [3, /\b3\b|ثالث|تالت|ثالثه|تالته/], [4, /\b4\b|رابع|رابعه/], [5, /\b5\b|خامس|خامسه/], [6, /\b6\b|سادس|سادسه|ساتت/]];
  const n = (W.find(w => w[1].test(t.replace(/(ابتدائي|اعدادي|ثانوي|جامعه|كليه)/g, " "))) || [])[0];
  if (!n) return "";
  if (/ابتدائ/.test(t)) return n + " ابتدائي"; if (/اعداد/.test(t)) return n <= 3 ? n + " إعدادي" : ""; if (/ثانو/.test(t)) return n <= 3 ? n + " ثانوي" : "";
  if (/جامع|كليه/.test(t)) return n <= 5 ? "جامعة " + n : "";
  return "";
}
const FR_AR = [["اثناسيوس", "Athanas"], ["ايليا", "Elia"], ["اغسطينوس", "Augustin"], ["ميخائيل", "Michael"], ["مايكل", "Michael"], ["مينا", "Mina"], ["رافائيل", "Raphael"]];
function ppFather(v) {
  const t = AR_N(v), L = BAS.fathers();
  for (const [a, e] of FR_AR) if (t.includes(a) || new RegExp(e, "i").test(v)) { const hit = L.find(n => new RegExp(e, "i").test(n)); if (hit) return hit; }
  return String(v).trim();
}
// Arabic part / English part of "اسم الكشاف" (written in both)
const ppAr = v => (String(v).match(/[؀-ۿ][؀-ۿ\s]*[؀-ۿ]/g) || []).sort((a, b) => b.length - a.length)[0] || "";
const ppEn = v => (String(v).match(/[A-Za-z][A-Za-z\s.'-]*[A-Za-z]/g) || []).sort((a, b) => b.length - a.length)[0] || "";
function parseParents(text) {
  const raw = {}; let cur = null;
  for (let line of String(text || "").replace(/\*/g, "").split(/\r?\n/)) {
    const n = AR_N(line.trim()), lab = PP_LABELS.find(l => l[1].test(n));
    if (lab) {
      if (lab[0] === "_end") { cur = null; continue; }
      cur = lab[0]; raw[cur] = raw[cur] || [];
      const i = line.indexOf("/"); if (i >= 0 && lab[0] !== "father_call_ok") raw[cur].push(line.slice(i + 1));
      continue;
    }
    if (cur && line.trim()) raw[cur].push(line);
  }
  const out = {}, j = k => (raw[k] || []).join(" ").replace(/\s+/g, " ").trim();
  if (j("names")) { const a = ppAr(j("names")).trim(), e = ppEn(j("names")).trim(); if (a) out.name_ar = a; if (e) out.name = e; }
  ["father_name", "mother_name"].forEach(k => { const v = j(k); if (!v) return; const a = ppAr(v).trim(), e = ppEn(v).trim(); out[k] = a || v; if (a && e) out[k + "_en"] = e; });
  ["school", "address", "father_job", "mother_job", "notes"].forEach(k => { const v = j(k); if (v && !/^(لا|لا يوجد|لايوجد|-|—|no|none)$/i.test(AR_N(v))) out[k] = v; });
  ["national_id", "father_national_id", "mother_national_id"].forEach(k => { const v = AR_D(j(k)).replace(/\D/g, ""); if (v) out[k] = v; });
  ["phone", "father_phone", "mother_phone"].forEach(k => { const v = BAS.normPhone(j(k)); if (v.length === 11) out[k] = v; });
  ["birthday", "joined_on"].forEach(k => { const v = ppDate(j(k)); if (v) out[k] = v; });
  if (out.mother_job) out.mother_works = "true";
  if (out.job) out.works = "true";
  const y = ppYear(j("school_year")); if (y) out.school_year = y;
  const c = AR_N(j("father_call_ok")).toLowerCase();
  if (/^(نعم|اه|ايوه|ايوا|yes|ok|ممكن)/.test(c)) out.father_call_ok = "true"; else if (/^(لا|لأ|no|مش)/.test(c)) out.father_call_ok = "false";
  const cf = j("confession_father"); if (cf && !/^(لا|لا يوجد|-)$/.test(AR_N(cf))) out.confession_father = ppFather(cf);
  return out;
}
BAS.REG = REG; BAS.shrinkTo = shrinkTo; BAS.parseParents = parseParents; BAS.ppFather = ppFather;
})();

// ---------- the home-screen icon: navy (default), white or navy with a gold frame; the name is always BAS ----------
BAS.appIcon = function (v) {
  try { if (v) localStorage.setItem("basIcon", v); v = localStorage.getItem("basIcon") || "navy"; } catch (e) { v = "navy"; }
  if (["navy", "white", "gold"].indexOf(v) < 0) v = "navy";
  const x = v === "navy" ? "" : "-" + v, a = document.querySelector('link[rel="apple-touch-icon"]'), m = document.querySelector('link[rel="manifest"]');
  if (a) a.href = "apple-touch-icon" + x + ".png";
  if (m) m.href = "manifest" + x + ".json";
  return v;
};
BAS.appIcon();

// tap a photo: see it big; tap anywhere (or Back / Esc) to close
BAS.viewPhoto = function (src) {
  const v = document.createElement("div"); v.className = "photo-view"; v.innerHTML = '<img src="' + this.esc(src) + '" alt=""><b aria-label="Close">×</b>';
  const close = () => { v.remove(); document.removeEventListener("keydown", key); };
  const key = e => { if (e.key === "Escape") close(); };
  v.onclick = close; document.addEventListener("keydown", key); document.body.appendChild(v);
};

// English names: a capital after every space, as you type ("andrew attia" → "Andrew Attia"). Any box with data-cap.
document.addEventListener("input", e => {
  const el = e.target; if (!el || !el.matches || !el.matches("input[data-cap], textarea[data-cap]")) return;
  const v = el.value, w = v.replace(/(^|[\s\-'])([a-z])/g, (m, a, b) => a + b.toUpperCase());
  if (w !== v) { const p = el.selectionStart; el.value = w; try { el.setSelectionRange(p, p); } catch (x) {} }
});

// "Does the mother work?" / "Do they work?": the job box only after Yes; once a job is written, the Yes is implied.
// pfx: the boxes' id start ("r_", "g_"); gate: when the question applies at all (a graduate, for the scout)
BAS.workLink = function (pfx, wk, jk, gate, gateEl) {
  const w = document.getElementById(pfx + wk), j = document.getElementById(pfx + jk); if (!w || !j) return;
  const fw = w.closest(".field") || w, fj = j.closest(".field") || j, had = !!String(j.value).trim();
  if (had) w.value = "true";
  const upd = () => {
    const g = !gate || gate() || had;
    fw.hidden = !g || (had && w.value === "true"); fj.hidden = !g || w.value !== "true";
  };
  w.addEventListener("change", () => { if (w.value !== "true") j.value = ""; upd(); });
  if (gateEl) gateEl.addEventListener("change", upd);
  upd();
};
// before saving: a job means "works"; "doesn't work" means no job
BAS.workFix = function (d) {
  [["works", "job"], ["mother_works", "mother_job"]].forEach(([w, j]) => {
    if (d[j] != null && String(d[j]).trim()) d[w] = "true";
    else if (d[w] === "false" && j in d) d[j] = "";
  });
  if ("father_call_ok" in d && d.father_call_ok !== "true") d.call_first = "";
  return d;
};
// "who to call first" only shows after "OK to call the father? Yes"
BAS.callLink = function (pfx) {
  const w = document.getElementById(pfx + "father_call_ok"), c = document.getElementById(pfx + "call_first"); if (!w || !c) return;
  const fc = c.closest(".field") || c, upd = () => { fc.hidden = w.value !== "true"; if (w.value !== "true") c.value = ""; };
  w.addEventListener("change", upd); upd();
};
BAS.callNote = p => p.father_call_ok === true ? "✅ " + BAS.tr("OK to call the father") + (p.call_first ? " · 📞 " + BAS.tr(p.call_first === "mother" ? "Call the mother first" : "Call the father first") : "") : "";
BAS.isGrad = y => /خريج|بيشتغل/.test(String(y || ""));

// round face photos in lists: BAS.avatar(p) where the photo goes, then BAS.fillAvatars(box) once the list is on screen
BAS._av = {};
BAS.avatar = function (p) {
  const ini = String(p.name || "?").trim().charAt(0).toUpperCase();
  return '<span class="pav"' + (p.photo_path ? ' data-ph="' + this.esc(p.photo_path) + '"' : "") + ">" + this.esc(ini) + "</span>";
};
BAS.fillAvatars = async function (root) {
  const els = [...(root || document).querySelectorAll(".pav[data-ph]")]; if (!els.length) return;
  const now = Date.now(), need = [...new Set(els.map(e => e.dataset.ph).filter(k => !(this._av[k] && this._av[k].t > now)))];
  for (let i = 0; i < need.length; i += 100) {
    const r = await supabaseClient.storage.from("people").createSignedUrls(need.slice(i, i + 100), 3600);
    (r.data || []).forEach(x => { if (x.signedUrl && x.path) this._av[x.path] = { u: x.signedUrl, t: now + 50 * 60000 }; });
  }
  els.forEach(e => { const a = this._av[e.dataset.ph]; if (a && !e.querySelector("img")) e.innerHTML = '<img src="' + this.esc(a.u) + '" alt="" loading="lazy">'; });
};

// guided tours ("▶ Show me"): a tour in progress carries on on the next page
(function () {
  let s = null; try { s = sessionStorage.getItem("bas-tour"); } catch (e) {}
  if (!s) return;
  const go = () => {
    if (window.BAS_TOUR) return window.BAS_TOUR.run();
    const sc = document.createElement("script"); sc.src = "tours.js"; sc.onload = () => window.BAS_TOUR && window.BAS_TOUR.run(); document.head.appendChild(sc);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();

// 👥 fill the names of the leaders responsible for event requests, wherever their cards appear
(function () {
  let t = null;
  const run = () => { clearTimeout(t); t = setTimeout(() => { if (!document.querySelector("[data-rpeople]:not([data-rpdone])")) return; if (typeof BAS !== "undefined" && BAS.user) BAS.fillPeople(); else run(); }, 300); };
  const go = () => { try { new MutationObserver(run).observe(document.body, { childList: true, subtree: true }); } catch (e) {} run(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();
