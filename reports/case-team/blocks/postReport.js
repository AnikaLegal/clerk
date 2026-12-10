// Retool workflow JavaScript block "postReport": posts the new report's link
// to Slack, with anything to check before the commentary is written. Uses the
// workflow function slackReport, whose resource picks the channel for the
// environment.
const link = `https://docs.google.com/presentation/d/${copyDeck.data.id}/edit`;
const staging = setup.data.environment === "production" ? "" : " (staging)";
const lines = [`The Case Team report for ${figures.data.values.report_month} is ready${staging}: <${link}|${figures.data.deckName}>`];
if (leftovers.data.warnings.length) {
  lines.push("Check before writing the commentary:", ...leftovers.data.warnings.map((warning) => `• ${warning}`));
}
const text = lines.join("\n");
await slackReport(text);
console.log(text);
return text;
