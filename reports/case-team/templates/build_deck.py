"""Build the report's Slides template from a copy of the live deck.

Swaps each figure for a placeholder such as {{s5_total_received}}, each
chart for a box holding {{chart_s5}}, and slide 1's commentary for a
highlighted prompt that the reviewer replaces.
Upload the result to the shared drive's Templates folder as a Google Slides
file.

Usage: build_deck.py <live deck.pptx> <out.pptx>
"""
import copy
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
    for p in text_shape.text_frame.paragraphs:
        for start, text in mapping.items():
            if p.text.startswith(start):
                set_text(p, text)


def chart_box(slide, name, left, top, width, height):
    box = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, left, top, width, height)
    box.fill.background()
    box.line.color.rgb = RGBColor(0x88, 0x87, 0x80)
    box.line.width = Pt(0.75)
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
    """Highlight the paragraph's runs, so text left for a person stands out."""
    for run in paragraph.runs:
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
set_cell(t4, 1, 1, ph("s4_lawyers_users"))
set_cell(t4, 1, 2, ph("s4_lawyers_capacity"))
set_cell(t4, 2, 1, ph("s4_paralegals_users"))
set_cell(t4, 2, 2, ph("s4_paralegals_capacity"))
set_cell(t4, 3, 2, ph("s4_total_capacity"))

# Slide 5: submissions. Rows: header, Repairs, Eviction_Arrears, Bonds,
# Eviction_Retaliatory, Total; Arrears goes.
t5 = shape(s5, 160).table
drop_rows(t5, [2])
for r, (key, label) in enumerate(TOPICS + [("total", "Total")], start=1):
    set_cell(t5, r, 0, label)
    for c, col in enumerate(["received", "eligible", "awaiting"], start=1):
        set_cell(t5, r, c, ph("s5_%s_%s" % (key, col)))
replace_paragraphs(shape(s5, 162), {
    "This month we received": "This month we received %s submissions, %s" % (ph("s5_total_received"), ph("s5_received_change")),
    "80% were": "%s%% were eligible upon submission" % ph("s5_eligible_pct"),
    "7 matters were": "%s matters were awaiting assignment at the end of %s." % (ph("s5_total_awaiting"), ph("month_name")),
})
# The chart sits in the left column below the table, clear of the bullets.
pic5 = shape(s5, 161)
pic5._element.getparent().remove(pic5._element)
chart_box(s5, "chart_s5", Emu(366600), Inches(2.4), Inches(4.6), Inches(2.85))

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
        set_cell(t6, r, c, ph("s6_%s_%s" % (stage_key, topic_key)))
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
    set_cell(t7, r, 1, ph("s7_%s_closed" % key))
    set_cell(t7, r, 2, ph("s7_%s_legal_services" % key))
set_cell(t7, 0, 2, "Cases with legal services")
replace_paragraphs(shape(s7, 185), {
    "In this slide": "In this slide, we track the number of cases closed with legal services provided (advice, tasks or representation). Ideally, we want as many cases as possible closed with legal services provided.",
    "This month, we closed": "This month, we closed %s cases, %s." % (ph("s7_total_closed"), ph("s7_closed_change")),
    "59% cases closed": "%s%% of cases were closed with legal services provided:" % ph("s7_legal_services_pct"),
    "67% in Repairs": "%s%% of Repairs cases" % ph("s7_repairs_legal_services_pct"),
    "67% in Bonds": "%s%% of Bonds cases" % ph("s7_bonds_legal_services_pct"),
    "39% in Evictions": "%s%% of Eviction (Retaliatory) cases" % ph("s7_eviction_retaliatory_legal_services_pct"),
    "This is an increase": ph("s7_legal_services_change"),
})
# Same arrangement as slide 5: table at the top left, chart below it, and
# the commentary on the right starting level with the table.
table7 = shape(s7, 183)
table7.left, table7.top = Emu(366600), Emu(821700)
shape(s7, 185).top = Emu(821700)
pic7 = shape(s7, 184)
pic7._element.getparent().remove(pic7._element)
chart_box(s7, "chart_s7", Emu(366600), Inches(2.4), Inches(4.6), Inches(2.85))

