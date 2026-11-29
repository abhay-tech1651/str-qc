import Link from "next/link";
import { Database } from "lucide-react";
import { getModel, hasData } from "@/lib/store";
import { ledgerDays } from "@/lib/ledger";
import { getQuality } from "@/lib/quality";
import { INTENTS, VERDICTS, type IntentKey, type Money } from "@/lib/quality-core";
import { cn, dlong, dshort, inr, n0, pcolor } from "@/lib/format";
import { Card, EmptyState, Explain, PageHeader, ProjectTag, Section } from "@/components/ui";
import { QualityTable } from "@/components/audit-views";
import { UpToPicker } from "@/components/upto-picker";

export const dynamic = "force-dynamic";
export const metadata = { title: "Search quality" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const LABEL: Record<IntentKey, string> = { high: "High intent", medium: "Medium intent", competitor: "Competitor, by design", low: "Low intent", none: "Intent not read" };
const MEANS: Record<IntentKey, string> = {
  high: "Our project, or our sector with a buying word (3 bhk, price, flats, buy).",
  medium: "Our sector alone, a city with a buying word but not our sector, or our brand word in a brand campaign.",
  competitor: "Another builder's project in a competitor campaign: that campaign is there to show for these searches.",
  low: "Another builder or County project, rent, budget, research, or what County does not want for that project.",
  none: "The intent words were not loaded.",
};
const FILL: Record<IntentKey, string> = { high: "var(--good)", medium: "var(--info)", competitor: "var(--muted-foreground)", low: "var(--warn)", none: "var(--border)" };

/** One bar split by intent, by spend. */
function IntentBar({ by, className }: { by: Record<IntentKey, Money>; className?: string }) {
  const total = INTENTS.reduce((s, i) => s + by[i].cost, 0);
  return (
    <div className={cn("flex h-3 w-full overflow-hidden rounded-full bg-muted", className)} role="img" aria-label={INTENTS.map((i) => `${LABEL[i]} ${pct(by[i].cost, total)}%`).join(", ")}>
      {INTENTS.filter((i) => by[i].cost > 0).map((i) => <div key={i} title={`${LABEL[i]}: ${inr(by[i].cost)} (${pct(by[i].cost, total)}%)`} style={{ width: `${(by[i].cost / Math.max(1, total)) * 100}%`, background: FILL[i] }} className="h-full border-r border-card last:border-r-0" />)}
    </div>
  );
}

export default async function QualityPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const Q = hasData() ? getQuality(one(sp.to)) : null;
  if (!Q) {
    return (
      <>
        <PageHeader eyebrow="Search quality" title="Are we paying for searches with buying signals?" />
        <EmptyState icon={<Database className="size-8" />} title="No data yet">Load the search terms report and the agency sheet on <Link href="/data" className="text-primary hover:underline">Data</Link>.</EmptyState>
      </>
    );
  }
  const m = getModel();
  const labels = Object.fromEntries(m.campaigns.map((c) => [c.id, c.label]));
  const names = new Map(m.projects.map((p) => [p.id, p.name]));
  const T = Q.total;
  const all = INTENTS.reduce((s, i) => s + T[i].cost, 0);
  const allConv = INTENTS.reduce((s, i) => s + T[i].conv, 0);
  const shown = INTENTS.filter((i) => T[i].searches > 0);
  const wk = Q.weeks;
  const first = wk[0], last = wk[wk.length - 1];
  const share = (by: Record<IntentKey, Money>, i: IntentKey) => pct(by[i].cost, INTENTS.reduce((s, x) => s + by[x].cost, 0));
  const L = Q.lists;

  return (
    <>
      <PageHeader
        eyebrow={`Search quality · ${dshort(Q.from)} – ${dshort(Q.to)}`}
        title="Are we paying for searches with buying signals?"
        description={<>
          From {dlong(Q.from)} to {dlong(Q.to)}, <b className="text-foreground">{inr(T.high.cost)}</b> ({pct(T.high.cost, all)}%) went to high-intent searches, {inr(T.medium.cost)} ({pct(T.medium.cost, all)}%) to medium, {inr(T.competitor.cost)} ({pct(T.competitor.cost, all)}%) to competitor searches in the competitor campaigns, and <b className="text-foreground">{inr(T.low.cost)}</b> ({pct(T.low.cost, all)}%) to low.{" "}
          High-intent searches brought {n0(T.high.conv)} of the {n0(allConv)} conversions.
          {first && last && first !== last ? <> From the week of {dshort(first.from)} to the week of {dshort(last.from)}, the low-intent share went from {share(first.by, "low")}% to {share(last.by, "low")}% and the high-intent share from {share(first.by, "high")}% to {share(last.by, "high")}%.</> : null}{" "}
          Intent comes from County&apos;s words in config/intent.json; every row below says which words gave it.
        </>}
        actions={<UpToPicker days={ledgerDays().days} value={Q.to} />}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {shown.map((i) => (
          <Card key={i} className="p-5">
            <div className="flex items-center gap-2 text-[13px] font-medium"><span className="size-2.5 rounded-[3px]" style={{ background: FILL[i] }} />{LABEL[i]}</div>
            <div className="tabular mt-1 text-[26px] font-semibold leading-tight tracking-tight">{inr(T[i].cost)}</div>
            <div className="mt-1 text-[12.5px] text-muted-foreground">{pct(T[i].cost, all)}% of spend · {n0(T[i].searches)} searches · {n0(T[i].conv)} conversions{T[i].conv > 0 ? ` · ${inr(T[i].cost / T[i].conv)} each` : ""}</div>
            <p className="mt-2 text-[12.5px] leading-snug text-muted-foreground">{MEANS[i]}</p>
          </Card>
        ))}
      </div>

      <Section title="Week by week" description="The share of each week's spend by buying intent. The goal: the green part grows, the amber part shrinks. Grey is competitor searches in the competitor campaigns.">
        <Card className="divide-y">
          {wk.map((w) => {
            const tot = INTENTS.reduce((s, i) => s + w.by[i].cost, 0);
            const conv = INTENTS.reduce((s, i) => s + w.by[i].conv, 0);
            return (
              <div key={w.from} className="grid items-center gap-3 px-4 py-3 sm:grid-cols-[150px_minmax(0,1fr)_330px]">
                <span className="text-[13.5px] font-medium">{dshort(w.from)} – {dshort(w.to)}</span>
                <IntentBar by={w.by} />
                <span className="tabular text-[12.5px] text-muted-foreground"><span className="font-medium text-good">{share(w.by, "high")}% high</span> · {share(w.by, "medium")}% medium · {share(w.by, "competitor")}% competitor · <span className="font-medium text-warn">{share(w.by, "low")}% low</span> · {inr(tot)} · {n0(conv)} conv.</span>
              </div>
            );
          })}
        </Card>
        <Explain>Each bar is one week of Google&apos;s search terms report, split by the buying intent of each search. A search keeps one intent; the week it ran decides where its spend goes.</Explain>
      </Section>

      <Section title="By project" description="The same split for each project.">
        <div className="grid gap-4 md:grid-cols-2">
          {Q.byProject.filter((p) => names.has(p.project)).map((p) => {
            const tot = INTENTS.reduce((s, i) => s + p.by[i].cost, 0);
            return (
              <Card key={p.project} className="p-5">
                <div className="flex items-baseline justify-between gap-2"><ProjectTag name={names.get(p.project) ?? p.project} color={pcolor(p.project)} className="text-[15px] font-semibold text-foreground" /><span className="tabular text-[15px] font-semibold">{inr(tot)}</span></div>
                <IntentBar by={p.by} className="mt-3" />
                <div className="mt-2 text-[12.5px] text-muted-foreground"><span className="font-medium text-good">{share(p.by, "high")}% high</span> ({n0(p.by.high.conv)} conv.) · {share(p.by, "medium")}% medium ({n0(p.by.medium.conv)}) · {share(p.by, "competitor")}% competitor ({n0(p.by.competitor.conv)}) · <span className="font-medium text-warn">{share(p.by, "low")}% low</span> ({n0(p.by.low.conv)})</div>
              </Card>
            );
          })}
        </div>
      </Section>

      <Section title="The sheet's calls against the signals" description="Every search in the period: its buying intent (rows) and what the sheet said (columns). Searches, and the money spent on them.">
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[13px]">
            <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
              <tr><th className="px-4 py-2 text-left font-medium">Intent</th>{VERDICTS.map((v) => <th key={v} className="px-3 py-2 text-right font-medium">{v}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {shown.map((i) => (
                <tr key={i}>
                  <td className="px-4 py-2 font-medium"><span className="mr-2 inline-block size-2.5 rounded-[3px]" style={{ background: FILL[i] }} />{LABEL[i]}</td>
                  {VERDICTS.map((v) => {
                    const c = Q.matrix[i][v];
                    const flag = (i === "high" && v === "Exclude") || (i === "low" && v === "Add");
                    return <td key={v} className={cn("tabular px-3 py-2 text-right", flag && c.searches ? "font-medium text-bad" : "")}>{c.searches ? <>{n0(c.searches)}<span className="block text-[11.5px] font-normal text-muted-foreground">{inr(c.cost)}</span></> : <span className="text-muted-foreground">–</span>}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Explain>Red cells are calls that go against the signals: an Exclude of a high-intent search, or an Add of a low-intent search. Brand searches in non-brand campaigns (SOP rule 1) and County&apos;s other project names are left out of the red counts below, because they are excluded there on purpose.</Explain>
      </Section>

      <Section title={`Excluded, but high intent: ${n0(L.ex_high.n)}`} description={<>The sheet said Exclude for these searches, but they name our project or our sector with a buying word. {inr(L.ex_high.cost)} spent, {n0(L.ex_high.conv)} conversions. County to check each one: an Exclude here can stop buyers.</>}>
        <QualityTable rows={L.ex_high.rows} labels={labels} csvName="excluded-high-intent" />
      </Section>

      <Section title={`Added, but low intent: ${n0(L.add_low.n)}`} description={<>The sheet said Add, but the search names another builder or County project, rent, budget or research, or what County does not want for that project. {inr(L.add_low.cost)} spent, {n0(L.add_low.conv)} conversions. County to check: a keyword here buys more of the same.</>}>
        <QualityTable rows={L.add_low.rows} labels={labels} csvName="added-low-intent" />
      </Section>

      <Section title={`Low intent, still running, no conversion: ${n0(L.low_running.n)}`} description={<>The sheet left these as they are (or never listed them), nothing blocks them, and they have not converted. {inr(L.low_running.cost)} spent. Candidates to exclude by their full search; County decides.</>}>
        <QualityTable rows={L.low_running.rows} labels={labels} csvName="low-intent-running" />
      </Section>

      <Section title={`High intent, not a keyword, no call: ${n0(L.high_no_kw.n)}`} description={<>Searches with our project or our sector and a buying word that are not a keyword in their campaign, and the sheet made no call on them. {inr(L.high_no_kw.cost)} spent, {n0(L.high_no_kw.conv)} conversions. Candidates to add as keywords (in the ad group that fits); County decides.</>}>
        <QualityTable rows={L.high_no_kw.rows} labels={labels} csvName="high-intent-no-keyword" />
      </Section>

      <Section title="How this is worked out">
        <Card className="p-5 text-[13.5px] leading-relaxed text-muted-foreground">
          <ul className="list-disc space-y-1.5 pl-5">
            <li><b className="text-foreground">Intent</b> is read from the words of each search with County&apos;s lists in config/intent.json (brand names, our sectors, buying words, cities, low words, what County does not want per project). A word in none of the lists is read as another builder&apos;s or project&apos;s name. Change the lists there, not in the code.</li>
            <li><b className="text-foreground">Spend, clicks and conversions</b>: Google&apos;s search terms report, {dshort(Q.from)} to {dshort(Q.to)}; conversions are Google&apos;s count, not CRM leads.</li>
            <li><b className="text-foreground">The sheet said</b>: the last Add, Exclude or Discuss for the search in that campaign, up to the {dshort(Q.to)} tab. Each list shows the costliest 300.</li>
          </ul>
        </Card>
      </Section>
    </>
  );
}
