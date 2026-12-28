// Conference-name matching. Residents type the same meeting many ways ("SRM",
// "2027 SRM", "Southern Regional Meeting"); everything here maps those onto one name.
// Pure functions only, so both the server and the browser can use them.

export type ConferenceAlias = { alias_key: string; canonical: string };

// Case, punctuation, years and "42nd Annual"-style wording never distinguish two meetings.
export function conferenceKey(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['\u2018\u2019](?=\d{2}\b)\d{2}\b/g, " ") // '27
    .replace(/([a-z])[.\-_]?(?:20)?[23]\d\b/g, "$1 ") // SRM2027, ACC.26
    .replace(/['\u2018\u2019.]/g, "") // Crohn's -> crohns, A.C.P. -> acp
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(19|20)\d{2}\b/g, " ")
    .replace(/\b\d+(st|nd|rd|th)\b/g, " ")
    .replace(/\s[23]\d\s*$/, " ") // "SRM 27"
    .replace(/\bannual\b/g, " ")
    .replace(/\bthe\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Starter list. Chiefs add to it from the Conferences page (stored in conference_aliases),
// so this only needs meetings whose full name is unambiguous.
const BUILT_IN: Record<string, string[]> = {
  SRM: ["Southern Regional Meeting", "Southern Regional Meetings", "Southern Regional Meeting SRM", "SRM Southern Regional Meeting", "SRM Conference", "SRM Meeting"],
  "FL ACP": ["Florida ACP", "ACP Florida", "ACP FL", "FL ACP Conference", "FL ACP Meeting", "Florida ACP Meeting", "ACP Florida Chapter", "ACP Florida Chapter Meeting", "Florida Chapter ACP", "Florida Chapter of the American College of Physicians", "American College of Physicians Florida Chapter"],
  ACC: ["American College of Cardiology", "ACC Scientific Session", "ACC Scientific Sessions", "American College of Cardiology Scientific Session", "American College of Cardiology Scientific Sessions"],
  AHA: ["American Heart Association", "AHA Scientific Sessions", "American Heart Association Scientific Sessions"],
  ATS: ["American Thoracic Society", "ATS International Conference", "American Thoracic Society International Conference"],
  SHM: ["Society of Hospital Medicine", "SHM Converge", "Society of Hospital Medicine Converge"],
  SGIM: ["Society of General Internal Medicine", "SGIM Meeting"],
};

const BUILT_IN_KEYS = new Map<string, string>();
for (const [canonical, names] of Object.entries(BUILT_IN))
  for (const n of [canonical, ...names]) BUILT_IN_KEYS.set(conferenceKey(n), canonical);

// Order matters: what a chief decided, then the starter list, then a spelling already on the board.
export function resolveConference(
  name: string,
  aliases: ConferenceAlias[] = [],
  existing: string[] = []
): string {
  const typed = name.trim().replace(/\s+/g, " ");
  const key = conferenceKey(typed);
  if (!key) return typed;
  const saved = aliases.find((a) => a.alias_key === key);
  if (saved) return saved.canonical;
  const builtIn = BUILT_IN_KEYS.get(key);
  if (builtIn) {
    // A chief may have combined the built-in name itself into another one.
    const moved = aliases.find((a) => a.alias_key === conferenceKey(builtIn));
    return moved ? moved.canonical : builtIn;
  }
  const same = existing.filter((e) => conferenceKey(e) === key);
  // Prefer the shortest spelling, which is the one without a year on it.
  if (same.length) return [...same].sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
  return typed;
}

// Academic year (Jul-Jun) that a date falls in, so SRM 2027 and SRM 2028 stay separate.
export function academicYear(iso: string): number {
  const [y, m] = iso.split("-").map(Number);
  return m >= 7 ? y : y - 1;
}
export function academicYearLabel(startYear: number): string {
  return `${startYear}\u2013${String(startYear + 1).slice(2)}`;
}
