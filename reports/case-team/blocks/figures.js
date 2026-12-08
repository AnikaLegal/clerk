// Retool workflow JavaScript block "figures": turns the slide queries' rows
// into the template's placeholder values, each chart's data and the text
// requests for the deck.

// SQL blocks can return rows or columns depending on context; accept both.
const toRows = (data) =>
  Array.isArray(data)
    ? data
    : Object.keys(data).length
      ? data[Object.keys(data)[0]].map((_, i) =>
          Object.fromEntries(Object.keys(data).map((k) => [k, data[k][i]])),
        )
      : [];
const n = (v) => Number(v || 0);
const pct = (part, whole) => (whole ? Math.round((100 * part) / whole) : 0);
const sumBy = (rows, key) => rows.reduce((t, r) => t + n(r[key]), 0);

// Case types shown on every slide, in order, with Clerk's display names.
const TOPICS = [
  ["REPAIRS", "repairs", "Repairs"],
  ["BONDS", "bonds", "Bonds"],
  ["EVICTION_RETALIATORY", "eviction_retaliatory", "Eviction (Retaliatory)"],
];
const SHOWN = new Set(TOPICS.map(([topic]) => topic));

// Stages in the order slide 6 shows them, with Clerk's display names.
const STAGES = [
  ["UNSTARTED", "unstarted", "Not started"],
  ["CLIENT_AGREEMENT", "client_agreement", "Client agreement"],
  ["ADVICE", "advice", "Drafting advice"],
  ["VCAT_CAV", "vcat_cav", "VCAT/CAV"],
  ["NEGOTIATIONS", "negotiations", "Negotiations"],
  ["FORMAL_LETTER", "formal_letter", "Formal letter sent"],
  ["POST_CASE_INTERVIEW", "post_case_interview", "Post-case interview"],
];

// Totals are the sum of the rows shown, so anything without a row would make
// a table not add up: stop so the template can be changed instead.
const unshown = (rows, label, key = "topic") => {
  const known = key === "topic" ? SHOWN : new Set(STAGES.map(([s]) => s));
  const missing = [
    ...new Set(
      rows
        .filter((r) => !known.has(r[key]) && Object.values(r).some((v) => n(v)))
        .map((r) => r[key]),
    ),
  ];
  if (missing.length) {
    throw new Error(`${label}: no row for ${missing.join(", ")}; add one to the template.`);
  }
};

// Last month's saved figures, when there are any. "Compared to last month"
// uses them so it matches last month's report; without a row it falls back
// to recalculating last month, which can differ.
const previousRows = toRows(readPrevious.data);
console.log(
  `readPrevious (${setup.data.environment}, month before ${setup.data.month}): ` +
    `${previousRows.length} row(s); raw: ${JSON.stringify(readPrevious.data)}`,
);
const previousRow = previousRows[0];
const previous = previousRow
  ? typeof previousRow.figures === "string"
    ? JSON.parse(previousRow.figures)
    : previousRow.figures
  : null;
const fromPrevious = (key, recalculated) =>
  previous && typeof previous[key] === "number" ? previous[key] : recalculated;

const month = setup.data.month; // "YYYY-MM-01"
const date = new Date(`${month}T00:00:00Z`);
const monthName = date.toLocaleString("en-AU", { month: "long", timeZone: "UTC" });
const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
const values = {
  month_name: monthName,
  // For "As at 30 November".
  month_end: `${lastDay} ${monthName}`,
  report_month: date.toLocaleString("en-AU", { month: "long", year: "numeric", timeZone: "UTC" }),
};
const charts = {};

// Saved figures for every month from the start of last financial year to
// the report month.
const history = Object.fromEntries(
  toRows(readHistory.data).map((r) => [
    String(r.month).slice(0, 7),
    typeof r.figures === "string" ? JSON.parse(r.figures) : r.figures,
  ]),
);
// The report month's own saved figures. Unless the run is forced, the Slides
// file is filled from them, so a remade one shows what was saved rather than
// today's data, which may have changed since.
const saved = setup.data.force ? null : history[month.slice(0, 7)] || null;
// Replaces a slide's figures with their saved values; call it after the
// slide's numbers and before anything worked out from them.
const useSaved = (prefix) => {
  if (!saved) return;
  for (const [key, value] of Object.entries(saved)) {
    if (key.startsWith(prefix) && typeof value === "number") values[key] = value;
  }
};
const keep = (key, recalculated) => (saved && typeof saved[key] === "number" ? saved[key] : recalculated);

