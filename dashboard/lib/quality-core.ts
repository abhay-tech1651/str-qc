/**
 * Search quality: are we paying for searches with buying signals, and do the sheet's calls follow those signals?
 * Built on the ledger (ledger-core.ts), whose every search already carries its buying intent from County's words
 * (config/intent.json): high = our project, or our sector with a buying word; medium = our sector, or a city with a
 * buying word; low = another builder or County project, rent, budget, research, or what County does not want there.
 *
 *  - spend, clicks and conversions by intent, in total, per project and per week (Google's search terms report)
 *  - the sheet's calls against the intent (Add / Exclude / left as is / not in the sheet)
 *  - lists for County to look at: Excludes of high-intent searches, Adds of low-intent searches, low-intent searches
 *    still running with no conversion, high-intent searches that are not a keyword and have no call
 * Facts only: each row keeps the words that gave it its intent. No imports at run time (helpers are passed in).
 */
import type { Ledger, Search } from "./ledger-core";

type Row = Record<string, unknown>;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const addDay = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const weekStart = (d: string) => addDay(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7));

export const INTENTS = ["high", "medium", "competitor", "low", "none"] as const;
export type IntentKey = (typeof INTENTS)[number];
export interface Money { searches: number; cost: number; clicks: number; conv: number }
const zero = (): Money => ({ searches: 0, cost: 0, clicks: 0, conv: 0 });
const zeros = () => Object.fromEntries(INTENTS.map((i) => [i, zero()])) as Record<IntentKey, Money>;
export const VERDICTS = ["Add", "Exclude", "Left as is", "Not in sheet", "Discuss"] as const;

/** The fields a page needs to list a search and open its story. */
export interface QRow {
  id: string; term: string; project: string; campaign: string; ad_group: string; intent: string; why: string;
  verdict: string; call_day: string; cost: number; clicks: number; conv: number; days: number; last_day: string;
  is_keyword: boolean; blocked: string; written: string;
}
/**
 * The intent class shown on the page: the ledger's intent, except that another builder's project searched in a
 * competitor campaign is "competitor": that campaign exists to show for those searches, so it is not low-intent waste.
 */
export function intentClass(s: Pick<Search, "intent" | "intent_why" | "kind">): IntentKey {
  if (s.intent === "low" && s.kind === "Competitor" && /^names another project or builder/.test(s.intent_why)) return "competitor";
  return (s.intent || "none") as IntentKey;
}
const qrow = (s: Search): QRow => ({
  id: s.id, term: s.term, project: s.project, campaign: s.campaign, ad_group: s.ad_groups[0] ?? "", intent: intentClass(s), why: s.intent_why,
  verdict: s.verdict, call_day: s.call_day, cost: s.cost, clicks: s.clicks, conv: s.conv, days: s.days, last_day: s.last_day,
  is_keyword: s.is_keyword, blocked: s.blocked, written: s.neg_written,
});

export function buildQuality(H: { tok: (s: string) => string[] }, led: Ledger, searchTerms: Row[], opts: { limit?: number } = {}) {
  const limit = opts.limit ?? 300;
  const intentOf = new Map(led.searches.map((s) => [s.id, intentClass(s)]));
  const total = zeros();
  const byProject = new Map<string, Record<IntentKey, Money>>();
  const matrix = Object.fromEntries(INTENTS.map((i) => [i, Object.fromEntries(VERDICTS.map((v) => [v, zero()]))])) as Record<IntentKey, Record<string, Money>>;
  for (const s of led.searches) {
    const i = intentClass(s);
    for (const m of [total[i], (byProject.get(s.project) ?? byProject.set(s.project, zeros()).get(s.project)!)[i], matrix[i][s.verdict] ?? (matrix[i][s.verdict] = zero())]) {
      m.searches++; m.cost += s.cost; m.clicks += s.clicks; m.conv += s.conv;
    }
  }

  // week by week, from the daily rows (a search can run in several weeks)
  const weeks = new Map<string, { from: string; to: string; by: Record<IntentKey, Money> }>();
  for (const r of searchTerms) {
    const d = str(r.day);
    if (d < led.from || d > led.to) continue;
    const q = H.tok(str(r.term));
    if (!q.length) continue;
    const i = intentOf.get(`${str(r.campaign)}\u0001${q.join(" ")}`) ?? "none";
    const w = weekStart(d);
    let x = weeks.get(w);
    if (!x) weeks.set(w, (x = { from: w < led.from ? led.from : w, to: addDay(w, 6) > led.to ? led.to : addDay(w, 6), by: zeros() }));
    x.by[i].cost += num(r.cost); x.by[i].clicks += num(r.clicks); x.by[i].conv += num(r.conv);
  }

  const brandOrRule = (s: Search) => s.sop_brand || s.blockers.some((b) => b.county_rule || b.sop_brand);
  const top = (l: Search[]) => l.sort((a, b) => b.cost - a.cost || b.clicks - a.clicks).slice(0, limit).map(qrow);
  const sum = (l: Search[]) => ({ n: l.length, cost: l.reduce((t, s) => t + s.cost, 0), conv: l.reduce((t, s) => t + s.conv, 0) });
  // calls that go against the signals, for County to check (a brand search in a non-brand campaign is excluded there on
  // purpose, SOP rule 1, and other County project names on purpose too: those are left out)
  const exHigh = led.searches.filter((s) => s.verdict === "Exclude" && s.intent === "high" && !brandOrRule(s));
  const addLow = led.searches.filter((s) => s.verdict === "Add" && intentClass(s) === "low");
  // what nobody acted on yet
  const lowRunning = led.searches.filter((s) => (s.verdict === "Left as is" || s.verdict === "Not in sheet") && intentClass(s) === "low" && s.blocked !== "yes" && s.conv === 0);
  const highNoKw = led.searches.filter((s) => s.intent === "high" && !s.is_keyword && s.blocked !== "yes" && (s.verdict === "Left as is" || s.verdict === "Not in sheet") && !s.sop_brand);

  return {
    from: led.from, to: led.to,
    total, byProject: [...byProject.entries()].map(([project, by]) => ({ project, by })),
    weeks: [...weeks.values()].sort((a, b) => a.from.localeCompare(b.from)),
    matrix,
    lists: {
      ex_high: { ...sum(exHigh), rows: top(exHigh) },
      add_low: { ...sum(addLow), rows: top(addLow) },
      low_running: { ...sum(lowRunning), rows: top(lowRunning) },
      high_no_kw: { ...sum(highNoKw), rows: top(highNoKw) },
    },
  };
}
export type Quality = ReturnType<typeof buildQuality>;
