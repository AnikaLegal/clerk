"""Build the chart spreadsheet template: one tab per chart, named after its
slide, holding sample figures for the chart to draw from.

Each run writes the month's figures over the sample ones in a copy, so the
tab names and table sizes here must match CHART_WRITES in build/generate.py.
Each chart is sized like its box on the deck template, since the chart is
scaled to fit the box. Upload the result to the shared drive's Templates
folder as a Google Sheets file.

Usage: build_chart_template.py <out.xlsx>
"""
import sys

from openpyxl import Workbook
from openpyxl.chart import BarChart, DoughnutChart, LineChart, Reference
from openpyxl.chart.axis import ChartLines
from openpyxl.chart.marker import DataPoint, Marker
from openpyxl.chart.shapes import GraphicalProperties
from openpyxl.chart.text import RichText
from openpyxl.drawing.line import LineProperties
from openpyxl.drawing.text import (
    CharacterProperties,
    Font,
    Paragraph,
    ParagraphProperties,
)
from openpyxl.xml.functions import Element

out = sys.argv[1]
wb = Workbook()

NAVY, BLUE, SKY, PALE_BLUE = "00377B", "428FEF", "C3DBFA", "9DC3F5"
CORAL, YELLOW, SLATE, TEAL = "F37365", "EBB900", "6B7A90", "12A39A"
MINOR_GRID = "E6EFFC"
PX = 9525  # EMU per pixel
CM_PER_PX = 2.54 / 96


def sheet(title, rows, first=False):
    ws = wb.active if first else wb.create_sheet()
    ws.title = title
    for r in rows:
        ws.append(r)
    ws.column_dimensions["A"].width = 24
    for col in "BCDEFG":
        ws.column_dimensions[col].width = 20
    return ws


def text(size_px, colour=NAVY, bold=False):
    props = CharacterProperties(sz=round(size_px * 75), b=bold, solidFill=colour, latin=Font(typeface="Montserrat"))
    return RichText(p=[Paragraph(pPr=ParagraphProperties(defRPr=props), endParaRPr=props)])


def line_props(colour, width_px, dash=None):
    return GraphicalProperties(ln=LineProperties(solidFill=colour, w=round(width_px * PX), prstDash=dash))


def size(chart, width_px, height_px):
    """The chart's size in the deck's pixels, from its box on the template."""
    chart.width, chart.height = width_px * CM_PER_PX, height_px * CM_PER_PX


def axes(chart, major=None, minor=None, number_format=None):
    """Navy labels, a navy baseline, light gridlines and no axis titles."""
    chart.x_axis.delete = False
    chart.y_axis.delete = False
    chart.x_axis.title = None
    chart.y_axis.title = None
    chart.x_axis.txPr = text(11)
    chart.y_axis.txPr = text(11)
    chart.x_axis.spPr = line_props(NAVY, 1)
    chart.y_axis.spPr = GraphicalProperties(ln=LineProperties(noFill=True))
    chart.x_axis.majorTickMark = chart.y_axis.majorTickMark = "none"
    chart.y_axis.majorGridlines = ChartLines(spPr=line_props(SKY, 1))
    if major:
        chart.y_axis.majorUnit = major
    if minor:
        chart.y_axis.minorUnit = minor
        chart.y_axis.minorGridlines = ChartLines(spPr=line_props(MINOR_GRID, 1))
    if number_format:
        chart.y_axis.number_format = number_format
        chart.y_axis.numFmt.sourceLinked = False
    chart.y_axis.scaling.min = 0


def legend_top(chart):
    chart.legend.position = "t"
    chart.legend.txPr = text(11, bold=True)


def lines(chart, styles):
    """One (colour, width in px) per series, with no markers."""
    for s, (colour, width) in zip(chart.series, styles):
        s.graphicalProperties = line_props(colour, width)
        s.marker = Marker(symbol="none")
        s.smooth = False


def bars(chart, colours, gap):
    for s, colour in zip(chart.series, colours):
        s.graphicalProperties = GraphicalProperties(solidFill=colour, ln=LineProperties(noFill=True))
    chart.gapWidth = gap


MONTHS_13 = ["Nov 2025", "Dec 2025", "Jan 2026", "Feb 2026", "Mar 2026", "Apr 2026", "May 2026",
             "Jun 2026", "Jul 2026", "Aug 2026", "Sep 2026", "Oct 2026", "Nov 2026"]
