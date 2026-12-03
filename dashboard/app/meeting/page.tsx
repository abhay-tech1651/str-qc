import type { ReactNode } from "react";
import Link from "next/link";
import { Database } from "lucide-react";
import { getModel, hasData } from "@/lib/store";
import { ledgerDays } from "@/lib/ledger";
import { getBrief } from "@/lib/brief";
import type { MonthRow } from "@/lib/brief-core";
import type { Followup } from "@/lib/followup-core";
import { cn, dlong, dshort, inr, n0 } from "@/lib/format";
import { Card, EmptyState, Explain, PageHeader, Section } from "@/components/ui";
import { CopyText } from "@/components/copy-text";
import { UpToPicker } from "@/components/upto-picker";

export const dynamic = "force-dynamic";
export const metadata = { title: "Meeting brief" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const addDay = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
/** "2026-12-02T17:30:06" -> "2 Dec, 17:30" */
const stamp = (ts: string) => (ts ? `${dshort(ts.slice(0, 10))}${ts.length > 10 ? `, ${ts.slice(11, 16)}` : ""}` : "–");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthName = (m: string) => `${MON[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const pc = (a: number, b: number) => (b > 0 ? `${Math.round((100 * a) / b)}%` : "–");
/** a share of a few calls is not a rate: under 20, say "2 of 2" instead of "100%" */
const pcOf = (a: number, b: number) => (b > 0 && b < 20 ? `${a} of ${b}` : pc(a, b));
const TH = "px-3 py-2 font-medium";
const TD = "px-3 py-2 align-top";

export default async function MeetingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const B = hasData() ? getBrief(one(sp.to), one(sp.since)) : null;
  if (!B) {
    return (
      <>
        <PageHeader eyebrow="Meeting brief" title="What to raise, and what is already done" />
        <EmptyState icon={<Database className="size-8" />} title="No data yet">Load the reports and the agency sheet on <Link href="/data" className="text-primary hover:underline">Data</Link>.</EmptyState>
      </>
    );
  }
  const { led, brief, sources: S, fixes } = B;
  const m = getModel();
  const lab = (c: string) => m.campaigns.find((x) => x.id === c)?.label ?? c;
  const asOf = S.changes_to.slice(0, 10) || led.to;
  const over = (f: Followup) => Math.max(0, daysBetween(f.due, asOf));
  const negHurt = fixes.filter((f) => f.type === "neg_blocks_good" || f.type === "keyword_blocked");
  const comments = fixes.filter((f) => f.type === "county_comment");
  const D = brief.done, O = brief.open;
  const exLate = D.ex.filter((f) => f.status === "late").length;
  const addWhy = (f: Followup) => (f.status === "blocked" ? "a negative blocks it" : f.status === "elsewhere" ? "a keyword only in another campaign" : "not a keyword anywhere");
  const into = (f: Followup) => (f.theme_best.length ? f.theme_best[0] : f.ad_groups[0] ?? "");
  const since = brief.since;
  const quick = [
    { label: "last 3 days", d: addDay(asOf, -2) }, { label: "last week", d: addDay(asOf, -6) }, { label: "last 2 weeks", d: addDay(asOf, -13) }, { label: "this month", d: `${asOf.slice(0, 8)}01` },
  ];
  const q = (extra: Record<string, string>) => `?${new URLSearchParams({ ...(one(sp.to) ? { to: one(sp.to) } : {}), ...extra })}`;

  // the points as plain text, to paste into a message or read out; every line says what data it was checked against
  const top = <T,>(l: T[], n: number) => l.slice(0, n);
  const lines: string[] = [];
  lines.push(`STR points, checked against Google Ads changes up to ${stamp(S.changes_to)} (negative report of ${dshort(S.negatives_of)}, sheet to the ${dshort(S.sheet_to)} tab).`);
  lines.push(`Anything done after ${stamp(S.changes_to)} is not in this data: if it is done, say when, and it will show in the next change history.`);
  lines.push("");
  lines.push(`Done since ${dshort(since)}: ${D.ex.length} Excludes went in (${exLate} after their deadline), ${D.add.length} sheet Adds became keywords.`);
  let k = 1;
  if (O.ex.length) { lines.push(`${k++}. Excludes past the deadline, still not blocked (${O.ex.length}):`); for (const f of top(O.ex, 12)) lines.push(`   - "${f.term}" (${lab(f.campaign)}, ${dshort(f.call_day)} tab, due ${dshort(f.due)})`); if (O.ex.length > 12) lines.push(`   - and ${O.ex.length - 12} more`); }
  if (O.wrong.length) { lines.push(`${k++}. Excludes put in another ad group, so the search still runs where it ran (${O.wrong.length}):`); for (const f of top(O.wrong, 8)) lines.push(`   - "${f.term}" (${lab(f.campaign)}: ran in ${f.ad_groups.join(", ")}; the negative is in ${f.elsewhere})`); }
  if (O.add.length) { lines.push(`${k++}. Adds past the deadline that are not keywords (${O.add.length}); first the ones that converted or cost most:`); for (const f of top(O.add, 12)) lines.push(`   - "${f.term}" -> ${lab(f.campaign)} > ${into(f)} (${dshort(f.call_day)} tab${f.conv ? `, ${n0(f.conv)} conv` : ""}; ${addWhy(f)})`); if (O.add.length > 12) lines.push(`   - and ${O.add.length - 12} more`); }
  if (negHurt.length) { lines.push(`${k++}. Negatives hurting us (${negHurt.length}):`); for (const f of top(negHurt, 8)) lines.push(`   - ${f.todo} (${lab(f.campaign)})`); }
  if (comments.length) lines.push(`${k++}. County comments in the sheet not answered or not acted on: ${comments.length}.`);
  if (brief.due.length) lines.push(`Due next (not late yet): ${brief.due.map((t) => `${dshort(t.tab)} tab by ${dshort(t.due)} (${t.ex} Excludes, ${t.add} Adds)`).join("; ")}.`);
  const text = lines.join("\n");

  const months = brief.months.filter((x) => x.card || x.st_days);
  const cols = months.slice(-3);

  return (
    <>
      <PageHeader
        eyebrow={`Meeting brief · Google Ads changes to ${stamp(S.changes_to)}`}
        title="What to raise, and what is already done"
        description={<>Every line here is as of the change history&apos;s last line, <b className="text-foreground">{stamp(S.changes_to)}</b>. Anything the agency did after that is not in these files: when they say &quot;it has been done&quot;, ask the day and time, and check it in Google Ads (Tools › Change history) or load a fresh change history.</>}
        actions={<><CopyText text={text} label="Copy the points" /><UpToPicker days={ledgerDays().days} value={led.to} /></>}
      />

      <Card className="mb-2 p-4 text-[13px]">
        <div className="mb-2 font-medium">Checked against</div>
        <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
          <span>Change history: to <b>{stamp(S.changes_to)}</b></span>
          <span>Negative keyword report: <b>{dlong(S.negatives_of)}</b></span>
          <span>Keyword report: <b>{dlong(S.keywords_of)}</b></span>
          <span>Search terms: to <b>{dlong(S.search_terms_to)}</b></span>
          <span>Agency sheet: tabs to <b>{dlong(S.sheet_to)}</b></span>
          <span className={cn(S.campaigns_to < S.search_terms_to && "text-warn")}>Campaign report: to <b>{dlong(S.campaigns_to)}</b>{S.campaigns_to < S.search_terms_to ? " (older: load a new one for full month totals)" : ""}</span>
        </div>
      </Card>

      <Section
        title={<>Done since {dlong(since)}</>}
        description={<>Do not raise these: the change history shows them going in. {n0(D.ex.length)} Excludes went in ({n0(exLate)} after their deadline) and {n0(D.add.length)} sheet Adds became keywords. In all (sheet calls included), {n0(D.negatives)} negatives and {n0(D.keywords)} keywords were added in the agency campaigns.</>}
        action={<div className="no-print flex flex-wrap items-center gap-1.5 text-[12.5px]"><span className="text-muted-foreground">Since</span>{quick.map((x) => <Link key={x.label} href={q({ since: x.d })} className={cn("rounded-md border px-2 py-1 hover:bg-muted", since === x.d && "border-primary bg-accent")}>{x.label}</Link>)}
          <form className="flex items-center gap-1" method="get">{one(sp.to) ? <input type="hidden" name="to" value={one(sp.to)} /> : null}<input type="date" name="since" defaultValue={since} className="h-7 rounded-md border bg-background px-1.5" aria-label="Since" /><button className="rounded-md border px-2 py-1 hover:bg-muted">Go</button></form></div>}
      >
        {D.byTab.length ? (
          <Card className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className={TH}>Sheet tab</th><th className={cn(TH, "text-right")}>Excludes went in</th><th className={cn(TH, "text-right")}>of them late</th><th className={cn(TH, "text-right")}>Adds now keywords</th><th className={TH}>Went in on</th></tr></thead>
              <tbody className="divide-y">{D.byTab.map((t) => <tr key={t.tab}><td className={TD}><Link className="hover:underline" href={`/daily?tab=${t.tab}#calls`}>{dshort(t.tab)}</Link></td><td className={cn(TD, "tabular text-right")}>{n0(t.ex)}</td><td className={cn(TD, "tabular text-right", t.ex_late && "text-warn")}>{t.ex_late ? n0(t.ex_late) : "–"}</td><td className={cn(TD, "tabular text-right")}>{t.add ? n0(t.add) : "–"}</td><td className={TD}>{t.days.map(dshort).join(", ")}</td></tr>)}</tbody>
            </table>
          </Card>
        ) : <Card className="p-4 text-sm text-muted-foreground">Nothing from the sheet went in since {dlong(since)}.</Card>}
      </Section>

      <Section title="Still open past the deadline" description={<>Only what the data shows as not done on {stamp(S.changes_to)}. Each line names the search, the campaign and the tab, so it can be looked up while you talk.</>}>
        <OpenTable title={`Excludes not blocked (${n0(O.ex.length)})`} empty="None: every Exclude past its deadline is blocked." rows={O.ex.map((f) => [f.term, lab(f.campaign) + (f.ad_groups[0] ? ` › ${f.ad_groups[0]}` : ""), dshort(f.call_day), dshort(f.due), `${over(f)} days`, inr(f.cost_late), f.written || "–"])}
          head={["Search", "Campaign › ad group", "Tab", "Due", "Overdue", "₹ after due", "Sheet wrote"]} />
        <OpenTable title={`Excludes in another ad group (${n0(O.wrong.length)})`} empty="None." rows={O.wrong.map((f) => [f.term, lab(f.campaign), f.ad_groups.join(", "), f.elsewhere, dshort(f.call_day), inr(f.cost_late)])}
          head={["Search", "Campaign", "It runs in", "The negative is in", "Tab", "₹ after due"]} note="A negative in one ad group does not stop the search in the others: it must be at campaign level, or in the ad group where the search runs." />
        <OpenTable title={`Adds not done (${n0(O.add.length)})`} empty="None." limit={25} rows={O.add.map((f) => [f.term, lab(f.campaign), into(f), dshort(f.call_day), dshort(f.due), f.conv ? n0(f.conv) : "–", inr(f.cost_before + f.cost_grace + f.cost_late), addWhy(f)])}
          head={["Search", "Campaign", "Add into (its theme)", "Tab", "Due", "Conv", "Spent", "Why open"]} more={O.add.length > 25 ? <>The other {n0(O.add.length - 25)} are on the <Link href="/fix?type=add_open" className="text-primary hover:underline">Fix list</Link>.</> : null} />
        <OpenTable title={`Negatives hurting us (${n0(negHurt.length)})`} empty="None." limit={10} rows={negHurt.map((f) => [f.todo, lab(f.campaign), f.term])} head={["What to do", "Campaign", "What it blocks"]}
          more={negHurt.length > 10 ? <>All {n0(negHurt.length)} on the <Link href="/negatives" className="text-primary hover:underline">Negatives</Link> page.</> : null} />
        <OpenTable title={`County comments not answered (${n0(comments.length)})`} empty="None." limit={10} rows={comments.map((f) => [f.term, lab(f.campaign), f.note.replace(/^County wrote: /, ""), f.todo])} head={["Search", "Campaign", "County wrote", "Still to do"]}
          more={comments.length > 10 ? <>All {n0(comments.length)} on the <Link href="/fix?type=county_comment" className="text-primary hover:underline">Fix list</Link>.</> : null} />
      </Section>

      <Section title="Due next: not late yet" description="Raise these as reminders, not as misses.">
        {brief.due.length ? (
          <Card className="overflow-x-auto"><table className="w-full text-[13px]"><thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className={TH}>Sheet tab</th><th className={TH}>Due</th><th className={cn(TH, "text-right")}>Excludes</th><th className={cn(TH, "text-right")}>Adds</th></tr></thead>
            <tbody className="divide-y">{brief.due.map((t) => <tr key={t.tab}><td className={TD}>{dshort(t.tab)}</td><td className={TD}>{dlong(t.due)}</td><td className={cn(TD, "tabular text-right")}>{n0(t.ex)}</td><td className={cn(TD, "tabular text-right")}>{n0(t.add)}</td></tr>)}</tbody></table></Card>
        ) : <Card className="p-4 text-sm text-muted-foreground">Nothing is waiting inside its deadline.</Card>}
      </Section>

      <Section title="Month by month" description={<>The agency campaigns (Google&apos;s CTM campaign left out). A month is complete only where its days say so: compare whole months, or the same days.</>}>
        <Card className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className={TH}></th>{cols.map((c) => <th key={c.month} className={cn(TH, "text-right")}>{monthName(c.month)}</th>)}</tr></thead>
            <tbody className="divide-y">{monthRows(cols).map((r) => <tr key={r.label} className={r.head ? "bg-muted/30" : ""}><td className={cn(TD, r.head ? "font-medium" : "pl-5 text-muted-foreground")}>{r.label}</td>{r.cells.map((c, i) => <td key={i} className={cn(TD, "tabular text-right")}>{c}</td>)}</tr>)}</tbody>
          </table>
        </Card>
        <Explain>Spend and conversions: the campaign report where it covers the month, else Google&apos;s search terms report (which leaves out the searches Google does not name, about 40% of the money). Conversions are Google&apos;s count, not CRM leads. Buying intent comes from County&apos;s words in config/intent.json (see Search quality). Follow-through counts the sheet tabs of each month, checked against the change history to {stamp(S.changes_to)}.</Explain>
      </Section>
    </>
  );
}

