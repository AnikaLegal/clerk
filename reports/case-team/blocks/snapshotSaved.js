// Retool workflow JavaScript block "snapshotSaved": says whether saveSnapshot
// saved the month's row. An empty result means the row already existed.
console.log(`saveSnapshot raw: ${JSON.stringify(saveSnapshot.data)}`);
const saved = Array.isArray(saveSnapshot.data)
  ? saveSnapshot.data.length
  : (Object.values(saveSnapshot.data || {})[0] || []).length;
console.log(
  saved
    ? `Saved ${setup.data.month.slice(0, 7)} (${setup.data.environment}).`
    : `Kept the existing ${setup.data.month.slice(0, 7)} row (${setup.data.environment}); run with force to replace it.`,
);
return saveSnapshot.data;
