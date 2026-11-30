// Retool workflow JavaScript block "summary", in the "Case Team report
// backfill" workflow. The loop runs each month to completion and stops at
// the first that fails, so reaching here means every month ran. The Case
// Team report returns nothing to the loop: each month's own run, in its run
// history, logs whether it saved.
const ran = months.data.map(({ month }) => month);
console.log(`Ran ${ran.length} month(s): ${ran.join(", ")}`);
return { ran };
