"""Build the report's Slides template from a copy of the live deck.

Swaps each figure for a placeholder such as {{s5_total_received}}, each
chart for a box holding {{chart_s5}}, and slide 1's commentary for a
highlighted prompt that the reviewer replaces.
Upload the result to the shared drive's Templates folder as a Google Slides
file.

Usage: build_deck.py <live deck.pptx> <out.pptx>
"""
import copy
import re
import sys

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.oxml.ns import qn
from pptx.util import Emu, Inches, Pt

src, out = sys.argv[1], sys.argv[2]
prs = Presentation(src)

s1, s2, s3, s4, s5, s6, s7, s8, s9, s10 = prs.slides


def set_text(paragraph, text):
    """Put text in the paragraph's first run, keeping its formatting, and drop the other runs."""
    runs = paragraph.runs
    runs[0].text = text
    for r in runs[1:]:
        r._r.getparent().remove(r._r)


def set_cell(table, row, col, text):
    set_text(table.cell(row, col).text_frame.paragraphs[0], text)


def ph(name):
    return "{{%s}}" % name


def cell(table, row, col):
    """A table cell's short placeholder, tN_row_col, so the template's cells
    don't wrap; blocks/figures.js maps each to its figure."""
    return ph("%s_%d_%d" % (table, row, col))


def shape(slide, shape_id):
    return next(sh for sh in slide.shapes if sh.shape_id == shape_id)


def drop_rows(table, rows):
    trs = table._tbl.tr_lst
    for r in sorted(rows, reverse=True):
        table._tbl.remove(trs[r])


def drop_column(table, col):
    grid = table._tbl.tblGrid
    grid.remove(grid.gridCol_lst[col])
    for tr in table._tbl.tr_lst:
        tr.remove(tr.tc_lst[col])


def replace_paragraphs(text_shape, mapping):
    """Replace each paragraph whose text starts with a pattern (a regular
    expression, since the live deck's figures change every month)."""
    for p in text_shape.text_frame.paragraphs:
        for start, text in mapping.items():
            if re.match(start, p.text):
                set_text(p, text)


def chart_box(slide, name, left, top, width, height):
    box = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, left, top, width, height)
    # The chart that replaces the box keeps its outline and shadow, so it
    # has neither.
    box.fill.background()
    box.line.fill.background()
    box.shadow.inherit = False
    box.text_frame.text = ph(name)
    run = box.text_frame.paragraphs[0].runs[0]
    run.font.size = Pt(14)
    run.font.color.rgb = RGBColor(0x5F, 0x5E, 0x5A)


def drop_paragraphs(text_shape, indexes):
    paragraphs = text_shape.text_frame.paragraphs
    for i in sorted(indexes, reverse=True):
        paragraphs[i]._p.getparent().remove(paragraphs[i]._p)


def add_paragraph_after(paragraph, text):
    """A copy of the paragraph, formatting included, holding text, placed after it."""
    p = copy.deepcopy(paragraph._p)
    paragraph._p.addnext(p)
    new = next(q for q in paragraph._parent.paragraphs if q._p is p)
    set_text(new, text)
    return new


def highlight(paragraph, rgb="FFFF00"):
    """Highlight the paragraph's runs in dark text, so text left for a person
    stands out and stays readable on any background."""
    for run in paragraph.runs:
        run.font.color.rgb = RGBColor(0x1F, 0x1F, 0x1F)
        rpr = run._r.get_or_add_rPr()
        mark = rpr.makeelement(qn("a:highlight"), {})
        colour = mark.makeelement(qn("a:srgbClr"), {"val": rgb})
        mark.append(colour)
        rpr.append(mark)


def swap_picture_for_box(slide, picture_id, name):
    pic = shape(slide, picture_id)
    left, top, width, height = pic.left, pic.top, pic.width, pic.height
    pic._element.getparent().remove(pic._element)
    chart_box(slide, name, left, top, width, height)


TOPICS = [("repairs", "Repairs"), ("bonds", "Bonds"), ("eviction_retaliatory", "Eviction (Retaliatory)")]

# Slide 4: capacity.
t4 = shape(s4, 150).table
for r, c in [(1, 1), (1, 2), (2, 1), (2, 2), (3, 2)]:
    set_cell(t4, r, c, cell("t4", r, c))

# Slide 5: submissions. Rows: header, Repairs, Eviction_Arrears, Bonds,
# Eviction_Retaliatory, Total; Arrears goes.
t5 = shape(s5, 160).table
drop_rows(t5, [2])
for r, (key, label) in enumerate(TOPICS + [("total", "Total")], start=1):
    set_cell(t5, r, 0, label)
    for c, col in enumerate(["received", "eligible", "awaiting"], start=1):
        set_cell(t5, r, c, cell("t5", r, c))
replace_paragraphs(shape(s5, 162), {
    "This month we received": "This month we received %s submissions, %s" % (ph("s5_total_received"), ph("s5_received_change")),
    r"\d+% were": "%s%% were eligible upon submission" % ph("s5_eligible_pct"),
    r"\d+ matters were": "%s matters were awaiting assignment at the end of %s." % (ph("s5_total_awaiting"), ph("month_name")),
})
swap_picture_for_box(s5, 161, "chart_s5")

