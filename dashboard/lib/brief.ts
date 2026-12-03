import "server-only";
import { engineHelpers } from "./engine";
import { dataVersion, liveInventory, loadedFiles, memo, readTable } from "./store";
import { fixList, getFollowup, getLedger } from "./ledger";
import { scorecard } from "./followup-core";
import { buildBrief, type Brief } from "./brief-core";
import type { FixItem } from "./ledger";
import type { Ledger } from "./ledger-core";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const addDay = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

export interface Sources {
  /** the change history's last line (date and time, as Google wrote it) */
  changes_to: string;
  /** the newest negative keyword report, keyword report and search terms day, and the sheet's last tab */
  negatives_of: string; keywords_of: string; search_terms_to: string; sheet_to: string; campaigns_to: string;
}

/** Meeting brief (brief-core.ts) for the ledger's "checked up to" day and a "since" day, kept until the data changes. */
export function getBrief(toParam?: string | null, sinceParam?: string | null): { led: Ledger; brief: Brief; sources: Sources; fixes: FixItem[] } | null {
  const led = getLedger(toParam);
  if (!led) return null;
  const changes = readTable("changes");
  const last = changes.reduce((m, c) => (String(c.day ?? "") > m ? String(c.day) : m), "");
  const since = sinceParam && ISO.test(sinceParam) ? sinceParam : addDay(last || led.to, -6);
  const brief = memo(`brief:${led.to}:${since}`, `${dataVersion()}|${led.to}|${since}`, () =>
    buildBrief(engineHelpers(), led, getFollowup(led).items, { searchTerms: readTable("search_terms"), campaignDays: readTable("campaign_days"), changes, since, scorecard }));
  const files = loadedFiles();
  const newest = (kind: string) => files.filter((f) => f.kind === kind).map((f) => String(f.last_day ?? "")).sort().pop() ?? "";
  const cdTo = readTable("campaign_days").reduce((m, r) => (String(r.day ?? "") > m ? String(r.day) : m), "");
  // the change history file can end after its last kept row (a negative list applied has no row): take the later one
  const fileLast = files.filter((f) => f.kind === "changes").map((f) => String(f.last_change ?? "")).sort().pop() ?? "";
  const sources: Sources = {
    changes_to: fileLast > brief.changes_to ? fileLast : brief.changes_to,
    negatives_of: liveInventory()?.as_of ?? "",
    keywords_of: newest("keywords"),
    search_terms_to: readTable("search_terms").reduce((m, r) => (String(r.day ?? "") > m ? String(r.day) : m), ""),
    sheet_to: readTable("agency_calls").reduce((m, r) => (String(r.day ?? "") > m ? String(r.day) : m), ""),
    campaigns_to: cdTo,
  };
  return { led, brief, sources, fixes: fixList(led) };
}