// Slide 4: capacity. Total capacity is the lower of lawyer and paralegal
// capacity, since each case needs both.
const capacity = Object.fromEntries(toRows(slide4.data).map((r) => [r.role, r]));
const cap = (role, key) => n(capacity[role] && capacity[role][key]);
values.s4_lawyers_users = cap("Lawyer", "users");
values.s4_lawyers_capacity = cap("Lawyer", "capacity");
values.s4_paralegals_users = cap("Paralegal", "users");
values.s4_paralegals_capacity = cap("Paralegal", "capacity");
values.s4_total_capacity = Math.min(values.s4_lawyers_capacity, values.s4_paralegals_capacity);
useSaved("s4_");
// The end of the sentence "Our case capacity at the end of the month was
// N...". Clerk keeps no past capacity, so without last month's saved row the
// comparison is left out.
const s4LastCapacity = fromPrevious("s4_total_capacity", null);
const s4Diff = s4LastCapacity === null ? null : values.s4_total_capacity - s4LastCapacity;
values.s4_capacity_change =
  s4Diff === null
    ? ""
    : s4Diff === 0
      ? ", the same as last month"
      : `, ${s4Diff > 0 ? "up" : "down"} ${Math.abs(s4Diff)} from last month`;

// Slide 5: submissions received.
const s5 = toRows(slide5.data);
unshown(s5, "Slide 5");
const s5By = Object.fromEntries(s5.map((r) => [r.topic, r]));
let s5Received = 0;
let s5Eligible = 0;
let s5Awaiting = 0;
let s5LastMonth = 0;
for (const [topic, key] of TOPICS) {
  const r = s5By[topic] || {};
  values[`s5_${key}_received`] = n(r.received);
  values[`s5_${key}_eligible`] = n(r.eligible);
  values[`s5_${key}_awaiting`] = n(r.awaiting_assignment);
  s5Received += n(r.received);
  s5Eligible += n(r.eligible);
  s5Awaiting += n(r.awaiting_assignment);
  s5LastMonth += n(r.received_last_month);
}
values.s5_total_received = s5Received;
values.s5_total_eligible = s5Eligible;
values.s5_total_awaiting = s5Awaiting;
values.s5_eligible_pct = pct(s5Eligible, s5Received);
useSaved("s5_");
s5LastMonth = fromPrevious("s5_total_received", s5LastMonth);
const s5Change = s5LastMonth
  ? Math.round((100 * (values.s5_total_received - s5LastMonth)) / s5LastMonth)
  : 0;
// The rest of the sentence "This month we received N submissions, ...".
values.s5_received_change =
  s5Change === 0
    ? "the same number as last month"
    : `${Math.abs(s5Change)}% ${s5Change < 0 ? "fewer" : "more"} than last month`;
// Slide 5's chart: submissions each month by type, for the 13 months to
// this one; slide 1 gives this financial year's monthly average. Months with
// saved figures use them, and the report month uses the table's.
const s5Monthly = toRows(slide5Monthly.data);
unshown(s5Monthly, "Slide 5 chart");
const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const s5Months = [...Array(13).keys()].reverse().map((back) => {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - back, 1));
  return { key: d.toISOString().slice(0, 7), label: `${MONTH_LABELS[d.getUTCMonth()]} ${d.getUTCFullYear()}` };
});
const monthReceived = (key) => {
  const figures = key === month.slice(0, 7) ? values : history[key] || {};
  const kept = TOPICS.map(([, topicKey]) => figures[`s5_${topicKey}_received`]);
  return kept.every((v) => typeof v === "number")
    ? kept
    : TOPICS.map(([topic]) => n((s5Monthly.find((r) => r.month === key && r.topic === topic) || {}).received));
};
charts.slide5 = [
  ["Month", ...TOPICS.map(([, , label]) => label)],
  ...s5Months.map(({ key, label }) => [label, ...monthReceived(key)]),
];
const fyMonths = s5Months.slice(-(((date.getUTCMonth() + 6) % 12) + 1));
values.s1_submissions_avg = Math.round(
  fyMonths.reduce((t, { key }) => t + monthReceived(key).reduce((u, v) => u + v, 0), 0) / fyMonths.length,
);
useSaved("s1_");

