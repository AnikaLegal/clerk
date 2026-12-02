"""Build the chart spreadsheet template: one tab per chart, named after its
slide, holding sample figures for the chart to draw from.

Each run writes the month's figures over the sample ones in a copy, so the
tab names and table sizes here must match CHART_WRITES in build/generate.py.
Upload the result to the shared drive's Templates folder as a Google Sheets
file.

Usage: build_chart_template.py <out.xlsx>
"""
import sys

from openpyxl import Workbook
from openpyxl.chart import BarChart, LineChart, PieChart, Reference
from openpyxl.chart.axis import ChartLines
from openpyxl.chart.label import DataLabelList
from openpyxl.chart.marker import Marker
from openpyxl.chart.shapes import GraphicalProperties
from openpyxl.drawing.line import LineProperties

out = sys.argv[1]
wb = Workbook()

def sheet(title, rows, first=False):
    ws = wb.active if first else wb.create_sheet()
    ws.title = title
    for r in rows:
        ws.append(r)
    ws.column_dimensions["A"].width = 24
    for col in "BCD":
        ws.column_dimensions[col].width = 20
    return ws

# Slide 5: submissions each month by type, for 13 months, stacked.
MONTHS_13 = ["Sep 2025", "Oct 2025", "Nov 2025", "Dec 2025", "Jan 2026", "Feb 2026", "Mar 2026",
             "Apr 2026", "May 2026", "Jun 2026", "Jul 2026", "Aug 2026", "Sep 2026"]
s5 = sheet("slide5", [["Month", "Repairs", "Bonds", "Eviction (Retaliatory)"]]
           + [[m, 25, 20, 15] for m in MONTHS_13], first=True)
bar = BarChart()
bar.type = "col"
bar.grouping = "stacked"
bar.overlap = 100
bar.title = "Submissions received"
bar.y_axis.title = "Submissions"
bar.add_data(Reference(s5, min_col=2, max_col=4, min_row=1, max_row=14), titles_from_data=True)
bar.set_categories(Reference(s5, min_col=1, min_row=2, max_row=14))
bar.legend.position = "t"
bar.width, bar.height = 24, 8
s5.add_chart(bar, "F2")

def pie_sheet(title, header, rows, chart_title):
    ws = sheet(title, [["Topic", header]] + rows)
    pie = PieChart()
    pie.title = chart_title
    pie.add_data(Reference(ws, min_col=2, min_row=1, max_row=4), titles_from_data=True)
    pie.set_categories(Reference(ws, min_col=1, min_row=2, max_row=4))
    # Each slice is labelled with its topic and share, so there's no legend.
    pie.dataLabels = DataLabelList()
    pie.dataLabels.showCatName = True
    pie.dataLabels.showPercent = True
    pie.dataLabels.showLeaderLines = True
    pie.dataLabels.position = "outEnd"
    pie.legend = None
    pie.width, pie.height = 14, 9
    ws.add_chart(pie, "D2")

pie_sheet("slide6", "Open cases", [["Repairs", 51], ["Bonds", 53], ["Eviction (Retaliatory)", 15]], "Cases open by type")
pie_sheet("slide7", "Closed cases", [["Repairs", 34], ["Bonds", 25], ["Eviction (Retaliatory)", 23]], "Cases closed by type")

# Slides 2 and 3: 13 months of trends, one line per figure. A month with no
# saved figures is written blank, so the line has a gap there.
MONTHS = ["Sep 2025", "Oct 2025", "Nov 2025", "Dec 2025", "Jan 2026", "Feb 2026", "Mar 2026",
          "Apr 2026", "May 2026", "Jun 2026", "Jul 2026", "Aug 2026", "Sep 2026"]


def trend_sheet(title, header, rows, chart_title, y_title):
    ws = sheet(title, [["Month"] + header] + [[m] + r for m, r in zip(MONTHS, rows)])
    for col in "EF":
        ws.column_dimensions[col].width = 20
    line = LineChart()
    line.title = chart_title
    line.y_axis.title = y_title
    line.add_data(Reference(ws, min_col=2, max_col=len(header) + 1, min_row=1, max_row=len(MONTHS) + 1), titles_from_data=True)
    line.set_categories(Reference(ws, min_col=1, min_row=2, max_row=len(MONTHS) + 1))
    line.legend.position = "t"
    line.width, line.height = 30, 8
    ws.add_chart(line, "H2")


trend_sheet(
    "slide2",
    ["Case capacity", "Awaiting assignment", "Closed", "Progressed", "Renters helped this FY"],
    [[148, 6, 80, 120, 200 + 15 * i] for i in range(13)],
    "Performance snapshot (in numbers)",
    "Cases or renters",
)
trend_sheet(
    "slide3",
    ["% of capacity used", "% progressed", "% closed with legal services", "% eligible"],
    [[80, 65, 60, 80] for _ in range(13)],
    "Performance snapshot (by %)",
    "%",
)

FY_MONTHS = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun"]

# Slide 9: services excluding referrals each month this year, stacked by type.
s9 = sheet("slide9", [["Month", "Legal advice", "Legal task", "Information", "Legal support",
                       "Court or tribunal representation", "Other representation"]]
           + [[m, 23, 4, 0, 19, 1, 13] if i < 3 else [m, "", "", "", "", "", ""] for i, m in enumerate(FY_MONTHS)])
stack = BarChart()
stack.type = "col"
stack.grouping = "stacked"
stack.overlap = 100
stack.title = "Legal services delivered (excluding referrals)"
stack.y_axis.title = "Services"
stack.add_data(Reference(s9, min_col=2, max_col=7, min_row=1, max_row=13), titles_from_data=True)
stack.set_categories(Reference(s9, min_col=1, min_row=2, max_row=13))
stack.width, stack.height = 18, 10
s9.add_chart(stack, "I2")

# Slide 10: the forecast's six lines over the year.
s10 = sheet("slide10", [["Month", "Actual", "Target", "Projected", "Ambitious", "Conservative", "Average progression"]]
            + [[m, 143 + 32 * i if i < 3 else "", 128 + 27 * i, *([207 + 30 * (i - 2)] if i >= 2 else [""]),
                *([207 + 38 * (i - 2)] if i >= 2 else [""]), *([207 + 21 * (i - 2)] if i >= 2 else [""]),
                *([207 + 35 * (i - 2)] if i >= 2 else [""])] for i, m in enumerate(FY_MONTHS)])
forecast = LineChart()
forecast.title = "Renters helped this financial year"
forecast.y_axis.title = "Renters helped"
forecast.y_axis.majorUnit = 50
forecast.y_axis.minorUnit = 25
forecast.y_axis.minorGridlines = ChartLines()
forecast.legend.position = "t"
# A month left out of the Actual line is joined across, not a gap.
forecast.display_blanks = "span"
forecast.add_data(Reference(s10, min_col=2, max_col=7, min_row=1, max_row=13), titles_from_data=True)
forecast.set_categories(Reference(s10, min_col=1, min_row=2, max_row=13))
forecast.series[0].marker = Marker(symbol="circle", size=7)
forecast.width, forecast.height = 18, 10
s10.add_chart(forecast, "I2")

# No background or border, so the charts sit on the slides' own background.
for ws in wb.worksheets:
    for chart in ws._charts:
        chart.graphical_properties = GraphicalProperties(noFill=True, ln=LineProperties(noFill=True))

# Tabs in slide order.
for i, name in enumerate(sorted(wb.sheetnames, key=lambda n: int(n.removeprefix("slide")))):
    wb.move_sheet(name, i - wb.sheetnames.index(name))
wb.active = 0
wb.save(out)
