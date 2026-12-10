# Case Team monthly report

The source of the Retool workflow **Case Team report**, which builds the Case
Team's monthly Google Slides report from Clerk's database (TEC-2280). Figure
definitions are in the Linear document "Case Team report definitions" on that
issue.

Retool runs the workflow; this folder is where its code is written, reviewed
and kept. Change a file here first, then copy it into Retool.

## What a run does

1. `whoami` and `setup` work out the environment from the database user
   (`clerk_staging_reader` is staging; `clerk_prod_reader` and `clerk_prod`
   are production; anything else stops the run), and read the inputs.
2. `readPrevious` and `readHistory` read last month's saved figures and
   every saved month from the start of last financial year to this one,
   and `readSettings` reads the settings sheet. `slide4` to `slide9` and
   `renters` read this month's figures from Clerk. `figures` turns them
   into placeholder values, chart data and the sentences. If this month
   already has a saved row and the run isn't forced, its saved figures
   are used in place of Clerk's.
3. `isSnapshot`: in snapshot mode, `saveSnapshotOnly` saves the month's row
   and the run ends.
4. Otherwise `folders` finds or creates the financial year folder, and
   `alreadyMade` stops the run unless it is forced: `existingLink` posts the
   existing report's link to the tech channel.
5. `saveSnapshot` saves the month's row (keeping an existing one unless
   forced), then the run copies the chart
   spreadsheet and deck templates, fills them, and swaps in the charts.
6. `readDeck` reads the filled deck back and `leftovers` lists any
   placeholder still in it, alongside `figures`' warnings. `postReport`
   posts the deck's link and the warnings to the report channel.

If any block fails, `failureAlert`, the workflow's global error handler,
posts the failure and a link to the run to the tech channel. Snapshot mode
posts nothing unless it fails.

Inputs, as JSON on the start trigger:

| Input | Values | Default |
| --- | --- | --- |
| `month` | `YYYY-MM` or `YYYY-MM-DD` | The month just ended, in Melbourne |
| `mode` | `report` or `snapshot` (saves the figures only, no files) | `report` |
| `force` | `true` makes a new report even if one exists, and replaces the month's saved row | `false` |

### Saved capacity

Clerk only knows today's case capacity, not what it was in a past month, so
each saved row records where its capacity came from in `capacity_source`:

| Value | When | What to do |
| --- | --- | --- |
| `calculated` | The run was in the first 7 days after the month ended, so today's capacity is the month's own | Nothing |
| `current` | The run was later, or for an older month, so today's capacity stands in | Replace it with the month's real figure if there is one |
| `spreadsheet` | Copied from CT Monthly Dash by `backfill/published_history.sql` | Nothing; re-run that file after forcing any of its months |

Run each month's report in its first week so its capacity is saved as
`calculated`.

A month's saved row is its record: its numbers, for later months'
reports, and under `slides_content`, everything the run filled into the
month's Slides file (every value, sentence and chart's data). A run
without force keeps the row and, if the month's Slides file is missing,
makes a new one from it, so it matches the original even after Clerk's
data has changed. If the template has changed since, a value the saved
content lacks is worked out from the month's saved numbers, and a chart
whose column names have changed is rebuilt from them. A forced run
recalculates the month from Clerk and replaces the whole row, including
a `spreadsheet` month's published figures.

A row without `slides_content` (a backfilled month, or one saved before
it was kept) has its Slides file made from its saved numbers instead,
with the sentences and charts worked out again around them. Slide 9's
monthly chart and last year's day one for the forecast then come from
Clerk. `backfill/published_history.sql` removes `slides_content` from
the months it changes, since it would still hold the replaced figures.

Slide 5's chart takes each earlier month with a saved row from that row.

## Layout

- `blocks/`: one file per workflow block with code, named after the block.
  Clerk queries take `:month`, so they also run in `psql`; the generator turns
  it into `{{ setup.data.month }}`. Retool Database queries use Retool's
  `{{ }}` directly.
- `monthly_report.sql`: the snapshot table in Retool Database. Retool keeps
  separate staging and production databases, and the table exists in both.
