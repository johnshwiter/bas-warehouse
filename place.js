// BAS · are two place names the same space? (Cloudflare Pages Function, served at /api/place)
// Used only when the database's own rules can't tell (for example "السطح" vs "el roof").
// The AI sees just the place names. No people, no stages, nothing else. Each answer is saved in the database
// (place_pairs), so the same two names are never sent again. Same key as /api/ideas: GROQ_API_KEY.

const SUPABASE_URL = "https://ksbucedkfdkplobzpxnl.supabase.co";
const SUPABASE_KEY = "sb_publishable_epBi3zw2UHCBTNcrUJeXzg_SCVvw3-F"; // publishable key: public by design
const DEFAULT_GROQ = "openai/gpt-oss-20b,openai/gpt-oss-120b";

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const rpc = (name, auth, body) => fetch(SUPABASE_URL + "/rest/v1/rpc/" + name, { method: "POST", headers: { apikey: SUPABASE_KEY, authorization: auth, "content-type": "application/json" }, body: JSON.stringify(body || {}) });

function parseJSON(t) {
  if (!t) return null;
  try { return JSON.parse(t); } catch (e) {}
  const m = String(t).match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch (e) {} }
  return null;
}

async function groq(env, model, messages) {
  const body = { model, messages, temperature: 0, max_completion_tokens: 800, response_format: { type: "json_object" } };
  if (/gpt-oss/.test(model)) body.reasoning_effort = "low";
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + env.GROQ_API_KEY }, body: JSON.stringify(body) });
  if (!r.ok) { let w = ""; try { const e = await r.json(); w = (e.error && (e.error.code || e.error.type || e.error.message)) || ""; } catch (x) {} throw new Error("groq " + r.status + (w ? " " + String(w).slice(0, 60) : "")); }
  const d = await r.json();
  return d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
}

export async function onRequestPost({ request, env }) {
  const auth = request.headers.get("authorization") || "";
  if (!/^Bearer\s+\S+/.test(auth)) return json({ error: "Sign in first." }, 401);
  let inp; try { inp = await request.json(); } catch (e) { return json({ error: "Bad request." }, 400); }
  const place = String(inp.place || "").trim().slice(0, 120);
  const others = (Array.isArray(inp.others) ? inp.others : []).map(x => String(x || "").trim().slice(0, 120)).filter(Boolean).slice(0, 12);
  if (!place || !others.length) return json({ results: [] });
  if (!env.GROQ_API_KEY) return json({ error: "busy", why: "no GROQ_API_KEY" }, 503);
  // only signed-in, approved leaders (checked by the database before the AI is asked)
  const who = await rpc("place_check", auth, { p_date: "2000-01-01", p_from: "", p_until: null, p_place: "" });
  if (!who.ok) return json({ error: "Sign in first." }, 401);

  const sys = `You check room bookings in a church building in Alexandria, Egypt (St. Michael Church). Leaders type place names freely, in Arabic, English or Franco-Arabic (Arabic in Latin letters, like "el sat7" or "o2da").
For each pair, answer whether two groups booked under these two names at the same time would be in the SAME space, or one space inside the other.
Rules:
- Same place written differently = clash (for example "السطح" and "el roof", "الكنيسة الصغيرة" and "small church").
- A whole floor or a whole hall includes the rooms in it = clash.
- Two different rooms, halls or floors = no clash.
- If you really can't tell, say clash (it's safer to ask them to pick another place).
Reply with ONE JSON object only: {"results":[{"other":"…","clash":true|false}]} with one entry per name, in the same order.`;
  const user = "The new booking's place: " + place + "\nOther bookings at the same time:\n" + others.map((o, i) => (i + 1) + ". " + o).join("\n");
  const messages = [{ role: "system", content: sys }, { role: "user", content: user }];

  let out = null; const why = [];
  for (const m of String(env.GROQ_PLACE_MODELS || env.GROQ_MODELS || DEFAULT_GROQ).split(",").map(x => x.trim()).filter(Boolean)) {
    try { out = parseJSON(await groq(env, m, messages)); if (out && Array.isArray(out.results)) break; out = null; why.push(m + ": no answer"); } catch (e) { why.push(m + ": " + e.message); }
  }
  if (!out) return json({ error: "busy", why: why.join(" · ").slice(0, 300) }, 503);

  const results = others.map((o, i) => { const r = out.results[i] || out.results.find(x => String(x.other || "").trim() === o) || {}; return { other: o, clash: r.clash !== false }; });
  // remember each answer (this also checks the person is signed in and approved)
  const saved = await Promise.all(results.map(r => rpc("place_pair_save", auth, { p_a: place, p_b: r.other, p_clash: r.clash, p_by: "ai" })));
  if (saved.some(r => r.status === 401 || r.status === 403)) return json({ error: "Sign in first." }, 401);
  return json({ results });
}