// Slide 6: cases open at month end, by stage and topic.
const s6 = toRows(slide6.data);
const s6This = s6.filter((r) => r.which === "this");
const s6Last = s6.filter((r) => r.which === "last");
unshown(s6This, "Slide 6");
unshown(s6This, "Slide 6", "stage");
const s6Cell = (stage, topic) =>
  n((s6This.find((r) => r.stage === stage && r.topic === topic) || {}).open_cases);
let s6Total = 0;
for (const [stage, stageKey] of STAGES) {
  let rowTotal = 0;
  for (const [topic, topicKey] of TOPICS) {
    const v = s6Cell(stage, topic);
    values[`s6_${stageKey}_${topicKey}`] = v;
    rowTotal += v;
  }
  values[`s6_${stageKey}_total`] = rowTotal;
  s6Total += rowTotal;
}
for (const [topic, topicKey] of TOPICS) {
  values[`s6_total_${topicKey}`] = STAGES.reduce((t, [stage]) => t + s6Cell(stage, topic), 0);
}
values.s6_total_total = s6Total;
// Each topic's share of open cases, for the donut's legend.
for (const [, topicKey] of TOPICS) {
  values[`s6_${topicKey}_share_pct`] = pct(values[`s6_total_${topicKey}`], s6Total);
}
// Cases open at month end, including cases still awaiting assignment, as a
// % of total capacity: 100 is at capacity.
values.s6_capacity_pct = values.s4_total_capacity ? Math.round((100 * s6Total) / values.s4_total_capacity) : 0;
useSaved("s6_");
const s6LastTotal = fromPrevious(
  "s6_total_total",
  sumBy(s6Last.filter((r) => SHOWN.has(r.topic)), "open_cases"),
);
const s6Diff = values.s6_total_total - s6LastTotal;
const s6DiffPct = s6LastTotal ? Math.round((100 * Math.abs(s6Diff)) / s6LastTotal) : 0;
values.s6_open_change =
  s6Diff === 0
    ? "We have the same number of cases open as last month."
    : `We have ${Math.abs(s6Diff)} ${s6Diff > 0 ? "more" : "fewer"} cases open than last month, a ${s6DiffPct}% ${s6Diff > 0 ? "increase" : "decrease"}.`;
const s6Load = values.s4_total_capacity ? values.s6_capacity_pct - 100 : 0;
values.s6_capacity_position =
  s6Load === 0 ? "at capacity" : `${Math.abs(s6Load)}% ${s6Load > 0 ? "over" : "under"} capacity`;
charts.slide6 = [
  ["Topic", "Open cases"],
  ...TOPICS.map(([, key, label]) => [label, values[`s6_total_${key}`]]),
];

