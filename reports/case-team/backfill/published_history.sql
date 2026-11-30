-- One-off: replace the backfilled months' capacity and renters helped this
-- financial year with the figures CT Monthly Dash published (its Analysis
-- tab), since Clerk keeps no past capacity and the undated "provided legal
-- services" tick makes recalculated renters higher than what was reported.
-- Slide 10's projected lines use last year's monthly increases in renters
-- helped, so mixing published and recalculated months would make false
-- jumps; two months have no usable published figure and are estimated:
--   October 2025 (not in the Analysis tab): renters halfway between
--   September and November, capacity left as saved.
--   June 2026 (published 87, the next year's count by mistake): renters as
--   May plus FY25/26's average published monthly increase from September.
-- % of capacity used is recalculated from each month's saved open cases.
-- Run it after backfilling from July 2025, in a Retool Database query, with
-- the environment below set to the one being updated; a later backfill with
-- force overwrites it.
WITH published (month, capacity, renters_fy) AS (
    VALUES
        (DATE '2025-07-01', 110, 94),
        (DATE '2025-08-01', 103, 119),
        (DATE '2025-09-01', 88, 152),
        (DATE '2025-10-01', NULL, 172),
        (DATE '2025-11-01', 98, 193),
        (DATE '2025-12-01', 97, 228),
        (DATE '2026-01-01', 86, 250),
        (DATE '2026-02-01', 82, 282),
        (DATE '2026-03-01', 145, 316),
        (DATE '2026-04-01', 135, 353),
        (DATE '2026-05-01', 101, 381),
        (DATE '2026-06-01', 101, 410),
        (DATE '2026-07-01', 145, 108),
        (DATE '2026-08-01', 157, 155),
        (DATE '2026-09-01', 113, 197),
        (DATE '2026-10-01', 132, 226)
)
UPDATE monthly_report r
SET figures = r.figures
        || jsonb_build_object('s8_total_helped_fy', p.renters_fy)
        || CASE WHEN p.capacity IS NULL THEN '{}'::jsonb
                ELSE jsonb_build_object(
                    's4_total_capacity', p.capacity,
                    's6_capacity_pct', round(100.0 * (r.figures->>'s6_total_total')::numeric / p.capacity)::int
                ) END,
    capacity_source = CASE WHEN p.capacity IS NULL THEN r.capacity_source ELSE 'spreadsheet' END
FROM published p
WHERE r.month = p.month
  AND r.environment = 'staging'
RETURNING r.month, r.figures->>'s4_total_capacity' AS capacity,
    r.figures->>'s6_capacity_pct' AS capacity_pct,
    r.figures->>'s8_total_helped_fy' AS renters_fy;
