# Dated notes

Every meeting with the agency and every recheck of the account gets one dated note, so what was said, what the numbers were and what was decided can be reconciled later.

## Where they live

- `data/notes/YYYY-MM-DD-<topic>.md`: the note itself, for example `data/notes/2026-11-23-str-meeting.md`.
- `data/meeting/`: printable briefs handed out in a meeting.

Both folders quote the agency's search terms and spend, so they are **never committed as plain files**. `npm run save` seals them into `vault/data.qcvault` together with `data/app/`, and opening the vault on another machine brings them back.

- `data/notes/log/`: the **day-by-day log** of the STR work since 4 Nov 2026. For each day it holds what the owner asked and decided (in their words), what the data showed, what the agency did and what was built. `PATTERNS.md` there reads across the days: how the agency works, how County's rules grew, what is still open. Add a new day file after every session.

## What each note holds

1. The date, which sheet tabs it covers, and when the Google Ads reports were downloaded.
2. Each point raised, with the exact searches, campaign, ad group, level (campaign / ad group / shared list) and rupees behind it.
3. How every number is calculated, so it can be checked again.
4. What was decided, and by whom (County or agency).
5. Any change made to the dashboard's rules that day, with the before and after counts.

## To reconcile a note

Open the data saved that day (the `Save dashboard data (...)` commit), set **Checked up to** on the dashboard to the last tab in the note, and compare the Overview, Fix list and Every search pages with the note. Later data will show what was done since.

## Index

| Date | Note | What |
|---|---|---|
| 23 Nov 2026 | `data/notes/2026-11-23-str-meeting.md` | STR meeting: tabs not applied (18 to 22 Nov), money after the call, one-word negatives, negatives blocking wanted searches by intent, County's project-name rule, every County comment against the account, Adds by intent, converted searches now blocked, Excludes with buying intent |
| 4 to 25 Nov 2026 | `data/notes/log/` (one file per day or few days, plus `PATTERNS.md`) | The day-by-day log of requests, decisions, findings and agency changes, and the patterns across them |
| 25 Nov 2026 | `data/notes/2026-11-25-followthrough.md` | Follow-through after the 23 Nov meeting: Excludes from the 18 to 22 Nov tabs applied on 24 Nov, Adds still not done, the five meeting negatives still in place, new one-word negatives, Notes-tab words in shared lists, other account changes 23 to 25 Nov. Exports of 25 Nov 5:14 pm, not yet loaded into the dashboard |
| 27 Nov 2026 | `data/notes/2026-11-27-str-meeting-prep.md` | Prep for the 27 Nov STR meeting: the dashboard checked against the raw exports (search terms, sheet, negatives, keywords), the tabs 18 to 26 Nov, no keyword added since 23 Nov, what is still unchanged from the 25 Nov call, new one-word negatives, account changes with no note in the sheet, new County comments, what County must decide |
| 25 Nov 2026 (evening) | `data/notes/2026-11-25-dashboard-rebuild.md` | The dashboard rebuilt on one engine: why the pages disagreed, the rules added (deadline, wrong place, SOP rule 1, County's comments and project names, shared-list words, CTM apart), the agency scorecard and the before and after counts on the Fix list |
| 29 Nov 2026 | `data/notes/2026-11-29-review-and-search-quality.md` | Whole-dashboard review on the 27 Nov data: the false "No change" day, the "(Other)" label, the keyword-batch warning, the Search quality page and its numbers by intent, week and project, the rules added with it; the refreshed guide in `data/meeting/2026-11-29-dashboard-guide.html` |
| 3 Dec 2026 (evening) | `data/notes/2026-12-03-dispute-proofing.md` | Why ROI's "done" and the dashboard disagreed (word-for-word keyword matching, County's not-for-us rules, negatives in another campaign), the fixes, the missing 30 Nov tab |
