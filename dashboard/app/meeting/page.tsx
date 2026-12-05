import type { ReactNode } from "react";
import Link from "next/link";
import { Database } from "lucide-react";
import { getModel, hasData, loadedFiles } from "@/lib/store";
import { ledgerDays } from "@/lib/ledger";
import { getBrief } from "@/lib/brief";
import type { MonthRow } from "@/lib/brief-core";
import type { Followup } from "@/lib/followup-core";
import { cn, dlong, dshort, inr, n0 } from "@/lib/format";
import { Card, EmptyState, Explain, PageHeader, Section } from "@/components/ui";
import { EvidenceTable } from "@/components/meeting-evidence";
import { NegHurtTable } from "@/components/neg-hurt-table";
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

  // the raw files behind each source: the ones that cover the days on this page, newest first
  const files = loadedFiles();
  const fileList = (kind: string, from = "") => files.filter((f) => f.kind === kind && (!from || String(f.last_day ?? "") >= from))
    .sort((a, b) => String(b.last_day ?? "").localeCompare(String(a.last_day ?? "")) || b.loaded_at.localeCompare(a.loaded_at));
  const fname = (kind: string) => fileList(kind)[0]?.name ?? "(not loaded)";
  const monthStart = `${addDay(asOf, -40).slice(0, 8)}01`;
  const SRC: { what: string; covers: string; kind: string; from?: string; gives: string }[] = [
    { what: "Change history", covers: `to ${stamp(S.changes_to)}`, kind: "changes", from: addDay(asOf, -21), gives: "when each negative or keyword went in, who, where" },
    { what: "Negative keyword report", covers: `as of ${dlong(S.negatives_of)}`, kind: "negative_inventory", gives: "every negative in the account today (campaign, ad group, shared list)" },
    { what: "Search keyword report", covers: `as of ${dlong(S.keywords_of)}`, kind: "keywords", gives: "every keyword today, enabled or paused" },
    { what: "Search terms report", covers: `to ${dlong(S.search_terms_to)}`, kind: "search_terms", from: addDay(asOf, -21), gives: "what people searched, by day, with cost and conversions" },
    { what: "Agency STR sheet", covers: `tabs to ${dlong(S.sheet_to)}`, kind: "agency_sheet", gives: "the agency's calls (Add / Exclude) and County's comments" },
    { what: "Campaign report", covers: `to ${dlong(S.campaigns_to)}`, kind: "campaign_days", from: monthStart, gives: "spend and conversions per campaign per day (month totals)" },
  ];

  const labels = Object.fromEntries(m.campaigns.map((c) => [c.id, c.label]));
  const spent = (f: Followup) => f.cost_before + f.cost_grace + f.cost_late;
  const exAllOnTime = D.ex.length > 0 && exLate === 0;
  const negKw = negHurt.filter((f) => f.type === "keyword_blocked");
  const negSearch = negHurt.filter((f) => f.type === "neg_blocks_good");
  const nov = cols.length >= 2 ? cols[cols.length - 2] : null, oct = cols.length >= 3 ? cols[cols.length - 3] : null;
  const cpc = (c: MonthRow | null) => (c && c.cd_conv ? c.cd_cost / c.cd_conv : 0);
  const cpcChange = cpc(nov) && cpc(oct) ? Math.round((100 * (cpc(nov) - cpc(oct))) / cpc(oct)) : null;

  const tiles: { href: string; label: string; value: string; sub: string; tone: "good" | "bad" | "warn" | "" }[] = [
    { href: "#done", label: "Excludes that went in since " + dshort(since), value: `${n0(D.ex.length - exLate)} of ${n0(D.ex.length)}`, sub: "on time", tone: exAllOnTime ? "good" : exLate ? "warn" : "" },
    { href: "#adds", label: "Adds past the deadline", value: n0(O.add.length), sub: `${n0(O.add.filter((f) => f.conv > 0).length)} of them converted`, tone: O.add.length ? "bad" : "good" },
    { href: "#negatives", label: "Negatives hurting us", value: n0(negHurt.length), sub: `${n0(negSearch.length)} block searches · ${n0(negKw.length)} block keywords`, tone: negHurt.length ? "bad" : "good" },
    { href: "#comments", label: "County comments open", value: n0(comments.length), sub: "no reply or no action", tone: comments.length ? "warn" : "good" },
    { href: "#results", label: "Cost per conversion", value: cpcChange === null ? "–" : `${cpcChange > 0 ? "+" : ""}${cpcChange}%`, sub: nov && oct ? `agency campaigns, CTM left out: ${monthName(nov.month)} vs ${monthName(oct.month)}` : "needs two whole months", tone: cpcChange === null ? "" : cpcChange > 0 ? "bad" : "good" },
  ];

  return (
    <>
      <PageHeader
        eyebrow={`Meeting brief · Google Ads changes to ${stamp(S.changes_to)}`}
        title="What to raise, and how to prove it"
        description={<>Every number is as of the change history&apos;s last line, <b className="text-foreground">{stamp(S.changes_to)}</b>. Each point says which file it comes from and how to check it yourself in Google Ads. Click any search to open its proof: every day it cost money and every change-history line that touched it.</>}
        actions={<><CopyText text={text} label="Copy the points" /><UpToPicker days={ledgerDays().days} value={led.to} /></>}
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {tiles.map((t) => (
          <a key={t.label} href={t.href} className="rounded-xl border bg-card p-4 transition-colors hover:bg-muted/40">
            <div className="text-[12px] text-muted-foreground">{t.label}</div>
            <div className={cn("tabular mt-1 text-2xl font-semibold", t.tone === "bad" && "text-bad", t.tone === "warn" && "text-warn", t.tone === "good" && "text-good")}>{t.value}</div>
            <div className="mt-0.5 text-[12px] text-muted-foreground">{t.sub}</div>
          </a>
        ))}
      </div>

      <Section title="The data behind every number" description={<>The raw files are in your Downloads folder, and a copy of each is kept in the locked archive. A number on this page can only be as new as the file it comes from: when the agency says something was done after these dates, load fresh files on <Link href="/data" className="text-primary hover:underline">Import data</Link>.</>}>
        <Card className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className={TH}>Source</th><th className={TH}>Covers</th><th className={TH}>File(s) used</th><th className={TH}>What it proves</th></tr></thead>
            <tbody className="divide-y">{SRC.map((x) => {
              const l = fileList(x.kind, x.from);
              const stale = x.kind === "campaign_days" && S.campaigns_to < S.search_terms_to;
              return (
                <tr key={x.kind}>
                  <td className={cn(TD, "font-medium")}>{x.what}</td>
                  <td className={cn(TD, "whitespace-nowrap", stale && "text-warn")}>{x.covers}{stale ? " (older than the search terms)" : ""}</td>
                  <td className={cn(TD, "min-w-[300px] text-[12.5px]")}>{l.length ? l.slice(0, 4).map((f) => <span key={f.sha} className="block"><span className="font-mono">{f.name}</span><span className="text-muted-foreground"> · {n0(f.rows)} rows{f.first_day ? ` · ${dshort(f.first_day)}–${dshort(String(f.last_day))}` : ""}</span></span>) : <span className="text-muted-foreground">not loaded</span>}{l.length > 4 ? <span className="block text-muted-foreground">and {l.length - 4} older</span> : null}</td>
                  <td className={cn(TD, "text-[12.5px] text-muted-foreground")}>{x.gives}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </Card>
      </Section>

      <Point id="done" n={1} tone="good" title={`Excludes: ${n0(D.ex.length - exLate)} of ${n0(D.ex.length)} went in on time since ${dlong(since)}`}
        claim={<>Do not raise these: the change history shows each one going in. In all, {n0(D.negatives)} negatives and {n0(D.keywords)} keywords were added in the agency campaigns since {dshort(since)} (sheet calls included).</>}
        check={[
          <>Google Ads › Tools › <b>Change history</b>, set the dates to {dshort(since)}–{dshort(asOf)}, filter <b>Keywords › Negative keyword</b>.</>,
          <>Or open <span className="font-mono">{fname("changes")}</span> in Excel and filter the Changes column for &quot;Negative&quot;.</>,
          <>Click a tab below to see each of its calls, then a search to see the exact change line (time, person, where).</>,
        ]}
        action={<div className="no-print flex flex-wrap items-center gap-1.5 text-[12.5px]"><span className="text-muted-foreground">Since</span>{quick.map((x) => <Link key={x.label} href={q({ since: x.d })} className={cn("rounded-md border px-2 py-1 hover:bg-muted", since === x.d && "border-primary bg-accent")}>{x.label}</Link>)}
          <form className="flex items-center gap-1" method="get">{one(sp.to) ? <input type="hidden" name="to" value={one(sp.to)} /> : null}<input type="date" name="since" defaultValue={since} className="h-7 rounded-md border bg-background px-1.5" aria-label="Since" /><button className="rounded-md border px-2 py-1 hover:bg-muted">Go</button></form></div>}>
        {D.byTab.length ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {D.byTab.map((t) => (
              <Link key={t.tab} href={`/daily?tab=${t.tab}#calls`} className="rounded-lg border bg-card p-3 hover:bg-muted/40">
                <div className="flex items-baseline justify-between"><span className="font-medium">{dshort(t.tab)} tab</span><span className={cn("text-[12px]", t.ex_late || t.add_late ? "text-warn" : "text-good")}>{t.ex_late || t.add_late ? [t.ex_late ? `${t.ex_late} Exclude${t.ex_late === 1 ? "" : "s"} late` : "", t.add_late ? `${t.add_late} Add${t.add_late === 1 ? "" : "s"} late` : ""].filter(Boolean).join(" · ") : "all on time"}</span></div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className={cn("h-full rounded-full", t.ex_late ? "bg-warn" : "bg-good")} style={{ width: `${t.ex ? (100 * (t.ex - t.ex_late)) / t.ex : 0}%` }} /></div>
                <div className="mt-2 text-[12.5px] text-muted-foreground">{n0(t.ex)} Excludes{t.add ? ` · ${n0(t.add)} Adds` : ""} · went in {t.days.map(dshort).join(", ")}</div>
              </Link>
            ))}
          </div>
        ) : <Card className="p-4 text-sm text-muted-foreground">Nothing from the sheet went in since {dlong(since)}.</Card>}
      </Point>

      <Point id="adds" n={2} tone="bad" title={`Adds: ${n0(O.add.length)} searches the sheet said to Add are still not keywords`}
        claim={<>Past their deadline on {stamp(S.changes_to)}. Ordered by what they converted, then by what they cost: the first lines are the money we are leaving on the table. &quot;Why open&quot; says what the data found.</>}
        check={[
          <>Google Ads › the campaign › <b>Keywords</b>, search the words: the keyword is not there, or it is paused.</>,
          <>Or open <span className="font-mono">{fname("keywords")}</span> and search the words (any order, singular or plural count as the same).</>,
          <>The sheet: open the tab named in the row, find the search, the Action column says Add.</>,
        ]}>
        <EvidenceTable labels={labels} right={[4, 5]} head={["Search", "Campaign › add into", "Sheet tab", "Due", "Conv", "Spent", "Why open"]}
          rows={O.add.map((f) => ({ id: f.id, tone: f.conv > 0 ? "bad" : "", cells: [f.term, `${lab(f.campaign)}${into(f) ? ` › ${into(f)}` : ""}`, dshort(f.call_day), dshort(f.due), f.conv ? n0(f.conv) : "–", inr(spent(f)), addWhy(f)] }))} />
      </Point>

      <Point id="negatives" n={3} tone="bad" title={`Negatives hurting us: ${n0(negHurt.length)}`}
        claim={<>Each one is a negative in the account today that stops searches we want ({n0(negSearch.length)}) or switches off our own enabled keywords ({n0(negKw.length)}). A broad or phrase negative blocks every search that contains its words, in any order. The fix is the same each time: take it out, and negate the junk searches it was meant for by their full search.</>}
        check={[
          <>Google Ads › the campaign › Keywords › <b>Negative keywords</b>, search the negative: its match type and level are as shown.</>,
          <>Or open <span className="font-mono">{fname("negative_inventory")}</span> and filter the Negative keyword column.</>,
          <>For &quot;blocks keywords&quot;: open <span className="font-mono">{fname("keywords")}</span>, filter the same campaign, and search the word: those enabled keywords contain it.</>,
        ]}>
        <NegHurtTable rows={negHurt} labels={labels} />
      </Point>

      <Point id="wrong" n={4} tone="warn" title={`Excludes in the wrong ad group: ${n0(O.wrong.length)}`}
        claim="The negative went in, but in another ad group, so the search keeps running where it ran. It must be at campaign level, or in the ad group where the search runs."
        check={[
          <>Open <span className="font-mono">{fname("search_terms")}</span>: the search ran in the ad group under &quot;It runs in&quot;.</>,
          <>Open <span className="font-mono">{fname("negative_inventory")}</span>: the negative sits only in the ad group under &quot;The negative is in&quot;.</>,
        ]}>
        {O.wrong.length ? <EvidenceTable labels={labels} right={[5]} head={["Search", "Campaign", "It runs in", "The negative is in", "Sheet tab", "₹ after due"]}
          rows={O.wrong.map((f) => ({ id: f.id, cells: [f.term, lab(f.campaign), f.ad_groups.join(", "), f.elsewhere, dshort(f.call_day), inr(f.cost_late)] }))} /> : <Card className="p-4 text-sm text-muted-foreground">None.</Card>}
      </Point>

      <Point id="excludes" n={5} tone={O.ex.length ? "warn" : "good"} title={`Excludes not blocked: ${n0(O.ex.length)}`}
        claim={<>Past the deadline and no negative blocks them anywhere in the campaign. Spend after the deadline in total: <b>{inr(O.ex.reduce((s, f) => s + f.cost_late, 0))}</b>. Where that is ₹0 the search has stopped on its own: close it as housekeeping, not as a fight.</>}
        check={[
          <>Open <span className="font-mono">{fname("negative_inventory")}</span>, filter the campaign: no negative contains all the words of the search.</>,
          <>Click a row: the proof lists every day it cost money after the deadline.</>,
        ]}>
        {O.ex.length ? <EvidenceTable labels={labels} right={[4, 5]} head={["Search", "Campaign › ad group", "Sheet tab", "Due", "Days over", "₹ after due", "Sheet wrote"]}
          rows={O.ex.map((f) => ({ id: f.id, tone: f.cost_late > 0 ? "bad" : "", cells: [f.term, lab(f.campaign) + (f.ad_groups[0] ? ` › ${f.ad_groups[0]}` : ""), dshort(f.call_day), dshort(f.due), n0(over(f)), inr(f.cost_late), f.written || "–"] }))} /> : <Card className="p-4 text-sm text-muted-foreground">None: every Exclude past its deadline is blocked.</Card>}
      </Point>

      <Point id="comments" n={6} tone="warn" title={`County comments not answered: ${n0(comments.length)}`}
        claim="County wrote a comment in the sheet, and either nobody replied or the data shows nothing was done about it."
        check={[<>The sheet: open the tab, find the search, read County&apos;s comment and the reply column next to it.</>, <>All of them, with a CSV for the agency, on the <Link href="/fix?type=county_comment" className="text-primary hover:underline">Fix list</Link>.</>]}>
        {comments.length ? <EvidenceTable labels={labels} limit={10} head={["Search", "Campaign", "County wrote", "Still to do"]}
          rows={comments.map((f) => ({ id: null, cells: [f.term, lab(f.campaign), f.note.replace(/^County wrote: /, ""), f.todo] }))} /> : <Card className="p-4 text-sm text-muted-foreground">None.</Card>}
      </Point>

      <Point id="due" n={7} tone="" title="Due next: reminders, not misses"
        claim="These calls are inside their deadline. Raise them only as a reminder."
        check={[<>The sheet: the tab&apos;s Add and Exclude rows. The deadline is the tab&apos;s day plus {led.grace} working days; a weekend moves it to Monday.</>]}>
        {brief.due.length ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{brief.due.map((t) => (
            <div key={t.tab} className="rounded-lg border bg-card p-3"><div className="font-medium">{dshort(t.tab)} tab</div><div className="text-[12.5px] text-muted-foreground">due {dlong(t.due)}</div><div className="mt-1 text-[13px]">{n0(t.ex)} Excludes · {n0(t.add)} Adds</div></div>
          ))}</div>
        ) : <Card className="p-4 text-sm text-muted-foreground">Nothing is waiting inside its deadline.</Card>}
      </Point>

      <Point id="results" n={8} tone={cpcChange !== null && cpcChange > 0 ? "bad" : ""} title="Results: month by month"
        claim={<>The agency campaigns only (Google&apos;s CTM campaign left out). Compare whole months only: a month marked &quot;x of y days&quot; is not complete. Conversions are Google&apos;s count, not CRM leads.</>}
        check={[
          <>Google Ads › Campaigns, set the date to the month, filter out the CTM campaign: total Cost and Conversions match the Spend and Conversions rows.</>,
          <>Or open the campaign report files ({fileList("campaign_days", monthStart).map((f) => f.name).slice(0, 4).join(", ") || "none loaded"}) and add up Cost and Conversions for the month.</>,
        ]}>
        <Card className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className={TH}></th>{cols.map((c) => <th key={c.month} className={cn(TH, "text-right")}>{monthName(c.month)}</th>)}</tr></thead>
            <tbody className="divide-y">{monthRows(cols).map((r) => <tr key={r.label} className={r.head ? "bg-muted/30" : ""}><td className={cn(TD, r.head ? "font-medium" : "pl-5 text-muted-foreground")}>{r.label}</td>{r.cells.map((c, i) => <td key={i} className={cn(TD, "tabular text-right")}>{c}</td>)}</tr>)}</tbody>
          </table>
        </Card>
        <Explain>Named searches: Google&apos;s search terms report, which leaves out the searches Google does not name (about 40% of the money). Buying intent comes from County&apos;s words in config/intent.json (see Search quality). Follow-through counts the sheet tabs of each month, checked against the change history to {stamp(S.changes_to)}.</Explain>
      </Point>
    </>
  );
}

/** One point for the meeting: what the data says, how to check it yourself, and the evidence. */
function Point({ id, n, tone, title, claim, check, action, children }: { id: string; n: number; tone: "good" | "bad" | "warn" | ""; title: string; claim: ReactNode; check: ReactNode[]; action?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="mb-10 scroll-mt-20">
      <div className="mb-2 flex flex-wrap items-start justify-between gap-3">
        <h2 className="flex items-baseline gap-2 text-lg font-semibold">
          <span className={cn("tabular inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[12px] text-white", tone === "good" ? "bg-good" : tone === "bad" ? "bg-bad" : tone === "warn" ? "bg-warn" : "bg-muted-foreground")}>{n}</span>
          {title}
        </h2>
        {action}
      </div>
      <p className="mb-3 max-w-3xl text-[13.5px] text-muted-foreground">{claim}</p>
      <details className="mb-3 rounded-lg border border-dashed bg-muted/20 px-3 py-2 text-[13px]">
        <summary className="cursor-pointer font-medium">How to check this yourself</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5">{check.map((c, i) => <li key={i}>{c}</li>)}</ol>
      </details>
      {children}
    </section>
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
