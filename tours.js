// B A S guided tours: "show me" on your own screen. Each step points at one thing.
// A step: { sel, say: [en, ar] }  → the person taps it to go on
//         { sel, say, next: 1 }   → an explanation with a "Next" button (sel can be empty)
// M(page, en, ar) opens the menu and taps that page.
(function () {
  "use strict";
  // href: "book.html" (the page) or "#requests" (that part of any page: team.html#requests for the team, section.html#requests for a stage)
  const M = (href, en) => {
    const a = href.charAt(0) === "#" ? 'a[href*="' + href + '"]' : 'a[href^="' + href + '"]';
    return [
      { sel: "#menuBtn", say: ["Open the menu ☰", "افتح القايمة ☰"], menu: 1 },
      { sel: "#drawer .dr-list " + a + " || #drawer " + a, lbl: en, say: ["Tap «%»", "دوس على «%»"], page: href },
    ];
  };
  const S = (sel, en, ar, o) => Object.assign({ sel, say: [en, ar] }, o || {});
  const N = (sel, en, ar, o) => Object.assign({ sel, say: [en, ar], next: 1 }, o || {});
  const STAGE = { sel: "#fSec", say: ["Pick the stage first.", "اختار المرحلة الأول."], next: 1, opt: 1, admin: 1 };
  const TAB = t => "#tabs [data-t=" + t + "]";

  window.BAS_TOURS = [
    { id: "meeting", t: ["New meeting: everything in one place", "اجتماع جديد: كل حاجة في مكان واحد"], s: [
      ...M("meeting.html", "Meetings"),
      S("#hubNew", "Tap ＋ New meeting.", "دوس «＋ اجتماع جديد»."),
      S('[data-nk="scout"]', "Choose Scout meeting (or Leader meeting).", "اختار «اجتماع كشافة» (أو «اجتماع قادة»)."),
      N("#nkD", "Pick the day and the time, then tap Make the meeting.", "اختار اليوم والساعة، وبعدين «اعمل الاجتماع»."),
      N(null, "The meeting page shows what's left before it: the تحضير, the warehouse booking and the افتقاد. Anyone in the stage can do any part, and each part is sent on its own.", "صفحة الاجتماع بتوريك الناقص قبله: التحضير، حجز المخزن، والافتقاد. أي حد في المرحلة يقدر يعمل أي جزء، وكل جزء بيتبعت لوحده."),
      N(null, "On the day, from 30 minutes after it starts until an hour after it ends, opening the app takes you straight to the attendance.", "يوم الاجتماع، من بعد ما يبدأ بنص ساعة لحد ساعة بعد ما يخلص، أول ما تفتح الأبليكيشن هيوديك على الحضور على طول.")] },

    { id: "book", t: ["Book items for a meeting", "احجز حاجات لاجتماع"], s: [
      ...M("book.html", "New booking"),
      N("#search", "Search by name here, or pick a section from the row below it.", "دوّر بالاسم هنا، أو اختار قسم من الصف اللي تحته."),
      N("#grid [data-zoom]", "Tap any photo to see it big.", "دوس على أي صورة عشان تكبر."),
      S("#grid .icard button[data-d='1']:not([disabled])", "Tap + to add one. You can also type the number.", "دوس + تضيف واحدة، أو اكتب العدد على طول."),
      N("#cartBar", "Your request is saved by itself. Close the app and it's still here.", "طلبك بيتحفظ لوحده. لو قفلت الأبليكيشن هتلاقيه زي ما هو."),
      S("#cartOpen", "Tap the bar at the bottom to review.", "دوس على الشريط اللي تحت عشان تراجع."),
      N("#coDate", "Pick the day and the time.", "اختار اليوم والساعة."),
      N("#coPlace", "Write the place. If another stage booked it at that time, you'll see it right away.", "اكتب المكان. لو مرحلة تانية حاجزاه في نفس الوقت هيقولك على طول."),
      N("#coKind", "For a trip or camp choose Trip or Camp here.", "لو رحلة أو معسكر اختار «رحلة» أو «معسكر» من هنا."),
      N("#coOk", "Tick that you're responsible for bringing everything back.", "علّم إنكم مسؤولين عن رجوع الحاجات سليمة."),
      N("#coSend", "When everything is right, tap Send. I'll stop here so you decide.", "لما كل حاجة تبقى مظبوطة دوس «إرسال». هقف هنا وإنت اللي تقرر.")] },

    { id: "requests", t: ["Follow, change or cancel a request", "تابع أو عدّل أو الغي طلب"], s: [
      ...M("#requests", "Requests"),
      N(".req", "Each card is one request with its status: waiting, approved, ready, and when it's due back.", "كل كارت طلب بحالته: مستني، اتوافق، جاهز، وميعاد رجوعه."),
      N(".req", "Edit sends a change for the team to approve. Cancel removes it if it wasn't taken yet.", "«تعديل» بيبعت التغيير للفريق يوافق عليه، و«إلغاء» بيشيله لو لسه ما اتسلمش.")] },

    { id: "comment", t: ["Ask the team about a request", "اسأل الفريق عن طلب"], s: [
      ...M("#requests", "Requests"),
      S("[data-ctog]", "Tap Comments on the request.", "دوس «تعليقات» على الطلب."),
      N(null, "Write your question and send it. The team answers here, and your phone gets a notification.", "اكتب سؤالك وابعته. الفريق بيرد هنا، وبيجيلك إشعار على الموبايل.")] },

    { id: "personal", t: ["Borrow something for yourself", "استلف حاجة لنفسك"], s: [
      ...M("#personal", "Personal borrowing"),
      S('a[href="book.html?personal"]', "Tap Borrow for personal reasons.", "دوس «استلاف لأسباب شخصية»."),
      N(null, "Pick the items like a normal booking and write why you need them. The team approves it like any request.", "اختار الحاجات زي الحجز العادي واكتب السبب. الفريق بيوافق عليه زي أي طلب.")] },

    { id: "plan", t: ["Make a meeting plan (تحضير)", "اعمل تحضير اجتماع"], s: [
      ...M("plan.html", "Meeting plans"),
      S("#newBtn", "Tap + New plan.", "دوس «+ تحضير جديد»."),
      N("#fD", "Pick the date and the time.", "اختار التاريخ والساعة."),
      N("#fPs", "Choose the place from the list, or Other… to write one. A place another stage booked shows a warning.", "اختار المكان من القايمة، أو «مكان تاني…» تكتبه. لو مرحلة تانية حاجزاه هيظهر تنبيه."),
      N(null, "Closed the form by mistake? What you typed is kept as a draft on your phone until you send it.", "قفلت التحضير بالغلط؟ اللي كتبته بيفضل مسودة على موبايلك لحد ما تبعته."),
      N("#fL", "Choose the meeting's leaders. More than one is fine.", "اختار قادة الاجتماع. ينفع أكتر من واحد."),
      N("#addP", "Add the parts of the meeting, at least 3.", "ضيف فقرات الاجتماع، ٣ على الأقل."),
      N("#aiIdeas", "Out of ideas? Ideas suggests parts from your stage's manhag.", "مفيش أفكار؟ «أفكار» بيقترح فقرات من منهج مرحلتك."),
      N("#fGo", "Tap Send the plan when you're done. The attendance meeting is made by itself.", "دوس «إرسال التحضير» لما تخلص. اجتماع الحضور بيتعمل لوحده.")] },

    { id: "manhag", t: ["Upload your stage's منهج", "ارفع منهج مرحلتك"], s: [
      ...M("plan.html", "Meeting plans"),
      S("#newBtn", "Tap + New plan.", "دوس «+ تحضير جديد»."),
      S("#aiIdeas", "Tap Ideas from the منهج.", "دوس «أفكار من المنهج»."),
      S("#idMn", "Tap 📚 المنهج.", "دوس «📚 المنهج»."),
      N("#mnB", "Upload the file with 📎 (PDF, Word or text), or paste the text in this box.", "ارفع الملف من 📎 (PDF أو Word أو نص)، أو الزق الكلام في المربع ده."),
      N("#mnO", "Choose how the ideas use it: in order, or what fits best now.", "اختار الأفكار تمشي عليه إزاي: بالترتيب، ولا الأنسب دلوقتي.", { opt: 1 }),
      N("#mnGo", "Tap Save. From now on the ideas are built on your منهج.", "دوس «حفظ». من دلوقتي الأفكار هتتبني على منهجكم.")] },

    { id: "take", t: ["Take attendance", "خد الحضور"], s: [
      ...M("attendance.html", "Attendance"), STAGE,
      S(TAB("take"), "Open Take attendance.", "افتح «سجّل الحضور»."),
      N(".meets", "Pick the meeting here. Meetings come by themselves from your bookings and plans.", "اختار الاجتماع من هنا. الاجتماعات بتيجي لوحدها من الحجوزات والتحضير.", { opt: 1 }),
      N(".att-row", "For each one tap ✓, Late, ½, Absent or Excused, and tick the uniform and the foulard.", "لكل واحد دوس ✓ أو متأخر أو ½ أو غايب أو بعذر، وعلّم على الزي والفولار.", { opt: 1 }),
      N("#allP", "Or mark everyone present in one tap, then fix the few who didn't come.", "أو علّم الكل حاضر بدوسة، وصلّح اللي ماجاش.", { opt: 1 }),
      N("#lpBtn", "Got the names in a WhatsApp message? Paste a list marks them, with (no zey) and (late) notes.", "معاك الأسامي في رسالة واتساب؟ «الزق ليستة» بتعلّم عليهم، ومعاها ملاحظات (no zey) و(late).", { opt: 1 }),
      N("#fsBtn", "Or take a photo of the group and B A S marks who's in it.", "أو صوّر المجموعة وB A S يعلّم على اللي في الصورة.", { opt: 1 }),
      N("#aFin", "Tap Finish when you're done. No internet? It sends itself when you're back online.", "دوس «إنهاء» لما تخلص. مفيش نت؟ هيتبعت لوحده أول ما النت يرجع.", { opt: 1 }),
      N(null, "A finished meeting is locked. To fix it tap ✏️ Edit, change it, then 💾 Save changes.", "الاجتماع اللي خلص بيتقفل. عشان تعدّل دوس ✏️ تعديل، غيّر، وبعدين 💾 حفظ التغييرات.")] },

    { id: "eft", t: ["Do the week's افتقاد", "اعمل افتقاد الأسبوع"], s: [
      ...M("attendance.html", "Attendance"), STAGE,
      S(TAB("eft"), "Open the افتقاد tab.", "افتح تاب «افتقاد»."),
      N("#eftM", "This is the week after the last meeting. Whoever missed it is marked.", "ده الأسبوع اللي بعد آخر اجتماع، واللي غاب متعلّم عليه."),
      S("[data-eo]", "Tap ⋯ next to a scout.", "دوس ⋯ جنب أي ولد."),
      N("[data-ek]", "Call or WhatsApp in one tap, then mark how you reached them and write a note. Every call is recorded.", "كلّم أو ابعت واتساب بدوسة، وبعدين علّم وصلتله إزاي واكتب ملاحظة. كل مكالمة بتتسجل.")] },

    { id: "scout", t: ["A scout's details and parents' numbers", "بيانات ولد وأرقام أهله"], s: [
      ...M("attendance.html", "Attendance"), STAGE,
      S(TAB("people"), "Open People & tali3as.", "افتح «الأسماء والطلائع»."),
      N("[data-mytal]", "If you only see your tali3a, tap here to show the whole stage.", "لو شايف طليعتك بس، دوس هنا عشان تشوف المرحلة كلها."),
      N("#pq", "Search the scout's name.", "دوّر على اسم الولد."),
      S("[data-p]", "Tap the scout.", "دوس على الولد."),
      N("#dNotes", "Here are his details, his parents' numbers, his siblings and the leaders' notes.", "هنا بياناته وأرقام أهله وإخواته وملاحظات القادة.")] },

    { id: "notes", t: ["All the notes on your scouts", "كل الملاحظات على ولادك"], s: [
      ...M("attendance.html", "Attendance"), STAGE,
      S(TAB("people"), "Open People & tali3as.", "افتح «الأسماء والطلائع»."),
      S("#pNotes", "Tap 📝 Notes.", "دوس «📝 ملاحظات»."),
      N("#nfQ", "Every note from the parents' forms and from the kada, by scout. Search, or filter by who wrote it, the kind of note or the tali3a.", "كل ملاحظة من فورم الأهالي ومن القادة، لكل ولد. دوّر، أو اختار مين كاتبها، نوع الملاحظة أو الطليعة."),
      N(".sn-name", "Tap a name to open the scout and add or change a note.", "دوس على الاسم عشان تفتح الولد وتضيف أو تعدّل ملاحظة.", { opt: 1 })] },

    { id: "details", t: ["Fill in your own details", "كمّل بياناتك"], s: [
      ...M("profile.html", "Profile"),
      N("#details", "Fill in your phone, birthday, college, job, address, national ID and confession father.", "اكتب رقمك، عيد ميلادك، كليتك، شغلك، عنوانك، رقمك القومي وأب اعترافك."),
      N("#mdSave", "Then tap Save. It takes one minute.", "وبعدين دوس «حفظ». دقيقة واحدة.")] },

    { id: "tali3a", t: ["Tali3as: add, remove, 3arif and mosa3ed", "الطلايع: إضافة وشيل والعريف والمساعد"], s: [
      ...M("attendance.html", "Attendance"), STAGE,
      S(TAB("people"), "Open People & tali3as.", "افتح «الأسماء والطلائع»."),
      S('[data-panel="tal"]', "Tap Tali3as.", "دوس «الطلائع»."),
      S("[data-tal-open]", "Tap a tali3a.", "دوس على طليعة."),
      N("#tAddQ", "Search names to add. Tap several, then Add them together.", "دوّر على أسامي تضيفها. دوس على كذا واحد وضيفهم مرة واحدة."),
      N("[data-tsel]", "Tick several names to take them out at once.", "علّم على كذا اسم عشان تطلّعهم مرة واحدة.", { opt: 1 }),
      N("[data-mode]", "Choose how the 3arif and mosa3ed are picked: automatic or by hand.", "اختار العريف والمساعد بيتختاروا إزاي: تلقائي أو بالاختيار.")] },

    { id: "sub", t: ["Yearly subscription", "الاشتراك السنوي"], s: [
      ...M("attendance.html", "Attendance"), STAGE,
      S(TAB("subs"), "Open Subscription.", "افتح «الاشتراك»."),
      N("#subWho", "See everyone, or only who still owes.", "شوف الكل، أو اللي لسه عليهم بس.", { opt: 1 }),
      N("[data-spay]", "Tap Paid next to the name, or Part… if they paid part of it.", "دوس «دفع» جنب الاسم، أو «جزء…» لو دفع جزء.", { opt: 1 }),
      N(null, "Every payment is saved with who took it, so the money is always clear.", "كل دفعة بتتسجل ومين استلمها، فالفلوس دايماً واضحة.")] },

    { id: "move", t: ["Move scouts to another stage", "انقل ولاد لمرحلة تانية"], s: [
      ...M("attendance.html", "Attendance"), STAGE,
      S(TAB("set"), "Open Settings.", "افتح «الإعدادات»."),
      S("#sMove", "Tap Move to another stage.", "دوس «نقل لمرحلة تانية»."),
      N("#mvQ", "Search and tick the names.", "دوّر وعلّم على الأسامي."),
      N("#mvTo", "Choose the new stage, then tap Move.", "اختار المرحلة الجديدة، وبعدين «نقل».")] },

    { id: "bday", t: ["Change the birthday message time", "غيّر ميعاد رسالة عيد الميلاد"], s: [
      ...M("attendance.html", "Attendance"), STAGE,
      S(TAB("set"), "Open Settings.", "افتح «الإعدادات»."),
      N("#sBday", "Pick the time the leaders get the birthday message.", "اختار الساعة اللي القادة يجيلهم فيها تنبيه عيد الميلاد."),
      N("#sBdaySave", "Tap Save.", "دوس «حفظ».")] },

    { id: "notif", t: ["Phone notifications and reminders", "إشعارات الموبايل والتفكير"], s: [
      ...M("profile.html", "Profile"),
      N("#pushBox", "Turn on phone notifications, once on each phone.", "شغّل إشعارات الموبايل، مرة على كل موبايل."),
      N("#remMin", "Choose when the meeting reminder comes.", "اختار التفكير بالاجتماع ييجي إمتى."),
      N("#notifBox", "Choose what reaches your phone.", "اختار إيه اللي يوصلك على الموبايل.")] },

    { id: "lang", t: ["Change the language", "غيّر اللغة"], s: [
      ...M("profile.html", "Profile"),
      N("#langs", "Pick Arabic, English or French. Every screen changes.", "اختار عربي أو إنجليزي أو فرنساوي، وكل الشاشات بتتغير.")] },

    { id: "install", t: ["Put B A S on your home screen", "نزّل B A S على الشاشة"], s: [
      ...M("profile.html", "Profile"),
      N("#iconBox", "Pick the icon first. After adding it, the phone keeps the old one.", "اختار الأيقونة الأول، لأن بعد ما تنزّله الموبايل بيفضل بالقديمة."),
      N(null, "iPhone: in Safari tap Share ⬆, then Add to Home Screen, then Add.", "آيفون: من سفاري دوس مشاركة ⬆، وبعدين Add to Home Screen، وبعدين Add."),
      N(null, "Android: in Chrome tap ⋮, then Install app (or Add to home screen).", "أندرويد: من كروم دوس ⋮، وبعدين Install app (أو Add to home screen).")] },

    { id: "chat", t: ["Messages with the warehouse team", "الرسايل مع فريق المخزن"], s: [
      ...M("#chat", "Messages"),
      N(null, "Write to the warehouse team here. Photos work too, and you get a notification when they answer.", "اكتب لفريق المخزن هنا. ينفع صور كمان، وبيجيلك إشعار لما يردوا.")] },

    { id: "ask", t: ["Ask B A S", "اسأل B A S"], s: [
      ...M("help.html", "Help"),
      N("#aiQ", "Write your question in your own words.", "اكتب سؤالك بكلامك."),
      N("#aiGo", "Tap Ask. It answers with the steps.", "دوس «اسأل». بيرد عليك بالخطوات.")] },

    { id: "service", t: ["Service wishes (رغبات الخدمة)", "رغبات الخدمة"], s: [
      N(null, "Once a year the kada open the service wishes. While they're open, a card shows on your home page.", "مرة في السنة القادة بيفتحوا رغبات الخدمة. وهي مفتوحة بيظهر كارت في الصفحة الرئيسية."),
      N(null, "Tap it and fill it in. You can change your answers until it closes.", "دوس عليه واملاه. تقدر تغيّر إجاباتك لحد ما يتقفل.")] },

    { id: "camp", t: ["Camps: share out the 3ohda", "المعسكرات: توزيع العهدة"], s: [
      ...M("ohda.html", "Camps & 3ohda"),
      S('#view a[href^="camp.html?id="]', "Open the camp.", "افتح المعسكر."),
      S('.tabs [data-t="p2"]', "Open Phase 2 and write who is going.", "افتح «المرحلة ٢: مين طالع» واكتب مين رايح."),
      S('.tabs [data-t="ohda"]', "Then open 3ohda: who carries what.", "وبعدين افتح «العهدة: مين شايل إيه»."),
      N("#view .ohgrid, #view .empty", "Here everyone sees what they carry. The load is shared by weight: heavy things go to boys and kada, flags stay with the kada, first aid goes to a medical kad.", "هنا كل واحد بيشوف هو شايل إيه. الشيل بيتقسم حسب الوزن: التقيل للولاد والقادة، الأعلام مع القادة، والإسعافات مع قائد في المجال الطبي."),
      N("#ohAuto", "Distribute automatically does the sharing in one tap. Change any number, then save.", "«وزّع أوتوماتيك» بيقسم كله بدوسة. غيّر أي رقم وبعدين احفظ.", { opt: 1, admin: 1 }),
      N("[data-fac]", "The medical kad can choose someone else to carry the first aid box.", "القائد الطبي يقدر يختار حد تاني يشيل شنطة الإسعافات.", { opt: 1 })] },
  ];

  // ---------- the engine: a dim screen with a hole around the thing to tap, and a bubble next to it ----------
  const KEY = "bas-tour";
  const L = () => (typeof BAS !== "undefined" && BAS.lang === "ar") ? 1 : 0;
  const txt = s => { const t = s.say[L()]; return s.lbl ? t.replace("%", typeof BAS !== "undefined" && BAS.tr ? BAS.tr(s.lbl) : s.lbl) : t; };
  const W = { stop: ["✕ Stop", "✕ إيقاف"], next: ["Next →", "التالي ←"], done: ["Done ✓", "تمام ✓"], retry: ["Try again", "جرّب تاني"],
    lost: ["I can't see this on this page. Open the right page, then tap Try again.", "مش لاقي ده في الصفحة دي. افتح الصفحة الصح ودوس «جرّب تاني»."],
    tap: ["Tap the highlighted spot", "دوس على المكان المنوّر"] };
  const get = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch (e) { return null; } };
  const put = v => { try { if (v) sessionStorage.setItem(KEY, JSON.stringify(v)); else sessionStorage.removeItem(KEY); } catch (e) {} };
  const find = id => window.BAS_TOURS.find(t => t.id === id);
  const vis = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  const pick = sel => { if (!sel) return null; for (const one of sel.split(" || ")) { try { const el = [...document.querySelectorAll(one)].find(vis); if (el) return el; } catch (e) {} } return null; };
  const file = () => location.pathname.split("/").pop() || "index.html";
  const onPage = p => p.charAt(0) === "#" ? location.hash.split("/")[0] === p : file() === p.split(/[?#]/)[0] && (p.indexOf("#") < 0 || location.hash.indexOf(p.split("#")[1]) === 1);
  const menuOpen = () => document.body.classList.contains("menu-open");
  let ui = null, cur = null, token = 0, tick = null, moving = false;

  function build() {
    if (ui) return ui;
    const hole = document.createElement("div"); hole.className = "tour-hole";
    const tip = document.createElement("div"); tip.className = "tour-tip"; tip.setAttribute("role", "dialog");
    tip.innerHTML = '<i class="tour-arr"></i><p class="tour-say" dir="auto"></p><div class="tour-row"><small class="tour-n"></small><span class="tour-sp"></span><button type="button" class="tour-x"></button><button type="button" class="tour-go"></button></div>';
    document.body.appendChild(hole); document.body.appendChild(tip);
    tip.querySelector(".tour-x").onclick = () => stop();
    ui = { hole, tip, say: tip.querySelector(".tour-say"), n: tip.querySelector(".tour-n"), x: tip.querySelector(".tour-x"), go: tip.querySelector(".tour-go"), arr: tip.querySelector(".tour-arr") };
    tick = setInterval(follow, 250);
    window.addEventListener("resize", follow);
    window.addEventListener("scroll", follow, true);
    return ui;
  }
  function stop() {
    token++; cur = null; put(null);
    if (ui) { ui.hole.remove(); ui.tip.remove(); ui = null; }
    clearInterval(tick); window.removeEventListener("resize", follow); window.removeEventListener("scroll", follow, true);
  }

  function run() {
    moving = false;
    const st = get(); if (!st) return stop();
    const t = find(st.id); if (!t) return stop();
    let i = st.i;
    // already on the page that "☰ → item" leads to: never show those two steps again
    for (let g = 0; g < 4 && t.s[i]; g++) {
      const s0 = t.s[i], pg = s0.menu ? (t.s[i + 1] || {}).page : s0.page;
      if ((s0.menu || s0.page) && pg && onPage(pg)) { i += s0.menu ? 2 : 1; if (menuOpen()) document.body.classList.remove("menu-open"); } else break;
    }
    if (t.s[i] && t.s[i].menu && menuOpen()) i++;                                   // the menu is already open
    if (t.s[i] && /^#drawer/.test(t.s[i].sel || "") && !menuOpen() && t.s[i - 1] && t.s[i - 1].menu) i--;   // someone closed it
    while (t.s[i] && t.s[i].admin && !(BAS.isAdmin && BAS.isAdmin())) i++;          // team-only steps
    if (i >= t.s.length) return stop();
    if (i !== st.i) put({ id: st.id, i });
    const s = t.s[i], my = ++token, u = build();
    cur = { t, i, s, el: null };
    u.say.textContent = txt(s);
    u.n.textContent = (i + 1) + (L() ? " من " : " / ") + t.s.length;
    u.x.textContent = W.stop[L()];
    const last = i === t.s.length - 1;
    u.go.hidden = !s.next; u.go.textContent = (last ? W.done : W.next)[L()];
    u.go.onclick = () => last ? stop() : step(i + 1);
    if (!s.sel) return show(null);
    u.tip.classList.add("tour-wait"); u.hole.hidden = true;
    const t0 = Date.now();
    (function wait() {
      if (my !== token) return;
      const el = pick(s.sel);
      if (el) return show(el);
      if (s.opt && Date.now() - t0 > 5000) return i + 1 < t.s.length ? step(i + 1) : stop();   // not on this screen (nothing to show): go on
      if (Date.now() - t0 > 15000) return lost();   // slow phones and slow internet: wait up to 15 seconds for the page
      setTimeout(wait, 150);
    })();
  }
  function step(i) { const st = get(); if (!st) return; put({ id: st.id, i }); run(); }
  function lost() {
    const u = ui; if (!u) return;
    u.tip.classList.remove("tour-wait"); u.hole.hidden = false;
    u.say.textContent = txt(cur.s) + "\n\n" + W.lost[L()];
    u.go.hidden = false; u.go.textContent = W.retry[L()]; u.go.onclick = () => run();
    cur.el = null; place(null);
  }
  function show(el) {
    const u = ui; if (!u) return;
    cur.el = el; u.tip.classList.remove("tour-wait"); u.hole.hidden = false;
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.top < 60 || r.bottom > innerHeight - 40 || r.left < 0 || r.right > innerWidth) { try { el.scrollIntoView({ block: "center", inline: "center" }); } catch (e) { el.scrollIntoView(); } }
      if (!cur.s.next) u.n.textContent += " · " + W.tap[L()];
    }
    place(el);
  }
  function follow() {
    if (!cur || !ui || moving) return;   // a tap just moved on (maybe to a new page): the menu closing is not "someone closed it"
    if (/^#drawer/.test(cur.s.sel || "") && !menuOpen() && cur.i > 0 && cur.t.s[cur.i - 1].menu) return step(cur.i - 1);
    if (cur.el && !cur.el.isConnected) { const el = pick(cur.s.sel); if (el) cur.el = el; }
    if (cur.el || !cur.s.sel) place(cur.el);
  }
  function place(el) {
    const u = ui, pad = 6, vw = innerWidth, vh = innerHeight;
    const tw = Math.min(330, vw - 24); u.tip.style.width = tw + "px";
    const th = u.tip.offsetHeight;
    if (!el) {   // nothing to point at: the bubble in the middle
      Object.assign(u.hole.style, { left: vw / 2 + "px", top: vh / 2 + "px", width: "0px", height: "0px" });
      Object.assign(u.tip.style, { left: (vw - tw) / 2 + "px", top: Math.max(12, (vh - th) / 2) + "px" });
      u.arr.hidden = true; return;
    }
    const r = el.getBoundingClientRect();
    Object.assign(u.hole.style, { left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px" });
    const below = r.bottom + pad + 14 + th < vh - 8 || r.top - pad - 14 - th < 8;
    let top = below ? r.bottom + pad + 14 : r.top - pad - 14 - th;
    top = Math.max(8, Math.min(vh - th - 8, top));
    const cx = r.left + r.width / 2, left = Math.max(12, Math.min(vw - tw - 12, cx - tw / 2));
    Object.assign(u.tip.style, { left: left + "px", top: top + "px" });
    u.arr.hidden = false; u.arr.className = "tour-arr " + (below ? "up" : "down");
    u.arr.style.left = Math.max(14, Math.min(tw - 14, cx - left)) + "px";
  }
  // tapping the highlighted thing moves on (saved first, so a new page carries on from the next step)
  document.addEventListener("click", e => {
    if (!cur || !cur.el || cur.s.next || !cur.el.contains(e.target)) return;
    const st = get(); if (!st) return;
    put({ id: st.id, i: cur.i + 1 });
    moving = true;
    const my = ++token; cur.el = null; if (ui) { ui.hole.hidden = true; ui.tip.classList.add("tour-wait"); }
    setTimeout(() => { if (my === token) run(); }, 400);
  }, true);
  window.addEventListener("hashchange", () => { if (cur) setTimeout(run, 300); });

  // can this person do the tour? (its page is in their menu)
  function ok(t) {
    const p = t.s.find(s => s.page); if (!p || !document.getElementById("drawer")) return true;
    return !!p.sel.split(" || ").some(x => document.querySelector(x));
  }
  function start(id) {
    const t = find(id); if (!t) return;
    let i = 0;
    const p = t.s.findIndex(s => s.page);
    if (p >= 0 && onPage(t.s[p].page)) i = p + 1;          // already on that page: skip the menu
    put({ id, i }); run();
  }
  window.BAS_TOUR = { start, run, stop, ok, txt };
})();