FY_MONTHS = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun"]

# Slide 2: 13 months of figures, one line each.
s2_rows = [[194, 98, 67, 34, 9], [229, 97, 88, 55, 10], [251, 86, 84, 48, 8], [283, 82, 78, 42, 23],
           [317, 145, 118, 69, 6], [354, 135, 112, 66, 4], [382, 101, 112, 64, 5], ["", 101, 114, 64, 11],
           [108, 145, 117, 68, 6], [155, 157, 112, 48, 4], [207, 113, 129, 82, 6], [236, 132, 114, 69, 5],
           [231, 148, 69, 42, 10]]
s2 = sheet("slide2", [["Month", "Renters helped this FY", "Case capacity", "Progressed", "Closed", "Awaiting assignment"]]
           + [[m] + r for m, r in zip(MONTHS_13, s2_rows)], first=True)
trend2 = LineChart()
trend2.add_data(Reference(s2, min_col=2, max_col=6, min_row=1, max_row=14), titles_from_data=True)
trend2.set_categories(Reference(s2, min_col=1, min_row=2, max_row=14))
lines(trend2, [(CORAL, 3.5), (NAVY, 2.5), (BLUE, 2.5), (YELLOW, 3), (SLATE, 2.5)])
axes(trend2, major=100, minor=50)
legend_top(trend2)
size(trend2, 521, 390)
s2.add_chart(trend2, "I2")

# Slide 3: 13 months of percentages.
s3_rows = [[86, 49, 50, 80], [87, 55, 55, 78], [92, 52, 52, 75], [94, 45, 48, 80], [70, 60, 55, 82],
           [74, 58, 50, 79], [88, 55, 55, 76], [88, 54, 50, 80], [70, 55, 55, 78], [65, 40, 50, 80],
           [86, 64, 58, 79], [77, 54, 58, 78], [85, 41, 52, 78]]
s3 = sheet("slide3", [["Month", "% of capacity used", "% progressed", "% closed with legal services", "% eligible"]]
           + [[m] + r for m, r in zip(MONTHS_13, s3_rows)])
trend3 = LineChart()
trend3.add_data(Reference(s3, min_col=2, max_col=5, min_row=1, max_row=14), titles_from_data=True)
trend3.set_categories(Reference(s3, min_col=1, min_row=2, max_row=14))
lines(trend3, [(NAVY, 3), (BLUE, 2.5), (YELLOW, 3), (CORAL, 2.5)])
axes(trend3, major=50, minor=25, number_format='0"%"')
trend3.y_axis.scaling.max = 150
legend_top(trend3)
size(trend3, 521, 390)
s3.add_chart(trend3, "I2")

# Slide 5: submissions each month by type, for 13 months, stacked.
s5_rows = [[24, 19, 14], [21, 10, 12], [22, 25, 12], [29, 14, 13], [31, 17, 20], [21, 20, 14],
           [30, 15, 15], [34, 25, 14], [36, 23, 13], [37, 21, 6], [18, 20, 23], [36, 19, 13], [26, 16, 4]]
s5 = sheet("slide5", [["Month", "Repairs", "Bonds", "Eviction (Retaliatory)"]]
           + [[m] + r for m, r in zip(MONTHS_13, s5_rows)])
stack5 = BarChart()
stack5.type = "col"
stack5.grouping = "stacked"
stack5.overlap = 100
stack5.add_data(Reference(s5, min_col=2, max_col=4, min_row=1, max_row=14), titles_from_data=True)
stack5.set_categories(Reference(s5, min_col=1, min_row=2, max_row=14))
bars(stack5, [NAVY, BLUE, PALE_BLUE], gap=60)
axes(stack5, major=20)
legend_top(stack5)
size(stack5, 456, 386)
s5.add_chart(stack5, "F2")


def donut_sheet(title, header, rows):
    """A donut with no labels or legend: the slide shows each topic's share
    beside it and the total in its hole."""
    ws = sheet(title, [["Topic", header]] + rows)
    donut = DoughnutChart()
    donut.holeSize = 60
    donut.firstSliceAng = 0
    donut.add_data(Reference(ws, min_col=2, min_row=1, max_row=4), titles_from_data=True)
    donut.set_categories(Reference(ws, min_col=1, min_row=2, max_row=4))
    donut.series[0].dPt = [
        DataPoint(idx=i, spPr=GraphicalProperties(solidFill=colour, ln=LineProperties(noFill=True)))
        for i, colour in enumerate([NAVY, BLUE, PALE_BLUE])
    ]
    donut.dataLabels = None
    donut.legend = None
    size(donut, 150, 150)
    ws.add_chart(donut, "D2")