# Slide 1: the month, the reviewer's commentary, then the year so far.
# Paragraphs: month, blank, two commentary bullets with blanks after,
# renters and services, blank, on track.
t1 = shape(s1, 122)
paragraphs = t1.text_frame.paragraphs
set_text(paragraphs[0], ph("report_month"))
set_text(paragraphs[2], "[Add this month's commentary: anything that affected the team, such as capacity changes or internship cohorts starting or ending.]")
highlight(paragraphs[2])
set_text(paragraphs[6], "This financial year, we have assisted %s renters." % ph("s8_total_helped_fy"))
set_text(paragraphs[8], "We are on track to assist over %s renters this financial year." % ph("s10_on_track"))
drop_paragraphs(t1, [4, 5])

# Slide 2: the year so far, then the numbers trend chart.
replace_paragraphs(shape(s2, 130), {
    "In this financial year": "To date, this financial year, we have assisted %s renters with %s legal problems, and provided them with %s legal services (%s if you do not count simple and facilitated referrals)." % (
        ph("s8_total_helped_fy"), ph("s8_legal_problems_fy"), ph("s9_total_total"), ph("s9_excluding_referrals_total")),
})
swap_picture_for_box(s2, 131, "chart_s2")

# Slide 3: the percentages trend chart.
swap_picture_for_box(s3, 139, "chart_s3")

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
    set_cell(t8p, r, 1, ph("s8_%s_progressed" % key))
    set_cell(t8h, r, 0, label)
    set_cell(t8h, r, 1, ph("s8_%s_helped" % key))
    set_cell(t8fy, r, 0, ph("s8_%s_helped_fy" % key))
replace_paragraphs(shape(s8, 196), {
    "This month, we have": "This month, %s cases progressed (closed or moved to another stage), %s." % (ph("s8_total_progressed"), ph("s8_progressed_change")),
    "We are currently at": "We are currently at a %s%% progression rate (%s progressed out of %s cases open during the month)." % (
        ph("s8_progression_pct"), ph("s8_total_progressed"), ph("s8_open_cases")),
    "To date in this": "To date in this financial year, we have assisted %s renters." % ph("s8_total_helped_fy"),
})

# Slide 9: CLCA services by quarter, and the monthly chart.
t9 = shape(s9, 207).table
for r, key in enumerate(["discrete", "ongoing", "total", "excluding_referrals"], start=1):
    for c, q in enumerate(["q1", "q2", "q3", "q4", "total"], start=1):
        set_cell(t9, r, c, ph("s9_%s_%s" % (key, q)))
set_cell(shape(s9, 208).table, 0, 1, ph("s9_ongoing_still_open"))
replace_paragraphs(shape(s9, 209), {
    "In this financial year": "In this financial year we have assisted %s renters, with %s legal problems, and provided them with %s legal services (%s if you do not count simple and facilitated referrals)." % (
        ph("s8_total_helped_fy"), ph("s8_legal_problems_fy"), ph("s9_total_total"), ph("s9_excluding_referrals_total")),
    "Ongoing legal services": "Ongoing legal services are only counted at the date they are closed. We have a further %s ongoing legal services that remain open." % ph("s9_ongoing_still_open"),
})
swap_picture_for_box(s9, 210, "chart_s9")

# Slide 10: the forecast. One paragraph per line of the chart, named rather
# than described by colour, since the chart's colours come from Sheets.
set_text(shape(s10, 216).text_frame.paragraphs[0], "Forecasting renters helped for %s" % ph("s10_fy_label"))
t10 = shape(s10, 219)
paragraphs = t10.text_frame.paragraphs
set_text(paragraphs[1], "%s %s" % (ph("s10_target_basis"), ph("s10_target_position")))
set_text(paragraphs[2], "Projected adds last year's average of %s new renters a month, reaching %s by June." % (ph("s10_projected_rate"), ph("s10_projected")))
set_text(paragraphs[3], "Ambitious adds last year's best month, %s, each month, reaching %s." % (ph("s10_ambitious_rate"), ph("s10_ambitious")))
last = add_paragraph_after(paragraphs[3], "Conservative adds last year's lowest month, %s, each month, reaching %s." % (ph("s10_conservative_rate"), ph("s10_conservative")))
add_paragraph_after(last, "Average progression continues this year's pace of %s a month, reaching %s." % (ph("s10_average_progression_rate"), ph("s10_average_progression")))
swap_picture_for_box(s10, 220, "chart_s10")

prs.save(out)
