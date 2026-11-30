-- Case Team report, slide 5's chart and slide 1's average: submissions
-- (cases created) in each of the 13 months to the report month, by topic.
-- Parameter: the month as a date on its first day, e.g. '2026-09-01'.
-- Month boundaries are midnight in Melbourne.
SELECT
    to_char(date_trunc('month', i.created_at AT TIME ZONE 'Australia/Melbourne'), 'YYYY-MM') AS month,
    i.topic,
    count(*) AS received
FROM core_issue i
WHERE i.created_at >= ((CAST(:month AS date) - interval '12 months')::timestamp AT TIME ZONE 'Australia/Melbourne')
  AND i.created_at < ((CAST(:month AS date) + interval '1 month')::timestamp AT TIME ZONE 'Australia/Melbourne')
GROUP BY 1, 2
ORDER BY 1, 2;