donut_sheet("slide6", "Open cases", [["Repairs", 62], ["Bonds", 53], ["Eviction (Retaliatory)", 11]])
donut_sheet("slide7", "Closed cases", [["Repairs", 24], ["Bonds", 11], ["Eviction (Retaliatory)", 7]])

# Slide 9: services excluding referrals each month this year, stacked by
# type: blues for advice and support, corals for representation.
s9_rows = [[23, 4, 0, 19, 1, 13], [23, 4, 0, 19, 1, 13], [27, 5, 0, 23, 1, 15], [24, 4, 0, 20, 1, 14], [10, 2, 0, 9, 0, 6]]
s9 = sheet("slide9", [["Month", "Legal advice", "Legal task", "Information", "Legal support",
                       "Court or tribunal representation", "Other representation"]]
           + [[m] + (s9_rows[i] if i < len(s9_rows) else [""] * 6) for i, m in enumerate(FY_MONTHS)])
stack9 = BarChart()
stack9.type = "col"
stack9.grouping = "stacked"
stack9.overlap = 100
stack9.add_data(Reference(s9, min_col=2, max_col=7, min_row=1, max_row=13), titles_from_data=True)
stack9.set_categories(Reference(s9, min_col=1, min_row=2, max_row=13))
bars(stack9, [NAVY, "2F6DC0", "7FAEEB", SKY, CORAL, "F9B8B0"], gap=50)
axes(stack9, major=20)
legend_top(stack9)
size(stack9, 416, 353)
s9.add_chart(stack9, "I2")

# Slide 10: the forecast's lines over the year, in the legend's order.
now = 4  # November, the sample's report month (0-based)
actual = [143, 190, 232, 261, 266]
rates = {"Target": None, "Projected": 27, "Average": 26, "Ambitious": 37, "Conservative": 13}
rows = []
for i, m in enumerate(FY_MONTHS):
    target = round(110 + (425 - 110) * (i + 1) / 12)
    row = [m, actual[i] if i <= now else "", target]
    for name in ["Projected", "Average", "Ambitious", "Conservative"]:
        row.append(actual[now] + rates[name] * (i - now) if i >= now else "")
    rows.append(row)
forecast_names = ["Target", "Projected", "Average", "Ambitious", "Conservative"]
s10 = sheet("slide10", [["Month", "Actual"] + forecast_names] + rows)
forecast = LineChart()
# A month left out of the Actual line is joined across, not a gap.
forecast.display_blanks = "span"
forecast.add_data(Reference(s10, min_col=2, max_col=7, min_row=1, max_row=13), titles_from_data=True)
forecast.set_categories(Reference(s10, min_col=1, min_row=2, max_row=13))
lines(forecast, [(CORAL, 4), (NAVY, 2.5), (BLUE, 3), (YELLOW, 2.5), (TEAL, 2), (SLATE, 2)])
forecast.series[0].marker = Marker(symbol="circle", size=7, spPr=GraphicalProperties(solidFill=CORAL, ln=LineProperties(noFill=True)))
axes(forecast, major=100)
legend_top(forecast)
size(forecast, 514, 376)
s10.add_chart(forecast, "I2")

# No title, background or border, so the charts sit on the slides' own
# background under the slides' own headings.
def no_auto_title(chart):
    """openpyxl can't mark the title deleted, and a one-series chart without
    the mark gets its series name as a title."""
    write = chart._write

    def patched():
        tree = write()
        # openpyxl's tree is unprefixed here; the namespace is added on save.
        tree.find("chart").insert(0, Element("autoTitleDeleted", val="1"))
        return tree

    chart._write = patched


for ws in wb.worksheets:
    for chart in ws._charts:
        chart.title = None
        chart.graphical_properties = GraphicalProperties(noFill=True, ln=LineProperties(noFill=True))
        no_auto_title(chart)

# Tabs in slide order.
for i, name in enumerate(sorted(wb.sheetnames, key=lambda n: int(n.removeprefix("slide")))):
    wb.move_sheet(name, i - wb.sheetnames.index(name))
wb.active = 0
wb.save(out)
