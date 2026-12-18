// BAS · meeting ideas from the stage's منهج (Cloudflare Pages Function, served at /api/ideas)
// The AI sees: the منهج text, the stage's past meeting paragraphs (names already blanked out by the database),
// the date and the kind of meeting. It never sees names, phones or anything else about the scouts.
// Same keys as /api/ask: GROQ_API_KEY (secret), optional GROQ_MODELS; GROQ_WEB_MODEL (optional, default groq/compound-mini) for trending ideas from the web.

const SUPABASE_URL = "https://ksbucedkfdkplobzpxnl.supabase.co";
const SUPABASE_KEY = "sb_publishable_epBi3zw2UHCBTNcrUJeXzg_SCVvw3-F"; // publishable key: public by design
const DEFAULT_GROQ = "openai/gpt-oss-120b,openai/gpt-oss-20b";
const DEFAULT_WEB = "groq/compound-mini,groq/compound";

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const rpc = (name, auth, body) => fetch(SUPABASE_URL + "/rest/v1/rpc/" + name, { method: "POST", headers: { apikey: SUPABASE_KEY, authorization: auth, "content-type": "application/json" }, body: JSON.stringify(body || {}) });

function parseJSON(t) {
  if (!t) return null;
  try { return JSON.parse(t); } catch (e) {}
  const m = String(t).match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch (e) {} }
  return null;
}

// each try gets at most `ms`: a slow model is dropped instead of making the whole answer time out
async function groq(env, model, messages, jsonMode, ms) {
  const body = { model, messages, temperature: 0.8, max_completion_tokens: 3500 };
  if (jsonMode) body.response_format = { type: "json_object" };
  if (/gpt-oss/.test(model)) body.reasoning_effort = "low";
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", signal: ac.signal, headers: { "content-type": "application/json", authorization: "Bearer " + env.GROQ_API_KEY }, body: JSON.stringify(body) });
    if (!r.ok) { let w = ""; try { const e = await r.json(); w = (e.error && (e.error.code || e.error.type || e.error.message)) || ""; } catch (x) {} throw new Error("groq " + r.status + (w ? " " + String(w).slice(0, 60) : "")); }
    const d = await r.json();
    return d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
  } finally { clearTimeout(t); }
}

const AGES = { "براعم": "kids about 4 to 8 years old", "أشبال و زهرات": "children about 8 to 11", "كشاف و مرشدات": "boys and girls about 11 to 14", "متقدم و رائدات": "teenagers about 14 to 17", "مرشح جوالة": "young people about 17 to 20", "جوالة": "young adults" };

// v91: always answer with JSON (a crash or a time-out used to show only "Something went wrong")
export async function onRequestPost(ctx) {
  try { return await ideas(ctx); }
  catch (e) { return json({ error: "busy", detail: String(e && e.message || e).slice(0, 200) }, 503); }
}

