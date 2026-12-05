/**
 * Meeting brief: what to raise with the agency, written so that "it has been done" can be checked on the spot.
 *  - every point carries the moment of the Google Ads data it was checked against (the change history's last line);
 *  - what went in since a chosen day (so nothing already done is raised again);
 *  - only what is still open past its deadline, item by item, with the place in Google Ads;
 *  - what falls due next (not late yet: not to be raised as late);
 *  - month by month: money, buying intent and the agency's follow-through, so a month can be compared with the last.
 * Facts only, from the ledger (ledger-core.ts) and the follow-through (followup-core.ts). No imports at run time:
 * the scorecard function is passed in, so the tests can load this file on its own.
 */
import type { Ledger, Search } from "./ledger-core";
import type { Followup, Scorecard } from "./followup-core";

type Row = Record<string, unknown>;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Campaigns the agency runs: everything but Google's own CTM campaign (ledger-core kindOf: "Run by Google (CTM)"). */
export const isAgencyCampaign = (c: string) => !(/ctm/i.test(c) && !/^roi/i.test(c));

export interface MonthRow {
  month: string; // 2026-11
  /** Google's search terms report: the days it covers in the month, and the agency campaigns' spend on those days */
  st_days: number; st_cost: number; st_clicks: number; st_conv: number;
  /** spend by buying intent (search terms), and conversions by intent */
  intent: Record<"high" | "medium" | "competitor" | "low" | "none", { cost: number; conv: number }>;
  /** spend on searches the sheet had called Exclude, on days after the deadline */
  cost_after_deadline: number;
  /** the campaign report: the days it covers in the month, and the agency campaigns' spend and conversions */
  cd_days: number; cd_cost: number; cd_clicks: number; cd_conv: number; days_in_month: number;
  /** the sheet's tabs of the month and how their calls went (agency calls only) */
  tabs: number; card: Scorecard | null;
  /** the change history: days with any change, negatives and keywords added (agency campaigns) */
  change_days: number; negatives_added: number; keywords_added: number;
}

export interface Brief {
  /** the last line of the change history: every "done" or "not done" here is as of this moment */
  changes_to: string;
  since: string;
  done: {
    ex: Followup[]; add: Followup[];
    /** every negative and keyword added since, in the agency campaigns (sheet calls included) */
    negatives: number; keywords: number;
    byTab: { tab: string; ex: number; ex_late: number; add: number; add_late: number; days: string[] }[];
  };
  open: { ex: Followup[]; wrong: Followup[]; add: Followup[] };
  due: { tab: string; due: string; ex: number; add: number }[];
  months: MonthRow[];
}

const daysIn = (m: string) => { const [y, mm] = m.split("-").map(Number); return new Date(Date.UTC(y, mm, 0)).getUTCDate(); };
const intentKey = (s: Search | undefined): keyof MonthRow["intent"] => {
  if (!s || !s.intent) return "none";
  if (s.intent === "low" && s.kind === "Competitor" && /^names another project or builder/.test(s.intent_why)) return "competitor";
  return s.intent as keyof MonthRow["intent"];
};

