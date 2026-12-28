import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getChief, chiefName } from "@/lib/auth";
import { conferenceKey, resolveConference } from "@/lib/conferences";
import { getConferenceAliases } from "@/lib/conferenceData";

export const dynamic = "force-dynamic";

// Chief-only: combine one conference into another, and remember it for future requests.
export async function POST(req: NextRequest) {
  const chief = await getChief();
  if (!chief) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = await req.json();
  const from = String(b.from || "").trim();
  const to = String(b.to || "").trim();
  const fromKey = conferenceKey(from);
  const toKey = conferenceKey(to);
  if (!fromKey || !toKey) return NextResponse.json({ error: "Pick two conferences." }, { status: 400 });
  if (fromKey === toKey) return NextResponse.json({ error: "Those are already the same conference." }, { status: 400 });

  const sb = supabaseAdmin();
  const aliases = await getConferenceAliases();
  const { data: rows, error: readErr } = await sb.from("requests").select("id,conference");
  if (readErr) return NextResponse.json({ error: readErr.message }, { status: 500 });

  // Everything the board currently shows under `from`, including older spellings of it.
  const names = [...new Set((rows || []).map((r) => r.conference as string))];
  const moving = (rows || []).filter((r) => resolveConference(r.conference, aliases, names) === from);
  const keys = new Set([fromKey, ...moving.map((r) => conferenceKey(r.conference))]);
  for (const a of aliases) if (a.canonical === from) keys.add(a.alias_key);
  keys.add(toKey); // pins the target, so reversing an earlier combine can't loop back

  // Save the rule first: if this fails, no request has been touched.
  const who = chiefName(chief);
  const { error: aliasErr } = await sb
    .from("conference_aliases")
    .upsert([...keys].map((alias_key) => ({ alias_key, canonical: to, created_by: who })));
  if (aliasErr) return NextResponse.json({ error: aliasErr.message }, { status: 500 });

  if (moving.length) {
    const { error } = await sb.from("requests").update({ conference: to }).in("id", moving.map((r) => r.id));
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, moved: moving.length });
}