// Slide 7: cases closed during the month, and how many had legal services
// provided (advice, tasks or representation).
const s7 = toRows(slide7.data);
const s7This = s7.filter((r) => r.which === "this");
const s7Last = s7.filter((r) => r.which === "last");
unshown(s7This, "Slide 7");
const s7By = Object.fromEntries(s7This.map((r) => [r.topic, r]));
let s7Closed = 0;
let s7Services = 0;
for (const [topic, key] of TOPICS) {
  const r = s7By[topic] || {};
  values[`s7_${key}_closed`] = n(r.closed);
  values[`s7_${key}_legal_services`] = n(r.closed_with_legal_services);
  values[`s7_${key}_legal_services_pct`] = pct(n(r.closed_with_legal_services), n(r.closed));
  s7Closed += n(r.closed);
  s7Services += n(r.closed_with_legal_services);
}
values.s7_total_closed = s7Closed;
values.s7_total_legal_services = s7Services;
values.s7_legal_services_pct = pct(s7Services, s7Closed);
// Each topic's share of closed cases, for the donut's legend.
for (const [, key] of TOPICS) {
  values[`s7_${key}_share_pct`] = pct(values[`s7_${key}_closed`], s7Closed);
}
useSaved("s7_");
const s7LastShown = s7Last.filter((r) => SHOWN.has(r.topic));
const s7LastClosed = fromPrevious("s7_total_closed", sumBy(s7LastShown, "closed"));
const s7LastPct = fromPrevious(
  "s7_legal_services_pct",
  pct(sumBy(s7LastShown, "closed_with_legal_services"), sumBy(s7LastShown, "closed")),
);
const s7Diff = values.s7_total_closed - s7LastClosed;
// The rest of the sentence "This month, we closed N cases, ...".
values.s7_closed_change =
  s7Diff === 0
    ? "the same number as last month"
    : `${Math.abs(s7Diff)} ${s7Diff > 0 ? "more" : "fewer"} than last month`;
// The rest of the sentence "N% of cases were closed with legal services, ...".
values.s7_legal_services_change =
  values.s7_legal_services_pct === s7LastPct
    ? "the same as last month"
    : `${values.s7_legal_services_pct > s7LastPct ? "up" : "down"} from ${s7LastPct}% last month`;
charts.slide7 = [
  ["Topic", "Closed cases"],
  ...TOPICS.map(([, key, label]) => [label, values[`s7_${key}_closed`]]),
];

// Renters helped and legal problems this FY, from the "provided legal
// services" tick on cases open during the year. Rows
// without a topic are totals across topics; a renter with cases of two
// types counts once in them, so they can be less than the sum of the rows.
const rentersRows = toRows(renters.data);
const fyMonth = setup.data.fyMonth;
const rentersAt = (fy, k) => rentersRows.filter((r) => r.fy === fy && n(r.fy_month) === k);
const rentersNow = rentersAt("this", fyMonth);
unshown(rentersNow.filter((r) => r.topic), "Renters helped this FY");
const rentersTotal = (fy, k) => rentersAt(fy, k).find((r) => !r.topic) || {};

// Slide 8: case progress, and renters helped this month and this FY.
const s8 = toRows(slide8.data);
const s8Rows = (which) => s8.filter((r) => r.which === which && r.topic);
const s8Total = (which) => s8.find((r) => r.which === which && !r.topic) || {};
unshown(s8Rows("this"), "Slide 8");
const s8This = Object.fromEntries(s8Rows("this").map((r) => [r.topic, r]));
const s8Fy = Object.fromEntries(rentersNow.filter((r) => r.topic).map((r) => [r.topic, r]));
let s8Progressed = 0;
let s8Open = 0;
for (const [topic, key] of TOPICS) {
  const r = s8This[topic] || {};
  values[`s8_${key}_helped`] = n(r.helped_clients);
  values[`s8_${key}_progressed`] = n(r.progressed);
  values[`s8_${key}_helped_fy`] = n((s8Fy[topic] || {}).renters);
  s8Progressed += n(r.progressed);
  s8Open += n(r.open_cases);
}
values.s8_total_helped = n(s8Total("this").helped_clients);
values.s8_total_progressed = s8Progressed;
values.s8_total_helped_fy = n(rentersTotal("this", fyMonth).renters);
values.s8_legal_problems_fy = n(rentersTotal("this", fyMonth).legal_problems);
values.s8_open_cases = s8Open;
values.s8_progression_pct = pct(s8Progressed, s8Open);
useSaved("s8_");
const s8LastProgressed = fromPrevious(
  "s8_total_progressed",
  sumBy(s8Rows("last").filter((r) => SHOWN.has(r.topic)), "progressed"),
);
const s8Diff = values.s8_total_progressed - s8LastProgressed;
// The rest of the sentence "This month, N cases progressed, ...".
values.s8_progressed_change =
  s8Diff === 0
    ? "the same number as last month"
    : `${Math.abs(s8Diff)} ${s8Diff > 0 ? "more" : "fewer"} than last month`;

