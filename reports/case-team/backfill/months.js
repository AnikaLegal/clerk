// Retool workflow JavaScript block "months", in the "Case Team report
// backfill" workflow: the months from `from` to `to` (YYYY-MM, both
// included), oldest first, each as the inputs for one snapshot run of the
// Case Team report. force replaces a month's saved figures.
const input = startTrigger.data || {};
const parse = (name) => {
  const value = String(input[name] || "");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    throw new Error(`${name} "${value}" isn't a month; use YYYY-MM.`);
  }
  const [year, month] = value.split("-").map(Number);
  return year * 12 + month - 1;
};
const from = parse("from");
const to = parse("to");
if (to < from) throw new Error(`to (${input.to}) is before from (${input.from}).`);
// A guard against a typo in the year running years of months.
if (to - from >= 36) throw new Error("That's more than 36 months; backfill a few years at a time.");

const months = [];
for (let m = from; m <= to; m++) {
  const month = `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}`;
  months.push({ month, mode: "snapshot", force: true });
}
console.log(`Backfilling ${months.length} month(s): ${months[0].month} to ${months[months.length - 1].month}`);
return months;
