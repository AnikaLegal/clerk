// Runs the setup and figures blocks outside Retool against saved query
// results (fixtures/, from a local database) and checks the figures
// verified against the February and September 2026 reports.
// Usage: node test/test.js
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const here = __dirname;
const block = (name, ...scope) =>
  new Function(...scope, fs.readFileSync(path.join(here, "..", "blocks", `${name}.js`), "utf8"));
const fixture = (query, month) => {
  const name = typeof query === "number" ? `slide${query}` : query;
  return JSON.parse(fs.readFileSync(path.join(here, "fixtures", `${name}-${month}.json`), "utf8"));
};

const setupBlock = block("setup", "whoami", "startTrigger");
const figuresBlock = block("figures", "setup", "readPrevious", "readHistory", "readSettings", "slide4", "slide5", "slide5Monthly", "slide6", "slide7", "slide8", "slide9", "slide9Monthly", "renters");
const whoami = { data: [{ current_user: "clerk_staging_reader" }] };

const run = (month, previousFigures, history = [], settings = [], input = {}) => {
  const setup = { data: setupBlock(whoami, { data: { month, ...input } }) };
  const readPrevious = { data: previousFigures ? [{ figures: previousFigures }] : [] };
  const readHistory = { data: history };
  const readSettings = { data: settings };
  const [s4, s5, s5Monthly, s6, s7, s8, s9, s9Monthly, renters] = [4, 5, "slide5Monthly", 6, 7, 8, 9, "slide9Monthly", "renters"].map((n) => ({ data: fixture(n, setup.data.month) }));
  const log = console.log;
  console.log = () => {};
  try {
    return figuresBlock(setup, readPrevious, readHistory, readSettings, s4, s5, s5Monthly, s6, s7, s8, s9, s9Monthly, renters);
  } finally {
    console.log = log;
  }
};