// Slide 9: legal services by financial year quarter, under the CLCA
// counting rules. Quarters still to come show blank.
const s9 = toRows(slide9.data);
const s9Cell = (category, quarter, key) =>
  n((s9.find((r) => r.category === category && n(r.quarter) === quarter) || {})[key]);
const fyQuarter = Math.floor(((date.getUTCMonth() + 6) % 12) / 3) + 1;
const s9Totals = { discrete: 0, ongoing: 0, all: 0, excluding_referrals: 0 };
for (let q = 1; q <= 4; q++) {
  const discrete = s9Cell("DISCRETE", q, "services");
  const ongoing = s9Cell("ONGOING", q, "services");
  const excluding =
    s9Cell("DISCRETE", q, "services_excluding_referrals") +
    s9Cell("ONGOING", q, "services_excluding_referrals");
  const shown = (v) => (q <= fyQuarter ? v : "");
  values[`s9_discrete_q${q}`] = shown(discrete);
  values[`s9_ongoing_q${q}`] = shown(ongoing);
  values[`s9_total_q${q}`] = shown(discrete + ongoing);
  values[`s9_excluding_referrals_q${q}`] = shown(excluding);
  s9Totals.discrete += discrete;
  s9Totals.ongoing += ongoing;
  s9Totals.all += discrete + ongoing;
  s9Totals.excluding_referrals += excluding;
}
values.s9_discrete_total = s9Totals.discrete;
values.s9_ongoing_total = s9Totals.ongoing;
values.s9_total_total = s9Totals.all;
values.s9_excluding_referrals_total = s9Totals.excluding_referrals;
values.s9_ongoing_still_open = s9Cell("STILL_OPEN", 0, "services");
useSaved("s9_");
// Slide 9's chart: services excluding referrals each month this year, by
// type, with Clerk's display names; months still to come are blank.
const SERVICE_TYPES = [
  ["LEGAL_ADVICE", "Legal advice"],
  ["LEGAL_TASK", "Legal task"],
  ["GENERAL_INFORMATION", "Information"],
  ["LEGAL_SUPPORT", "Legal support"],
  ["REPRESENTATION_COURT_TRIBUNAL", "Court or tribunal representation"],
  ["REPRESENTATION_OTHER", "Other representation"],
];
const s9Monthly = toRows(slide9Monthly.data);
const s9FyMonth = ((date.getUTCMonth() + 6) % 12) + 1;
charts.slide9 = [
  ["Month", ...SERVICE_TYPES.map(([, label]) => label)],
  ...["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun"].map((label, i) => [
    label,
    ...SERVICE_TYPES.map(([type]) =>
      i + 1 > s9FyMonth
        ? ""
        : n((s9Monthly.find((r) => n(r.fy_month) === i + 1 && r.type === type) || {}).services),
    ),
  ]),
];

// Slide 10: forecast of renters helped by the end of the financial year.
// Past months come from their saved figures, so the lines match what
// earlier reports showed. A year with some saved months leaves the others
// out rather than recalculate them, since recalculated counts run higher
// than reported ones; a year with none saved is recalculated.
const fyStartYear = Number(setup.data.lastFyStart.slice(0, 4)) + 1;
const monthKey = (startYear, k) => {
  const m = ((k + 5) % 12) + 1;
  return `${m >= 7 ? startYear : startYear + 1}-${String(m).padStart(2, "0")}`;
};
const MONTHS = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun"];
// Renters helped by each month's end of a year, null where left out.
const helpedByMonth = (fy) => {
  const startYear = fy === "this" ? fyStartYear : fyStartYear - 1;
  const saved = MONTHS.map((_, i) => history[monthKey(startYear, i + 1)]?.s8_total_helped_fy);
  return saved.some((v) => typeof v === "number")
    ? saved.map((v) => (typeof v === "number" ? v : null))
    : MONTHS.map((_, i) => n(rentersTotal(fy, i + 1).renters));
};
const now = values.s8_total_helped_fy;
const thisYear = helpedByMonth("this");
const actual = MONTHS.map((_, i) => (i + 1 < fyMonth ? thisYear[i] : i + 1 === fyMonth ? now : null));
const lastYear = helpedByMonth("last");
// Day one: renters whose ticked cases were carried over from the year
// before, so already count when the year starts.
const dayOne = keep("s10_day_one", n(rentersTotal("this", 0).renters));
const lastDayOne = n(rentersTotal("last", 0).renters);
// Renters added each month last year, where it and the month before are known.
const lastYearMonthly = lastYear
  .map((v, i) => {
    const before = i ? lastYear[i - 1] : lastDayOne;
    return v === null || before === null ? null : v - before;
  })
  .filter((v) => v !== null);
