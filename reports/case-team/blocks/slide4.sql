-- Case Team report, slide 4 (Current Case Team Capacity).
-- Capacity isn't recorded over time, so this is always the current figure;
-- the month-end snapshot is what keeps past months' capacity.
-- Users count when they're active and have a case capacity above zero.
-- Some lawyers are also in the Paralegal group; their capacity is all lawyer
-- capacity, so they're left out of the paralegal row.
SELECT
    g.name AS role,
    count(*) FILTER (WHERE u.case_capacity > 0) AS users,
    coalesce(sum(u.case_capacity), 0) AS capacity
FROM auth_group g
JOIN auth_user_groups ug ON ug.group_id = g.id
JOIN auth_user u ON u.id = ug.user_id AND u.is_active
WHERE g.name = 'Lawyer'
    OR (
        g.name = 'Paralegal'
        AND NOT EXISTS (
            SELECT 1
            FROM auth_user_groups lg
            JOIN auth_group l ON l.id = lg.group_id
            WHERE lg.user_id = u.id AND l.name = 'Lawyer'
        )
    )
GROUP BY g.name
ORDER BY g.name;