async function ideas({ request, env }) {
  const auth = request.headers.get("authorization") || "";
  if (!/^Bearer\s+\S+/.test(auth)) return json({ error: "Sign in first." }, 401);
  let inp; try { inp = await request.json(); } catch (e) { return json({ error: "Bad request." }, 400); }
  const sec = Number(inp.section_id); if (!sec) return json({ error: "Bad request." }, 400);

  // the منهج and the past meetings come from the database with the person's own login (so they only get their own stage)
  const [mr, hr] = await Promise.all([rpc("manhag_get", auth, { p_section: sec }), rpc("plan_history_ai", auth, { p_section: sec })]);
  if (!mr.ok) return json({ error: "Sign in first." }, 401);
  const M = await mr.json(); if (!M) return json({ error: "Not allowed." }, 403);
  if (!String(M.body || "").trim()) return json({ error: "no_manhag" }, 400);
  const H = hr.ok ? await hr.json() : [];

  const u = await rpc("ai_use", auth);
  if (!u.ok) return json({ error: "Sign in first." }, 401);
  const use = await u.json(); if (!use.ok) return json({ error: "limit", left: 0, limit: use.limit }, 429);

  const web = !!inp.web, kind = ["Meeting", "Trip", "Camp"].indexOf(inp.kind) >= 0 ? inp.kind : "Meeting";
  const hist = (Array.isArray(H) ? H : []).slice(0, 20).map(p => "- " + p.date + " (" + p.kind + "): " + (p.paras || []).map(x => x.type + (x.prep ? " → " + x.prep.slice(0, 220) : "")).join(" | ")).join("\n");
  const sys = `You plan scout meetings for "${M.stage}" (${AGES[M.stage] || "scouts"}) of the Coptic Orthodox scout group of St. Michael Church, Alexandria, Egypt.
Write in Egyptian Arabic (Arabic letters), simple and practical, like a scout leader talking to other leaders.
You get the stage's منهج (curriculum) and the paragraphs of their past meetings.
${M.ordered ? "The stage follows the منهج IN ORDER: find the first part of the منهج that the past meetings have not covered yet, and build the ideas on it." : "The stage does NOT follow the منهج in order: pick the parts that fit best now and haven't been done recently."}
Rules:
- Exactly 3 different ideas for a ${kind === "Meeting" ? "weekly meeting (about 2 hours)" : kind === "Trip" ? "one-day trip" : "camp"} on ${inp.date || "the next meeting date"}.
- Each idea is a full plan made of paragraphs in order (prayer/opening, then games, the lesson from the منهج, activities, closing). 4 to 6 paragraphs.
- Be creative with what they already did: you can bring back something from a past meeting in a new way (for example: they made a لاشة before, so use it as a piñata game).
- Don't repeat a past game or activity as it was.
- Each paragraph: "type" (short, like "صلاة وترنيمة", "لعبة", "موضوع", "نشاط يدوي", "مسابقة", "ختام") and "prep": what to do, what to bring, how long, in 2 to 5 short sentences.
${web ? "- Search the web for games, challenges or activities that are popular now with this age group, and outing places in Alexandria that suit them if it's a trip. Use what you find in at least one idea and mention it in \"why\"." : ""}
- Never invent names of people.
Reply with ONE JSON object only:
{"ideas":[{"title":"short name","manhag":"which part of the منهج it covers","why":"one sentence on why this idea","paras":[{"type":"…","prep":"…"}]}]}`;
  const user = "المنهج:\n" + String(M.body).slice(0, 14000) + "\n\nالاجتماعات اللي فاتت (الأحدث الأول):\n" + (hist || "مفيش لسه");
  const messages = [{ role: "system", content: sys }, { role: "user", content: user }];

  let out = null, used = "";
  const why = []; if (!env.GROQ_API_KEY) why.push("no GROQ_API_KEY");
  if (env.GROQ_API_KEY) {
    const tries = (web ? String(env.GROQ_WEB_MODEL || DEFAULT_WEB).split(",").map(m => [m.trim(), false]) : [])
      .concat(String(env.GROQ_MODELS || DEFAULT_GROQ).split(",").map(m => [m.trim(), true]));
    const end = Date.now() + 75000;   // the whole answer in under 75 seconds (Cloudflare gives up at 100)
    for (const [m, j] of tries) {
      const left = end - Date.now(); if (!m || left < 8000) continue;
      const web1 = !j;   // the web models search first, so they get longer, but never all the time that's left
      try { out = parseJSON(await groq(env, m, messages, j, Math.min(left, web1 ? 35000 : 45000))); if (out && Array.isArray(out.ideas) && out.ideas.length) { used = m; break; } out = null; why.push(m + ": no ideas"); } catch (e) { why.push(m + ": " + (e.name === "AbortError" ? "too slow" : e.message)); }
    }
  }
  if (!out) {
    await rpc("ai_refund", auth).catch(() => {});
    return json({ error: "busy", why: why.join(" · ").slice(0, 300), left: use.left + 1 }, 503);
  }
  const clean = s => String(s || "").slice(0, 1200);
  const ideas = out.ideas.slice(0, 3).map(i => ({ title: clean(i.title).slice(0, 120), manhag: clean(i.manhag).slice(0, 200), why: clean(i.why).slice(0, 300),
    paras: (Array.isArray(i.paras) ? i.paras : []).slice(0, 8).map(x => ({ type: clean(x.type).slice(0, 80), prep: clean(x.prep) })) }));
  return json({ ideas, left: use.left, limit: use.limit, model: used, web: web && !/gpt-oss/.test(used) });
}

export async function onRequest({ request }) {
  if (request.method === "POST") return json({ error: "Bad request." }, 400);
  return json({ ok: true });
}