# Slide 6: cases open. Columns: label, Repairs, Bonds, Eviction_retaliatory,
# Health_Check, Total; Health_Check goes. Rows: header, Total, then stages.
t6 = shape(s6, 171).table
drop_column(t6, 4)
for c, (key, label) in enumerate(TOPICS, start=1):
    set_cell(t6, 0, c, label)
STAGES = [
    ("UNSTARTED", "unstarted", "Not started"),
    ("CLIENT_AGREEMENT", "client_agreement", "Client agreement"),
    ("ADVICE", "advice", "Drafting advice"),
    ("VCAT_CAV", "vcat_cav", "VCAT/CAV"),
    ("NEGOTIATIONS", "negotiations", "Negotiations"),
    ("FORMAL_LETTER", "formal_letter", "Formal letter sent"),
    ("POST_CASE_INTERVIEW", "post_case_interview", "Post-case interview"),
]
rows6 = [("total", "Total")] + [(key, label) for _, key, label in STAGES]
for r, (stage_key, label) in enumerate(rows6, start=1):
    set_cell(t6, r, 0, label)
    for c, (topic_key, _) in enumerate(TOPICS + [("total", "Total")], start=1):
        set_cell(t6, r, c, cell("t6", r, c))
replace_paragraphs(shape(s6, 173), {
    "There has been": ph("s6_open_change"),
    "As at the end of": "As at the end of %s we were operating %s (see slide 4 for the capacity limit)." % (ph("month_name"), ph("s6_capacity_position")),
})
swap_picture_for_box(s6, 172, "chart_s6")

# Slide 7: cases closed. Rows: header, Repairs, Bonds, Eviction,
# Health_Check, Eviction_Retaliatory, Rent_Reduction, Other, Total.
t7 = shape(s7, 183).table
drop_rows(t7, [3, 4, 6, 7])
for r, (key, label) in enumerate(TOPICS + [("total", "Total")], start=1):
    set_cell(t7, r, 0, label)
    set_cell(t7, r, 1, cell("t7", r, 1))
    set_cell(t7, r, 2, cell("t7", r, 2))
set_cell(t7, 0, 2, "Cases with legal services")
replace_paragraphs(shape(s7, 185), {
    "In this slide": "In this slide, we track the number of cases closed with legal services provided (advice, tasks or representation). Ideally, we want as many cases as possible closed with legal services provided.",
    "This month, we closed": "This month, we closed %s cases, %s." % (ph("s7_total_closed"), ph("s7_closed_change")),
    r"\d+% cases closed": "%s%% of cases were closed with legal services provided:" % ph("s7_legal_services_pct"),
    r"\d+% in Repairs": "%s%% of Repairs cases" % ph("s7_repairs_legal_services_pct"),
    r"\d+% in Bonds": "%s%% of Bonds cases" % ph("s7_bonds_legal_services_pct"),
    r"\d+% in Evictions": "%s%% of Eviction (Retaliatory) cases" % ph("s7_eviction_retaliatory_legal_services_pct"),
    r"This is an? (increase|decrease)": ph("s7_legal_services_change"),
})
swap_picture_for_box(s7, 184, "chart_s7")
t7text = shape(s7, 185)
t7text.left, t7text.top = Emu(4773168), Emu(749808)

# Slide 1: the month, the reviewer's commentary, the monthly averages, the
# client satisfaction scores (typed in by the reviewer, so highlighted like
# the commentary), then the year so far. Paragraphs: month, blank,
# commentary, averages, four scores, year so far, on track.
t1 = shape(s1, 122)
paragraphs = t1.text_frame.paragraphs
set_text(paragraphs[0], ph("report_month"))
set_text(paragraphs[2], "[Add this month's commentary: anything that affected the team, such as capacity changes or internship cohorts starting or ending.]")
highlight(paragraphs[2])
set_text(paragraphs[3], "We are averaging %s submissions per month, which is sustaining an average of %s renters assisted each month." % (
    ph("s1_submissions_avg"), ph("s10_average_progression_rate")))
for paragraph, service in zip(paragraphs[4:7], ["Bond", "Repairs", "Eviction"]):
    set_text(paragraph, "%s Service client satisfaction score [add]%%" % service)
    highlight(paragraph)
set_text(paragraphs[7], "Overall client satisfaction score of [add]%")
highlight(paragraphs[7])
set_text(paragraphs[8], "In this financial year we have assisted %s renters, with %s legal problems, and provided them with %s legal services (%s if you do not count simple and facilitated referrals)." % (
    ph("s8_total_helped_fy"), ph("s8_legal_problems_fy"), ph("s9_total_total"), ph("s9_excluding_referrals_total")))
set_text(paragraphs[9], "We are on track to assist over %s renters this year." % ph("s10_on_track"))

# Slide 2: the year so far, then the numbers trend chart.
replace_paragraphs(shape(s2, 130), {
    "In this financial year": "To date, this financial year, we have assisted %s renters with %s legal problems, and provided them with %s legal services (%s if you do not count simple and facilitated referrals)." % (
        ph("s8_total_helped_fy"), ph("s8_legal_problems_fy"), ph("s9_total_total"), ph("s9_excluding_referrals_total")),
})
swap_picture_for_box(s2, 131, "chart_s2")