- `build/generate.py`: builds the workflow import from an export.
- `templates/`: the builder for the chart spreadsheet template.
- `test/`: runs `setup` and `figures` against saved query results, and
  checks the other code blocks and the Slack messages.

## Changing the workflow

A change to a block's code: edit its file, run the test, and paste the file
into that block in Retool. The schedule runs the latest published release,
not the editor's draft, so publish a release once the change is committed,
described as "Code matches develop at <commit> (reports/case-team)".

A change to the blocks themselves (added, removed or reconnected): add or
reconnect them in the editor, and update `build/generate.py` to match, so a
rebuild from an export has them too. To rebuild, export the workflow from
Retool and build a new import:

```bash
python3 build/generate.py <export.json> <import.json>
```

The generator keeps the settings that live only in Retool. An import is a new
workflow with a new ID, so before deleting the old one check that the new one
has the monthly schedule trigger, `failureAlert` as its global error handler
and a published release.

## Access

A production run reads production data from Clerk, and the schedule runs the
latest published release. Retool admins can edit every workflow, and so can
the built-in editor group, whose access to all workflows comes from a
built-in role that can't be narrowed to exclude this one. Other users have
no access to workflows. An edit reaches the scheduled run only when someone
publishes a release, and Retool's audit logs record who changed and
published what.

## Backfilling past months

The **Case Team report backfill** workflow saves a range of past months'
figures, so the trend charts and comparisons have them. It runs the published
Case Team report once per month, oldest first, in snapshot mode with force,
so each month's saved figures are replaced and no files are made. Run it in
the environment to fill, with test JSON parameters such as:

```json
{"from": "2025-07", "to": "2026-10"}
```

`backfill/` holds its code blocks: `months` lists the runs, the `runMonths`
loop block runs the Case Team report for each (Retool Workflow runner, run
until finished, parameters `{{ value }}`), and `summary` lists the months
run. The loop stops at the first month that fails; re-run from that month.
Each month's own run, in the Case Team report's run history, logs whether
it saved. Capacity is saved as today's for a past month (`capacity_source`
`current`).

Clerk keeps no past capacity, and the undated "provided legal services" tick
makes recalculated renters helped higher than what was reported, so
`backfill/published_history.sql` replaces both with CT Monthly Dash's
published figures for July 2025 to October 2026, recalculates % of capacity
used, and marks those months `spreadsheet`. A month without a usable
published figure is left out rather than estimated: it deletes October 2025's
row (see the file). Slide 10's forecast skips
months left out like this, and joins its Actual line across them. Backfill
from July 2025 first, so every other month of last year has a row. Run it in
a Retool Database query in each environment after backfilling (it names the
environment to update, twice). A later backfill of those months with force
overwrites it, so re-run it afterwards.

The query editor is Retool's Query Library (Resources, Query Library): make
a new query on the Retool Database resource and pick the environment at the
bottom left.

## Testing

```bash
node test/test.js
```

`test/fixtures/` holds the Clerk queries' results for February and September
2026 from the local database. Refresh a month's fixtures after changing a
query, with `just dev` running:

```bash
test/fixtures.sh 2026-02-01
```

## Blocks set up only in Retool

These blocks have no code file. Drive calls pass `supportsAllDrives=true`.