const lastKnown = lastYear.findLastIndex((v) => v !== null);
if (!lastYearMonthly.length) {
  throw new Error("Last financial year has too few saved months of renters helped for the forecast.");
}
const rates = {
  // Last year's average month, up to its last known month.
  projected: (lastYear[lastKnown] - lastDayOne) / (lastKnown + 1),
  ambitious: Math.max(...lastYearMonthly),
  conservative: Math.min(...lastYearMonthly),
  average_progression: (now - dayOne) / fyMonth,
};
const line = (rate) => MONTHS.map((_, i) => (i + 1 >= fyMonth ? Math.round(now + rate * (i + 1 - fyMonth)) : null));
const lines = Object.fromEntries(Object.entries(rates).map(([key, rate]) => [key, line(rate)]));
for (const [key, rate] of Object.entries(rates)) {
  values[`s10_${key}_rate`] = Math.round(rate);
  values[`s10_${key}`] = lines[key][11];
}
values.s10_day_one = dayOne;
values.s10_last_year_total = lastYear[11];

// The target is set by the board each year, in the settings sheet. Without
// one for this year the report uses last year's and says so; with neither
// there is no Target line.
const fyLabel = setup.data.fyFolderName.replace("-", "/");
const lastFyLabel = `FY${setup.data.lastFyStart.slice(2, 4)}/${fyLabel.slice(2, 4)}`;
const normalise = (v) => String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const cell = (row, header) => {
  const key = Object.keys(row).find((k) => normalise(k) === normalise(header));
  return key === undefined ? "" : String(row[key] ?? "").trim();
};
const settingsRows = toRows(readSettings.data);
// Blank is allowed; anything else must be a whole number, so a typo stops
// the run rather than quietly changing the target.
const targetFor = (label) => {
  const row = settingsRows.find((r) => normalise(cell(r, "Financial year")) === normalise(label));
  const v = row ? cell(row, "Target").replace(/,/g, "") : "";
  if (v === "") return null;
  if (!/^\d+$/.test(v)) {
    throw new Error(`Settings sheet, ${label} "Target": "${v}" isn't a whole number.`);
  }
  return Number(v);
};
const warnings = [];
const thisYearTarget = targetFor(fyLabel);
const lastYearTarget = targetFor(lastFyLabel);
const target = keep("s10_target", thisYearTarget ?? lastYearTarget);
// The deck says the board has set this year's target, so without one the
// reviewer has to reword slides 1 and 10.
if (thisYearTarget === null) {
  warnings.push(
    lastYearTarget === null
      ? `No target for ${fyLabel} or ${lastFyLabel} in the settings sheet, so the forecast has no Target line; edit the target sentences on slides 1 and 10.`
      : `No target for ${fyLabel} in the settings sheet, so the forecast uses ${lastFyLabel}'s ${lastYearTarget}; slides 1 and 10 present it as this year's target, so edit them.`,
  );
}
values.s10_target = target ?? "";
// The Target line rises evenly from day one to the target in June.
const targetAt = (k) => Math.round(dayOne + ((target - dayOne) * k) / 12);
if (target === null) {
  values.s10_target_position = "";
} else {
  const behind = targetAt(fyMonth) - now;
  values.s10_target_position =
    behind === 0
      ? "We are exactly on our target for this point in the year."
      : `We are ${Math.abs(behind)} renters ${behind > 0 ? "behind" : "ahead of"} our target for this point in the year.`;
}
// For "Forecasting renters helped to June 2027".
values.s10_fy_end_year = fyStartYear + 1;
// Rounded down to a multiple of 10, for "on track to help over N renters".
values.s10_on_track = Math.floor(values.s10_projected / 10) * 10;
// Columns in the legend's order, which the chart template's colours follow.
charts.slide10 = [
  ["Month", "Actual", "Target", "Projected", "Average", "Ambitious", "Conservative"],
  ...MONTHS.map((label, i) => [
    label,
    actual[i] ?? "",
    target === null ? "" : targetAt(i + 1),
    lines.projected[i] ?? "",
    lines.average_progression[i] ?? "",
    lines.ambitious[i] ?? "",
    lines.conservative[i] ?? "",
  ]),
];