# Slide 3: the percentages trend chart, as wide as slide 2's.
pic3 = shape(s3, 139)
pic3._element.getparent().remove(pic3._element)
chart_box(s3, "chart_s3", Emu(356616), Emu(749808), Emu(8421600), Emu(2313300))

# Slide 8: case progress. Both topic tables list Repairs, then other types;
# only the shown types stay. The This FY table lines up with Renters Helped.
t8p = shape(s8, 195).table  # header, Repairs, Bonds, Arrears, Health, Eviction_Retaliatory, Rent, Other, Total
drop_rows(t8p, [3, 4, 6, 7])
t8h = shape(s8, 194).table  # header, Repairs, Eviction, Bonds, Health, Eviction_Retaliatory, Rent, Other, Total
drop_rows(t8h, [2, 4, 6, 7])
t8fy = shape(s8, 197).table  # header, then the same rows as Renters Helped
drop_rows(t8fy, [2, 4, 6, 7])
for r, (key, label) in enumerate(TOPICS + [("total", "Total")], start=1):
    set_cell(t8p, r, 0, label)
    set_cell(t8p, r, 1, cell("t8a", r, 1))
    set_cell(t8h, r, 0, label)
    set_cell(t8h, r, 1, cell("t8b", r, 1))
    set_cell(t8fy, r, 0, cell("t8c", r, 0))
replace_paragraphs(shape(s8, 196), {
    "This month, we have": "This month, %s cases progressed (closed or moved to another stage), %s." % (ph("s8_total_progressed"), ph("s8_progressed_change")),
    "We are currently at": "We are currently at a %s%% progression rate (%s progressed out of %s cases open during the month)." % (
        ph("s8_progression_pct"), ph("s8_total_progressed"), ph("s8_open_cases")),
    "To date in this": "To date in this financial year, we have assisted %s renters." % ph("s8_total_helped_fy"),
})

# Slide 9: CLCA services by quarter, and the monthly chart.
t9 = shape(s9, 207).table
set_cell(t9, 1, 0, "Discrete")
set_cell(t9, 2, 0, "Ongoing")
for r, key in enumerate(["discrete", "ongoing", "total", "excluding_referrals"], start=1):
    for c, q in enumerate(["q1", "q2", "q3", "q4", "total"], start=1):
        set_cell(t9, r, c, cell("t9", r, c))
set_cell(shape(s9, 208).table, 0, 1, cell("t9b", 0, 1))
replace_paragraphs(shape(s9, 209), {
    "In this financial year": "In this financial year we have assisted %s renters, with %s legal problems, and provided them with %s legal services (%s if you do not count simple and facilitated referrals)." % (
        ph("s8_total_helped_fy"), ph("s8_legal_problems_fy"), ph("s9_total_total"), ph("s9_excluding_referrals_total")),
    "Ongoing legal services": "Ongoing legal services are only counted at the date they are closed. We have a further %s ongoing legal services that remain open." % ph("s9_ongoing_still_open"),
})
# The old chart image overlapped the title and logo: the box sits in the
# right column, level with the table, above the bullets.
pic9 = shape(s9, 210)
pic9._element.getparent().remove(pic9._element)
chart_box(s9, "chart_s9", Emu(4296032), Emu(1061775), Emu(4672575), Emu(2300000))

# Slide 10: the forecast. One paragraph per line of the chart, named rather
# than described by colour, since the chart's colours come from Sheets.
set_text(shape(s10, 216).text_frame.paragraphs[0], "Forecasting renters helped for %s" % ph("s10_fy_label"))
t10 = shape(s10, 219)
paragraphs = t10.text_frame.paragraphs
set_text(paragraphs[1], "%s %s" % (ph("s10_target_basis"), ph("s10_target_position")))
set_text(paragraphs[2], "Projected: last year's average month (%s), %s by June." % (ph("s10_projected_rate"), ph("s10_projected")))
set_text(paragraphs[3], "Ambitious: last year's best month (%s), %s." % (ph("s10_ambitious_rate"), ph("s10_ambitious")))
last = add_paragraph_after(paragraphs[3], "Conservative: last year's lowest month (%s), %s." % (ph("s10_conservative_rate"), ph("s10_conservative")))
add_paragraph_after(last, "Average progression: this year's pace (%s a month), %s." % (ph("s10_average_progression_rate"), ph("s10_average_progression")))
# Six bullets need more room than the old three: a narrower chart, a wider
# and smaller text column.
pic10 = shape(s10, 220)
pic10._element.getparent().remove(pic10._element)
chart_box(s10, "chart_s10", Emu(152400), Emu(1191800), Emu(5500000), Emu(2759901))
t10.left, t10.top, t10.width, t10.height = Emu(5800000), Emu(800000), Emu(3250000), Emu(3900000)
for paragraph in t10.text_frame.paragraphs:
    for run in paragraph.runs:
        run.font.size = Pt(11)

prs.save(out)