| Block | Resource | Call |
| --- | --- | --- |
| `readSettings` | Reports Sheets | Read data from `{{ setup.data.settingsSheetId }}`, A1 notation `targets!A:B`, as formatted strings |
| `findExisting` | Reports Drive | `GET /files`, the month's deck by name in the deck folder |
| `copyChartSheet` | Reports Drive | `POST /files/{id}/copy` of the chart template into `Chart data` |
| `writeChart`, `writeChart2`, `writeChart3`, `writeChart6`, `writeChart7`, `writeChart9`, `writeChart10` | Reports Sheets | Update the copy's tab of the same slide from `figures.data.charts`, with an A1 range that names the tab. The generator sets each one's tab and range (`CHART_WRITES`) and creates the missing ones from `writeChart6` |
| `readCharts` | Reports Sheets | Get spreadsheet info for `{{ copyChartSheet.data.id }}`, for `chartRequests` to find each tab's chart |
| `copyDeck` | Reports Drive | `POST /files/{id}/copy` of the deck template into the year's folder |
| `fillText`, `fillCharts` | Reports Slides | `POST /presentations/{id}:batchUpdate` |
| `readDeck` | Reports Slides | `GET /presentations/{id}` of the filled copy, for `leftovers` |
| `findFolder`, `createFolder` | Reports Drive | Workflow functions taking `name` and `parentId`, used by `folders` |
| `slackReport` | Anikabot - Case Team report | Workflow function taking `text`: `POST` with JSON body `text: {{ text }}`, used by `postReport` |
| `slackAlert` | Anikabot - tech alerts | The same, used by `existingLink` and `failureAlert` |

Retool quirks that shape the code:

- A code block can't contain a literal double brace, so placeholders are built
  from single characters.
- Request bodies are sent as per-field rows: `parents` is an array row,
  `[{{ id }}]`.
- A Branch can't rejoin the main path, so the folder lookup calls workflow
  functions from a code block instead of branching.
- Block outputs are hard to find in the editor, so blocks log what matters.
- A REST query whose URL path was never typed in fails with "Cannot read
  properties of undefined (reading 'replace')". Type a character into the
  path and delete it.

`failureAlert` is set as the global error handler from its block menu
(Add global error handler), and isn't connected to any other block.

## Slack setup

The workflow posts through incoming webhooks on the Anikabot Slack app, one
Retool REST API resource per purpose, each with a webhook per environment as
its base URL:

| Resource | Production | Staging |
| --- | --- | --- |
| Anikabot - Case Team report | `#case-team-report` | `#alerts_test` |
| Anikabot - tech alerts | `#tech` | `#alerts_test` |

Messages from staging say "(staging)".

## Google setup

The service account `retool-reports` is a Contributor on the **Case Team
Reports** shared drive, used by the Reports Drive, Reports Slides and Reports
Sheets resources. The drive holds:

```
Case Team Reports/
  Templates/          the deck and chart spreadsheet templates
  FY25-26/            one folder per financial year, made by the run
    Chart data/       that year's chart spreadsheets
  Test/               staging runs, with the same folders inside
```

The **Case Team report settings** sheet in Templates holds each year's target
number of renters helped, set by the board, on its `targets` tab:

| Financial year | Target |
| --- | --- |
| FY26/27 | 425 |

Add each year's row once the board sets it, and keep past years' rows so
re-running an old month uses the target it had. Without a row for the year,
the report uses last year's target and warns; anything but a whole number
stops the run.

`blocks/setup.js` holds the templates' and settings sheet's IDs. Each tab of
the chart template named `slideN` holds one chart, which replaces the
`chart_sN` placeholder box on the deck; the run finds the charts by tab, so
a template can be replaced or a chart redrawn without changing code.

## Templates

The deck template is edited directly in Google Slides. Each figure is a
placeholder, its name in double braces, which `figures` fills with the
value of the same name:

- Table cells hold short codes, `tN_row_col`, mapped to their figures at
  the end of `figures`, so long names don't wrap the cells.
- Sentences that change with the figures, such as `s6_open_change`, are
  whole placeholders; the rest of the text is typed in the template.
- Slides can't set text in capitals, so the kickers are typed that way;
  `figures` fills `AS AT` and `IN` followed by a date placeholder in
  capitals.
- Each chart is a borderless box holding `chart_sN`, which the run swaps
  for the chart on the chart template's `slideN` tab, scaled to fit.

The chart template is built, then fine-tuned in Sheets where openpyxl can't
set something; carry such changes back into the builder so a rebuilt
template keeps them:

```bash
uv run --with openpyxl python templates/build_chart_template.py <template.xlsx>
```

Upload it to `Templates/` as a Google Sheets file, and put its ID in
`blocks/setup.js`. Each chart is sized like its box on the deck, and its
series' colours follow the column order `figures` writes.
