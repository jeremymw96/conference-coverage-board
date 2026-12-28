import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getChief } from "@/lib/auth";
import { getScheduleContext, rotationFor } from "@/lib/engineData";
import { eachDayISO } from "@/lib/dates";
import { surnameOf } from "@/lib/types";

export const dynamic = "force-dynamic";

// Chief-only: suggest coverage candidates for a request — residents on a non-core
// rotation who are free on the days being covered.
export async function GET(req: NextRequest) {
  const chief = await getChief();
  if (!chief) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const id = req.nextUrl.searchParams.get("request_id");
  if (!id) return NextResponse.json({ error: "missing request_id" }, { status: 400 });

  const sb = supabaseAdmin();
  const { data: reqRow } = await sb
    .from("requests")
    .select("id,resident_id,start_date,end_date")
    .eq("id", id)
    .maybeSingle();
  if (!reqRow) return NextResponse.json({ error: "not found" }, { status: 404 });

  const ctx = await getScheduleContext();

  // Only the days that need covering matter. Until the chief picks some, use the whole request.
  const range = eachDayISO(reqRow.start_date, reqRow.end_date);
  const asked = (req.nextUrl.searchParams.get("dates") || "").split(",");
  const picked = range.filter((d) => asked.includes(d));
  const days = picked.length ? picked : range;

  // Already away, or already covering someone else, on any of those days
  const { data: others } = await sb
    .from("requests")
    .select("id,resident_id,resident_name,start_date,end_date,status,cover_resident_id,cover_dates")
    .neq("status", "denied");
  const out = new Set<string>();
  const covering = new Map<string, string>();
  (others || []).forEach((o) => {
    if (o.resident_id && days.some((d) => d >= o.start_date && d <= o.end_date)) out.add(o.resident_id);
    if (
      o.id !== reqRow.id &&
      o.status === "approved" &&
      o.cover_resident_id &&
      days.some((d) => (o.cover_dates || []).includes(d))
    )
      covering.set(o.cover_resident_id, surnameOf(o.resident_name));
  });

  const cands = ctx.residents
    .filter((r) => r.active && r.id !== reqRow.resident_id)
    .map((r) => {
      const rots = days.map((d) => rotationFor(r.id, d, ctx));
      return {
        id: r.id,
        name: r.full_name,
        surname: surnameOf(r.full_name),
        pgy: r.pgy,
        rot: [...new Set(rots.map((x) => x.label))].join(" / "),
        core: rots.some((x) => x.core),
        vacation: rots.some((x) => x.vacation),
        out: out.has(r.id),
        covering: covering.get(r.id) || null,
      };
    });

  const suggested = cands
    .filter((c) => !c.core && !c.vacation && !c.out && !c.covering && c.rot !== "—")
    .sort((a, b) => a.name.localeCompare(b.name));
  const rest = cands
    .filter((c) => !suggested.includes(c))
    .sort((a, b) => a.name.localeCompare(b.name));

  return NextResponse.json({ suggested, rest });
}
