-- One-off: replace the backfilled months' capacity and renters helped this
-- financial year with the figures CT Monthly Dash published (its Analysis
-- tab), since Clerk keeps no past capacity and the undated "provided legal
-- services" tick makes recalculated renters higher than what was reported.
-- A month without a published figure is left out rather than estimated:
--   October 2025 isn't in the Analysis tab, so its row is deleted.
--   June 2026's renters helped shows 87, FY26/27's starting count, so that
--   figure is removed; its capacity is kept.
-- % of capacity used is recalculated from each month's saved open cases.
-- Each month's slides_content is removed, since it holds the replaced
-- figures; a Slides file remade for the month then uses its saved numbers.
-- Run it after backfilling from July 2025, in a Retool Database query, with
-- both environment conditions below set to the one being updated; a later
-- backfill with force overwrites it.
WITH published (month, capacity, renters_fy) AS (
    VALUES
        (DATE '2025-07-01', 110, 94),
        (DATE '2025-08-01', 103, 119),
        (DATE '2025-09-01', 88, 152),
        (DATE '2025-11-01', 98, 193),
        (DATE '2025-12-01', 97, 228),
        (DATE '2026-01-01', 86, 250),
        (DATE '2026-02-01', 82, 282),
        (DATE '2026-03-01', 145, 316),
        (DATE '2026-04-01', 135, 353),
        (DATE '2026-05-01', 101, 381),
        (DATE '2026-06-01', 101, NULL),
        (DATE '2026-07-01', 145, 108),
        (DATE '2026-08-01', 157, 155),
        (DATE '2026-09-01', 113, 197),
        (DATE '2026-10-01', 132, 226)
),
removed AS (
    DELETE FROM monthly_report
    WHERE month = DATE '2025-10-01'
      AND environment = 'staging'
    RETURNING month
)
UPDATE monthly_report r
SET figures = (r.figures - 's8_total_helped_fy' - 'slides_content')
        || CASE WHEN p.renters_fy IS NULL THEN '{}'::jsonb
                ELSE jsonb_build_object('s8_total_helped_fy', p.renters_fy) END
        || jsonb_build_object(
            's4_total_capacity', p.capacity,
            's6_capacity_pct', round(100.0 * (r.figures->>'s6_total_total')::numeric / p.capacity)::int
        ),
    capacity_source = 'spreadsheet'
FROM published p
WHERE r.month = p.month
  AND r.environment = 'staging'
RETURNING r.month, r.figures->>'s4_total_capacity' AS capacity,
    r.figures->>'s6_capacity_pct' AS capacity_pct,
    r.figures->>'s8_total_helped_fy' AS renters_fy,
    (SELECT count(*) FROM removed) AS rows_deleted;
