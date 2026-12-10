// Retool workflow JavaScript block "chartRequests": swaps each chart
// placeholder box (chart_s5 in double braces, and so on) for the chart on
// the matching tab ("slide5") of this month's copy of the chart sheet,
// linked so it stays editable. The chart IDs come from the copy itself
// (readCharts), so replacing the template or redrawing a chart needs no
// code change. Sent separately from the text so neither update runs long.
// Braces built from single characters: Retool's editor reads a literal
// double brace as its own template syntax.
const placeholder = (name) => "{" + "{" + name + "}" + "}";

const requests = [];
for (const sheet of readCharts.data.sheets || []) {
  const tab = sheet.properties && sheet.properties.title;
  const match = /^slide(\d+)$/.exec(tab || "");
  const charts = sheet.charts || [];
  if (!match || !charts.length) continue;
  if (charts.length > 1) {
    throw new Error(`The chart sheet's ${tab} tab has ${charts.length} charts; keep one per tab.`);
  }
  requests.push({
    replaceAllShapesWithSheetsChart: {
      containsText: { text: placeholder(`chart_s${match[1]}`), matchCase: true },
      spreadsheetId: copyChartSheet.data.id,
      chartId: charts[0].chartId,
      linkingMode: "LINKED",
    },
  });
}
console.log(`Charts found: ${requests.length}`);
return { requests };