// Slides 2 and 3: the last 13 months' figures, from each month's saved
// figures; a month with none is left blank.
const TREND_MONTHS = 13;
const trendMonths = [...Array(TREND_MONTHS).keys()].reverse().map((back) => {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - back, 1));
  const key = d.toISOString().slice(0, 7);
  return {
    label: `${MONTHS[(d.getUTCMonth() + 6) % 12]} ${d.getUTCFullYear()}`,
    figures: back === 0 ? values : history[key] || {},
  };
});
const trend = (columns) => [
  ["Month", ...columns.map(([label]) => label)],
  ...trendMonths.map(({ label, figures }) => [
    label,
    ...columns.map(([, key]) => (typeof figures[key] === "number" ? figures[key] : "")),
  ]),
];
// Columns in the legend's order, which the chart template's colours follow.
charts.slide2 = trend([
  ["Submissions received", "s5_total_received"],
  ["Case capacity", "s4_total_capacity"],
  ["Progressed", "s8_total_progressed"],
  ["Closed", "s7_total_closed"],
  ["Awaiting assignment", "s5_total_awaiting"],
]);
charts.slide3 = trend([
  ["% of capacity used", "s6_capacity_pct"],
  ["% progressed", "s8_progression_pct"],
  ["% closed with legal services", "s7_legal_services_pct"],
  ["% eligible", "s5_eligible_pct"],
]);
const missingMonths = trendMonths.filter(({ figures }) => !Object.keys(figures).length).map(({ label }) => label);
if (missingMonths.length) {
  warnings.push(`No saved figures for ${missingMonths.join(", ")}, so the trend charts leave them blank; run snapshot mode for those months.`);
}
for (const warning of warnings) console.log(`Warning: ${warning}`);

// A row's slides_content holds everything the run filled into the month's
// Slides file: every value, sentence and chart's data. Remade without force,
// a missing Slides file keeps all of it. A value the template has gained
// since comes from the month's saved numbers, and a chart whose columns have
// changed is rebuilt from them. Rows saved without it use their saved
// numbers, as above.
const savedContent = saved && saved.slides_content;
const sameColumns = (a, b) => Boolean(a) && JSON.stringify(a[0]) === JSON.stringify(b[0]);
const slidesContent = savedContent
  ? {
      values: { ...values, ...savedContent.values },
      charts: Object.fromEntries(
        Object.entries(charts).map(([key, chart]) => [
          key,
          sameColumns(savedContent.charts && savedContent.charts[key], chart) ? savedContent.charts[key] : chart,
        ]),
      ),
    }
  : { values, charts };
const monthFrom = saved ? (saved.slides_content ? "saved slides content" : "saved figures") : "recalculated";

// Table cells in the template hold short placeholders, tN_row_col, so long
// figure names don't wrap them.
// Each maps to its figure here; they aren't figures themselves, so they
// stay out of the snapshot.
const cells = {};
const table = (name, rows, cols, key) =>
  rows.forEach((row, r) => cols.forEach((col, c) => {
    const k = key(row, col);
    if (k) cells[`${name}_${r + 1}_${c + 1}`] = slidesContent.values[k];
  }));
const TOPIC_KEYS = TOPICS.map(([, key]) => key);
table("t4", ["lawyers", "paralegals", "total"], ["users", "capacity"], (row, col) =>
  row === "total" ? (col === "capacity" ? "s4_total_capacity" : null) : `s4_${row}_${col}`);
