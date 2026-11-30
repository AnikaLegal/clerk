-- Case Team report, slide 9's chart: legal services excluding referrals in
-- each month of the financial year up to this month's end, by type.
-- Parameter: the month as a date on its first day, e.g. '2026-09-01'.
-- Counted as on slide 9's table: a discrete service on the day it was given,
-- an ongoing one on the day it finished, each standing for its count.
-- fy_month 1 is July.
WITH bounds AS (
    SELECT
        (CAST(:month AS date) + interval '1 month')::date AS end_on,
        make_date(extract(year FROM CAST(:month AS date) - interval '6 months')::int, 7, 1) AS fy_start_on
),
services AS (
    SELECT
        s.type,
        s.count,
        CASE WHEN s.category = 'DISCRETE' THEN s.started_at ELSE s.finished_at END AS counted_on
    FROM core_service s
    WHERE NOT s.is_deleted
      AND s.type NOT IN ('GENERAL_REFERRAL_SIMPLE', 'GENERAL_REFERRAL_FACILITATED')
)
SELECT
    (extract(month FROM s.counted_on)::int + 5) % 12 + 1 AS fy_month,
    s.type,
    sum(s.count) AS services
FROM services s
CROSS JOIN bounds b
WHERE s.counted_on >= b.fy_start_on AND s.counted_on < b.end_on
GROUP BY 1, 2
ORDER BY 1, 2;
