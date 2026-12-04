"use client";
/**
 * Meeting brief evidence: a table whose rows open the case file of that search (every day it cost money,
 * every change-history line that touched it, the sheet's call), so each point can be proved on the spot.
 */
import * as React from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/format";
import { Card } from "./ui";
import { CaseFile } from "./case-file";

export interface EvRow { id: string | null; cells: string[]; tone?: "bad" | "warn" | "" }

export function EvidenceTable({ head, rows, labels, limit = 15, right = [] }: { head: string[]; rows: EvRow[]; labels: Record<string, string>; limit?: number; right?: number[] }) {
  const [sel, setSel] = React.useState<string | null>(null);
  const [all, setAll] = React.useState(false);
  const shown = all ? rows : rows.slice(0, limit);
  const lab = (c: string) => labels[c] ?? c;
  return (
    <>
      <Card className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>{head.map((h, i) => <th key={h} className={cn("px-3 py-2 font-medium", right.includes(i) && "text-right")}>{h}</th>)}<th className="w-8" /></tr>
          </thead>
          <tbody className="divide-y">
            {shown.map((r, i) => (
              <tr key={i} onClick={r.id ? () => setSel(r.id) : undefined} className={cn(r.id && "cursor-pointer hover:bg-muted/40")} title={r.id ? "Open the proof: every day it cost money and every change-history line" : undefined}>
                {r.cells.map((c, j) => <td key={j} className={cn("px-3 py-2 align-top", j === 0 && "font-medium", right.includes(j) && "tabular text-right", j === 0 && r.tone === "bad" && "text-bad")}>{c}</td>)}
                <td className="px-2 py-2 text-muted-foreground">{r.id ? <ChevronRight className="size-4" /> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {rows.length > limit ? (
        <button onClick={() => setAll(!all)} className="no-print mt-2 text-[13px] text-primary hover:underline">{all ? "Show fewer" : `Show all ${rows.length}`}</button>
      ) : null}
      <CaseFile id={sel} onClose={() => setSel(null)} label={lab} />
    </>
  );
}