function OpenTable({ title, head, rows, empty, limit = 50, note, more }: { title: string; head: string[]; rows: string[][]; empty: string; limit?: number; note?: string; more?: ReactNode }) {
  return (
    <div className="mb-6">
      <h3 className="mb-2 text-[15px] font-semibold">{title}</h3>
      {rows.length ? (
        <Card className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground"><tr>{head.map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
            <tbody className="divide-y">{rows.slice(0, limit).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={cn(TD, j === 0 && "font-medium")}>{c}</td>)}</tr>)}</tbody>
          </table>
        </Card>
      ) : <Card className="p-4 text-sm text-muted-foreground">{empty}</Card>}
      {note ? <Explain>{note}</Explain> : null}
      {more ? <p className="mt-2 text-[13px] text-muted-foreground">{more}</p> : null}
    </div>
  );
}

/** The rows of the month table: money, intent, follow-through and activity. */
function monthRows(cols: MonthRow[]) {
  const row = (label: string, f: (c: MonthRow) => string, head = false) => ({ label, head, cells: cols.map(f) });
  const full = (c: MonthRow) => c.cd_days >= c.days_in_month;
  const intentSum = (c: MonthRow) => Object.values(c.intent).reduce((s, x) => s + x.cost, 0);
  return [
    row("Money (agency campaigns)", () => "", true),
    row("Spend", (c) => (c.cd_days ? `${inr(c.cd_cost)}${full(c) ? "" : ` (${c.cd_days} of ${c.days_in_month} days)`}` : "–")),
    row("Spend per day", (c) => (c.cd_days ? inr(c.cd_cost / c.cd_days) : "–")),
    row("Conversions", (c) => (c.cd_days ? `${n0(c.cd_conv)}${full(c) ? "" : ` (${c.cd_days} days)`}` : "–")),
    row("Cost per conversion", (c) => (c.cd_conv ? inr(c.cd_cost / c.cd_conv) : "–")),
    row("Named searches (search terms report)", () => "", true),
    row("Days in the report", (c) => (c.st_days ? `${c.st_days} of ${c.days_in_month}` : "–")),
    row("Spend per day", (c) => (c.st_days ? inr(c.st_cost / c.st_days) : "–")),
    row("Cost per conversion", (c) => (c.st_conv ? inr(c.st_cost / c.st_conv) : "–")),
    row("High intent, share of spend", (c) => pc(c.intent.high.cost, intentSum(c))),
    row("Medium intent", (c) => pc(c.intent.medium.cost, intentSum(c))),
    row("Competitor, by design", (c) => pc(c.intent.competitor.cost, intentSum(c))),
    row("Low intent", (c) => pc(c.intent.low.cost, intentSum(c))),
    row("Spent on junk after its deadline", (c) => inr(c.cost_after_deadline)),
    row("The agency's follow-through (by sheet tab)", () => "", true),
    row("Sheet tabs", (c) => n0(c.tabs)),
    row("Excludes asked", (c) => n0(c.card?.ex.n ?? 0)),
    row("On time", (c) => (c.card ? pcOf(c.card.ex.on_time, c.card.ex.on_time + c.card.ex.late + c.card.ex.open_overdue + c.card.ex.wrong_place) : "–")),
    row("Late (median days late)", (c) => (c.card ? `${n0(c.card.ex.late)} (${c.card.ex.median_days_late})` : "–")),
    row("Not done", (c) => (c.card ? n0(c.card.ex.open_overdue + c.card.ex.wrong_place) : "–")),
    row("Put in as the full search", (c) => (c.card ? pcOf(c.card.ex.went_in_term, c.card.ex.went_in_term + c.card.ex.went_in_part + c.card.ex.went_in_one_word) : "–")),
    row("Adds asked", (c) => n0(c.card?.add.n ?? 0)),
    row("Became keywords (of those due)", (c) => (c.card ? pcOf(c.card.add.on_time + c.card.add.late, c.card.add.on_time + c.card.add.late + c.card.add.open_overdue + c.card.add.elsewhere + c.card.add.blocked) : "–")),
    row("Changes in Google Ads", () => "", true),
    row("Days with a change", (c) => n0(c.change_days)),
    row("Negatives added", (c) => n0(c.negatives_added)),
    row("Keywords added", (c) => n0(c.keywords_added)),
  ];
}