// setup
const feb = setupBlock(whoami, { data: { month: "2026-02" } });
assert.equal(feb.month, "2026-02-01");
assert.equal(feb.fyFolderName, "FY25-26");
assert.equal(setupBlock(whoami, { data: { month: "2026-07" } }).fyFolderName, "FY26-27");
assert.equal(feb.mode, "report");
// A month before last can't have its own capacity, whatever today is.
assert.equal(feb.isMonthsCapacity, false);
assert.equal(run("2026-02-01").snapshot.capacitySource, "current");
assert.throws(() => setupBlock(whoami, { data: { month: "2026-02", mode: "snap" } }), /isn't report or snapshot/);
assert.throws(() => setupBlock(whoami, { data: { month: "2999-01" } }), /hasn't ended yet/);
assert.throws(() => setupBlock({ data: [{ current_user: "someone" }] }, { data: {} }), /Unexpected database user/);

// February 2026, last month recalculated.
const f = run("2026-02-01").values;
assert.equal(f.s5_total_received, 56);
// Capacity is compared with last month only when last month's row saved it.
assert.equal(f.s4_capacity_change, "");
const capacityAfter = (last) => run("2026-02-01", { s4_total_capacity: last }).values.s4_capacity_change;
assert.equal(capacityAfter(f.s4_total_capacity), ", the same as last month");
assert.equal(capacityAfter(f.s4_total_capacity - 5), ", up 5 from last month");
assert.equal(capacityAfter(f.s4_total_capacity + 3), ", down 3 from last month");
assert.equal(f.s5_total_eligible, 45);
assert.equal(f.s5_total_awaiting, 23);
assert.equal(f.s6_total_total, 115);
assert.equal(f.s7_total_closed, 42);
assert.equal(f.s7_total_legal_services, 19);
assert.equal(f.s7_closed_change, "6 fewer than last month");
assert.equal(f.s8_total_progressed, 78);
assert.equal(f.s8_open_cases, 161);
assert.equal(f.s8_progression_pct, 48);
assert.equal(f.s8_progressed_change, "6 fewer than last month");
assert.equal(f.month_end, "28 February");
// The donut legends' shares are each topic's part of the total.
assert.equal(f.s6_repairs_share_pct, Math.round((100 * f.s6_total_repairs) / f.s6_total_total));
assert.equal(f.s7_bonds_share_pct, Math.round((100 * f.s7_bonds_closed) / f.s7_total_closed));
// Renters with cases of more than one type count once in the totals.
assert.equal(f.s8_repairs_helped + f.s8_bonds_helped + f.s8_eviction_retaliatory_helped, 122);
assert.equal(f.s8_total_helped, 121);
assert.equal(f.s8_repairs_helped_fy + f.s8_bonds_helped_fy + f.s8_eviction_retaliatory_helped_fy, 314);
assert.equal(f.s8_total_helped_fy, 306);
assert.equal(f.s8_legal_problems_fy, 314);
assert.equal(f.s9_discrete_q2, 79);
assert.equal(f.s9_total_q3, 85);
assert.equal(f.s9_excluding_referrals_q1, 133);
assert.equal(f.s9_total_q4, "");
assert.equal(f.s9_total_total, 409);
assert.equal(f.s9_excluding_referrals_total, 330);
assert.equal(f.s9_ongoing_still_open, 82);

// September 2026.
const s = run("2026-09-01").values;
assert.equal(s.s5_total_received, 61);
assert.equal(s.s5_total_eligible, 48);
assert.equal(s.s5_total_awaiting, 6);
assert.equal(s.s8_repairs_progressed, 53);
assert.equal(s.s8_bonds_progressed, 48);
assert.equal(s.s8_eviction_retaliatory_progressed, 28);
// Only July to September: services after the month's end don't count.
assert.equal(s.s9_total_q1, 330);
assert.equal(s.s9_total_q2, "");
assert.equal(s.s9_total_total, 330);

// September's forecast: 207 renters helped by month 3, 101 of them on day
// one. Last year went from 81 to 438, 21 to 38 a month.
const targets = (...rows) => rows.map(([fy, target]) => ({ "Financial year": fy, Target: target }));
const sf = run("2026-09-01", null, [], targets(["FY25/26", "400"], ["FY26/27", "425"]));
assert.equal(sf.values.s8_total_helped_fy, 207);
assert.equal(sf.values.s10_day_one, 101);
assert.equal(sf.values.s10_projected, 475);
assert.equal(sf.values.s10_ambitious, 549);
assert.equal(sf.values.s10_conservative, 396);
assert.equal(sf.values.s10_average_progression, 525);
assert.equal(sf.values.s10_on_track, 470);
// The Target line rises from day one's 101 to 425, 182 by September.
assert.equal(sf.values.s10_target, 425);
assert.equal(sf.values.s10_fy_end_year, 2027);
assert.equal(sf.values.s10_target_position, "We are 25 renters ahead of our target for this point in the year.");
assert.ok(!sf.warnings.some((w) => w.includes("target")));
assert.deepEqual(sf.charts.slide10[1], ["Jul", 143, 128, "", "", "", ""]);
assert.deepEqual(sf.charts.slide10[0], ["Month", "Actual", "Target", "Projected", "Average", "Ambitious", "Conservative"]);
assert.deepEqual(sf.charts.slide10[3], ["Sep", 207, 182, 207, 207, 207, 207]);
assert.deepEqual(sf.charts.slide10[12], ["Jun", "", 425, 475, 525, 549, 396]);
// No target for this year: last year's, with a warning.
const fallback = run("2026-09-01", null, [], targets(["FY25/26", "400"]));
assert.equal(fallback.values.s10_target, 400);
assert.equal(fallback.warnings.filter((w) => w.includes("target")).length, 1);
assert.ok(fallback.warnings.some((w) => w.includes("slides 1 and 10")));
// Neither: no Target line.
const none = run("2026-09-01");
assert.equal(none.values.s10_target, "");
assert.equal(none.charts.slide10[12][2], "");
assert.equal(none.warnings.filter((w) => w.includes("target")).length, 1);
assert.equal(run("2026-09-01", null, [], targets(["FY26/27", "1,200"])).values.s10_target, 1200);
assert.throws(() => run("2026-09-01", null, [], targets(["FY26/27", "about 400"])), /"about 400" isn't a whole number/);
// Trend charts: 13 months to the report month, saved months filled in.
const tr = run("2026-09-01", null, [{ month: "2026-08-01", figures: { s4_total_capacity: 150, s6_capacity_pct: 90 } }]);
assert.equal(tr.charts.slide2.length, 14);
assert.deepEqual(tr.charts.slide2[1], ["Sep 2025", "", "", "", "", ""]);
assert.deepEqual(tr.charts.slide2[12].slice(0, 3), ["Aug 2026", "", 150]);
assert.deepEqual(tr.charts.slide2[13], ["Sep 2026", tr.values.s5_total_received, tr.values.s4_total_capacity, 129, tr.values.s7_total_closed, 6]);
assert.deepEqual(tr.charts.slide3[12].slice(0, 2), ["Aug 2026", 90]);
assert.ok(tr.warnings.some((w) => w.startsWith("No saved figures for Sep 2025,")));
// Table cells use short codes for their figures, kept out of the snapshot.
const filled = Object.fromEntries(tr.textRequests.map((t) => [t.replaceAllText.containsText.text, t.replaceAllText.replaceText]));
assert.equal(filled["{" + "{t6_4_2}" + "}"], String(tr.values.s6_advice_bonds));
// Slide 8's renters helped totals add up their topic rows; the distinct
// counts are lower, since a renter can have cases of two types.
const fyRows = ["repairs", "bonds", "eviction_retaliatory"].map((k) => tr.values[`s8_${k}_helped_fy`]);
assert.equal(filled["{" + "{t8c_4_0}" + "}"], String(fyRows.reduce((a, b) => a + b)));
assert.ok(fyRows.reduce((a, b) => a + b) > tr.values.s8_total_helped_fy);
const monthRows = ["repairs", "bonds", "eviction_retaliatory"].map((k) => tr.values[`s8_${k}_helped`]);
assert.equal(filled["{" + "{t8b_4_1}" + "}"], String(monthRows.reduce((a, b) => a + b)));
assert.equal(filled["{" + "{t9_4_5}" + "}"], String(tr.values.s9_excluding_referrals_total));
assert.equal(filled["{" + "{t7_4_3}" + "}"], `${tr.values.s7_legal_services_pct}%`);
// Kickers are typed in capitals, so their dates are filled in capitals
// before the same placeholders elsewhere.
assert.deepEqual(tr.textRequests.slice(0, 2).map((t) => [t.replaceAllText.containsText.text, t.replaceAllText.replaceText]), [
  ["AS AT {" + "{month_end}" + "}", "AS AT 30 SEPTEMBER"],
  ["IN {" + "{month_name}" + "}", "IN SEPTEMBER"],
]);
assert.equal(filled["{" + "{month_name}" + "}"], "September");
assert.ok(!Object.keys(tr.snapshot.figures).some((k) => /^t\d/.test(k)));
// Slide 5's chart: 13 months of submissions by type; slide 1 averages
// this year's months (July to September: 72, 64 and 61).
assert.equal(tr.charts.slide5.length, 14);
assert.deepEqual(tr.charts.slide5[0], ["Month", "Repairs", "Bonds", "Eviction (Retaliatory)"]);
assert.equal(tr.charts.slide5[13][0], "Sep 2026");
assert.equal(tr.charts.slide5[13].slice(1).reduce((a, b) => a + b), 61);
assert.equal(tr.values.s1_submissions_avg, 66);
// Slide 9's chart: July to September filled, later months blank.
assert.deepEqual(tr.charts.slide9[0], ["Month", "Legal advice", "Legal task", "Information", "Legal support", "Court or tribunal representation", "Other representation"]);
assert.deepEqual(tr.charts.slide9[1], ["Jul", 23, 4, 0, 19, 1, 13]);
assert.deepEqual(tr.charts.slide9[4], ["Oct", "", "", "", "", "", ""]);
// Saved months win over recalculating.
const sh = run("2026-09-01", null, [{ month: "2026-07-01", figures: { s8_total_helped_fy: 58 } }]);
assert.equal(sh.charts.slide10[1][1], 58);
// A year with saved months leaves the others out. Last year's published
// figures without October and June: from day one's 81, increases of 13 to
// 37 a month, and an average month of (381 - 81) / 11 to May.
const published = { "2025-07": 94, "2025-08": 119, "2025-09": 152, "2025-11": 193, "2025-12": 228, "2026-01": 250, "2026-02": 282, "2026-03": 316, "2026-04": 353, "2026-05": 381, "2026-07": 108 };
const gaps = run("2026-09-01", null, Object.entries(published).map(([m, v]) => ({ month: `${m}-01`, figures: { s8_total_helped_fy: v } })));
assert.equal(gaps.values.s10_projected_rate, 27);
assert.equal(gaps.values.s10_ambitious_rate, 37);
assert.equal(gaps.values.s10_conservative_rate, 13);
assert.equal(gaps.values.s10_projected, 452);
assert.equal(gaps.values.s10_last_year_total, null);
assert.ok(!("s10_last_year_total" in gaps.snapshot.figures));
// This year's August isn't saved, so it's left out of the Actual line.
assert.deepEqual(gaps.charts.slide10.slice(1, 4).map((r) => r[1]), [108, "", 207]);

// Last month's saved row wins over recalculating.
const saved = run("2026-02-01", { s5_total_received: 56, s6_total_total: 115, s7_total_closed: 42, s7_legal_services_pct: 45, s8_total_progressed: 78 });
assert.equal(saved.lastMonthFrom, "snapshot");
assert.equal(saved.values.s5_received_change, "the same number as last month");
assert.equal(saved.values.s7_closed_change, "the same number as last month");
assert.equal(saved.values.s8_progressed_change, "the same number as last month");
assert.equal(saved.values.s6_open_change, "We have the same number of cases open as last month.");
assert.equal(saved.values.s7_legal_services_change, "the same as last month");
assert.equal(run("2026-02-01", { s7_legal_services_pct: 50 }).values.s7_legal_services_change, "down from 50% last month");
assert.equal(run("2026-02-01", { s5_total_received: 70 }).values.s5_received_change, "20% fewer than last month");

// The report month's saved row without slides_content (backfilled, or saved
// before it was kept): without force, its numbers are used, and the sentences
// and charts follow them.
const fresh = run("2026-09-01");
assert.equal(fresh.monthFrom, "recalculated");
const thisMonth = {
  s4_total_capacity: 200,
  s5_repairs_received: 30, s5_bonds_received: 20, s5_eviction_retaliatory_received: 10, s5_total_received: 60,
  s6_total_total: 180, s6_capacity_pct: 90,
  s7_total_closed: 50, s8_total_progressed: 100, s8_total_helped_fy: 210,
  s9_total_total: 300, s10_day_one: 100, s10_target: 400, s1_submissions_avg: 65,
};
const augustRow = { month: "2026-08-01", figures: { s5_repairs_received: 40, s5_bonds_received: 15, s5_eviction_retaliatory_received: 5 } };
const remade = run("2026-09-01", null, [augustRow, { month: "2026-09-01", figures: thisMonth }]);
assert.equal(remade.monthFrom, "saved figures");
for (const [key, value] of Object.entries(thisMonth)) assert.equal(remade.values[key], value, key);
// Figures the row doesn't hold are still recalculated.
assert.equal(remade.values.s5_total_eligible, fresh.values.s5_total_eligible);
assert.equal(remade.values.s6_capacity_position, "10% under capacity");
assert.deepEqual(remade.charts.slide5[12], ["Aug 2026", 40, 15, 5]);
assert.deepEqual(remade.charts.slide5[13], ["Sep 2026", 30, 20, 10]);
assert.deepEqual(remade.charts.slide2[13].slice(0, 3), ["Sep 2026", 60, 200]);
assert.equal(remade.charts.slide10[3][1], 210);
assert.equal(remade.values.s10_target_position, "We are 35 renters ahead of our target for this point in the year.");
// Forced, the month is recalculated; earlier saved months still count.
const forced = run("2026-09-01", null, [augustRow, { month: "2026-09-01", figures: thisMonth }], [], { force: true });
assert.equal(forced.monthFrom, "recalculated");
assert.equal(forced.values.s5_total_received, fresh.values.s5_total_received);
assert.deepEqual(forced.charts.slide5[12], ["Aug 2026", 40, 15, 5]);

// A row saved with slides_content: without force, its values and charts
// are used as saved.
const savedSlide9 = [fresh.charts.slide9[0], ["Saved"]];
const withDeck = {
  ...fresh.snapshot.figures,
  slides_content: { values: { ...fresh.values, s6_open_change: "Saved sentence." }, charts: { ...fresh.charts, slide9: savedSlide9 } },
};
const repeated = run("2026-09-01", null, [{ month: "2026-09-01", figures: withDeck }]);
assert.equal(repeated.monthFrom, "saved slides content");
assert.equal(repeated.values.s6_open_change, "Saved sentence.");
assert.deepEqual(repeated.charts.slide9, savedSlide9);
assert.ok(repeated.textRequests.some((t) => t.replaceAllText.replaceText === "Saved sentence."));
assert.deepEqual(repeated.snapshot.figures.slides_content, withDeck.slides_content);
// Content saved before a template change: a value it lacks is worked out,
// and a chart whose columns have changed is rebuilt, from the saved figures.
const { s4_capacity_change: _, ...olderValues } = withDeck.slides_content.values;
const olderSlide2 = fresh.charts.slide2.map((row, i) => (i ? [row[0], 999, ...row.slice(2)] : ["Month", "Old column", ...row.slice(2)]));
const older = run("2026-09-01", null, [{ month: "2026-09-01", figures: { ...withDeck, slides_content: { values: olderValues, charts: { ...withDeck.slides_content.charts, slide2: olderSlide2 } } } }]);
for (const [key, value] of Object.entries(olderValues)) assert.equal(older.values[key], value, key);
assert.equal(older.values.s4_capacity_change, fresh.values.s4_capacity_change);
assert.deepEqual(older.charts.slide2, fresh.charts.slide2);
assert.deepEqual(older.charts.slide9, savedSlide9);
const reforced = run("2026-09-01", null, [{ month: "2026-09-01", figures: withDeck }], [], { force: true });
assert.equal(reforced.monthFrom, "recalculated");
assert.equal(reforced.values.s6_open_change, fresh.values.s6_open_change);

// The snapshot row holds slides_content and, otherwise, numbers only.
const { slides_content: savedContent, ...savedNumbers } = saved.snapshot.figures;
assert.ok(Object.values(savedNumbers).every((v) => typeof v === "number"));
assert.deepEqual(savedContent, { values: saved.values, charts: saved.charts });

// leftovers: placeholders still in the filled deck, found in shapes,
// table cells and groups, even when formatting splits them across runs.
const leftoversBlock = block("leftovers", "readDeck", "figures");
const run_ = (content) => ({ textRun: { content } });
const deck = {
  slides: [
    { pageElements: [{ shape: { text: { textElements: [run_("We helped 207 renters. {" + "{s8_tota"), run_("l_typo}" + "}")] } } }] },
    { pageElements: [{ table: { tableRows: [{ tableCells: [{ text: { textElements: [run_("{" + "{chart_s2}" + "}")] } }] }] } }] },
    { pageElements: [{ elementGroup: { children: [{ shape: { text: { textElements: [run_("Done")] } } }] } }] },
  ],
};
const quiet = (f) => { const log = console.log; console.log = () => {}; try { return f(); } finally { console.log = log; } };
const left = quiet(() => leftoversBlock({ data: deck }, { data: { warnings: ["earlier"] } }));
assert.deepEqual(left.names, ["s8_total_typo", "chart_s2"]);
assert.equal(left.warnings.length, 2);
assert.deepEqual(quiet(() => leftoversBlock({ data: { slides: [] } }, { data: { warnings: [] } })).names, []);

// chartRequests: one request per slideN tab with a chart, found by name.
const chartRequestsBlock = block("chartRequests", "readCharts", "copyChartSheet");
const sheets = (...tabs) => ({ data: { sheets: tabs.map(([title, ids]) => ({ properties: { title }, charts: ids.map((chartId) => ({ chartId })) })) } });
const reqs = quiet(() => chartRequestsBlock(sheets(["slide5", [11]], ["slide10", [22]], ["notes", [33]], ["slide6", []]), { data: { id: "copy" } })).requests;
assert.deepEqual(reqs.map((r) => [r.replaceAllShapesWithSheetsChart.containsText.text, r.replaceAllShapesWithSheetsChart.chartId]), [
  ["{" + "{chart_s5}" + "}", 11],
  ["{" + "{chart_s10}" + "}", 22],
]);
assert.equal(reqs[0].replaceAllShapesWithSheetsChart.spreadsheetId, "copy");
assert.throws(() => quiet(() => chartRequestsBlock(sheets(["slide5", [1, 2]]), { data: { id: "copy" } })), /slide5 tab has 2 charts/);

// backfill: the months from and to, both included, as snapshot inputs.
const monthsBlock = new Function("startTrigger", fs.readFileSync(path.join(here, "..", "backfill", "months.js"), "utf8"));
const months = quiet(() => monthsBlock({ data: { from: "2025-09", to: "2026-08" } }));
assert.equal(months.length, 12);
assert.deepEqual(months[0], { month: "2025-09", mode: "snapshot", force: true });
assert.equal(months[4].month, "2026-01");
assert.throws(() => quiet(() => monthsBlock({ data: { from: "2026-08", to: "2025-09" } })), /is before/);
assert.throws(() => quiet(() => monthsBlock({ data: { from: "2020-01", to: "2026-01" } })), /more than 36 months/);

// Slack posts: each block sends its text through a workflow function and
// says it isn't production outside production.
const AsyncFunction = (async () => {}).constructor;
const asyncBlock = (name, ...scope) =>
  new AsyncFunction(...scope, fs.readFileSync(path.join(here, "..", "blocks", `${name}.js`), "utf8"));
const quietAsync = async (f) => { const log = console.log; console.log = () => {}; try { return await f(); } finally { console.log = log; } };
const sent = [];
const send = async (text) => { sent.push(text); };
const env = (environment) => ({ data: { environment } });
const fig = { data: { values: { report_month: "November 2026" }, deckName: "CT Monthly Report - November 2026" } };

(async () => {
  const postReportBlock = asyncBlock("postReport", "setup", "figures", "copyDeck", "leftovers", "slackReport");
  const clean = await quietAsync(() => postReportBlock(env("production"), fig, { data: { id: "deck1" } }, { data: { warnings: [] } }, send));
  assert.equal(clean, "The Case Team report for November 2026 is ready: <https://docs.google.com/presentation/d/deck1/edit|CT Monthly Report - November 2026>");
  const warned = await quietAsync(() => postReportBlock(env("staging"), fig, { data: { id: "deck1" } }, { data: { warnings: ["a", "b"] } }, send));
  assert.match(warned, /ready \(staging\):/);
  assert.match(warned, /\nCheck before writing the commentary:\n• a\n• b$/);

  const existingLinkBlock = asyncBlock("existingLink", "setup", "figures", "findExisting", "slackAlert");
  const link = await quietAsync(() => existingLinkBlock(env("production"), fig, { data: { files: [{ id: "old" }] } }, send));
  assert.equal(link, "https://docs.google.com/presentation/d/old/edit");
  assert.match(sent.at(-1), /^The Case Team report for November 2026 already exists, so this run made nothing: <.*\/old\/edit\|/);

  const failureAlertBlock = asyncBlock("failureAlert", "workflowContext", "slackAlert");
  const context = (currentRun) => ({ workflowId: "wf1", environment: "production", currentRun });
  const failed = await quietAsync(() => failureAlertBlock(context({ workflowRunId: "run9", error: "Error: boom", errorDetails: { errorMessage: "Error: boom", blockName: "copyDeck" } }), send));
  assert.equal(failed, "The Case Team report run failed at copyDeck: boom\n<https://anika.retool.com/workflows/wf1?runId=run9|Open the run>");
  // It may run with no error details at all.
  assert.match(await quietAsync(() => failureAlertBlock({ ...context({}), environment: "staging" }, send)), /^The Case Team report run failed \(staging\): no error message\n/);
  assert.equal(sent.length, 5);

  console.log("ok");
})();