export function buildBrief(
  H: { tok: (s: string) => string[] },
  led: Ledger,
  items: Followup[],
  inp: { searchTerms: Row[]; campaignDays: Row[]; changes: Row[]; since: string; scorecard: (l: Followup[]) => Scorecard },
): Brief {
  const agency = items.filter((f) => f.owner === "agency");
  const changesTo = inp.changes.reduce((m, c) => (str(c.ts) > m ? str(c.ts) : m), "");
  const since = inp.since;

  // done since: the day it went in, from the change history (an Exclude blocked by an old negative has no date)
  const doneEx = agency.filter((f) => f.type === "exclude" && f.done?.dated && f.done.day >= since).sort((a, b) => a.done!.ts.localeCompare(b.done!.ts));
  const doneAdd = agency.filter((f) => f.type === "add" && (f.status === "on_time" || f.status === "late") && f.done?.dated && f.done.day >= since).sort((a, b) => a.done!.ts.localeCompare(b.done!.ts));
  const tabMap = new Map<string, Brief["done"]["byTab"][number]>();
  for (const f of [...doneEx, ...doneAdd]) {
    const t = tabMap.get(f.call_day) ?? tabMap.set(f.call_day, { tab: f.call_day, ex: 0, ex_late: 0, add: 0, add_late: 0, days: [] }).get(f.call_day)!;
    if (f.type === "exclude") { t.ex++; if (f.status === "late") t.ex_late++; } else { t.add++; if (f.status === "late") t.add_late++; }
    if (!t.days.includes(f.done!.day)) t.days.push(f.done!.day);
  }
  for (const t of tabMap.values()) t.days.sort();
  let negatives = 0, keywords = 0;
  for (const c of inp.changes) {
    if (str(c.day) < since || !isAgencyCampaign(str(c.campaign))) continue;
    const k = str(c.kind);
    if (/^negative .*keyword added/.test(k) || /negative .*keyword added to list/.test(k)) negatives++;
    else if (/^(exact|phrase|broad) match keyword added/.test(k)) keywords++;
  }

  // still open past the deadline, as of the data
  const byMoney = (a: Followup, b: Followup) => b.cost_late - a.cost_late || a.due.localeCompare(b.due) || a.term.localeCompare(b.term);
  const open = {
    ex: agency.filter((f) => f.type === "exclude" && f.status === "open_overdue").sort(byMoney),
    wrong: agency.filter((f) => f.type === "exclude" && f.status === "wrong_place").sort(byMoney),
    add: agency.filter((f) => f.type === "add" && (f.status === "open_overdue" || f.status === "elsewhere" || f.status === "blocked"))
      .sort((a, b) => b.conv - a.conv || (b.cost_before + b.cost_grace + b.cost_late) - (a.cost_before + a.cost_grace + a.cost_late) || a.term.localeCompare(b.term)),
  };

  // due next: calls not late yet
  const dueMap = new Map<string, Brief["due"][number]>();
  for (const f of agency) {
    if (f.status !== "open_in_time") continue;
    const t = dueMap.get(f.call_day) ?? dueMap.set(f.call_day, { tab: f.call_day, due: f.due, ex: 0, add: 0 }).get(f.call_day)!;
    if (f.type === "exclude") t.ex++; else t.add++;
  }

  // month by month
  const bySid = new Map(led.searches.map((s) => [s.id, s]));
  const months = new Map<string, MonthRow>();
  const month = (m: string) => months.get(m) ?? months.set(m, {
    month: m, st_days: 0, st_cost: 0, st_clicks: 0, st_conv: 0,
    intent: { high: { cost: 0, conv: 0 }, medium: { cost: 0, conv: 0 }, competitor: { cost: 0, conv: 0 }, low: { cost: 0, conv: 0 }, none: { cost: 0, conv: 0 } },
    cost_after_deadline: 0, cd_days: 0, cd_cost: 0, cd_clicks: 0, cd_conv: 0, days_in_month: daysIn(m), tabs: 0, card: null,
    change_days: 0, negatives_added: 0, keywords_added: 0,
  }).get(m)!;
  const firstMonth = led.from.slice(0, 7);
  const stDays = new Map<string, Set<string>>();
  for (const r of inp.searchTerms) {
    const d = str(r.day);
    if (!ISO.test(d) || d < led.from || d > led.to || !isAgencyCampaign(str(r.campaign))) continue;
    const q = H.tok(str(r.term));
    if (!q.length) continue;
    const M = month(d.slice(0, 7));
    (stDays.get(M.month) ?? stDays.set(M.month, new Set()).get(M.month)!).add(d);
    const cost = num(r.cost), conv = num(r.conv);
    M.st_cost += cost; M.st_clicks += num(r.clicks); M.st_conv += conv;
    const s = bySid.get(`${str(r.campaign)}\u0001${q.join(" ")}`);
    const ik = intentKey(s);
    M.intent[ik].cost += cost; M.intent[ik].conv += conv;
    if (s && s.verdict === "Exclude" && s.due && d > s.due) M.cost_after_deadline += cost;
  }
  for (const [m, set] of stDays) month(m).st_days = set.size;
  const cdDays = new Map<string, Set<string>>();
  for (const r of inp.campaignDays) {
    const d = str(r.day);
    if (!ISO.test(d) || d.slice(0, 7) < firstMonth || !isAgencyCampaign(str(r.campaign))) continue;
    const M = month(d.slice(0, 7));
    (cdDays.get(M.month) ?? cdDays.set(M.month, new Set()).get(M.month)!).add(d);
    M.cd_cost += num(r.cost); M.cd_clicks += num(r.clicks); M.cd_conv += num(r.conv);
  }
  for (const [m, set] of cdDays) month(m).cd_days = set.size;
  const tabsOf = new Map<string, Followup[]>();
  for (const f of agency) (tabsOf.get(f.call_day.slice(0, 7)) ?? tabsOf.set(f.call_day.slice(0, 7), []).get(f.call_day.slice(0, 7))!).push(f);
  for (const [m, l] of tabsOf) { const M = month(m); M.tabs = new Set(l.map((f) => f.call_day)).size; M.card = inp.scorecard(l); }
  const chDays = new Map<string, Set<string>>();
  for (const c of inp.changes) {
    const d = str(c.day);
    if (!ISO.test(d) || d.slice(0, 7) < firstMonth || d > led.to || !isAgencyCampaign(str(c.campaign))) continue;
    const M = month(d.slice(0, 7));
    (chDays.get(M.month) ?? chDays.set(M.month, new Set()).get(M.month)!).add(d);
    const k = str(c.kind);
    if (/negative .*keyword added/.test(k)) M.negatives_added++;
    else if (/^(exact|phrase|broad) match keyword added/.test(k)) M.keywords_added++;
  }
  for (const [m, set] of chDays) month(m).change_days = set.size;

  return {
    changes_to: changesTo, since,
    done: { ex: doneEx, add: doneAdd, negatives, keywords, byTab: [...tabMap.values()].sort((a, b) => a.tab.localeCompare(b.tab)) },
    open,
    due: [...dueMap.values()].sort((a, b) => a.due.localeCompare(b.due) || a.tab.localeCompare(b.tab)),
    months: [...months.values()].filter((m) => m.month >= firstMonth).sort((a, b) => a.month.localeCompare(b.month)),
  };
}