table("t5", [...TOPIC_KEYS, "total"], ["received", "eligible", "awaiting"], (row, col) => `s5_${row}_${col}`);
table("t6", ["total", ...STAGES.map(([, key]) => key)], [...TOPIC_KEYS, "total"], (row, col) => `s6_${row}_${col}`);
table("t7", [...TOPIC_KEYS, "total"], ["closed", "legal_services"], (row, col) => `s7_${row}_${col}`);
// Slide 7's % column; the total row's figure is s7_legal_services_pct.
TOPIC_KEYS.concat("total").forEach((key, r) => {
  cells[`t7_${r + 1}_3`] = `${slidesContent.values[key === "total" ? "s7_legal_services_pct" : `s7_${key}_legal_services_pct`]}%`;
});
table("t8a", [...TOPIC_KEYS, "total"], ["progressed"], (row, col) => `s8_${row}_${col}`);
table("t8b", [...TOPIC_KEYS, "total"], ["helped"], (row, col) => `s8_${row}_${col}`);
table("t9", ["discrete", "ongoing", "total", "excluding_referrals"], ["q1", "q2", "q3", "q4", "total"], (row, col) => `s9_${row}_${col}`);
// Slide 8's This FY column keeps the codes of the separate one-column table
// it replaced, which count from 0.
TOPIC_KEYS.concat("total").forEach((key, r) => { cells[`t8c_${r + 1}_0`] = slidesContent.values[`s8_${key}_helped_fy`]; });
// Slide 8's renters helped columns total their topic rows, which count a
// renter helped with two topics twice, as the note under the table says.
// The slide's sentences use the distinct counts, s8_total_helped and
// s8_total_helped_fy.
const topicSum = (suffix) => TOPIC_KEYS.reduce((t, key) => t + n(slidesContent.values[`s8_${key}_${suffix}`]), 0);
cells[`t8b_${TOPIC_KEYS.length + 1}_1`] = topicSum("helped");
cells[`t8c_${TOPIC_KEYS.length + 1}_0`] = topicSum("helped_fy");

// One replaceAllText request per placeholder: the name in double braces.
// The braces are built from single characters because Retool's editor reads
// a literal double brace as its own template syntax.
const placeholder = (name) => "{" + "{" + name + "}" + "}";
const replace = (text, value) => ({
  replaceAllText: { containsText: { text, matchCase: true }, replaceText: String(value) },
});
// Slides can't set text in capitals, so the kickers are typed that way and
// their dates are filled in capitals first; the same names in body text
// are left for the requests after.
const kickerRequests = [
  replace(`AS AT ${placeholder("month_end")}`, `AS AT ${slidesContent.values.month_end.toUpperCase()}`),
  replace(`IN ${placeholder("month_name")}`, `IN ${slidesContent.values.month_name.toUpperCase()}`),
];
const textRequests = [
  ...kickerRequests,
  ...Object.entries({ ...slidesContent.values, ...cells }).map(([key, value]) => replace(placeholder(key), value)),
];

// The snapshot row: every number the report shows, by placeholder name, for
// later months' reports, and the Slides file's content, for remaking it.
const snapshotFigures = {
  ...Object.fromEntries(Object.entries(slidesContent.values).filter(([, value]) => typeof value === "number")),
  // A month remade from its saved content keeps that record as it was.
  slides_content: savedContent || slidesContent,
};

const deckName = `CT Monthly Report - ${slidesContent.values.report_month}`;
// Workflow logs show only what blocks print.
console.log(`This month's figures from: ${monthFrom}`);
console.log(`Last month's figures from: ${previous ? "the saved row" : "recalculating"}`);
console.log(JSON.stringify(slidesContent.values, null, 2));
return {
  values: slidesContent.values,
  snapshot: {
    figures: snapshotFigures,
    // "current": today's capacity saved for a past month, to be replaced
    // with the month's own figure.
    capacitySource: setup.data.isMonthsCapacity ? "calculated" : "current",
  },
  monthFrom,
  lastMonthFrom: previous ? "snapshot" : "recalculated",
  // Problems someone should fix, for the run's Slack post.
  warnings,
  charts: slidesContent.charts,
  textRequests,
  deckName,
  chartSheetName: `${deckName} - chart data`,
};
