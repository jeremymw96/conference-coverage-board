import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { ConferenceAlias, resolveConference } from "@/lib/conferences";

// Returns [] if the table doesn't exist yet, so the site keeps working before the migration.
export async function getConferenceAliases(): Promise<ConferenceAlias[]> {
  const { data } = await supabaseAdmin().from("conference_aliases").select("alias_key,canonical");
  return data || [];
}

export async function canonicalConference(name: string): Promise<string> {
  const [aliases, reqRes] = await Promise.all([
    getConferenceAliases(),
    supabaseAdmin().from("requests").select("conference"),
  ]);
  const existing = [...new Set((reqRes.data || []).map((r: { conference: string }) => r.conference))];
  return resolveConference(name, aliases, existing);
}
